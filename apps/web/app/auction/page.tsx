'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { D3LiveDot, D3Odometer, D3Reveal } from "@/components/D3Motion";
import {
  AUCTION_ID,
  AuctionSnapshot,
  AuthUser,
  POSITION_LABEL,
  SOCKET_URL,
  apiFetch,
  formatMoney,
  formatRelativeTime,
  resolveMediaUrl,
} from "@/lib/courtside";

const CAPTAIN_TOKEN_KEY = "courtside_captain_token";
const CAPTAIN_USER_KEY = "courtside_captain_user";

function SlashAccents() {
  return (
    <span className="inline-flex items-center gap-1 ml-2 align-middle" aria-hidden="true">
      <span className="w-1.5 h-3.5 bg-primary -skew-x-[20deg] inline-block" />
      <span className="w-1.5 h-3.5 bg-primary/70 -skew-x-[20deg] inline-block" />
      <span className="w-1.5 h-3.5 bg-primary/40 -skew-x-[20deg] inline-block" />
    </span>
  );
}

export default function LiveAuctionRoomPage() {
  const [snap, setSnap] = useState<AuctionSnapshot | null>(null);
  const [token, setToken] = useState("");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showSignIn, setShowSignIn] = useState(false);

  const [notice, setNotice] = useState<{ msg: string; tone: "neutral" | "error" | "success" }>({
    msg: "Connecting to live broadcast…",
    tone: "neutral",
  });
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const clockOffsetRef = useRef(0);
  const [lastClosed, setLastClosed] = useState<{
    status: string;
    playerName?: string;
    teamName?: string;
    amount?: number;
  } | null>(null);

  const syncServerTime = useCallback((serverTime?: string) => {
    if (!serverTime) return;
    const serverMs = new Date(serverTime).getTime();
    if (Number.isFinite(serverMs)) {
      clockOffsetRef.current = serverMs - Date.now();
    }
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const data = await apiFetch<AuctionSnapshot>(`/auctions/${AUCTION_ID}`);
      syncServerTime(data.serverTime);
      setSnap(data);
      setNotice((prev) =>
        prev.msg === "Connecting to live broadcast…"
          ? { msg: "Connected to live auction floor.", tone: "neutral" }
          : prev
      );
    } catch (e: any) {
      setNotice({ msg: e.message || "API unavailable.", tone: "error" });
    }
  }, [syncServerTime]);

  useEffect(() => {
    const savedToken = localStorage.getItem(CAPTAIN_TOKEN_KEY) || "";
    const savedUser = localStorage.getItem(CAPTAIN_USER_KEY);
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        setUser(JSON.parse(savedUser));
      } catch {
        localStorage.removeItem(CAPTAIN_USER_KEY);
      }
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
    const socket: Socket = io(SOCKET_URL);
    socket.on("connect", () => {
      socket.emit("auction:join", AUCTION_ID);
      loadSnapshot();
    });
    socket.on("auction:snapshot", (data: AuctionSnapshot) => {
      syncServerTime(data.serverTime);
      setSnap(data);
    });
    socket.on("auction:player", (data: AuctionSnapshot) => {
      syncServerTime(data.serverTime);
      setLastClosed(null);
      setSnap(data);
      setNotice({
        msg: data.currentPlayer ? `${data.currentPlayer.name} is now on the block.` : "Ready.",
        tone: "neutral",
      });
    });
    socket.on("auction:bid", (d: any) => {
      syncServerTime(d.serverTime);
      setSnap((prev) => {
        if (!prev) return prev;
        const nextBids = d.bid
          ? [d.bid, ...(prev.recentBids || []).filter((b) => b.id !== d.bid.id)].slice(0, 15)
          : prev.recentBids;
        return {
          ...prev,
          currentBid: d.currentBid,
          currentLeaderId: d.leader?.id ?? prev.currentLeaderId,
          leader: d.leader,
          deadline: d.deadline,
          recentBids: nextBids,
        };
      });
      setNotice({
        msg: `New bid: ${formatMoney(d.currentBid)} by ${d.leader?.name || "Team"}`,
        tone: "success",
      });
    });
    socket.on("auction:timer", (d: any) => {
      syncServerTime(d.serverTime);
      setSnap((prev) => (prev ? { ...prev, deadline: d.deadline } : prev));
    });
    socket.on("auction:status", (d: any) => {
      syncServerTime(d.serverTime);
      setSnap((prev) => (prev ? { ...prev, status: d.status } : prev));
      setNotice({ msg: `Auction status changed to ${d.status}.`, tone: "neutral" });
    });
    socket.on("auction:closed", (outcome: any) => {
      syncServerTime(outcome.serverTime);
      setLastClosed(outcome);
      if (outcome.status === "SOLD") {
        setNotice({
          msg: `SOLD: ${outcome.playerName || "Player"} to ${outcome.teamName || "Team"} for ${formatMoney(outcome.amount)}.`,
          tone: "success",
        });
      } else {
        setNotice({
          msg: `UNSOLD: ${outcome.playerName || "Player"} passed with no bids.`,
          tone: "neutral",
        });
      }
      loadSnapshot();
    });
    return () => {
      socket.disconnect();
    };
  }, [loadSnapshot, syncServerTime]);

  useEffect(() => {
    const tick = () => {
      if (!snap?.deadline || snap.status !== "LIVE") {
        setSeconds(0);
        return;
      }
      const serverNow = Date.now() + clockOffsetRef.current;
      const left = Math.max(0, Math.ceil((new Date(snap.deadline).getTime() - serverNow) / 1000));
      setSeconds(left);
    };
    tick();
    const timer = setInterval(tick, 200);
    return () => clearInterval(timer);
  }, [snap?.deadline, snap?.status]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const data = await apiFetch<{ token: string; user: AuthUser }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem(CAPTAIN_TOKEN_KEY, data.token);
      localStorage.setItem(CAPTAIN_USER_KEY, JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      setPassword("");
      setShowSignIn(false);
      setNotice({ msg: `Signed in as ${data.user.name}.`, tone: "success" });
    } catch (err: any) {
      setNotice({ msg: err.message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(CAPTAIN_TOKEN_KEY);
    localStorage.removeItem(CAPTAIN_USER_KEY);
    setToken("");
    setUser(null);
    setNotice({ msg: "Signed out.", tone: "neutral" });
  };

  const placeBid = async (increment?: number) => {
    if (!token || user?.role !== "CAPTAIN" || !snap?.currentPlayer) {
      setShowSignIn(true);
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ auction: { currentBid: number } }>(
        `/auctions/${AUCTION_ID}/bid`,
        {
          method: "POST",
          body: JSON.stringify({
            playerId: snap.currentPlayer.id,
            ...(increment !== undefined ? { increment } : {}),
          }),
        },
        token
      );
      setNotice({
        msg: `Bid accepted: ${formatMoney(res.auction.currentBid)}.`,
        tone: "success",
      });
    } catch (err: any) {
      setNotice({ msg: err.message, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const current = snap?.currentPlayer ?? null;
  const myTeam = useMemo(
    () => snap?.teams.find((t) => t.id === user?.teamId) ?? null,
    [snap?.teams, user?.teamId]
  );
  const upcoming = useMemo(
    () => (snap?.players || []).filter((p) => p.id !== current?.id).slice(0, 6),
    [snap?.players, current?.id]
  );
  const sortedTeams = useMemo(
    () => [...(snap?.teams || [])].sort((a, b) => b.purse - a.purse),
    [snap?.teams]
  );

  const minStep = snap?.bidIncrement ?? 100;
  const displayBid = current ? snap?.currentBid ?? current.basePrice : 0;
  const nextBidAmount =
    snap?.currentBid === null ? current?.basePrice ?? 0 : (snap?.currentBid ?? 0) + minStep;

  const isCaptain = user?.role === "CAPTAIN" && Boolean(user.teamId);
  const isLeading = Boolean(myTeam && snap?.currentLeaderId === myTeam.id);
  const canBid =
    isCaptain &&
    snap?.status === "LIVE" &&
    Boolean(current) &&
    seconds > 0 &&
    !isLeading &&
    !busy;

  const quickSteps = [minStep, minStep * 2, minStep * 4];
  const photoUrl = resolveMediaUrl(current?.photoUrl);
  const lotText = snap?.stats
    ? snap.stats.totalPlayers > 0
      ? `LOT #${String(snap.stats.lotNumber || 0).padStart(2, "0")} / ${snap.stats.totalPlayers}`
      : "STANDBY"
    : "STANDBY";

  const statusBadge = lastClosed && !current ? lastClosed.status : snap?.status || "OFFLINE";
  const ctaLabel = !user
    ? "SIGN IN AS CAPTAIN TO BID"
    : !isCaptain
    ? "CAPTAIN ACCESS REQUIRED"
    : !current
    ? "WAITING FOR PLAYER"
    : isLeading
    ? "YOU LEAD THIS BID"
    : busy
    ? "PLACING BID…"
    : `PLACE BID — ${formatMoney(nextBidAmount)}`;

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 border border-outline bg-[#121215] px-3 py-1.5 rounded-sm">
              <D3LiveDot active={snap?.status === "LIVE"} />
              <span className="text-label-sm font-label text-on-surface uppercase tabular-nums">
                {lotText}
              </span>
            </div>
            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 border border-outline bg-[#121215] hover:border-primary px-3 py-1.5 rounded-sm text-label-sm uppercase text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-primary">
                  logout
                </span>
                <span className="hidden sm:inline">SIGN OUT</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowSignIn((v) => !v)}
                className="inline-flex items-center gap-1.5 border border-primary/80 bg-[#121215] hover:bg-primary hover:text-on-primary px-3 py-1.5 rounded-sm text-label-sm font-label uppercase text-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">person</span>
                <span className="hidden sm:inline">CAPTAIN SIGN IN</span>
              </button>
            )}
          </div>
        }
      />

      {/* Broadcast State Strip */}
      <div className="bg-[#0F0F12] border-b border-outline">
        <div className="max-w-[1440px] mx-auto px-3 md:px-gutter-xl py-2 flex items-center justify-between gap-2 md:gap-gutter-md">
          <div className="flex items-center gap-2.5 min-w-0">
            <D3LiveDot
              active={statusBadge === "LIVE"}
              color={statusBadge === "SOLD" ? "bg-success" : "bg-primary"}
            />
            <span className="hidden sm:inline text-label-sm text-on-surface-muted uppercase tracking-wider shrink-0">
              BROADCAST STATE:
            </span>
            <span
              className={`px-2 py-0.5 rounded-sm uppercase font-label text-label-sm tracking-wider border shrink-0 ${
                statusBadge === "LIVE"
                  ? "bg-primary border-primary text-on-primary"
                  : statusBadge === "SOLD"
                  ? "d3-sold-stamp bg-success border-success text-on-success"
                  : statusBadge === "UNSOLD"
                  ? "d3-sold-stamp bg-surface-container-highest border-outline text-on-surface"
                  : "bg-surface-container-highest border-outline text-on-surface"
              }`}
            >
              {statusBadge}
            </span>
            <span
              className={`text-body-sm truncate ${
                notice.tone === "error"
                  ? "text-error"
                  : notice.tone === "success"
                  ? "text-success"
                  : "text-on-surface-muted"
              }`}
            >
              {notice.msg}
            </span>
          </div>

          {user && myTeam && (
            <div className="flex items-center gap-3 shrink-0 text-label-sm uppercase tabular-nums">
              <span className="hidden sm:inline text-on-surface-muted">
                TEAM: <strong className="text-on-surface">{myTeam.name}</strong>
              </span>
              <span className="text-on-surface-muted">
                PURSE: <strong className="text-primary">{formatMoney(myTeam.purse)}</strong>
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Inline Captain Sign-In Bar */}
      {showSignIn && !user && (
        <div className="d3-modal-enter bg-[#121215] border-b border-primary">
          <form
            onSubmit={handleLogin}
            className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-4 flex flex-wrap items-end gap-gutter-md"
          >
            <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
              <span className="text-label-sm text-on-surface-muted uppercase">CAPTAIN EMAIL</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="captain@college.edu"
                className="bg-[#0A0A0C] border border-outline text-on-surface px-3 py-2 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
              <span className="text-label-sm text-on-surface-muted uppercase">PASSWORD</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="bg-[#0A0A0C] border border-outline text-on-surface px-3 py-2 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="bg-primary text-on-primary px-gutter-lg py-2.5 rounded-sm font-label text-label-md font-bold uppercase hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-50"
            >
              {busy ? "VERIFYING…" : "SIGN IN"}
            </button>
            <button
              type="button"
              onClick={() => setShowSignIn(false)}
              className="border border-outline px-gutter-md py-2.5 rounded-sm font-label text-label-sm uppercase text-on-surface-muted hover:text-on-surface"
            >
              CLOSE
            </button>
          </form>
        </div>
      )}

      {/* Main Broadcast Arena */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 md:px-gutter-xl py-4 md:py-6 flex flex-col gap-4 md:gap-5 pb-36 md:pb-8">
        {/* MOBILE: Compact Large Portrait + Console (preserved from approved mobile UX) */}
        <div className="md:hidden bg-[#121215] border border-primary/50 rounded-sm overflow-hidden">
          <div className="grid grid-cols-[52%_48%] border-b border-outline">
            <div className="relative bg-[#0A0A0C] border-r border-outline aspect-[3/4] min-h-[250px] overflow-hidden">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={current?.name || "Player on the block"}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="relative h-full w-full flex flex-col items-center justify-center p-3 text-center">
                  <img
                    src="/images/hero-court.png"
                    alt="Arena standby"
                    className="absolute inset-0 h-full w-full object-cover opacity-30"
                  />
                  <div className="relative z-10 flex flex-col items-center">
                    <span className="material-symbols-outlined text-headline-lg text-on-surface/80">
                      play_circle
                    </span>
                    <span className="mt-1 font-headline italic text-headline-sm uppercase text-on-surface leading-tight">
                      WAITING FOR
                      <br />
                      <span className="text-primary">NEXT LOT</span>
                    </span>
                  </div>
                </div>
              )}
              <span
                className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-sm uppercase font-label text-[10px] tracking-wider border ${
                  current && snap?.status === "LIVE"
                    ? "bg-[#0A0A0C] border-primary text-primary"
                    : statusBadge === "SOLD"
                    ? "bg-success border-success text-on-success"
                    : "bg-[#0A0A0C] border-outline text-on-surface-muted"
                }`}
              >
                {current ? snap?.status || "LIVE" : statusBadge}
              </span>
            </div>

            <div className="p-3 flex flex-col justify-between min-w-0 gap-2">
              <div className="min-w-0">
                <span className="text-[10px] text-primary uppercase block truncate">
                  {current
                    ? `${POSITION_LABEL[current.position]}${
                        current.jerseyNo !== null ? ` • #${current.jerseyNo}` : ""
                      }`
                    : "AUCTION FLOOR"}
                </span>
                <h1 className="font-headline italic text-[32px] leading-[1.0] text-on-surface uppercase mt-0.5 break-words">
                  {current?.name ||
                    (lastClosed ? lastClosed.playerName || "LOT CLOSED" : "STANDBY")}
                </h1>
                <span className="text-[11px] text-on-surface-muted uppercase tabular-nums block mt-1">
                  BASE:{" "}
                  <strong className="text-on-surface">
                    {current ? formatMoney(current.basePrice) : "—"}
                  </strong>
                </span>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="bg-[#0A0A0C] border border-primary/50 px-2.5 py-2 rounded-sm">
                  <span className="text-[10px] text-on-surface-muted uppercase block">
                    {!current && lastClosed?.status === "SOLD" ? "FINAL PRICE" : "HIGHEST BID"}
                  </span>
                  <span className="font-headline text-[28px] leading-none text-primary tabular-nums block mt-0.5">
                    {current ? (
                      <D3Odometer value={displayBid} format={formatMoney} preset="pop" popOnChange />
                    ) : lastClosed?.status === "SOLD" ? (
                      formatMoney(lastClosed.amount)
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
                <div className={`bg-[#0A0A0C] border px-2.5 py-2 rounded-sm flex items-baseline justify-between transition-colors ${current && seconds > 0 && seconds <= 5 ? "border-error" : "border-primary/50"}`}>
                  <span className="text-[10px] text-on-surface-muted uppercase">CLOCK</span>
                  <span
                    className={`font-headline text-[26px] leading-none tabular-nums ${
                      current && seconds > 0 && seconds <= 5 ? "text-error d3-urgent-pulse" : "text-on-surface"
                    }`}
                  >
                    00:{String(seconds).padStart(2, "0")}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="p-3 flex flex-col gap-2.5">
            <div className="bg-[#0A0A0C] border border-outline px-3 py-2 rounded-sm flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="material-symbols-outlined text-primary text-[24px] shrink-0">
                  shield
                </span>
                <div className="min-w-0">
                  <span className="text-[9px] text-on-surface-muted uppercase block">
                    {!current && lastClosed?.status === "SOLD" ? "WINNING TEAM" : "LEADING TEAM"}
                  </span>
                  <span className="font-headline text-headline-sm text-on-surface uppercase truncate block leading-tight">
                    {snap?.leader?.name ||
                      (!current && lastClosed?.teamName) ||
                      "NO BIDS YET"}
                  </span>
                </div>
              </div>
              {snap?.leader?._count && (
                <span className="text-[11px] text-on-surface-muted uppercase tabular-nums shrink-0">
                  {snap.leader._count.purchases}/{snap.squadLimit}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!canBid && Boolean(user)}
              onClick={() => (user ? placeBid(undefined) : setShowSignIn(true))}
              className="d3-press w-full inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-4 py-3 rounded-sm uppercase tracking-wider font-label font-bold disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                gavel
              </span>
              <span className="font-headline text-headline-sm tracking-wider tabular-nums">
                {ctaLabel}
              </span>
            </button>

            <div className="grid grid-cols-3 gap-2">
              {quickSteps.map((step) => (
                <button
                  key={step}
                  type="button"
                  disabled={!canBid}
                  onClick={() => placeBid(step)}
                  className="d3-press bg-[#0A0A0C] border border-outline text-on-surface py-2 rounded-sm font-label text-label-sm uppercase tabular-nums disabled:opacity-40"
                >
                  +{step.toLocaleString("en-US")} CR
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* DESKTOP: 3-Column Reference Broadcast Grid */}
        <div className="hidden md:grid md:grid-cols-12 gap-5 items-stretch">
          {/* LEFT: Spotlight / Waiting For Next Lot (4 cols) */}
          <div className="md:col-span-5 lg:col-span-4 relative border border-primary/50 bg-[#0A0A0C] rounded-sm overflow-hidden min-h-[430px] flex flex-col">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={current?.name || "Player on the block"}
                className="w-full h-full object-cover object-top flex-1"
              />
            ) : (
              <div className="relative flex-1 flex flex-col items-center justify-center p-8 text-center">
                <img
                  src="/images/hero-court.png"
                  alt="Intra Basketball League arena"
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(10,10,12,0.55)_0%,rgba(10,10,12,0.45)_50%,rgba(10,10,12,0.85)_100%)]"
                />
                <div className="relative z-10 flex flex-col items-center">
                  <span className="material-symbols-outlined text-[46px] text-on-surface/90">
                    play_circle
                  </span>
                  <p className="mt-3 font-headline italic text-[28px] leading-[1.0] uppercase text-on-surface tracking-wider">
                    WAITING FOR
                  </p>
                  <p className="font-headline italic text-[40px] leading-[0.95] uppercase text-primary tracking-wider">
                    NEXT LOT
                  </p>
                </div>
              </div>
            )}

            {/* Status corner tag */}
            <span
              className={`absolute top-3.5 left-3.5 px-2.5 py-1 rounded-sm uppercase font-label text-label-sm tracking-wider border ${
                current && snap?.status === "LIVE"
                  ? "bg-[#0A0A0C] border-primary text-primary"
                  : statusBadge === "SOLD"
                  ? "bg-success border-success text-on-success"
                  : "bg-[#0A0A0C] border-outline text-on-surface"
              }`}
            >
              {current ? snap?.status || "LIVE" : statusBadge}
            </span>

            {/* Bottom position/jersey plate when a player is active */}
            {current && (
              <div className="absolute bottom-3.5 left-3.5 right-3.5 bg-[#0A0A0C]/95 border border-outline px-4 py-2.5 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-on-surface-muted uppercase block">
                    POSITION
                  </span>
                  <span className="font-headline text-headline-sm text-on-surface uppercase">
                    {POSITION_LABEL[current.position]}
                  </span>
                </div>
                <div className="text-right border-l border-outline pl-4">
                  <span className="text-[10px] text-on-surface-muted uppercase block">
                    JERSEY
                  </span>
                  <span className="font-headline text-headline-md text-primary tabular-nums">
                    {current.jerseyNo !== null ? `#${current.jerseyNo}` : "—"}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* CENTER: Auction Floor Console (4.5 -> 5 cols) */}
          <div className="md:col-span-7 lg:col-span-5 border border-primary/50 bg-[#121215] rounded-sm p-5 flex flex-col justify-between gap-4">
            {/* Title + Base Price */}
            <div className="flex items-start justify-between gap-4 border-b border-outline-variant pb-4">
              <div className="min-w-0">
                <span className="text-label-sm italic font-semibold text-primary uppercase tracking-[0.16em] block">
                  {current ? `ON THE BLOCK • ${lotText}` : "AUCTION FLOOR"}
                </span>
                <h1 className="font-headline italic text-[52px] leading-[0.95] text-on-surface uppercase truncate mt-1">
                  {current?.name ||
                    (lastClosed ? lastClosed.playerName || "LOT CLOSED" : "STANDBY")}
                  {!current && <SlashAccents />}
                </h1>
              </div>
              <div className="bg-[#0A0A0C] border border-outline px-4 py-2 rounded-sm text-center shrink-0">
                <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                  BASE PRICE
                </span>
                <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                  {current ? formatMoney(current.basePrice) : "—"}
                </span>
              </div>
            </div>

            {/* Bid & Clock KPIs */}
            <div className="grid grid-cols-2 gap-3.5">
              <div className="bg-[#0A0A0C] border border-primary/60 px-4 py-3.5 rounded-sm flex items-center gap-3">
                <span className="material-symbols-outlined text-primary text-[30px] shrink-0">
                  gavel
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                    {!current && lastClosed?.status === "SOLD"
                      ? "FINAL HAMMER PRICE"
                      : "CURRENT HIGHEST BID"}
                  </span>
                  <span className="font-headline text-[34px] leading-tight text-on-surface tabular-nums block truncate">
                    {current ? (
                      <D3Odometer value={displayBid} format={formatMoney} preset="pop" popOnChange />
                    ) : lastClosed?.status === "SOLD" ? (
                      formatMoney(lastClosed.amount)
                    ) : (
                      "—"
                    )}
                  </span>
                </div>
              </div>

              <div className={`bg-[#0A0A0C] border px-4 py-3.5 rounded-sm flex items-center gap-3 transition-colors ${current && seconds > 0 && seconds <= 5 ? "border-error" : "border-primary/60"}`}>
                <span className="material-symbols-outlined text-primary text-[30px] shrink-0">
                  timer
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                    CLOCK REMAINING
                  </span>
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`font-headline text-[34px] leading-tight tabular-nums ${
                        current && seconds > 0 && seconds <= 5 ? "text-error d3-urgent-pulse" : "text-on-surface"
                      }`}
                    >
                      00:{String(seconds).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] text-on-surface-muted uppercase">SEC</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Leading Team */}
            <div className="bg-[#0A0A0C] border border-primary/50 px-4 py-3.5 rounded-sm flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="material-symbols-outlined text-primary text-[32px] shrink-0">
                  shield
                </span>
                <div className="min-w-0">
                  <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                    {!current && lastClosed?.status === "SOLD" ? "WINNING TEAM" : "LEADING TEAM"}
                  </span>
                  <span className="font-headline text-headline-md text-on-surface uppercase truncate block leading-tight">
                    {snap?.leader?.name ||
                      (!current && lastClosed?.teamName) ||
                      "NO BIDS YET"}
                  </span>
                </div>
              </div>
              {snap?.leader?._count && (
                <span className="text-label-sm text-on-surface-muted uppercase tabular-nums shrink-0">
                  {snap.leader._count.purchases} / {snap.squadLimit} SLOTS
                </span>
              )}
            </div>

            {/* Bid Action Controls */}
            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                disabled={!canBid && Boolean(user)}
                onClick={() => (user ? placeBid(undefined) : setShowSignIn(true))}
                className="d3-press w-full inline-flex items-center justify-center gap-2.5 bg-primary text-on-primary px-6 py-3.5 rounded-sm uppercase tracking-wider font-label font-bold hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  gavel
                </span>
                <span className="font-headline text-headline-sm tracking-wider tabular-nums">
                  {ctaLabel}
                </span>
              </button>

              <div className="grid grid-cols-3 gap-2.5">
                {quickSteps.map((step) => (
                  <button
                    key={step}
                    type="button"
                    disabled={!canBid}
                    onClick={() => placeBid(step)}
                    className="d3-press bg-[#0A0A0C] hover:border-primary border border-outline text-on-surface py-2.5 rounded-sm font-label text-label-md font-bold uppercase tabular-nums disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    +{step.toLocaleString("en-US")} CR
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: Standings & Upcoming Queue (3 cols) */}
          <aside className="md:col-span-12 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
            {/* Team Purse Standings */}
            <div className="border border-primary/50 bg-[#121215] rounded-sm overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                  TEAM PURSE STANDINGS
                </h2>
                <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
                  {sortedTeams.length} CLUBS
                </span>
              </div>

              {sortedTeams.length === 0 ? (
                <div className="flex-1 px-4 py-8 flex flex-col items-center justify-center text-center gap-2">
                  <span className="material-symbols-outlined text-[32px] text-on-surface-muted/70">
                    groups
                  </span>
                  <span className="text-label-sm uppercase text-on-surface-muted tracking-wider">
                    NO TEAMS REGISTERED YET
                  </span>
                </div>
              ) : (
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-2 py-2">TEAM</th>
                      <th className="px-2 py-2 text-right">PURSE</th>
                      <th className="px-3 py-2 text-right">SLOTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant text-body-sm">
                    {sortedTeams.map((t, idx) => {
                      const leading = snap?.currentLeaderId === t.id;
                      return (
                        <tr key={t.id} className={leading ? "bg-surface-container" : ""}>
                          <td className="px-3 py-2 text-on-surface-muted tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="px-2 py-2 font-semibold text-on-surface truncate max-w-[110px]">
                            <Link href={`/team?teamId=${t.id}`} className="hover:text-primary">
                              {t.shortName}
                            </Link>
                          </td>
                          <td
                            className={`px-2 py-2 text-right tabular-nums font-semibold ${
                              leading ? "text-primary" : "text-on-surface"
                            }`}
                          >
                            {formatMoney(t.purse)}
                          </td>
                          <td className="px-3 py-2 text-on-surface-muted text-right tabular-nums">
                            {t._count?.purchases ?? 0}/{snap?.squadLimit ?? 8}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Upcoming Player Queue */}
            <div className="border border-primary/50 bg-[#121215] rounded-sm overflow-hidden flex flex-col">
              <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                  UPCOMING PLAYER QUEUE
                </h2>
                <Link
                  href="/players"
                  className="text-[10px] font-bold text-primary hover:underline uppercase"
                >
                  FULL POOL
                </Link>
              </div>

              {upcoming.length === 0 ? (
                <div className="flex-1 px-4 py-8 flex flex-col items-center justify-center text-center gap-2">
                  <span className="material-symbols-outlined text-[32px] text-on-surface-muted/70">
                    checkroom
                  </span>
                  <span className="text-label-sm uppercase text-on-surface-muted tracking-wider">
                    NO UPCOMING PLAYERS IN QUEUE
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-outline-variant">
                  {upcoming.slice(0, 4).map((p, idx) => {
                    const img = resolveMediaUrl(p.photoUrl);
                    return (
                      <Link
                        key={p.id}
                        href={`/players/${p.id}`}
                        className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-surface-container transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-10 shrink-0 border border-outline rounded-sm bg-[#0A0A0C] overflow-hidden flex items-center justify-center text-[10px] text-on-surface-muted">
                            {img ? (
                              <img
                                src={img}
                                alt={p.name}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              p.position
                            )}
                          </div>
                          <div className="min-w-0">
                            <span
                              className={`text-[9px] uppercase block tabular-nums ${
                                idx === 0 ? "text-primary" : "text-on-surface-muted"
                              }`}
                            >
                              {idx === 0 ? "UP NEXT" : `QUEUE #${idx + 1}`}
                            </span>
                            <span className="text-body-sm font-semibold text-on-surface block truncate">
                              {p.name}
                            </span>
                          </div>
                        </div>
                        <span className="text-[11px] text-on-surface-muted font-semibold tabular-nums shrink-0">
                          {formatMoney(p.basePrice)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* FULL-WIDTH: Recent Bid History */}
        <D3Reveal delay={60}>
        <section className="border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
          <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-[18px]">history</span>
              <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                RECENT BID HISTORY
              </h2>
            </div>
            <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
              {snap?.recentBids?.length || 0} LOGGED
            </span>
          </div>

          {!snap?.recentBids?.length ? (
            <div className="px-4 py-8 flex flex-col items-center justify-center text-center gap-2">
              <span className="material-symbols-outlined text-[30px] text-on-surface-muted/70">
                gavel
              </span>
              <span className="text-label-sm uppercase text-on-surface-muted tracking-wider">
                NO BIDS PLACED YET FOR THIS LOT.
              </span>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {snap.recentBids.map((b, idx) => (
                <div
                  key={b.id}
                  className={`d3-row-enter px-4 py-2.5 flex items-center justify-between transition-colors ${
                    idx === 0 ? "bg-surface-container" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`px-2 py-0.5 rounded-sm uppercase text-[10px] font-bold ${
                        idx === 0
                          ? "bg-[#0A0A0C] border border-primary text-primary"
                          : "bg-surface-container-high text-on-surface-muted"
                      }`}
                    >
                      {idx === 0 ? "LEADING" : "BID"}
                    </span>
                    <span className="text-body-sm text-on-surface font-semibold">
                      {b.team?.name || "Team"}
                    </span>
                  </div>
                  <div className="flex items-center gap-5">
                    <span className="text-body-sm text-on-surface-muted tabular-nums">
                      {formatRelativeTime(b.createdAt)}
                    </span>
                    <span
                      className={`text-title-md font-semibold tabular-nums ${
                        idx === 0 ? "text-primary" : "text-on-surface"
                      }`}
                    >
                      {formatMoney(b.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        </D3Reveal>
      </main>

      {/* Sticky Mobile Bid Bar */}
      {current && (
        <div className="md:hidden fixed bottom-16 left-0 right-0 z-20 bg-[#0A0A0C] border-t border-primary px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <span className="text-[10px] text-on-surface-muted uppercase block tabular-nums">
              BID •{" "}
              <span className={seconds > 0 && seconds <= 5 ? "text-error" : "text-on-surface"}>
                00:{String(seconds).padStart(2, "0")}
              </span>
            </span>
            <span className="font-headline text-headline-sm text-primary tabular-nums truncate block">
              <D3Odometer value={displayBid} format={formatMoney} preset="pop" popOnChange />
            </span>
          </div>
          <button
            type="button"
            disabled={!canBid && Boolean(user)}
            onClick={() => (user ? placeBid(undefined) : setShowSignIn(true))}
            className="d3-press shrink-0 bg-primary text-on-primary px-4 py-2 rounded-sm font-headline text-headline-sm uppercase tracking-wider tabular-nums disabled:opacity-40"
          >
            {!user
              ? "SIGN IN TO BID"
              : !isCaptain
              ? "CAPTAIN ONLY"
              : isLeading
              ? "LEADING"
              : `BID ${formatMoney(nextBidAmount)}`}
          </button>
        </div>
      )}

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
