'use client';
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { D3LiveDot, D3Odometer, D3Reveal } from "@/components/D3Motion";
import {
  AUCTION_ID,
  AuctionSnapshot,
  POSITIONS,
  POSITION_LABEL,
  SOCKET_URL,
  TeamDetailResponse,
  apiFetch,
  formatMoney,
  formatRelativeTime,
} from "@/lib/courtside";

function TeamDashboardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTeamId = searchParams.get("teamId");

  const [teams, setTeams] = useState<AuctionSnapshot["teams"]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>("");
  const [detail, setDetail] = useState<TeamDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AuctionSnapshot>(`/auctions/${AUCTION_ID}`)
      .then((snap) => {
        setTeams(snap.teams);
        let fallbackId = requestedTeamId || "";
        if (!fallbackId) {
          try {
            const raw = localStorage.getItem("courtside_captain_user");
            if (raw) {
              const u = JSON.parse(raw);
              if (u?.teamId && snap.teams.some((t) => t.id === u.teamId)) {
                fallbackId = u.teamId;
              }
            }
          } catch {
            // ignore
          }
        }
        if (!fallbackId || !snap.teams.some((t) => t.id === fallbackId)) {
          fallbackId = snap.teams[0]?.id || "";
        }
        setSelectedTeamId(fallbackId);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [requestedTeamId]);

  const loadTeamDetail = useCallback((teamId: string) => {
    if (!teamId) return;
    setError(null);
    apiFetch<TeamDetailResponse>(`/auctions/${AUCTION_ID}/teams/${teamId}/public`)
      .then(setDetail)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    loadTeamDetail(selectedTeamId);
  }, [selectedTeamId, loadTeamDetail]);

  useEffect(() => {
    if (!selectedTeamId) return;
    const socket: Socket = io(SOCKET_URL);
    socket.on("connect", () => {
      socket.emit("auction:join", AUCTION_ID);
    });
    const refresh = () => loadTeamDetail(selectedTeamId);
    socket.on("auction:bid", refresh);
    socket.on("auction:closed", refresh);
    socket.on("auction:status", refresh);
    socket.on("auction:snapshot", refresh);
    socket.on("auction:player", refresh);
    return () => {
      socket.disconnect();
    };
  }, [selectedTeamId, loadTeamDetail]);

  const handleSelectTeam = (id: string) => {
    setSelectedTeamId(id);
    router.replace(`/team?teamId=${id}`);
  };

  const team = detail?.team;
  const auction = detail?.auction;
  const filledCount = team?.purchases.length ?? 0;
  const squadLimit = auction?.squadLimit ?? 8;
  const openSlots = Math.max(0, squadLimit - filledCount);
  const captainNames = team?.users.map((u) => u.name).join(", ") || "Unassigned";

  return (
    <>
      {/* Hero Banner Strip */}
      <section className="relative overflow-hidden border-b border-outline bg-[#0A0A0C]">
        <img
          src="/images/hero-court.png"
          alt="Intra Basketball League arena"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_25%] opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,12,0.96)_0%,rgba(10,10,12,0.88)_45%,rgba(10,10,12,0.35)_100%)]"
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-8 md:py-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span
              className="w-1.5 h-16 md:h-20 bg-primary -skew-x-[12deg] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <span className="text-label-sm md:text-label-md italic font-semibold tracking-[0.22em] text-on-surface uppercase block">
                FRANCHISE DASHBOARD
              </span>
              <h1 className="font-headline italic text-[40px] sm:text-[52px] md:text-[64px] leading-[0.92] uppercase mt-1 truncate">
                {team ? (
                  <>
                    <span className="text-on-surface">{team.name} </span>
                    <span className="text-primary">({team.shortName})</span>
                  </>
                ) : (
                  <>
                    <span className="text-on-surface">TEAM </span>
                    <span className="text-primary">ROSTERS</span>
                  </>
                )}
              </h1>
              <p className="text-body-sm md:text-body-md text-on-surface-muted mt-1.5">
                {team
                  ? `Captain: ${captainNames} • ${filledCount} of ${squadLimit} Roster Slots Filled`
                  : "Track franchise purses, squad depth, and live bidding activity."}
              </p>
            </div>
          </div>

          <Link
            href="/results"
            className="text-label-sm md:text-label-md uppercase font-label tracking-wider text-on-surface hover:text-primary border border-outline bg-[#121215] px-4 py-2 rounded-sm shrink-0"
          >
            FULL RESULTS <span className="text-primary">→</span>
          </Link>
        </div>
      </section>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-6 md:py-8 flex flex-col gap-6 pb-24 md:pb-10">
        {/* Team Switcher */}
        {teams.length > 0 && (
          <div className="flex flex-wrap gap-2 border-b border-outline pb-4">
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTeam(t.id)}
                className={`px-4 py-2 rounded-sm text-label-sm uppercase font-label font-bold border transition-colors duration-state-change ${
                  selectedTeamId === t.id
                    ? "bg-primary border-primary text-on-primary"
                    : "bg-[#121215] border-outline text-on-surface-muted hover:text-on-surface hover:border-primary/60"
                }`}
              >
                {t.shortName} • {t.name}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="border border-error bg-[#121215] p-gutter-md rounded-sm text-body-sm text-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-64 bg-[#121215] border border-outline rounded-sm d3-shimmer" />
        ) : !detail || !team || !auction ? (
          <section className="relative overflow-hidden border border-outline bg-[#0F0F12] rounded-sm min-h-[300px] flex flex-col items-center justify-center p-8 text-center">
            <img
              src="/images/hero-court.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom opacity-20"
            />
            <div className="relative z-10 flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[48px] text-on-surface-muted">
                shield
              </span>
              <h2 className="font-headline italic text-headline-lg text-on-surface uppercase tracking-wider">
                NO TEAMS REGISTERED
              </h2>
              <p className="text-body-sm text-on-surface-muted max-w-md">
                Create participating teams and assign captains inside the Admin Console.
              </p>
              <Link
                href="/admin"
                className="mt-2 inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-2.5 rounded-sm font-label text-label-md font-bold uppercase tracking-wider hover:bg-burnt-orange hover:text-on-primary-container"
              >
                OPEN ADMIN CONSOLE
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* 4 Orange-Bordered KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <D3Reveal delay={0}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    database
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-primary tabular-nums block truncate">
                      <D3Odometer value={team.purse} format={formatMoney} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      REMAINING PURSE
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={55}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    payments
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface tabular-nums block truncate">
                      <D3Odometer value={detail.totalSpent} format={formatMoney} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      TOTAL SPENT
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={110}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    gavel
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface tabular-nums block truncate">
                      <D3Odometer value={detail.maxLegalBid ?? team.purse} format={formatMoney} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      MAX LEGAL BID
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={165}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    groups
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface tabular-nums block">
                      {filledCount} / {squadLimit}
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      ROSTER SLOTS
                    </span>
                  </div>
                </div>
              </D3Reveal>
            </section>

            {/* Position-Wise Squad Composition */}
            <section>
              <div className="flex items-center justify-between mb-3 border-b border-outline pb-2">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[20px]">bolt</span>
                  <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">
                    POSITION-WISE SQUAD COMPOSITION
                  </h2>
                </div>
                <span className="text-label-sm text-on-surface-muted uppercase tabular-nums">
                  {filledCount} ACQUIRED • {openSlots} OPEN
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {POSITIONS.map((pos) => {
                  const count = detail.byPosition[pos] ?? 0;
                  return (
                    <div
                      key={pos}
                      className={`bg-[#121215] border p-4 rounded-sm flex items-center justify-between ${
                        count > 0 ? "border-primary/70" : "border-outline"
                      }`}
                    >
                      <div>
                        <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                          {POSITION_LABEL[pos]}
                        </span>
                        <span className="font-headline text-headline-lg text-on-surface tabular-nums leading-none mt-1 block">
                          {count}
                        </span>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-sm uppercase text-[10px] font-bold ${
                          count > 0
                            ? "bg-success text-on-success"
                            : "bg-surface-container-high text-on-surface-muted"
                        }`}
                      >
                        {count > 0 ? "ACTIVE" : "OPEN"}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Acquired Roster & Purchase History */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <section className="lg:col-span-8 border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
                <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[18px]">
                      checkroom
                    </span>
                    <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                      ACQUIRED PLAYER ROSTER
                    </h2>
                  </div>
                  <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
                    {filledCount} SIGNED
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[540px]">
                    <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                      <tr>
                        <th className="px-4 py-2.5">JERSEY</th>
                        <th className="px-4 py-2.5">PLAYER</th>
                        <th className="px-4 py-2.5">POSITION</th>
                        <th className="px-4 py-2.5 text-right">BASE</th>
                        <th className="px-4 py-2.5 text-right">SOLD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {team.purchases.length === 0 ? (
                        <tr>
                          <td
                            colSpan={5}
                            className="px-4 py-10 text-center text-label-sm uppercase text-on-surface-muted"
                          >
                            No players acquired yet.
                          </td>
                        </tr>
                      ) : (
                        team.purchases.map((pur) => (
                          <tr key={pur.id} className="hover:bg-surface-container">
                            <td className="px-4 py-3 font-headline text-headline-sm text-primary tabular-nums">
                              {pur.player.jerseyNo !== null ? `#${pur.player.jerseyNo}` : "—"}
                            </td>
                            <td className="px-4 py-3 text-body-md text-on-surface font-semibold">
                              <Link
                                href={`/players/${pur.player.id}`}
                                className="hover:text-primary"
                              >
                                {pur.player.name}
                              </Link>
                            </td>
                            <td className="px-4 py-3 text-body-sm text-on-surface-muted">
                              {POSITION_LABEL[pur.player.position]}
                            </td>
                            <td className="px-4 py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                              {formatMoney(pur.player.basePrice)}
                            </td>
                            <td className="px-4 py-3 text-body-md text-success text-right tabular-nums font-semibold">
                              {formatMoney(pur.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <aside className="lg:col-span-4 border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
                <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    PURCHASE LEDGER
                  </h2>
                  <span className="text-[10px] text-on-surface-muted uppercase">
                    CAP {formatMoney(auction.startingPurse)}
                  </span>
                </div>

                <div className="divide-y divide-outline-variant">
                  {team.purchases.length === 0 ? (
                    <div className="p-6 text-label-sm uppercase text-on-surface-muted text-center">
                      No transactions recorded.
                    </div>
                  ) : (
                    team.purchases.map((pur, idx) => (
                      <div key={pur.id} className="px-4 py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span
                            className={`text-[10px] uppercase block tabular-nums ${
                              idx === 0 ? "text-primary" : "text-on-surface-muted"
                            }`}
                          >
                            ACQUIRED • {pur.player.position}
                          </span>
                          <span className="text-body-sm text-on-surface font-semibold block truncate">
                            {pur.player.name}
                            {pur.player.jerseyNo !== null ? ` (#${pur.player.jerseyNo})` : ""}
                          </span>
                        </div>
                        <span className="text-body-md text-on-surface font-semibold tabular-nums shrink-0">
                          -{formatMoney(pur.amount)}
                        </span>
                      </div>
                    ))
                  )}

                  <div className="px-4 py-3 flex items-center justify-between bg-[#0A0A0C]">
                    <span className="text-label-sm text-on-surface-muted uppercase">
                      AVAILABLE PURSE
                    </span>
                    <span className="font-headline text-headline-sm text-primary tabular-nums">
                      {formatMoney(team.purse)}
                    </span>
                  </div>
                </div>
              </aside>
            </div>

            {/* Team Bidding History */}
            <section className="border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    history
                  </span>
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    TEAM BIDDING HISTORY
                  </h2>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#0A0A0C] border border-primary/50 text-[10px] uppercase text-primary font-bold">
                    <D3LiveDot active={auction.status === "LIVE"} />
                    <span>LIVE • {auction.status}</span>
                  </span>
                </div>
                <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
                  {detail.bidHistory?.length || 0} BIDS
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[520px]">
                  <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                    <tr>
                      <th className="px-4 py-2.5">PLAYER</th>
                      <th className="px-4 py-2.5">OUTCOME</th>
                      <th className="px-4 py-2.5 text-right">TIME</th>
                      <th className="px-4 py-2.5 text-right">AMOUNT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {!detail.bidHistory?.length ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-label-sm uppercase text-on-surface-muted"
                        >
                          No bids placed by this team yet.
                        </td>
                      </tr>
                    ) : (
                      detail.bidHistory.map((b) => (
                        <tr key={b.id} className="hover:bg-surface-container">
                          <td className="px-4 py-3 text-body-sm text-on-surface font-semibold">
                            <Link href={`/players/${b.player.id}`} className="hover:text-primary">
                              {b.player.name}
                              {b.player.jerseyNo !== null ? ` (#${b.player.jerseyNo})` : ""}
                            </Link>
                            <span className="ml-2 text-on-surface-muted font-normal">
                              {b.player.position}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-sm uppercase text-[10px] font-bold ${
                                b.outcome === "WON"
                                  ? "bg-success text-on-success"
                                  : b.outcome === "LEADING"
                                  ? "bg-primary text-on-primary"
                                  : "bg-surface-container-highest text-on-surface-muted"
                              }`}
                            >
                              {b.outcome}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                            {formatRelativeTime(b.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface font-semibold text-right tabular-nums">
                            {formatMoney(b.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}

export default function TeamDashboardPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        rightSlot={
          <Link
            href="/auction"
            className="inline-flex items-center justify-center gap-1.5 border border-primary/80 bg-[#121215] hover:bg-primary hover:text-on-primary text-primary px-gutter-md py-1.5 rounded-sm uppercase tracking-wider font-label text-label-sm font-bold transition-colors whitespace-nowrap"
          >
            <span>LIVE ROOM</span>
            <span aria-hidden="true">→</span>
          </Link>
        }
      />
      <Suspense
        fallback={
          <div className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-gutter-xl text-on-surface-muted">
            Loading team dashboard…
          </div>
        }
      >
        <TeamDashboardInner />
      </Suspense>
      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
