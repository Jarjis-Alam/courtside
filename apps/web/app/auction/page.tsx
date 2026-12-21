'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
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
    ? `LOT #${String(snap.stats.lotNumber || 0).padStart(2, "0")} / ${snap.stats.totalPlayers}`
    : "STANDBY";

  const statusBadge = lastClosed && !current ? lastClosed.status : snap?.status || "OFFLINE";

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-gutter-sm border border-outline bg-surface-container-low px-3 py-1.5 rounded-sm">
            <span
              className={`w-2 h-2 inline-block ${
                snap?.status === "LIVE" ? "bg-primary" : "bg-status-unsold"
              }`}
              aria-hidden="true"
            />
            <span className="text-label-md text-on-surface uppercase tabular-nums">{lotText}</span>
          </div>
        }
      />

      {/* Broadcast State Bar */}
      <div className="bg-surface-container-low border-b border-outline">
        <div className="max-w-[1440px] mx-auto px-3 md:px-gutter-xl py-2 md:py-2.5 flex items-center justify-between gap-2 md:gap-gutter-md">
          <div className="flex items-center gap-2 md:gap-gutter-sm min-w-0">
            <span className="hidden sm:inline text-label-md text-on-surface-muted uppercase">
              BROADCAST STATE:
            </span>
            <span
              className={`px-2 py-0.5 md:px-2.5 md:py-1 rounded-sm uppercase font-label text-label-sm md:text-label-md shrink-0 ${
                statusBadge === "LIVE"
                  ? "bg-primary text-on-primary"
                  : statusBadge === "SOLD"
                  ? "bg-success text-on-success"
                  : "bg-surface-container-highest text-on-surface border border-outline"
              }`}
            >
              {statusBadge}
            </span>
            <span
              className={`hidden sm:inline text-body-sm truncate ${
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

          <div className="flex items-center gap-2 md:gap-gutter-md shrink-0">
            {user ? (
              <>
                <span className="hidden sm:inline text-label-md text-on-surface-muted uppercase">
                  {isCaptain ? "YOUR TEAM: " : "SIGNED IN: "}
                  <strong className="text-on-surface">{myTeam?.name || user.name}</strong>
                </span>
                {myTeam && (
                  <span className="text-label-sm md:text-label-md text-on-surface-muted uppercase tabular-nums">
                    <span className="hidden sm:inline">PURSE: </span>
                    <strong className="text-primary">{formatMoney(myTeam.purse)}</strong>
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-label-sm uppercase text-on-surface-muted hover:text-on-surface border-l border-outline pl-2 md:pl-gutter-md"
                >
                  SIGN OUT
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setShowSignIn((v) => !v)}
                className="bg-surface-container-high border border-outline hover:border-primary px-2.5 py-1 rounded-sm text-label-sm md:text-label-md uppercase text-on-surface transition-colors duration-state-change"
              >
                CAPTAIN SIGN IN
              </button>
            )}
          </div>
        </div>
        <div
          className={`sm:hidden px-3 pb-1.5 text-[11px] truncate ${
            notice.tone === "error"
              ? "text-error"
              : notice.tone === "success"
              ? "text-success"
              : "text-on-surface-muted"
          }`}
        >
          {notice.msg}
        </div>
      </div>

      {/* Captain Sign-In Bar */}
      {showSignIn && !user && (
        <div className="bg-surface-container border-b border-primary">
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
                className="bg-surface-container-lowest border border-outline text-on-surface px-3 py-2 rounded-sm text-body-md focus:border-primary focus:outline-none"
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
                className="bg-surface-container-lowest border border-outline text-on-surface px-3 py-2 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="bg-primary text-on-primary px-gutter-lg py-2.5 rounded-sm font-label text-label-lg uppercase hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-50"
            >
              {busy ? "VERIFYING…" : "SIGN IN"}
            </button>
            <button
              type="button"
              onClick={() => setShowSignIn(false)}
              className="border border-outline px-gutter-md py-2.5 rounded-sm font-label text-label-md uppercase text-on-surface-muted hover:text-on-surface"
            >
              CLOSE
            </button>
          </form>
        </div>
      )}

      {/* Main 12-Column Broadcast Arena */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 md:px-gutter-xl py-3 md:py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-gutter-lg items-start pb-36 md:pb-gutter-xl">
        {/* Left/Center Stage (8 cols) */}
        <section className="lg:col-span-8 flex flex-col gap-4 md:gap-gutter-lg">
          {/* Primary Broadcast Card */}
          <div className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
            {/* Mobile compact portrait-left + details-right layout */}
            <div className="md:hidden">
              <div className="grid grid-cols-[52%_48%] border-b border-outline">
                <div className="relative bg-surface-container-lowest border-r border-outline aspect-[3/4] min-h-[250px] overflow-hidden">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={current?.name || "Player on the block"}
                      className="w-full h-full object-cover object-top"
                    />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center p-2 text-center">
                      <span className="material-symbols-outlined text-headline-lg text-outline">
                        sports_basketball
                      </span>
                      <span className="mt-1 text-[10px] uppercase text-on-surface-muted">
                        NO PHOTO
                      </span>
                    </div>
                  )}
                  <span
                    className={`absolute top-2 left-2 px-1.5 py-0.5 rounded-sm uppercase font-label text-[10px] tracking-wider border ${
                      current && snap?.status === "LIVE"
                        ? "bg-surface-container-lowest border-primary text-primary"
                        : statusBadge === "SOLD"
                        ? "bg-success border-success text-on-success"
                        : "bg-surface-container-lowest border-outline text-on-surface-muted"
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
                    <h1 className="font-headline text-[32px] leading-[1.0] text-on-surface uppercase mt-0.5 break-words">
                      {current?.name ||
                        (lastClosed ? lastClosed.playerName || "LOT CLOSED" : "STANDBY")}
                    </h1>
                    <span className="text-[11px] text-on-surface-muted uppercase tabular-nums block mt-1">
                      BASE: <strong className="text-on-surface">{current ? formatMoney(current.basePrice) : "—"}</strong>
                    </span>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="bg-surface-container-lowest border border-outline px-2.5 py-2 rounded-sm">
                      <span className="text-[10px] text-on-surface-muted uppercase block">
                        {!current && lastClosed?.status === "SOLD" ? "FINAL PRICE" : "HIGHEST BID"}
                      </span>
                      <span className="font-headline text-[28px] leading-none text-primary tabular-nums block mt-0.5">
                        {current
                          ? formatMoney(displayBid)
                          : lastClosed?.status === "SOLD"
                          ? formatMoney(lastClosed.amount)
                          : "—"}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest border border-outline px-2.5 py-2 rounded-sm flex items-baseline justify-between">
                      <span className="text-[10px] text-on-surface-muted uppercase">
                        CLOCK
                      </span>
                      <span
                        className={`font-headline text-[26px] leading-none tabular-nums ${
                          current && seconds > 0 && seconds <= 5 ? "text-error" : "text-on-surface"
                        }`}
                      >
                        00:{String(seconds).padStart(2, "0")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3 flex flex-col gap-2.5">
                <div className="bg-surface-container border border-outline px-3 py-2 rounded-sm flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 shrink-0 flex items-center justify-center font-headline text-label-lg rounded-sm ${
                        snap?.leader
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-highest text-on-surface-muted border border-outline"
                      }`}
                    >
                      {snap?.leader?.shortName || "—"}
                    </div>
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
                  className="w-full inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-4 py-3 rounded-sm uppercase tracking-wider font-label disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    gavel
                  </span>
                  <span className="font-headline text-headline-sm tracking-wider tabular-nums">
                    {!user
                      ? "SIGN IN AS CAPTAIN TO BID"
                      : !isCaptain
                      ? "CAPTAIN ACCESS REQUIRED"
                      : !current
                      ? "WAITING FOR PLAYER"
                      : isLeading
                      ? "YOU LEAD THIS BID"
                      : busy
                      ? "PLACING BID…"
                      : `PLACE BID — ${formatMoney(nextBidAmount)}`}
                  </span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  {quickSteps.map((step) => (
                    <button
                      key={step}
                      type="button"
                      disabled={!canBid}
                      onClick={() => placeBid(step)}
                      className="bg-surface-container-high border border-outline text-on-surface py-2 rounded-sm font-label text-label-sm uppercase tabular-nums disabled:opacity-40"
                    >
                      +{step.toLocaleString("en-US")} CR
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Desktop Stitch broadcast layout (md+) */}
            <div className="hidden md:grid md:grid-cols-12">
              <div className="md:col-span-6 bg-surface-container-lowest md:border-r border-outline relative flex flex-col justify-between overflow-hidden min-h-[460px]">
                <div className="relative h-full min-h-[460px] w-full overflow-hidden">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={current?.name || "Player on the block"}
                      className="w-full h-full object-cover object-top min-h-[460px] max-h-[540px]"
                    />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center p-gutter-lg text-center">
                      <span className="material-symbols-outlined text-display-md text-outline">
                        sports_basketball
                      </span>
                      <span className="mt-2 text-label-md uppercase text-on-surface-muted">
                        {current ? "NO PHOTO UPLOADED" : "WAITING FOR NEXT LOT"}
                      </span>
                    </div>
                  )}

                  <div className="absolute top-gutter-md left-gutter-md">
                    <span
                      className={`px-3 py-1.5 rounded-sm uppercase font-label text-label-lg tracking-wider border ${
                        current && snap?.status === "LIVE"
                          ? "bg-surface-container-lowest border-primary text-primary"
                          : statusBadge === "SOLD"
                          ? "bg-success border-success text-on-success"
                          : "bg-surface-container-lowest border-outline text-on-surface-muted"
                      }`}
                    >
                      {current ? snap?.status || "LIVE" : statusBadge}
                    </span>
                  </div>
                </div>

                {current && (
                  <div className="border border-outline absolute bottom-gutter-md left-gutter-md right-gutter-md bg-surface-container-lowest p-gutter-md flex items-center justify-between">
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        POSITION
                      </span>
                      <span className="font-headline text-headline-sm text-on-surface uppercase">
                        {POSITION_LABEL[current.position]}
                      </span>
                    </div>
                    <div className="text-right border-l border-outline pl-gutter-md">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        JERSEY
                      </span>
                      <span className="font-headline text-headline-md text-primary tabular-nums">
                        {current.jerseyNo !== null ? `#${current.jerseyNo}` : "—"}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="md:col-span-6 p-gutter-lg flex flex-col justify-between gap-gutter-lg">
                <div className="border-b border-outline-variant pb-gutter-md flex items-start justify-between gap-gutter-md">
                  <div className="min-w-0">
                    <span className="text-label-md text-primary uppercase block mb-gutter-xs">
                      {current ? `ON THE BLOCK • ${lotText}` : "AUCTION FLOOR"}
                    </span>
                    <h1 className="font-headline text-display-lg text-on-surface uppercase truncate">
                      {current?.name || (lastClosed ? lastClosed.playerName || "LOT CLOSED" : "STANDBY")}
                    </h1>
                  </div>
                  <div className="text-right bg-surface-container border border-outline px-3 py-2 rounded-sm shrink-0">
                    <span className="text-label-sm text-on-surface-muted uppercase block">
                      BASE PRICE
                    </span>
                    <span className="text-on-surface text-title-lg font-semibold tabular-nums">
                      {current ? formatMoney(current.basePrice) : "—"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-md">
                  <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm flex flex-col justify-between">
                    <span className="text-label-md text-on-surface-muted uppercase">
                      {!current && lastClosed?.status === "SOLD" ? "FINAL HAMMER PRICE" : "CURRENT HIGHEST BID"}
                    </span>
                    <span className="font-headline text-display-md text-primary tabular-nums mt-gutter-xs">
                      {current
                        ? formatMoney(displayBid)
                        : lastClosed?.status === "SOLD"
                        ? formatMoney(lastClosed.amount)
                        : "—"}
                    </span>
                  </div>

                  <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm flex flex-col justify-between">
                    <span className="text-label-md text-on-surface-muted uppercase">
                      CLOCK REMAINING
                    </span>
                    <div className="flex items-baseline gap-gutter-sm mt-gutter-xs">
                      <span
                        className={`font-headline text-display-md tabular-nums ${
                          current && seconds > 0 && seconds <= 5 ? "text-error" : "text-on-surface"
                        }`}
                      >
                        00:{String(seconds).padStart(2, "0")}
                      </span>
                      <span className="text-label-sm text-on-surface-muted uppercase">SEC</span>
                    </div>
                  </div>
                </div>

                <div className="bg-surface-container border border-outline p-gutter-md rounded-sm flex items-center justify-between gap-gutter-md">
                  <div className="flex items-center gap-gutter-md min-w-0">
                    <div
                      className={`w-11 h-11 shrink-0 flex items-center justify-center font-headline text-headline-sm rounded-sm ${
                        snap?.leader
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-highest text-on-surface-muted border border-outline"
                      }`}
                    >
                      {snap?.leader?.shortName || "—"}
                    </div>
                    <div className="min-w-0">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        {!current && lastClosed?.status === "SOLD" ? "WINNING TEAM" : "LEADING TEAM"}
                      </span>
                      <span className="font-headline text-headline-sm text-on-surface uppercase truncate block">
                        {snap?.leader?.name ||
                          (!current && lastClosed?.teamName) ||
                          "NO BIDS YET"}
                      </span>
                    </div>
                  </div>
                  {snap?.leader?._count && (
                    <span className="text-label-md text-on-surface-muted uppercase tabular-nums shrink-0">
                      {snap.leader._count.purchases} / {snap.squadLimit} SLOTS
                    </span>
                  )}
                </div>

                <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                  <button
                    type="button"
                    disabled={!canBid && Boolean(user)}
                    onClick={() => (user ? placeBid(undefined) : setShowSignIn(true))}
                    className="w-full inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-4 rounded-sm uppercase tracking-wider font-label transition-colors duration-state-change ease-state-change hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      gavel
                    </span>
                    <span className="font-headline text-headline-sm tracking-wider tabular-nums">
                      {!user
                        ? "SIGN IN AS CAPTAIN TO BID"
                        : !isCaptain
                        ? "CAPTAIN ACCESS REQUIRED"
                        : !current
                        ? "WAITING FOR PLAYER"
                        : isLeading
                        ? "YOU LEAD THIS BID"
                        : busy
                        ? "PLACING BID…"
                        : `PLACE BID — ${formatMoney(nextBidAmount)}`}
                    </span>
                  </button>

                  <div className="grid grid-cols-3 gap-gutter-sm">
                    {quickSteps.map((step) => (
                      <button
                        key={step}
                        type="button"
                        disabled={!canBid}
                        onClick={() => placeBid(step)}
                        className="bg-surface-container-high hover:bg-surface-container-highest border border-outline text-on-surface py-2.5 rounded-sm font-label text-label-md uppercase tabular-nums transition-colors duration-state-change disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +{step.toLocaleString("en-US")} CR
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Bid History */}
          <div className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
              <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                RECENT BID HISTORY
              </h2>
              <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
                {snap?.recentBids?.length || 0} LOGGED
              </span>
            </div>
            <div className="divide-y divide-outline-variant">
              {!snap?.recentBids?.length ? (
                <div className="px-gutter-md py-6 text-body-sm text-on-surface-muted text-center">
                  No bids placed yet for this lot.
                </div>
              ) : (
                snap.recentBids.map((b, idx) => (
                  <div
                    key={b.id}
                    className={`px-gutter-md py-3 flex items-center justify-between ${
                      idx === 0 ? "bg-surface-container" : ""
                    }`}
                  >
                    <div className="flex items-center gap-gutter-md">
                      <span
                        className={`px-2 py-0.5 rounded-sm uppercase text-label-sm ${
                          idx === 0
                            ? "bg-surface-container-lowest border border-primary text-primary"
                            : "bg-surface-container-high text-on-surface-muted"
                        }`}
                      >
                        {idx === 0 ? "LEADING" : "BID"}
                      </span>
                      <span className="text-body-md text-on-surface font-semibold">
                        {b.team?.name || "Team"}
                      </span>
                    </div>
                    <div className="flex items-center gap-gutter-lg">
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
                ))
              )}
            </div>
          </div>
        </section>

        {/* Right Side Panel (4 cols) */}
        <aside className="lg:col-span-4 flex flex-col gap-gutter-lg">
          {/* Team Purse Standings */}
          <div className="border border-outline bg-surface-container-low rounded-sm overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
              <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                TEAM PURSE STANDINGS
              </h2>
              <span className="text-label-sm text-on-surface-muted uppercase">
                {sortedTeams.length} CLUBS
              </span>
            </div>
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-lowest border-b border-outline">
                <tr>
                  <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                    TEAM
                  </th>
                  <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                    PURSE
                  </th>
                  <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                    SLOTS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {sortedTeams.map((t) => {
                  const leading = snap?.currentLeaderId === t.id;
                  return (
                    <tr key={t.id} className={leading ? "bg-surface-container" : ""}>
                      <td className="px-gutter-md py-3 text-body-sm text-on-surface font-semibold">
                        <Link href={`/team?teamId=${t.id}`} className="hover:text-primary">
                          {t.name}
                        </Link>
                      </td>
                      <td
                        className={`px-gutter-md py-3 text-body-sm text-right tabular-nums font-semibold ${
                          leading ? "text-primary" : "text-on-surface"
                        }`}
                      >
                        {formatMoney(t.purse)}
                      </td>
                      <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                        {t._count?.purchases ?? 0}/{snap?.squadLimit ?? 8}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Upcoming Player Queue */}
          <div className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
              <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                UPCOMING PLAYER QUEUE
              </h2>
              <Link href="/players" className="text-label-sm text-primary hover:underline uppercase">
                FULL POOL
              </Link>
            </div>
            <div className="divide-y divide-outline-variant">
              {upcoming.length === 0 ? (
                <div className="p-gutter-md text-body-sm text-on-surface-muted text-center">
                  No upcoming players in queue.
                </div>
              ) : (
                upcoming.map((p, idx) => {
                  const img = resolveMediaUrl(p.photoUrl);
                  return (
                    <Link
                      key={p.id}
                      href={`/players/${p.id}`}
                      className="p-gutter-md flex items-center justify-between gap-gutter-md hover:bg-surface-container transition-colors duration-state-change"
                    >
                      <div className="flex items-center gap-gutter-md min-w-0">
                        <div className="w-12 h-14 shrink-0 border border-outline rounded-sm bg-surface-container-lowest overflow-hidden flex items-center justify-center text-label-sm text-on-surface-muted">
                          {img ? (
                            <img src={img} alt={p.name} className="w-full h-full object-cover object-top" />
                          ) : (
                            p.position
                          )}
                        </div>
                        <div className="min-w-0">
                          <span
                            className={`text-label-sm uppercase block tabular-nums ${
                              idx === 0 ? "text-primary" : "text-on-surface-muted"
                            }`}
                          >
                            {idx === 0 ? "UP NEXT" : `QUEUE #${idx + 1}`}
                            {p.jerseyNo !== null ? ` • #${p.jerseyNo}` : ""}
                          </span>
                          <span className="text-title-md text-on-surface block truncate">
                            {p.name}
                          </span>
                          <span className="text-body-sm text-on-surface-muted">
                            {POSITION_LABEL[p.position]}
                          </span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-label-sm text-on-surface-muted uppercase block">
                          BASE
                        </span>
                        <span className="text-title-md text-on-surface font-semibold tabular-nums">
                          {formatMoney(p.basePrice)}
                        </span>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </main>

      {/* Sticky Mobile Bid Bar (always accessible above bottom nav) */}
      {current && (
        <div className="md:hidden fixed bottom-16 left-0 right-0 z-20 bg-surface-container-lowest border-t border-primary px-3 py-2 flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <span className="text-[10px] text-on-surface-muted uppercase block tabular-nums">
              BID •{" "}
              <span className={seconds > 0 && seconds <= 5 ? "text-error" : "text-on-surface"}>
                00:{String(seconds).padStart(2, "0")}
              </span>
            </span>
            <span className="font-headline text-headline-sm text-primary tabular-nums truncate block">
              {formatMoney(displayBid)}
            </span>
          </div>
          <button
            type="button"
            disabled={!canBid && Boolean(user)}
            onClick={() => (user ? placeBid(undefined) : setShowSignIn(true))}
            className="shrink-0 bg-primary text-on-primary px-4 py-2 rounded-sm font-headline text-headline-sm uppercase tracking-wider tabular-nums disabled:opacity-40"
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
