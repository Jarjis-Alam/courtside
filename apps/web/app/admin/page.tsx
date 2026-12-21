'use client';
import { useCallback, useEffect, useState } from "react";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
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
    msg: "Sign in to access the commissioner console.",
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
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        subtitle="IBL CONSOLE"
        rightSlot={
          <div className="flex items-center gap-gutter-sm">
            <span className="bg-surface-container border border-primary text-primary px-3 py-1.5 rounded-sm uppercase font-label text-label-md">
              AUCTION {snap?.status || "OFFLINE"}
            </span>
            {token && (
              <button
                type="button"
                onClick={logout}
                className="text-label-sm uppercase text-on-surface-muted hover:text-on-surface px-2 py-1.5"
              >
                SIGN OUT
              </button>
            )}
          </div>
        }
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-lg pb-24 md:pb-gutter-xl">
        {/* Notice Banner */}
        <div
          className={`border px-gutter-md py-2.5 rounded-sm text-body-sm flex items-center justify-between gap-gutter-md ${
            notice.isError
              ? "border-error bg-surface-container-low text-error"
              : "border-outline bg-surface-container-low text-on-surface-muted"
          }`}
        >
          <span>{notice.msg}</span>
          {token && (
            <button
              type="button"
              onClick={() => refresh()}
              className="text-label-sm uppercase text-primary hover:underline shrink-0"
            >
              REFRESH
            </button>
          )}
        </div>

        {!token ? (
          <form
            onSubmit={login}
            className="max-w-md bg-surface-container-low border border-outline rounded-sm p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div>
              <span className="text-label-md text-primary uppercase block mb-gutter-xs">
                INTRA BASKETBALL LEAGUE • RESTRICTED
              </span>
              <h1 className="font-headline text-headline-lg text-on-surface uppercase">
                ADMIN SIGN IN
              </h1>
            </div>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">EMAIL</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="bg-surface-container-lowest border border-outline text-on-surface placeholder-on-surface-muted px-3 py-2.5 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">PASSWORD</span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="bg-surface-container-lowest border border-outline text-on-surface placeholder-on-surface-muted px-3 py-2.5 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>
            <button
              type="submit"
              disabled={busy}
              className="w-full bg-primary text-on-primary hover:bg-burnt-orange hover:text-on-primary-container py-3 rounded-sm uppercase font-label text-label-lg disabled:opacity-50"
            >
              {busy ? "VERIFYING…" : "SIGN IN"}
            </button>
          </form>
        ) : (
          <>
            {/* Active Lot Monitor & Floor Controls */}
            <section className="bg-surface-container-low border border-outline rounded-sm p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
              <div className="min-w-0">
                <span className="text-label-md text-primary uppercase block mb-gutter-xs">
                  ACTIVE LOT MONITOR
                </span>
                <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface uppercase truncate">
                  {snap?.currentPlayer
                    ? `${snap.currentPlayer.name}${
                        snap.currentPlayer.jerseyNo !== null
                          ? ` (#${snap.currentPlayer.jerseyNo}`
                          : " ("
                      } ${snap.currentPlayer.position}) • BID ${formatMoney(
                        snap.currentBid ?? snap.currentPlayer.basePrice
                      )}`
                    : "NO ACTIVE LOT ON FLOOR"}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
                <button
                  type="button"
                  disabled={busy || snap?.status === "LIVE"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/start`, "Auction is now LIVE.")
                  }
                  className="inline-flex items-center gap-gutter-xs bg-primary text-on-primary px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-lg hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md">play_arrow</span>
                  START
                </button>
                <button
                  type="button"
                  disabled={busy || snap?.status !== "LIVE"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/pause`, "Auction paused.")
                  }
                  className="inline-flex items-center gap-gutter-xs bg-surface-container-high text-on-surface border border-outline px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-lg hover:bg-surface-container-highest disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md">pause</span>
                  PAUSE
                </button>
                <button
                  type="button"
                  disabled={busy || snap?.status !== "PAUSED"}
                  onClick={() =>
                    controlRequest(`/auctions/${AUCTION_ID}/resume`, "Auction resumed.")
                  }
                  className="inline-flex items-center gap-gutter-xs bg-surface-container-high text-on-surface border border-outline px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-lg hover:bg-surface-container-highest disabled:opacity-40"
                >
                  <span className="material-symbols-outlined text-title-md">resume</span>
                  RESUME
                </button>
                <span className="w-px h-8 bg-outline mx-1 hidden sm:inline-block" aria-hidden="true" />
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
                  className="bg-surface-container-high text-on-surface border border-primary px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-lg hover:bg-primary hover:text-on-primary disabled:opacity-40"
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
                  className="bg-success text-on-success px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-lg disabled:opacity-40"
                >
                  CLOSE / SETTLE
                </button>
                <span className="w-px h-8 bg-outline mx-1 hidden sm:inline-block" aria-hidden="true" />
                <button
                  type="button"
                  disabled={busy || Boolean(snap?.currentPlayer) || snap?.status === "COMPLETED"}
                  onClick={handleCompleteAuction}
                  className="bg-surface-container-high text-on-surface border border-outline px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-md hover:border-primary disabled:opacity-40"
                >
                  COMPLETE
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetAuction}
                  className="bg-surface-container-lowest text-error border border-error px-gutter-md py-2.5 rounded-sm uppercase font-label text-label-md hover:bg-error hover:text-on-error disabled:opacity-40"
                >
                  RESET
                </button>
              </div>
            </section>

            {/* Horizontal Section Tabs */}
            <nav
              aria-label="Admin sections"
              className="flex flex-wrap items-center border-b border-outline gap-gutter-lg"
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
                  className={`pb-3 border-b-2 uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ${
                    tab === id
                      ? "border-primary text-on-surface"
                      : "border-transparent text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  {label}
                </button>
              ))}
            </nav>

            {tab === "control" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                {/* Summary Column (4 cols) */}
                <div className="lg:col-span-4 flex flex-col gap-gutter-md">
                  <div className="bg-surface-container-low border border-outline rounded-sm p-gutter-lg grid grid-cols-2 gap-gutter-md">
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        TOTAL POOL
                      </span>
                      <span className="font-headline text-display-md text-on-surface tabular-nums">
                        {players.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        SOLD
                      </span>
                      <span className="font-headline text-display-md text-success tabular-nums">
                        {soldPlayers.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        PENDING
                      </span>
                      <span className="font-headline text-display-md text-primary tabular-nums">
                        {pendingPlayers.length}
                      </span>
                    </div>
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        CLUBS
                      </span>
                      <span className="font-headline text-display-md text-on-surface tabular-nums">
                        {teams.length}
                      </span>
                    </div>
                  </div>

                  {/* Teams Overview */}
                  <div className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
                    <div className="px-gutter-md py-3 border-b border-outline bg-surface-container-lowest flex items-center justify-between">
                      <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                        TEAM PURSE STATUS
                      </h2>
                      <button
                        type="button"
                        onClick={() => setTab("teams")}
                        className="text-label-sm text-primary uppercase hover:underline"
                      >
                        MANAGE
                      </button>
                    </div>
                    <table className="w-full text-left border-collapse">
                      <tbody className="divide-y divide-outline-variant">
                        {teams.map((t) => (
                          <tr key={t.id}>
                            <td className="px-gutter-md py-3 text-body-sm font-semibold text-on-surface">
                              {t.name}
                            </td>
                            <td className="px-gutter-md py-3 text-body-sm text-primary text-right tabular-nums">
                              {formatMoney(t.purse)}
                            </td>
                            <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                              {t._count.purchases}/{snap?.squadLimit ?? 8}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Queue Management Table (8 cols) */}
                <div className="lg:col-span-8 bg-surface-container-low border border-outline rounded-sm overflow-hidden">
                  <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
                    <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                      PLAYER QUEUE &amp; STATUS
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab("players")}
                      className="text-label-sm text-primary uppercase hover:underline"
                    >
                      ADD / EDIT PLAYERS →
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[540px]">
                      <thead className="bg-surface-container-lowest border-b border-outline">
                        <tr>
                          <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                            PLAYER
                          </th>
                          <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                            POS
                          </th>
                          <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                            BASE
                          </th>
                          <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                            STATUS
                          </th>
                          <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                            ACTION
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-outline-variant">
                        {players.slice(0, 12).map((p) => {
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
                              <td className="px-gutter-md py-3 text-body-sm text-on-surface font-semibold">
                                {p.name}
                                {p.jerseyNo !== null ? ` (#${p.jerseyNo})` : ""}
                              </td>
                              <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted">
                                {p.position}
                              </td>
                              <td className="px-gutter-md py-3 text-body-sm text-on-surface text-right tabular-nums">
                                {formatMoney(p.basePrice)}
                              </td>
                              <td className="px-gutter-md py-3">
                                <span
                                  className={`px-2 py-0.5 rounded-sm uppercase text-label-sm ${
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
                              <td className="px-gutter-md py-3 text-right">
                                {p.status === "LIVE" ? (
                                  <span className="text-label-sm text-primary uppercase">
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
                                    className="text-primary hover:underline uppercase font-label text-label-sm"
                                  >
                                    SEND NEXT
                                  </button>
                                ) : p.status === "SOLD" && purchase ? (
                                  <div className="inline-flex items-center gap-gutter-sm">
                                    <span className="text-body-sm text-on-surface-muted">
                                      {purchase.team.shortName}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleReverseSale(p.id, p.name)}
                                      className="text-error hover:underline uppercase font-label text-label-sm"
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
                                    className="text-primary hover:underline uppercase font-label text-label-sm"
                                  >
                                    RE-QUEUE
                                  </button>
                                ) : (
                                  <span className="text-label-sm text-on-surface-muted">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {tab === "players" && (
              <PlayersTab
                token={token}
                players={players}
                auctionStatus={snap?.status || "DRAFT"}
                hasLivePlayer={Boolean(snap?.currentPlayer)}
                onRefresh={refresh}
                onNotice={showNotice}
              />
            )}

            {tab === "teams" && (
              <TeamsTab
                token={token}
                teams={teams}
                startingPurse={snap?.startingPurse || 10000}
                squadLimit={snap?.squadLimit || 8}
                onRefresh={refresh}
                onNotice={showNotice}
              />
            )}

            {tab === "captains" && (
              <CaptainsTab
                token={token}
                captains={captains}
                teams={teams}
                onRefresh={refresh}
                onNotice={showNotice}
              />
            )}

            {tab === "settings" && (
              <SettingsTab token={token} snap={snap} onRefresh={refresh} onNotice={showNotice} />
            )}
          </>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
