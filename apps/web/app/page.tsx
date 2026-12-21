'use client';
import { useEffect, useState } from "react";
import Link from "next/link";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import {
  AUCTION_ID,
  AuctionSnapshot,
  POSITION_LABEL,
  apiFetch,
  formatMoney,
} from "@/lib/courtside";

export default function HomePage() {
  const [snap, setSnap] = useState<AuctionSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<AuctionSnapshot>(`/auctions/${AUCTION_ID}`)
      .then(setSnap)
      .catch((e) => setError(e.message));
  }, []);

  const current = snap?.currentPlayer;
  const stats = snap?.stats;
  const totalPlayers = stats?.totalPlayers ?? snap?.players.length ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-gutter-md">
            <span className="hidden lg:inline-block text-label-md text-on-surface-muted uppercase tabular-nums">
              {snap?.status || "OFFLINE"}
            </span>
            <Link
              href="/auction"
              className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-md py-2.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-burnt-orange hover:text-on-primary-container"
            >
              ENTER AUCTION
            </Link>
          </div>
        }
      />

      <main className="flex-1">
        {/* Editorial Hero Section */}
        <section className="border-b border-outline bg-surface-container-lowest">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-gutter-xl lg:py-section grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
            <div className="lg:col-span-6 flex flex-col items-start gap-gutter-lg">
              <div className="inline-flex items-center gap-gutter-sm border border-outline bg-surface-container-low px-3 py-1.5 rounded-sm">
                <span className="w-2 h-2 bg-primary inline-block" aria-hidden="true" />
                <span className="text-label-md text-on-surface uppercase tracking-wider">
                  {snap?.status === "LIVE"
                    ? "LIVE DRAFT IN PROGRESS"
                    : snap?.status === "PAUSED"
                    ? "AUCTION PAUSED"
                    : "INTRA BASKETBALL LEAGUE"}
                </span>
              </div>

              <h1 className="font-headline text-display-xl-mobile md:text-display-xl text-on-surface uppercase tracking-tight">
                BUILD YOUR DYNASTY.
              </h1>

              <p className="text-body-lg text-on-surface-muted max-w-prose">
                {snap
                  ? `${snap.teams.length} college club teams. ${totalPlayers} registered players. Real-time purse validation and authoritative live floor bidding.`
                  : "Live college basketball player auction with real-time bidding, purse validation, and complete roster tracking."}
              </p>

              <div className="flex flex-wrap items-center gap-gutter-md pt-gutter-xs">
                <Link
                  href="/auction"
                  className="inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-xl py-3.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-burnt-orange hover:text-on-primary-container"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    gavel
                  </span>
                  <span>ENTER AUCTION</span>
                </Link>

                <Link
                  href="/players"
                  className="inline-flex items-center justify-center gap-gutter-sm bg-surface-container-high text-on-surface border border-outline px-gutter-lg py-3.5 rounded-sm uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-surface-container-highest hover:border-on-surface"
                >
                  <span>BROWSE CATALOGUE</span>
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="border border-outline bg-surface-container-low rounded-sm overflow-hidden">
                <div className="aspect-[16/10] w-full overflow-hidden bg-surface-container-lowest">
                  <img
                    src="/images/hero-court.png"
                    alt="College basketball player under arena lights"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="px-gutter-md py-3 border-t border-outline flex items-center justify-between bg-surface-container-low gap-gutter-sm">
                  <span className="text-label-md text-on-surface uppercase">
                    {current
                      ? `LOT #${String(stats?.lotNumber ?? 1).padStart(2, "0")} ON THE FLOOR`
                      : "AUCTION FLOOR STANDBY"}
                  </span>
                  <span className="text-label-md text-primary uppercase tabular-nums truncate">
                    {current
                      ? `${current.name}${current.jerseyNo !== null ? ` • #${current.jerseyNo}` : ""} ${current.position}`
                      : snap?.name || "INTRA BASKETBALL LEAGUE"}
                  </span>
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

        {/* Auction Overview Metrics */}
        <section className="border-b border-outline bg-surface">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-gutter-xl">
            <div className="flex items-baseline justify-between mb-gutter-lg border-b border-outline-variant pb-gutter-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface uppercase">
                AUCTION OVERVIEW
              </h2>
              <span className="text-label-md text-on-surface-muted uppercase">
                OFFICIAL CLUB RULES
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm flex flex-col gap-gutter-xs">
                <span className="text-label-md text-on-surface-muted uppercase">TEAM PURSE CAP</span>
                <span className="font-headline text-display-md-mobile md:text-display-md text-on-surface tabular-nums">
                  {snap ? formatMoney(snap.startingPurse) : "—"}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm flex flex-col gap-gutter-xs">
                <span className="text-label-md text-on-surface-muted uppercase">ROSTER LIMIT</span>
                <span className="font-headline text-display-md-mobile md:text-display-md text-on-surface tabular-nums">
                  {snap ? `${snap.squadLimit} PLAYERS` : "—"}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm flex flex-col gap-gutter-xs">
                <span className="text-label-md text-on-surface-muted uppercase">REGISTERED POOL</span>
                <span className="font-headline text-display-md-mobile md:text-display-md text-primary tabular-nums">
                  {snap ? `${totalPlayers} ATHLETES` : "—"}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm flex flex-col gap-gutter-xs">
                <span className="text-label-md text-on-surface-muted uppercase">BID INCREMENT</span>
                <span className="font-headline text-display-md-mobile md:text-display-md text-on-surface tabular-nums">
                  {snap ? formatMoney(snap.bidIncrement) : "—"}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Participating Teams */}
        <section className="bg-surface">
          <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-gutter-xl">
            <div className="flex items-baseline justify-between mb-gutter-lg border-b border-outline-variant pb-gutter-sm">
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface uppercase">
                PARTICIPATING TEAMS
              </h2>
              <Link href="/team" className="text-label-md text-primary hover:underline uppercase">
                VIEW TEAM ROSTERS
              </Link>
            </div>

            {!snap ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-40 bg-surface-container-low border border-outline rounded-sm p-gutter-lg"
                  />
                ))}
              </div>
            ) : snap.teams.length === 0 ? (
              <div className="border border-outline bg-surface-container-low p-gutter-xl rounded-sm text-center text-body-md text-on-surface-muted">
                No teams registered yet. Add teams in the Admin Console.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
                {snap.teams.map((team, idx) => {
                  const captain = team.users?.[0]?.name || "Unassigned";
                  const slots = team._count?.purchases ?? 0;
                  const isLeading = snap.currentLeaderId === team.id;
                  return (
                    <Link
                      key={team.id}
                      href={`/team?teamId=${team.id}`}
                      className="bg-surface-container-low border border-outline rounded-sm p-gutter-lg flex flex-col justify-between gap-gutter-md transition-colors duration-state-change hover:border-primary hover:bg-surface-container h-full"
                    >
                      <div className="flex items-center justify-between gap-gutter-md">
                        <div className="flex items-center gap-gutter-md min-w-0">
                          <div
                            className={`w-11 h-11 shrink-0 flex items-center justify-center font-headline text-headline-sm rounded-sm ${
                              isLeading || idx === 0
                                ? "bg-primary text-on-primary"
                                : "bg-surface-container-highest text-on-surface border border-outline"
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
                        <span
                          className="material-symbols-outlined text-primary text-title-md shrink-0"
                          aria-hidden="true"
                        >
                          arrow_forward
                        </span>
                      </div>

                      <div className="grid grid-cols-2 border-t border-outline-variant pt-gutter-md gap-gutter-md">
                        <div>
                          <span className="text-label-sm text-on-surface-muted uppercase block">
                            REMAINING PURSE
                          </span>
                          <span className="text-title-lg text-on-surface font-semibold tabular-nums">
                            {formatMoney(team.purse)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-label-sm text-on-surface-muted uppercase block">
                            SLOTS FILLED
                          </span>
                          <span className="text-title-lg text-on-surface font-semibold tabular-nums">
                            {slots} / {snap.squadLimit}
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

        {/* Live block preview strip when a player is active */}
        {current && (
          <section className="border-t border-outline bg-surface-container-lowest">
            <div className="max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div>
                <span className="text-label-sm text-primary uppercase block">
                  LIVE NOW • {POSITION_LABEL[current.position]}
                </span>
                <span className="font-headline text-headline-md text-on-surface uppercase">
                  {current.name} — {formatMoney(snap?.currentBid ?? current.basePrice)}
                </span>
              </div>
              <Link
                href="/auction"
                className="bg-primary text-on-primary px-gutter-lg py-2.5 rounded-sm font-label text-label-lg uppercase hover:bg-burnt-orange hover:text-on-primary-container transition-colors duration-state-change"
              >
                JOIN LIVE ROOM
              </Link>
            </div>
          </section>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
