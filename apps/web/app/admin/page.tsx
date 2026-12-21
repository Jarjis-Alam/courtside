'use client';
import { useCallback, useEffect, useState } from "react";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { D3LiveDot, D3Odometer, D3Reveal } from "@/components/D3Motion";
import {
  API,
  AUCTION_ID,
  AuctionSnapshot,
  CaptainRecord,
  PlayerRecord,
  TeamRecord,
  apiFetch,
  formatMoney,
} from "./types";
import PlayersTab from "./components/PlayersTab";
import TeamsTab from "./components/TeamsTab";
import CaptainsTab from "./components/CaptainsTab";
import SettingsTab from "./components/SettingsTab";

type Tab = "control" | "players" | "teams" | "captains" | "settings";
const TOKEN_KEY = "courtside_admin_token";

export default function Admin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState("");
  const [tab, setTab] = useState<Tab>("control");

  const [snap, setSnap] = useState<AuctionSnapshot | null>(null);
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [teams, setTeams] = useState<TeamRecord[]>([]);
  const [captains, setCaptains] = useState<CaptainRecord[]>([]);

  const [notice, setNotice] = useState<{ msg: string; isError: boolean }>({
    msg: "Sign in to access the IBL commissioner console.",
    isError: false,
  });
  const [busy, setBusy] = useState(false);

  const showNotice = useCallback((msg: string, isError = false) => {
    setNotice({ msg, isError });
  }, []);

  const loadAll = useCallback(
    async (authToken: string) => {
      try {
        const snapRes = await fetch(`${API}/auctions/${AUCTION_ID}`, { cache: "no-store" });
        if (snapRes.ok) {
          setSnap(await snapRes.json());
        }
        if (!authToken) return;
        const [p, t, c] = await Promise.all([
          apiFetch<PlayerRecord[]>(`/auctions/${AUCTION_ID}/players`, authToken),
          apiFetch<TeamRecord[]>(`/auctions/${AUCTION_ID}/teams`, authToken),
          apiFetch<CaptainRecord[]>(`/auctions/${AUCTION_ID}/captains`, authToken),
        ]);
        setPlayers(p);
        setTeams(t);
        setCaptains(c);
      } catch (e: any) {
        if (/invalid|expired|authentication/i.test(e.message)) {
          localStorage.removeItem(TOKEN_KEY);
          setToken("");
          showNotice("Session expired. Please sign in again.", true);
        } else {
          showNotice(e.message, true);
        }
      }
    },
    [showNotice]
  );

  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY) || "";
    if (saved) {
      setToken(saved);
      loadAll(saved);
    } else {
      loadAll("");
    }
  }, [loadAll]);

  const refresh = useCallback(() => loadAll(token), [loadAll, token]);

  const login = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const r = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const d = await r.json();
      if (!r.ok) throw Error(d.error || "Login failed");
      if (d.user.role !== "ADMIN") throw Error("This account is not an admin.");
      localStorage.setItem(TOKEN_KEY, d.token);
      setToken(d.token);
      setPassword("");
      showNotice("Commissioner authenticated.");
      await loadAll(d.token);
    } catch (err: any) {
      showNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken("");
    setPlayers([]);
    setTeams([]);
    setCaptains([]);
    showNotice("Signed out.");
  };

  const controlRequest = async (path: string, successMsg: string, body?: any) => {
    setBusy(true);
    try {
      await apiFetch(path, token, {
        method: "POST",
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      showNotice(successMsg);
      await refresh();
    } catch (err: any) {
      showNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteAuction = async () => {
    if (!confirm("Mark this auction as COMPLETED? Bidding will remain closed until reset.")) return;
    await controlRequest(`/auctions/${AUCTION_ID}/complete`, "Auction marked as COMPLETED.");
  };

  const handleResetAuction = async () => {
    const typed = prompt(
      'DESTRUCTIVE ACTION: This deletes all bids & purchases, resets every team purse to starting cap, and returns all players to PENDING.\n\nType "RESET" to confirm:'
    );
    if (typed !== "RESET") {
      if (typed !== null) showNotice("Reset cancelled — confirmation text did not match.", true);
      return;
    }
    await controlRequest(`/auctions/${AUCTION_ID}/reset`, "Auction reset to DRAFT.", {
      confirm: "RESET",
    });
  };

  const handleReverseSale = async (playerId: string, playerName: string) => {
    const reason = prompt(`Reverse sale for "${playerName}"? Enter a brief reason:`, "Accidental close");
    if (reason === null) return;
    await controlRequest(
      `/auctions/${AUCTION_ID}/players/${playerId}/reverse-sale`,
      `Sale reversed for ${playerName}. Team purse refunded.`,
      { reason }
    );
  };

  const pendingPlayers = players.filter((p) => p.status === "PENDING");
  const soldPlayers = players.filter((p) => p.status === "SOLD");
  const nextPending = pendingPlayers[0] ?? null;

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        subtitle="IBL CONSOLE"
        rightSlot={
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 border border-primary/70 bg-[#121215] px-3 py-1.5 rounded-sm">
              <D3LiveDot active={snap?.status === "LIVE"} />
              <span className="text-label-sm font-label text-primary uppercase tabular-nums">
                {snap?.status || "OFFLINE"}
              </span>
            </div>
            {token && (
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 border border-outline bg-[#121215] hover:border-primary px-3 py-1.5 rounded-sm text-label-sm uppercase text-on-surface transition-colors"
              >
                <span className="material-symbols-outlined text-[16px] text-primary">logout</span>
                <span className="hidden sm:inline">SIGN OUT</span>
              </button>
            )}
          </div>
        }
      />

      {/* Hero Banner Strip */}
      <section className="relative overflow-hidden border-b border-outline bg-[#0A0A0C]">
        <img
          src="/images/hero-court.png"
          alt="Intra Basketball League arena"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_25%] opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,12,0.96)_0%,rgba(10,10,12,0.88)_45%,rgba(10,10,12,0.35)_100%)]"
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-7 md:py-9 flex items-center gap-4">
          <span
            className="w-1.5 h-14 md:h-16 bg-primary -skew-x-[12deg] shrink-0"
            aria-hidden="true"
          />
          <div>
            <span className="text-label-sm md:text-label-md italic font-semibold tracking-[0.22em] text-on-surface uppercase block">
              COMMISSIONER CONSOLE
            </span>
            <h1 className="font-headline italic text-[38px] sm:text-[48px] md:text-[56px] leading-[0.94] uppercase mt-1">
              <span className="text-on-surface">ADMIN </span>
              <span className="text-primary">CONTROL ROOM</span>
            </h1>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-6 flex flex-col gap-5 pb-24 md:pb-10">
        {/* Notice Banner */}
        <div
          className={`border px-4 py-2.5 rounded-sm text-body-sm flex items-center justify-between gap-4 ${
            notice.isError
              ? "border-error bg-[#121215] text-error"
              : "border-outline bg-[#121215] text-on-surface-muted"
          }`}
        >
          <span>{notice.msg}</span>
          {token && (
            <button
              type="button"
              onClick={() => refresh()}
              className="text-label-sm uppercase font-bold text-primary hover:underline shrink-0"
            >
              REFRESH
            </button>
          )}
        </div>

        {!token ? (
          <form
            onSubmit={login}
            className="max-w-md bg-[#121215] border border-primary/60 rounded-sm p-6 flex flex-col gap-4"
          >
            <div className="border-b border-outline-variant pb-3">
              <span className="text-label-sm italic font-semibold text-primary uppercase tracking-[0.2em] block mb-1">
                INTRA BASKETBALL LEAGUE • RESTRICTED
              </span>
              <h2 className="font-headline italic text-headline-lg text-on-surface uppercase">
                ADMIN SIGN IN
              </h2>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-label-sm text-on-surface-muted uppercase">EMAIL</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="bg-[#0A0A0C] border border-outline text-on-surface placeholder-on-surface-muted px-3 py-2.5 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-label-sm text-on-surface-muted uppercase">PASSWORD</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="bg-[#0A0A0C] border border-outline text-on-surface placeholder-on-surface-muted px-3 py-2.5 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="d3-press w-full bg-primary text-on-primary hover:bg-burnt-orange hover:text-on-primary-container py-3 rounded-sm uppercase font-label text-label-md font-bold disabled:opacity-50"
            >
              {busy ? "VERIFYING…" : "SIGN IN"}
            </button>
          </form>
        ) : (
          <>
            {/* Active Lot Monitor & Floor Controls */}
            <section className="bg-[#121215] border border-primary/60 rounded-sm p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="min-w-0">
                <span className="text-label-sm italic font-semibold text-primary uppercase tracking-[0.18em] block mb-1">
                  ACTIVE LOT MONITOR
                </span>
                <h2 className="font-headline italic text-headline-lg-mobile md:text-headline-lg text-on-surface uppercase truncate">
                  {snap?.currentPlayer
                    ? `${snap.currentPlayer.name}${
                        snap.currentPlayer.jerseyNo !== null
                          ? ` (#${snap.currentPlayer.jerseyNo}`
                          : " ("
                      } ${snap.currentPlayer.position}) • BID ${formatMoney(
                        snap.currentBid ?? snap.currentPlayer.basePrice
                      )}`
                    : "NO ACTIVE LOT ON FLOOR"}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={busy || snap?.status === "LIVE"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/start`, "Auction is now LIVE.")
                  }
                  className="inline-flex items-center gap-1 bg-primary text-on-primary px-4 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">play_arrow</span>
                  START
                </button>
                <button
                  type="button"
                  disabled={busy || snap?.status !== "LIVE"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/pause`, "Auction paused.")
                  }
                  className="inline-flex items-center gap-1 bg-[#0A0A0C] text-on-surface border border-outline px-4 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:border-primary disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">pause</span>
                  PAUSE
                </button>
                <button
                  type="button"
                  disabled={busy || snap?.status !== "PAUSED"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/resume`, "Auction resumed.")
                  }
                  className="inline-flex items-center gap-1 bg-[#0A0A0C] text-on-surface border border-outline px-4 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:border-primary disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-[18px]">resume</span>
                  RESUME
                </button>
                <span className="w-px h-7 bg-outline mx-1 hidden sm:inline-block" aria-hidden="true" />
                <button
                  type="button"
                  disabled={busy || !nextPending || Boolean(snap?.currentPlayer)}
                  onClick={() =>
                    nextPending &&
                    controlRequest(
                      `/auctions/${AUCTION_ID}/players/${nextPending.id}/open`,
                      `${nextPending.name} opened on the block.`
                    )
                  }
                  className="bg-[#0A0A0C] text-primary border border-primary px-4 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:bg-primary hover:text-on-primary disabled:opacity-40"
                >
                  OPEN NEXT
                </button>
                <button
                  type="button"
                  disabled={busy || !snap?.currentPlayer}
                  onClick={() =>
                    snap?.currentPlayer &&
                    controlRequest(
                      `/auctions/${AUCTION_ID}/players/${snap.currentPlayer.id}/close`,
                      `Closed ${snap.currentPlayer.name}.`
                    )
                  }
                  className="bg-success text-on-success px-4 py-2 rounded-sm uppercase font-label text-label-sm font-bold disabled:opacity-40"
                >
                  CLOSE / SETTLE
                </button>
                <span className="w-px h-7 bg-outline mx-1 hidden sm:inline-block" aria-hidden="true" />
                <button
                  type="button"
                  disabled={busy || Boolean(snap?.currentPlayer) || snap?.status === "COMPLETED"}
                  onClick={handleCompleteAuction}
                  className="bg-[#0A0A0C] text-on-surface border border-outline px-3.5 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:border-primary disabled:opacity-40"
                >
                  COMPLETE
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetAuction}
                  className="bg-[#0A0A0C] text-error border border-error px-3.5 py-2 rounded-sm uppercase font-label text-label-sm font-bold hover:bg-error hover:text-on-error disabled:opacity-40"
                >
                  RESET
                </button>
              </div>
            </section>

            {/* Horizontal Tabs */}
            <nav
              aria-label="Admin sections"
              className="flex flex-wrap items-center border-b border-outline gap-6"
            >
              {(
                [
                  ["control", "FLOOR CONTROL"],
                  ["players", `PLAYERS (${players.length})`],
                  ["teams", `TEAMS (${teams.length})`],
                  ["captains", `CAPTAINS (${captains.length})`],
                  ["settings", "CONFIGURATION"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`pb-3 border-b-2 uppercase tracking-wider font-label text-label-md font-bold transition-colors duration-state-change ${
                    tab === id
                      ? "border-primary text-primary"
                      : "border-transparent text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {tab === "control" && (
              <div key="control" className="d3-page-enter grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Summary KPI Column (4 cols) */}
                <div className="lg:col-span-4 flex flex-col gap-4">
                  <div className="grid grid-cols-2 gap-3">
                    <D3Reveal delay={0}>
                      <div className="d3-card-lift bg-[#121215] border border-primary/70 px-4 py-3.5 rounded-sm h-full">
                        <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                          TOTAL POOL
                        </span>
                        <span className="font-headline text-[36px] leading-none text-on-surface tabular-nums mt-1 block">
                          <D3Odometer value={players.length} />
                        </span>
                      </div>
                    </D3Reveal>
                    <D3Reveal delay={45}>
                      <div className="d3-card-lift bg-[#121215] border border-primary/70 px-4 py-3.5 rounded-sm h-full">
                        <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                          SOLD
                        </span>
                        <span className="font-headline text-[36px] leading-none text-success tabular-nums mt-1 block">
                          <D3Odometer value={soldPlayers.length} />
                        </span>
                      </div>
                    </D3Reveal>
                    <D3Reveal delay={90}>
                      <div className="d3-card-lift bg-[#121215] border border-primary/70 px-4 py-3.5 rounded-sm h-full">
                        <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                          PENDING
                        </span>
                        <span className="font-headline text-[36px] leading-none text-primary tabular-nums mt-1 block">
                          <D3Odometer value={pendingPlayers.length} />
                        </span>
                      </div>
                    </D3Reveal>
                    <D3Reveal delay={135}>
                      <div className="d3-card-lift bg-[#121215] border border-primary/70 px-4 py-3.5 rounded-sm h-full">
                        <span className="text-[10px] text-on-surface-muted uppercase tracking-wider block">
                          CLUBS
                        </span>
                        <span className="font-headline text-[36px] leading-none text-on-surface tabular-nums mt-1 block">
                          <D3Odometer value={teams.length} />
                        </span>
                      </div>
                    </D3Reveal>
                  </div>

                  <div className="bg-[#121215] border border-primary/50 rounded-sm overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                      <h3 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                        TEAM PURSE STATUS
                      </h3>
                      <button
                        type="button"
                        onClick={() => setTab("teams")}
                        className="text-[10px] font-bold text-primary uppercase hover:underline"
                      >
                        MANAGE
                      </button>
                    </div>
                    {teams.length === 0 ? (
                      <div className="p-6 text-center text-label-sm uppercase text-on-surface-muted">
                        No teams registered yet.
                      </div>
                    ) : (
                      <table className="w-full text-left border-collapse">
                        <tbody className="divide-y divide-outline-variant">
                          {teams.map((t) => (
                            <tr key={t.id}>
                              <td className="px-4 py-2.5 text-body-sm font-semibold text-on-surface">
                                {t.name}
                              </td>
                              <td className="px-3 py-2.5 text-body-sm text-primary text-right tabular-nums">
                                {formatMoney(t.purse)}
                              </td>
                              <td className="px-4 py-2.5 text-body-sm text-on-surface-muted text-right tabular-nums">
                                {t._count.purchases}/{snap?.squadLimit ?? 8}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {/* Queue Management Table (8 cols) */}
                <div className="lg:col-span-8 bg-[#121215] border border-primary/50 rounded-sm overflow-hidden">
                  <div className="px-4 py-2.5 border-b border-outline flex items-center justify-between bg-[#0F0F12]">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-primary text-[18px]">
                        groups
                      </span>
                      <h3 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                        PLAYER QUEUE &amp; STATUS
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTab("players")}
                      className="text-[10px] font-bold text-primary uppercase hover:underline"
                    >
                      ADD / EDIT PLAYERS →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[540px]">
                      <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                        <tr>
                          <th className="px-4 py-2.5">PLAYER</th>
                          <th className="px-4 py-2.5">POS</th>
                          <th className="px-4 py-2.5 text-right">BASE</th>
                          <th className="px-4 py-2.5">STATUS</th>
                          <th className="px-4 py-2.5 text-right">ACTION</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant">
                        {players.length === 0 ? (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-4 py-10 text-center text-label-sm uppercase text-on-surface-muted"
                            >
                              No players registered yet. Go to Players tab to add or import CSV.
                            </td>
                          </tr>
                        ) : (
                          players.slice(0, 12).map((p) => {
                            const purchase = p.purchases?.[0];
                            const canSend =
                              p.status === "PENDING" &&
                              !snap?.currentPlayer &&
                              ["LIVE", "PAUSED"].includes(snap?.status || "");
                            return (
                              <tr
                                key={p.id}
                                className={p.status === "LIVE" ? "bg-surface-container" : ""}
                              >
                                <td className="px-4 py-2.5 text-body-sm text-on-surface font-semibold">
                                  {p.name}
                                  {p.jerseyNo !== null ? ` (#${p.jerseyNo})` : ""}
                                </td>
                                <td className="px-4 py-2.5 text-body-sm text-on-surface-muted">
                                  {p.position}
                                </td>
                                <td className="px-4 py-2.5 text-body-sm text-on-surface text-right tabular-nums">
                                  {formatMoney(p.basePrice)}
                                </td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-sm uppercase text-[10px] font-bold ${
                                      p.status === "LIVE"
                                        ? "bg-primary text-on-primary"
                                        : p.status === "SOLD"
                                        ? "bg-success text-on-success"
                                        : p.status === "UNSOLD"
                                        ? "bg-surface-container-highest text-on-surface-muted"
                                        : "bg-surface-container-high text-on-surface"
                                    }`}
                                  >
                                    {p.status === "SOLD" && purchase
                                      ? `SOLD • ${formatMoney(purchase.amount)}`
                                      : p.status}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right">
                                  {p.status === "LIVE" ? (
                                    <span className="text-[10px] font-bold text-primary uppercase">
                                      ON FLOOR
                                    </span>
                                  ) : canSend ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        controlRequest(
                                          `/auctions/${AUCTION_ID}/players/${p.id}/open`,
                                          `${p.name} opened on the block.`
                                        )
                                      }
                                      className="text-primary hover:underline uppercase font-label text-[10px] font-bold"
                                    >
                                      SEND NEXT
                                    </button>
                                  ) : p.status === "SOLD" && purchase ? (
                                    <div className="inline-flex items-center gap-2.5">
                                      <span className="text-body-sm text-on-surface-muted">
                                        {purchase.team.shortName}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleReverseSale(p.id, p.name)}
                                        className="text-error hover:underline uppercase font-label text-[10px] font-bold"
                                      >
                                        REVERSE
                                      </button>
                                    </div>
                                  ) : p.status === "UNSOLD" ? (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        controlRequest(
                                          `/auctions/${AUCTION_ID}/players/${p.id}/requeue`,
                                          `${p.name} re-queued as PENDING.`
                                        )
                                      }
                                      className="text-primary hover:underline uppercase font-label text-[10px] font-bold"
                                    >
                                      RE-QUEUE
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-on-surface-muted">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {tab === "players" && (
              <div key="players" className="d3-page-enter">
                <PlayersTab
                  token={token}
                  players={players}
                  auctionStatus={snap?.status || "DRAFT"}
                  hasLivePlayer={Boolean(snap?.currentPlayer)}
                  onRefresh={refresh}
                  onNotice={showNotice}
                />
              </div>
            )}

            {tab === "teams" && (
              <div key="teams" className="d3-page-enter">
                <TeamsTab
                  token={token}
                  teams={teams}
                  startingPurse={snap?.startingPurse || 10000}
                  squadLimit={snap?.squadLimit || 8}
                  onRefresh={refresh}
                  onNotice={showNotice}
                />
              </div>
            )}

            {tab === "captains" && (
              <div key="captains" className="d3-page-enter">
                <CaptainsTab
                  token={token}
                  captains={captains}
                  teams={teams}
                  onRefresh={refresh}
                  onNotice={showNotice}
                />
              </div>
            )}

            {tab === "settings" && (
              <div key="settings" className="d3-page-enter">
                <SettingsTab token={token} snap={snap} onRefresh={refresh} onNotice={showNotice} />
              </div>
            )}
          </>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
