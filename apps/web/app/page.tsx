'use client';
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import {
  AUCTION_ID,
  AuctionSnapshot,
  POSITION_LABEL,
  PlayerRecord,
  apiFetch,
  formatMoney,
  resolveMediaUrl,
} from "@/lib/courtside";

function CourtLinesWatermark() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1200 600"
      fill="none"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.045]"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect x="24" y="24" width="1152" height="552" stroke="#FFFFFF" strokeWidth="2" />
      <line x1="600" y1="24" x2="600" y2="576" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="600" cy="300" r="96" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="600" cy="300" r="32" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="24" y="190" width="210" height="220" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="234" cy="300" r="80" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M 24 72 L 150 72 A 256 256 0 0 1 150 528 L 24 528" stroke="#FFFFFF" strokeWidth="2" />
      <rect x="966" y="190" width="210" height="220" stroke="#FFFFFF" strokeWidth="2" />
      <circle cx="966" cy="300" r="80" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M 1176 72 L 1050 72 A 256 256 0 0 0 1050 528 L 1176 528" stroke="#FFFFFF" strokeWidth="2" />
    </svg>
  );
}

export default function HomePage() {
  const [snap, setSnap] = useState<AuctionSnapshot | null>(null);
  const [catalogue, setCatalogue] = useState<PlayerRecord[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<AuctionSnapshot>(`/auctions/${AUCTION_ID}`),
      apiFetch<PlayerRecord[]>(`/auctions/${AUCTION_ID}/catalogue`).catch(() => []),
    ])
      .then(([snapshot, players]) => {
        setSnap(snapshot);
        setCatalogue(Array.isArray(players) ? players : []);
      })
      .catch((e) => setError(e.message));
  }, []);

  const current = snap?.currentPlayer ?? null;
  const stats = snap?.stats;
  const totalPlayers = stats?.totalPlayers ?? catalogue.length;
  const soldCount = stats?.soldCount ?? 0;
  const pendingCount = stats?.pendingCount ?? 0;

  const featuredPlayers = useMemo(() => {
    if (catalogue.length === 0) return [];
    const sorted = [...catalogue].sort((a, b) => {
      const rank = (s: string) => (s === "LIVE" ? 0 : s === "PENDING" ? 1 : s === "SOLD" ? 2 : 3);
      return rank(a.status) - rank(b.status) || b.basePrice - a.basePrice;
    });
    return sorted.slice(0, 4);
  }, [catalogue]);

  const sortedTeams = useMemo(() => {
    return [...(snap?.teams || [])].sort((a, b) => b.purse - a.purse);
  }, [snap?.teams]);

  const currentPhoto = resolveMediaUrl(current?.photoUrl);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-gutter-sm">
            <span className="hidden lg:inline-flex items-center gap-2 border border-outline bg-surface-container-low px-3 py-1.5 rounded-sm text-label-sm text-on-surface-muted uppercase tabular-nums">
              <span
                className={`w-2 h-2 inline-block ${
                  snap?.status === "LIVE" ? "bg-primary" : "bg-outline"
                }`}
                aria-hidden="true"
              />
              {snap?.status || "STANDBY"}
            </span>
            <Link
              href="/auction"
              className="inline-flex items-center justify-center bg-primary text-on-primary px-gutter-md py-2.5 rounded-sm uppercase tracking-wider font-label text-label-md transition-colors duration-state-change hover:bg-burnt-orange hover:text-on-primary-container"
            >
              ENTER ROOM
            </Link>
          </div>
        }
      />

      {/* Broadcast Scorebug Ticker Strip */}
      <div className="bg-surface-container-lowest border-b border-outline">
        <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl h-10 flex items-center justify-between gap-gutter-md overflow-x-auto text-label-sm uppercase tracking-wider whitespace-nowrap">
          <div className="flex items-center gap-gutter-md">
            <span className="text-primary font-bold flex items-center gap-1.5">
              <span
                className={`w-1.5 h-1.5 inline-block ${
                  snap?.status === "LIVE" ? "bg-primary" : "bg-on-surface-muted"
                }`}
              />
              {snap?.status === "LIVE"
                ? "LIVE ON AIR"
                : snap?.status === "PAUSED"
                ? "BROADCAST PAUSED"
                : snap?.status === "COMPLETED"
                ? "DRAFT COMPLETE"
                : "PRE-DRAFT"}
            </span>
            <span className="text-outline">|</span>
            <span className="text-on-surface-muted tabular-nums">
              {snap ? `${snap.teams.length} FRANCHISES` : "— FRANCHISES"}
            </span>
            <span className="text-outline hidden sm:inline">|</span>
            <span className="text-on-surface-muted tabular-nums hidden sm:inline">
              {snap ? `${totalPlayers} REGISTERED` : "— REGISTERED"}
            </span>
            <span className="text-outline hidden md:inline">|</span>
            <span className="text-on-surface-muted tabular-nums hidden md:inline">
              {snap ? `${soldCount} SOLD • ${pendingCount} QUEUED` : "AUCTION LEDGER"}
            </span>
          </div>
          <Link href="/results" className="text-on-surface hover:text-primary shrink-0">
            DRAFT LEDGER →
          </Link>
        </div>
      </div>

      <main className="flex-1 pb-16 md:pb-0">
        {/* HERO — Editorial Sports Broadcast Showcase */}
        <section className="relative overflow-hidden border-b border-outline bg-surface-container-lowest">
          <CourtLinesWatermark />

          <div className="relative z-10 max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-10 md:py-14 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Editorial Masthead (7 cols) */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div className="flex flex-col items-start gap-5">
                <div className="flex items-center gap-3">
                  <span className="h-0.5 w-8 bg-primary inline-block" aria-hidden="true" />
                  <span className="text-label-md text-primary uppercase tracking-[0.2em]">
                    INTRA BASKETBALL LEAGUE • OFFICIAL AUCTION
                  </span>
                </div>

                <h1 className="font-headline text-[58px] leading-[0.9] sm:text-[78px] lg:text-[104px] text-on-surface uppercase tracking-[0.02em]">
                  BUILD
                  <br />
                  YOUR <span className="text-primary">DYNASTY.</span>
                </h1>

                <p className="text-body-lg text-on-surface-muted max-w-xl leading-relaxed border-l-2 border-outline pl-4">
                  {snap
                    ? `${snap.teams.length} franchises. ${totalPlayers} players on the board. Live floor bidding with server-verified purses and real-time roster tracking.`
                    : "Live college basketball player auction with authoritative floor bidding, purse validation, and franchise roster management."}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/auction"
                    className="inline-flex items-center justify-center gap-2.5 bg-primary text-on-primary px-7 py-3.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change hover:bg-burnt-orange hover:text-on-primary-container"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      gavel
                    </span>
                    <span>ENTER LIVE ROOM</span>
                  </Link>

                  <Link
                    href="/players"
                    className="inline-flex items-center justify-center gap-2 bg-surface-container-low text-on-surface border border-outline px-6 py-3.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change hover:border-on-surface hover:bg-surface-container"
                  >
                    <span>SCOUT PLAYER POOL</span>
                  </Link>
                </div>
              </div>

              {/* Compact Bottom Editorial Metadata */}
              <div className="grid grid-cols-3 border-t border-outline pt-5 gap-4 max-w-xl">
                <div>
                  <span className="text-label-sm text-on-surface-muted uppercase block">
                    FORMAT
                  </span>
                  <span className="font-headline text-headline-sm md:text-headline-md text-on-surface uppercase">
                    LIVE FLOOR
                  </span>
                </div>
                <div className="border-l border-outline pl-4">
                  <span className="text-label-sm text-on-surface-muted uppercase block">
                    POSITIONS
                  </span>
                  <span className="font-headline text-headline-sm md:text-headline-md text-on-surface uppercase tabular-nums">
                    PG • SG • SF • PF • C
                  </span>
                </div>
                <div className="border-l border-outline pl-4">
                  <span className="text-label-sm text-on-surface-muted uppercase block">
                    CLOCK
                  </span>
                  <span className="font-headline text-headline-sm md:text-headline-md text-primary uppercase tabular-nums">
                    {snap ? `${snap.bidDurationSeconds}S SHOT` : "SERVER SYNC"}
                  </span>
                </div>
              </div>
            </div>

            {/* Right Broadcast Frame (5 cols) */}
            <div className="lg:col-span-5 flex flex-col">
              <div className="flex-1 flex flex-col border border-outline bg-surface-container-low rounded-sm overflow-hidden">
                <div className="px-4 py-2.5 bg-surface-container border-b border-outline flex items-center justify-between text-label-sm uppercase tracking-widest">
                  <span className="text-on-surface font-bold">
                    {current ? "ON THE BLOCK" : "ARENA BROADCAST"}
                  </span>
                  <span className="text-primary tabular-nums">
                    {current
                      ? `LOT #${String(stats?.lotNumber ?? 1).padStart(2, "0")}`
                      : "IBL • FEED 01"}
                  </span>
                </div>

                <div className="relative flex-1 min-h-[280px] sm:min-h-[340px] lg:min-h-[380px] bg-surface-container-lowest overflow-hidden">
                  <img
                    src={currentPhoto || "/images/hero-court.png"}
                    alt={current ? current.name : "Intra Basketball League arena action"}
                    className={`w-full h-full object-cover ${currentPhoto ? "object-top" : "object-center"}`}
                  />

                  {/* Broadcast Lower-Third Overlay */}
                  <div className="absolute bottom-0 left-0 right-0 bg-surface-container-lowest/95 border-t-2 border-primary px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] text-primary uppercase tracking-[0.18em] block">
                        {current
                          ? `${POSITION_LABEL[current.position]}${
                              current.jerseyNo !== null ? ` • #${current.jerseyNo}` : ""
                            }`
                          : "OFFICIAL DRAFT NIGHT"}
                      </span>
                      <span className="font-headline text-headline-md text-on-surface uppercase truncate block leading-tight">
                        {current ? current.name : snap?.name || "INTRA BASKETBALL LEAGUE"}
                      </span>
                    </div>
                    {current && (
                      <div className="text-right border-l border-outline pl-3 shrink-0">
                        <span className="text-[10px] text-on-surface-muted uppercase block">
                          CURRENT BID
                        </span>
                        <span className="font-headline text-headline-md text-primary tabular-nums leading-tight">
                          {formatMoney(snap?.currentBid ?? current.basePrice)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl pt-gutter-md">
            <div className="border border-error bg-surface-container-low px-gutter-md py-3 text-body-sm text-error">
              Unable to load live auction summary: {error}
            </div>
          </div>
        )}

        {/* SCOREBOARD RULES BAND */}
        <section className="border-b border-outline bg-surface-container-low">
          <div className="max-w-[1440px] mx-auto grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-outline">
            <div className="px-4 md:px-gutter-xl py-7 flex flex-col gap-1 border-r lg:border-r-0 border-outline">
              <span className="text-label-sm text-on-surface-muted uppercase tracking-[0.18em]">
                01 / TEAM PURSE CAP
              </span>
              <span className="font-headline text-display-md-mobile md:text-display-lg text-on-surface tabular-nums leading-none mt-1">
                {snap ? formatMoney(snap.startingPurse) : "—"}
              </span>
            </div>

            <div className="px-4 md:px-gutter-xl py-7 flex flex-col gap-1">
              <span className="text-label-sm text-on-surface-muted uppercase tracking-[0.18em]">
                02 / ROSTER LIMIT
              </span>
              <span className="font-headline text-display-md-mobile md:text-display-lg text-on-surface tabular-nums leading-none mt-1">
                {snap ? `${snap.squadLimit} PLAYERS` : "—"}
              </span>
            </div>

            <div className="px-4 md:px-gutter-xl py-7 flex flex-col gap-1 border-r lg:border-r-0 border-outline">
              <span className="text-label-sm text-on-surface-muted uppercase tracking-[0.18em]">
                03 / REGISTERED POOL
              </span>
              <span className="font-headline text-display-md-mobile md:text-display-lg text-primary tabular-nums leading-none mt-1">
                {snap ? `${totalPlayers} ATHLETES` : "—"}
              </span>
            </div>

            <div className="px-4 md:px-gutter-xl py-7 flex flex-col gap-1">
              <span className="text-label-sm text-on-surface-muted uppercase tracking-[0.18em]">
                04 / MIN INCREMENT
              </span>
              <span className="font-headline text-display-md-mobile md:text-display-lg text-on-surface tabular-nums leading-none mt-1">
                {snap ? formatMoney(snap.bidIncrement) : "—"}
              </span>
            </div>
          </div>
        </section>

        {/* FEATURED DRAFT BOARD (Real players from database) */}
        <section className="border-b border-outline bg-surface">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-12 md:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline pb-4 mb-8">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 bg-primary inline-block" aria-hidden="true" />
                  <span className="text-label-sm text-primary uppercase tracking-[0.2em]">
                    SCOUTING BOARD
                  </span>
                </div>
                <h2 className="font-headline text-display-md-mobile md:text-display-md text-on-surface uppercase leading-none">
                  DRAFT POOL
                </h2>
              </div>
              <Link
                href="/players"
                className="text-label-md text-on-surface hover:text-primary uppercase tracking-wider border border-outline px-4 py-2 rounded-sm bg-surface-container-low"
              >
                FULL CATALOGUE ({totalPlayers}) →
              </Link>
            </div>

            {featuredPlayers.length === 0 ? (
              <div className="border border-outline bg-surface-container-low p-8 md:p-10 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="font-headline text-headline-md text-on-surface uppercase block">
                    PLAYER POOL NOT YET PUBLISHED
                  </span>
                  <p className="text-body-sm text-on-surface-muted mt-1">
                    Register athletes individually or import via CSV from the IBL Admin Console.
                  </p>
                </div>
                <Link
                  href="/admin"
                  className="shrink-0 bg-surface-container-high border border-outline hover:border-primary px-5 py-2.5 rounded-sm text-label-md uppercase text-on-surface"
                >
                  OPEN ADMIN CONSOLE
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {featuredPlayers.map((p) => {
                  const img = resolveMediaUrl(p.photoUrl);
                  const purchase = p.purchases?.[0];
                  const isLive = p.status === "LIVE";
                  const isSold = p.status === "SOLD";
                  return (
                    <Link
                      key={p.id}
                      href={`/players/${p.id}`}
                      className={`group flex flex-col bg-surface-container-low border rounded-sm overflow-hidden transition-colors duration-state-change hover:border-primary ${
                        isLive ? "border-primary" : "border-outline"
                      }`}
                    >
                      <div className="relative aspect-[3/4] bg-surface-container-lowest border-b border-outline overflow-hidden flex items-center justify-center">
                        {img ? (
                          <img
                            src={img}
                            alt={p.name}
                            className="w-full h-full object-cover object-top"
                          />
                        ) : (
                          <span className="font-headline text-display-md text-outline">
                            {p.jerseyNo !== null ? `#${p.jerseyNo}` : p.position}
                          </span>
                        )}

                        <span
                          className={`absolute top-3 left-3 px-2 py-0.5 rounded-sm text-[10px] font-bold uppercase tracking-widest border ${
                            isLive
                              ? "bg-primary border-primary text-on-primary"
                              : isSold
                              ? "bg-success border-success text-on-success"
                              : "bg-surface-container-lowest border-outline text-on-surface"
                          }`}
                        >
                          {isSold && purchase ? `SOLD • ${purchase.team.shortName}` : p.status === "PENDING" ? "UPCOMING" : p.status}
                        </span>

                        {p.jerseyNo !== null && (
                          <span className="absolute bottom-2 right-3 font-headline text-[42px] leading-none text-on-surface/90 tabular-nums">
                            #{p.jerseyNo}
                          </span>
                        )}
                      </div>

                      <div className="p-4 flex flex-col gap-2 mt-auto">
                        <span className="text-[10px] text-primary uppercase tracking-[0.18em]">
                          {POSITION_LABEL[p.position]}
                        </span>
                        <h3 className="font-headline text-headline-md text-on-surface uppercase truncate group-hover:text-primary transition-colors">
                          {p.name}
                        </h3>
                        <div className="border-t border-outline-variant pt-2.5 mt-1 flex items-center justify-between text-label-sm uppercase tabular-nums">
                          <span className="text-on-surface-muted">
                            {isSold ? "FINAL" : "BASE"}
                          </span>
                          <span className="text-on-surface font-semibold">
                            {formatMoney(isSold && purchase ? purchase.amount : p.basePrice)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* FRANCHISE DIRECTORY (Real teams from database) */}
        <section className="relative overflow-hidden border-b border-outline bg-surface-container-lowest">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-12 md:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline pb-4 mb-8">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 bg-primary inline-block" aria-hidden="true" />
                  <span className="text-label-sm text-primary uppercase tracking-[0.2em]">
                    LEAGUE STANDINGS
                  </span>
                </div>
                <h2 className="font-headline text-display-md-mobile md:text-display-md text-on-surface uppercase leading-none">
                  PARTICIPATING FRANCHISES
                </h2>
              </div>
              <Link
                href="/team"
                className="text-label-md text-on-surface hover:text-primary uppercase tracking-wider border border-outline px-4 py-2 rounded-sm bg-surface-container-low"
              >
                TEAM DASHBOARDS →
              </Link>
            </div>

            {!snap ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-44 bg-surface-container-low border border-outline rounded-sm"
                  />
                ))}
              </div>
            ) : sortedTeams.length === 0 ? (
              <div className="border border-outline bg-surface-container-low p-8 md:p-10 rounded-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="font-headline text-headline-md text-on-surface uppercase block">
                    NO FRANCHISES REGISTERED YET
                  </span>
                  <p className="text-body-sm text-on-surface-muted mt-1">
                    Create participating teams and assign captains inside the IBL Admin Console.
                  </p>
                </div>
                <Link
                  href="/admin"
                  className="shrink-0 bg-surface-container-high border border-outline hover:border-primary px-5 py-2.5 rounded-sm text-label-md uppercase text-on-surface"
                >
                  REGISTER TEAMS
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
                {sortedTeams.map((team, idx) => {
                  const captain = team.users?.[0]?.name || "Unassigned";
                  const slots = team._count?.purchases ?? 0;
                  const isLeading = snap.currentLeaderId === team.id;
                  const pct =
                    snap.startingPurse > 0
                      ? Math.max(0, Math.min(100, (team.purse / snap.startingPurse) * 100))
                      : 0;
                  return (
                    <Link
                      key={team.id}
                      href={`/team?teamId=${team.id}`}
                      className={`group flex flex-col justify-between bg-surface-container-low border rounded-sm overflow-hidden transition-colors duration-state-change hover:border-primary ${
                        isLeading ? "border-primary" : "border-outline"
                      }`}
                    >
                      <div className="p-5 flex items-start justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <div
                            className={`w-14 h-14 shrink-0 flex items-center justify-center font-headline text-headline-md rounded-sm border ${
                              isLeading || idx === 0
                                ? "bg-primary border-primary text-on-primary"
                                : "bg-surface-container border-outline text-on-surface"
                            }`}
                          >
                            {team.shortName.slice(0, 3)}
                          </div>
                          <div className="min-w-0">
                            <span className="text-[10px] text-on-surface-muted uppercase tracking-[0.18em] block">
                              {isLeading ? "CURRENT LEADER" : `FRANCHISE ${String(idx + 1).padStart(2, "0")}`}
                            </span>
                            <h3 className="font-headline text-headline-md text-on-surface uppercase truncate leading-tight group-hover:text-primary transition-colors">
                              {team.name}
                            </h3>
                            <p className="text-body-sm text-on-surface-muted truncate">
                              Captain: {captain}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="px-5 pb-5 flex flex-col gap-3">
                        <div className="h-1.5 w-full bg-surface-container-highest">
                          <div
                            className="h-full bg-primary"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="grid grid-cols-2 border-t border-outline-variant pt-3 gap-3">
                          <div>
                            <span className="text-[10px] text-on-surface-muted uppercase block">
                              REMAINING PURSE
                            </span>
                            <span className="font-headline text-headline-sm text-primary tabular-nums">
                              {formatMoney(team.purse)}
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="text-[10px] text-on-surface-muted uppercase block">
                              ROSTER SLOTS
                            </span>
                            <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                              {slots} / {snap.squadLimit}
                            </span>
                          </div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* CLOSING BROADCAST CALL TO ACTION */}
        <section className="relative overflow-hidden bg-surface">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-12 md:py-14 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <span className="text-label-sm text-primary uppercase tracking-[0.2em] block mb-2">
                {current ? "ACTIVE BIDDING IN PROGRESS" : "INTRA BASKETBALL LEAGUE"}
              </span>
              <h2 className="font-headline text-display-md-mobile md:text-display-lg text-on-surface uppercase leading-[0.95]">
                {current
                  ? `${current.name} — ${formatMoney(snap?.currentBid ?? current.basePrice)}`
                  : "THE CLOCK IS TICKING."}
              </h2>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/auction"
                className="bg-primary text-on-primary px-7 py-3.5 rounded-sm font-label text-label-lg uppercase tracking-wider hover:bg-burnt-orange hover:text-on-primary-container transition-colors duration-state-change"
              >
                {current ? "BID NOW" : "OPEN LIVE ROOM"}
              </Link>
              <Link
                href="/results"
                className="bg-surface-container-low border border-outline text-on-surface px-6 py-3.5 rounded-sm font-label text-label-lg uppercase tracking-wider hover:border-on-surface transition-colors duration-state-change"
              >
                VIEW RESULTS
              </Link>
            </div>
          </div>
        </section>
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
