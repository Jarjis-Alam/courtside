'use client';
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import {
  D3LiveDot,
  D3Magnetic,
  D3Odometer,
  D3ProgressBar,
  D3Reveal,
} from "@/components/D3Motion";
import {
  AUCTION_ID,
  AuctionSnapshot,
  POSITION_LABEL,
  PlayerRecord,
  apiFetch,
  formatMoney,
  resolveMediaUrl,
} from "@/lib/courtside";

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
  const totalPlayers = snap?.stats?.totalPlayers ?? catalogue.length;
  const totalPursePool = useMemo(() => {
    if (!snap) return null;
    if (snap.teams.length > 0) {
      return snap.teams.reduce((sum, t) => sum + t.purse, 0);
    }
    return null;
  }, [snap]);

  const featuredPlayers = useMemo(() => {
    if (catalogue.length === 0) return [];
    return [...catalogue]
      .sort((a, b) => {
        const rank = (s: string) => (s === "LIVE" ? 0 : s === "PENDING" ? 1 : s === "SOLD" ? 2 : 3);
        return rank(a.status) - rank(b.status) || b.basePrice - a.basePrice;
      })
      .slice(0, 4);
  }, [catalogue]);

  const sortedTeams = useMemo(() => {
    return [...(snap?.teams || [])].sort((a, b) => b.purse - a.purse);
  }, [snap?.teams]);

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-3">
            <span className="hidden lg:inline-block border-l border-outline pl-3 text-label-md font-label uppercase tracking-wider text-on-surface-muted tabular-nums">
              {snap?.status || "DRAFT"}
            </span>
            <Link
              href="/auction"
              className="d3-press inline-flex items-center justify-center gap-1.5 bg-primary text-on-primary px-gutter-md py-2 rounded-sm uppercase tracking-wider font-label text-label-md font-bold hover:bg-burnt-orange hover:text-on-primary-container whitespace-nowrap"
            >
              <span>ENTER AUCTION</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        }
      />

      <main className="flex-1 pb-16 md:pb-0">
        {/* FULL-BLEED DRAMATIC IBL HERO BANNER */}
        <section className="relative overflow-hidden border-b border-outline bg-[#0A0A0C] min-h-[460px] sm:min-h-[520px] lg:min-h-[580px] flex items-center">
          {/* Background Banner Photography */}
          <img
            src="/images/hero-court.png"
            alt="Intra Basketball League arena basketball action"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_25%] md:object-[right_22%]"
          />

          {/* Subtle dark scrim for crisp headline legibility on left & mobile */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,12,0.96)_0%,rgba(10,10,12,0.88)_38%,rgba(10,10,12,0.35)_65%,rgba(10,10,12,0.12)_100%)] md:bg-[linear-gradient(90deg,rgba(10,10,12,0.95)_0%,rgba(10,10,12,0.82)_40%,rgba(10,10,12,0.20)_68%,rgba(10,10,12,0.08)_100%)]"
          />

          <div className="relative z-10 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-12 md:py-16">
            <div className="max-w-[580px] flex flex-col items-start gap-4 md:gap-5">
              <D3Reveal delay={0} y={10}>
                <p className="text-[12px] sm:text-[14px] md:text-[16px] italic font-semibold uppercase tracking-[0.26em] text-on-surface">
                  INTRA BASKETBALL LEAGUE
                </p>
              </D3Reveal>

              <D3Reveal delay={60} y={16}>
                <h1 className="font-headline italic uppercase leading-[0.86] tracking-[0.02em] text-[72px] sm:text-[92px] lg:text-[116px]">
                  <span className="block text-on-surface">PLAYER</span>
                  <span className="block text-primary">AUCTION</span>
                </h1>
              </D3Reveal>

              <D3Reveal delay={120} y={12}>
                <p className="font-headline italic uppercase text-[22px] sm:text-[26px] tracking-[0.06em] text-on-surface">
                  BUILD YOUR DYNASTY.
                </p>
              </D3Reveal>

              <D3Reveal delay={170} y={10}>
                <p className="text-body-md sm:text-body-lg text-on-surface-muted max-w-md leading-relaxed">
                  A live, real-time player auction for the college basketball league. Bid, build your
                  squad and compete for the championship.
                </p>
              </D3Reveal>

              <D3Reveal delay={220} y={10}>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <D3Magnetic>
                    <Link
                      href="/auction"
                      className="d3-press inline-flex items-center justify-center gap-2 bg-primary text-on-primary px-6 py-3 rounded-sm uppercase tracking-wider font-label text-label-lg font-bold hover:bg-burnt-orange hover:text-on-primary-container"
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        gavel
                      </span>
                      <span>ENTER AUCTION</span>
                    </Link>
                  </D3Magnetic>

                  <D3Magnetic strength={0.18} maxShift={4}>
                    <Link
                      href="/players"
                      className="d3-press inline-flex items-center justify-center gap-2 bg-[#0A0A0C]/80 text-on-surface border border-on-surface/50 px-6 py-3 rounded-sm uppercase tracking-wider font-label text-label-lg font-bold hover:border-primary hover:text-primary"
                    >
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        layers
                      </span>
                      <span>BROWSE CATALOGUE</span>
                    </Link>
                  </D3Magnetic>
                </div>
              </D3Reveal>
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

        {/* AUCTION OVERVIEW — 4 Crisp Orange-Bordered Broadcast Stat Cards */}
        <section id="rules" className="bg-[#0A0A0C] border-b border-outline">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-8 md:py-10">
            <div className="flex items-center justify-between gap-4 mb-5">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                  bolt
                </span>
                <h2 className="font-headline italic text-headline-lg-mobile md:text-headline-lg text-on-surface uppercase tracking-wider">
                  AUCTION OVERVIEW
                </h2>
              </div>
              <Link
                href="/results"
                className="text-label-sm md:text-label-md uppercase font-label tracking-wider text-on-surface hover:text-primary whitespace-nowrap"
              >
                OFFICIAL CLUB RULES <span className="text-primary">→</span>
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* TEAMS */}
              <D3Reveal delay={60}>
                <Link
                  href="/team"
                  className="group d3-card-lift d3-press bg-[#121215] border border-primary/70 hover:border-primary px-6 py-5 rounded-sm flex items-center gap-5 h-full"
                >
                  <span
                    className="material-symbols-outlined text-primary text-[38px] shrink-0"
                    aria-hidden="true"
                  >
                    groups
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[42px] leading-none text-on-surface tabular-nums block">
                      {snap ? <D3Odometer value={snap.teams.length} /> : "—"}
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.14em] text-on-surface-muted block mt-1">
                      TEAMS
                    </span>
                  </div>
                </Link>
              </D3Reveal>

              {/* PLAYERS */}
              <D3Reveal delay={120}>
                <Link
                  href="/players"
                  className="group d3-card-lift d3-press bg-[#121215] border border-primary/70 hover:border-primary px-6 py-5 rounded-sm flex items-center gap-5 h-full"
                >
                  <span
                    className="material-symbols-outlined text-primary text-[38px] shrink-0"
                    aria-hidden="true"
                  >
                    person
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[42px] leading-none text-on-surface tabular-nums block">
                      {snap ? <D3Odometer value={totalPlayers} /> : "—"}
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.14em] text-on-surface-muted block mt-1">
                      PLAYERS
                    </span>
                  </div>
                </Link>
              </D3Reveal>

              {/* AUCTION STATUS */}
              <D3Reveal delay={180}>
                <Link
                  href="/auction"
                  className="group d3-card-lift d3-press bg-[#121215] border border-primary/70 hover:border-primary px-6 py-5 rounded-sm flex items-center gap-5 h-full"
                >
                  <span
                    className="material-symbols-outlined text-primary text-[38px] shrink-0"
                    aria-hidden="true"
                  >
                    gavel
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface uppercase truncate flex items-center gap-2">
                      {snap?.status === "LIVE" && <D3LiveDot />}
                      <span>{snap ? snap.status : "—"}</span>
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.14em] text-on-surface-muted block mt-1.5">
                      AUCTION STATUS
                    </span>
                  </div>
                </Link>
              </D3Reveal>

              {/* TOTAL PURSE */}
              <D3Reveal delay={240}>
                <Link
                  href="/results"
                  className="group d3-card-lift d3-press bg-[#121215] border border-primary/70 hover:border-primary px-6 py-5 rounded-sm flex items-center gap-5 h-full"
                >
                  <span
                    className="material-symbols-outlined text-primary text-[38px] shrink-0"
                    aria-hidden="true"
                  >
                    database
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface tabular-nums truncate block">
                      {snap ? (
                        <D3Odometer
                          value={totalPursePool !== null ? totalPursePool : snap.startingPurse}
                          format={formatMoney}
                        />
                      ) : (
                        "—"
                      )}
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.14em] text-on-surface-muted block mt-1.5">
                      {totalPursePool !== null ? "TOTAL PURSE LEFT" : "PURSE PER TEAM"}
                    </span>
                  </div>
                </Link>
              </D3Reveal>
            </div>
          </div>
        </section>

        {/* ACTIVE LOT BROADCAST STRIP (shown only when a real player is live) */}
        {current && (
          <section className="bg-surface-container-low border-b border-primary">
            <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <span className="bg-primary text-on-primary px-2.5 py-1 rounded-sm text-label-sm font-bold uppercase tracking-wider shrink-0">
                  LIVE NOW
                </span>
                <div className="min-w-0">
                  <span className="font-headline text-headline-md text-on-surface uppercase truncate block leading-none">
                    {current.name}
                    {current.jerseyNo !== null ? ` #${current.jerseyNo}` : ""} •{" "}
                    {POSITION_LABEL[current.position]}
                  </span>
                  <span className="text-body-sm text-on-surface-muted tabular-nums">
                    Current Bid: <strong className="text-primary">{formatMoney(snap?.currentBid ?? current.basePrice)}</strong>
                    {snap?.leader ? ` • Leading: ${snap.leader.name}` : ""}
                  </span>
                </div>
              </div>
              <Link
                href="/auction"
                className="bg-primary text-on-primary px-6 py-2.5 rounded-sm font-label text-label-md font-bold uppercase tracking-wider hover:bg-burnt-orange hover:text-on-primary-container shrink-0"
              >
                PLACE BID →
              </Link>
            </div>
          </section>
        )}

        {/* FEATURED PLAYERS (only shown when real players exist) */}
        {featuredPlayers.length > 0 && (
          <section className="border-b border-outline bg-surface">
            <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-12">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline pb-4 mb-6">
                <h2 className="font-headline italic text-display-md-mobile md:text-headline-lg text-on-surface uppercase">
                  DRAFT POOL
                </h2>
                <Link
                  href="/players"
                  className="text-label-md text-primary hover:underline uppercase tracking-wider"
                >
                  VIEW ALL ({totalPlayers}) →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {featuredPlayers.map((p, idx) => {
                  const img = resolveMediaUrl(p.photoUrl);
                  const purchase = p.purchases?.[0];
                  const isLive = p.status === "LIVE";
                  const isSold = p.status === "SOLD";
                  return (
                    <D3Reveal key={p.id} delay={idx * 55}>
                      <Link
                        href={`/players/${p.id}`}
                        className={`group d3-card-lift flex flex-col h-full bg-surface-container-low border rounded-sm overflow-hidden hover:border-primary ${
                          isLive ? "border-primary" : "border-outline"
                        }`}
                      >
                        <div className="relative aspect-[3/4] bg-surface-container-lowest border-b border-outline overflow-hidden flex items-center justify-center">
                          {img ? (
                            <img
                              src={img}
                              alt={p.name}
                              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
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
                            {isSold && purchase
                              ? `SOLD • ${purchase.team.shortName}`
                              : p.status === "PENDING"
                              ? "UPCOMING"
                              : p.status}
                          </span>
                        </div>
                        <div className="p-4 flex flex-col gap-1 mt-auto">
                          <span className="text-[10px] text-primary uppercase tracking-[0.16em]">
                            {POSITION_LABEL[p.position]}
                          </span>
                          <h3 className="font-headline text-headline-md text-on-surface uppercase truncate group-hover:text-primary transition-colors">
                            {p.name}
                          </h3>
                          <div className="border-t border-outline-variant pt-2 mt-1 flex items-center justify-between text-label-sm uppercase tabular-nums">
                            <span className="text-on-surface-muted">{isSold ? "FINAL" : "BASE"}</span>
                            <span className="text-on-surface font-semibold">
                              {formatMoney(isSold && purchase ? purchase.amount : p.basePrice)}
                            </span>
                          </div>
                        </div>
                      </Link>
                    </D3Reveal>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* PARTICIPATING TEAMS (only shown when real teams exist) */}
        {sortedTeams.length > 0 && (
          <section className="border-b border-outline bg-[#0A0A0C]">
            <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-12">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline pb-4 mb-6">
                <h2 className="font-headline italic text-display-md-mobile md:text-headline-lg text-on-surface uppercase">
                  PARTICIPATING TEAMS
                </h2>
                <Link
                  href="/team"
                  className="text-label-md text-primary hover:underline uppercase tracking-wider"
                >
                  VIEW TEAM ROSTERS →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-stretch">
                {sortedTeams.map((team, idx) => {
                  const captain = team.users?.[0]?.name || "Unassigned";
                  const slots = team._count?.purchases ?? 0;
                  const pct =
                    snap && snap.startingPurse > 0
                      ? Math.max(0, Math.min(100, (team.purse / snap.startingPurse) * 100))
                      : 0;
                  return (
                    <D3Reveal key={team.id} delay={idx * 50}>
                      <Link
                        href={`/team?teamId=${team.id}`}
                        className="d3-card-lift flex flex-col justify-between h-full bg-[#121215] border border-outline hover:border-primary rounded-sm p-5 gap-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={`w-12 h-12 shrink-0 flex items-center justify-center font-headline text-headline-sm rounded-sm ${
                              idx === 0
                                ? "bg-primary text-on-primary"
                                : "bg-surface-container border border-outline text-on-surface"
                            }`}
                          >
                            {team.shortName.slice(0, 3)}
                          </div>
                          <div className="min-w-0">
                            <h3 className="font-headline text-headline-sm text-on-surface uppercase truncate">
                              {team.name}
                            </h3>
                            <p className="text-body-sm text-on-surface-muted truncate">
                              Captain: {captain}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2">
                          <D3ProgressBar ratio={pct / 100} className="h-1.5" />
                          <div className="flex items-center justify-between text-label-sm uppercase tabular-nums">
                            <span className="text-primary font-semibold">
                              {formatMoney(team.purse)} LEFT
                            </span>
                            <span className="text-on-surface-muted">
                              {slots} / {snap?.squadLimit ?? 8} SLOTS
                            </span>
                          </div>
                        </div>
                      </Link>
                    </D3Reveal>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
