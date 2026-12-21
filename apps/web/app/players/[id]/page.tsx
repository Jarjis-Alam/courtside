'use client';
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { D3Reveal } from "@/components/D3Motion";
import {
  AUCTION_ID,
  POSITION_LABEL,
  PlayerRecord,
  apiFetch,
  formatMoney,
  formatRelativeTime,
  resolveMediaUrl,
} from "@/lib/courtside";

export default function PlayerDetailPage() {
  const params = useParams<{ id: string }>();
  const playerId = params?.id;
  const [player, setPlayer] = useState<PlayerRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!playerId) return;
    apiFetch<PlayerRecord>(`/auctions/${AUCTION_ID}/players/${playerId}/public`)
      .then(setPlayer)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [playerId]);

  const img = resolveMediaUrl(player?.photoUrl);
  const purchase = player?.purchases?.[0];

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

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-6 md:py-8 flex flex-col gap-6 pb-24 md:pb-10">
        <div>
          <Link
            href="/players"
            className="inline-flex items-center gap-1.5 text-label-sm font-label text-on-surface-muted hover:text-primary uppercase tracking-wider"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            BACK TO CATALOGUE
          </Link>
        </div>

        {error && (
          <div className="border border-error bg-[#121215] p-gutter-md rounded-sm text-body-sm text-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-96 border border-outline bg-[#121215] rounded-sm d3-shimmer" />
        ) : !player ? (
          <div className="border border-outline bg-[#121215] p-gutter-xl rounded-sm text-center text-on-surface-muted">
            Player not found.
          </div>
        ) : (
          <>
            <D3Reveal delay={0} y={14}>
            <section className="bg-[#121215] border border-primary/60 rounded-sm grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              <div className="md:col-span-5 bg-[#0A0A0C] border-b md:border-b-0 md:border-r border-outline relative min-h-[340px] flex items-center justify-center overflow-hidden">
                {img ? (
                  <img
                    src={img}
                    alt={player.name}
                    className="w-full h-full object-cover object-top max-h-[520px]"
                  />
                ) : (
                  <span className="material-symbols-outlined text-display-xl text-outline">
                    person
                  </span>
                )}
                <span
                  className={`absolute top-3.5 left-3.5 px-3 py-1 rounded-sm uppercase font-label text-label-sm font-bold border ${
                    player.status === "LIVE"
                      ? "bg-primary border-primary text-on-primary"
                      : player.status === "SOLD"
                      ? "bg-success border-success text-on-success"
                      : "bg-[#0A0A0C]/90 border-outline text-on-surface"
                  }`}
                >
                  {player.status === "PENDING" ? "UPCOMING" : player.status}
                </span>
              </div>

              <div className="md:col-span-7 p-6 lg:p-8 flex flex-col justify-between gap-6">
                <div>
                  <span className="text-label-sm italic font-semibold text-primary uppercase tracking-[0.2em] block mb-1">
                    IBL PLAYER PROFILE
                  </span>
                  <div className="flex items-baseline justify-between gap-4 border-b border-outline pb-4">
                    <h1 className="font-headline italic text-display-md-mobile md:text-display-lg text-on-surface uppercase">
                      {player.name}
                    </h1>
                    <span className="font-headline text-display-md text-primary tabular-nums">
                      {player.jerseyNo !== null ? `#${player.jerseyNo}` : "—"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-5">
                    <div className="bg-[#0A0A0C] border border-primary/50 p-4 rounded-sm">
                      <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                        PRIMARY POSITION
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold">
                        {POSITION_LABEL[player.position]}
                      </span>
                    </div>
                    <div className="bg-[#0A0A0C] border border-outline p-4 rounded-sm">
                      <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                        SECONDARY
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold">
                        {player.secondaryPosition ? POSITION_LABEL[player.secondaryPosition] : "—"}
                      </span>
                    </div>
                    <div className="bg-[#0A0A0C] border border-outline p-4 rounded-sm">
                      <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                        HEIGHT
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold tabular-nums">
                        {player.heightCm ? `${player.heightCm} cm` : "—"}
                      </span>
                    </div>
                    <div className="bg-[#0A0A0C] border border-primary/50 p-4 rounded-sm">
                      <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                        BASE PRICE
                      </span>
                      <span className="font-headline text-headline-md text-primary tabular-nums">
                        {formatMoney(player.basePrice)}
                      </span>
                    </div>
                    <div className="bg-[#0A0A0C] border border-outline p-4 rounded-sm col-span-2">
                      <span className="text-[10px] text-on-surface-muted uppercase block tracking-wider">
                        ACQUISITION STATUS
                      </span>
                      {purchase ? (
                        <span className="text-title-lg text-success font-semibold tabular-nums">
                          SOLD to{" "}
                          <Link
                            href={`/team?teamId=${purchase.team.id}`}
                            className="underline hover:text-on-surface"
                          >
                            {purchase.team.name}
                          </Link>{" "}
                          • {formatMoney(purchase.amount)}
                        </span>
                      ) : (
                        <span className="text-title-lg text-on-surface font-semibold">
                          {player.status === "LIVE"
                            ? "Currently on the block"
                            : player.status === "UNSOLD"
                            ? "Passed unsold"
                            : "Awaiting auction turn"}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {player.status === "LIVE" && (
                  <div>
                    <Link
                      href="/auction"
                      className="inline-flex items-center gap-2 bg-primary text-on-primary px-7 py-3 rounded-sm font-label text-label-md font-bold uppercase hover:bg-burnt-orange hover:text-on-primary-container"
                    >
                      <span className="material-symbols-outlined text-title-md">gavel</span>
                      OPEN LIVE BIDDING
                    </Link>
                  </div>
                )}
              </div>
            </section>
            </D3Reveal>

            {/* Bid History */}
            <D3Reveal delay={80} y={14}>
            <section className="bg-[#121215] border border-primary/50 rounded-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-outline flex items-center justify-between bg-[#0F0F12]">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[18px]">
                    history
                  </span>
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    BID HISTORY
                  </h2>
                </div>
                <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
                  {player.bids?.length || 0} BIDS
                </span>
              </div>
              <div className="divide-y divide-outline-variant">
                {!player.bids?.length ? (
                  <div className="p-8 text-center text-label-sm uppercase text-on-surface-muted">
                    No bids have been placed on this player.
                  </div>
                ) : (
                  player.bids.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`d3-row-enter px-4 py-3 flex items-center justify-between ${
                        idx === 0 ? "bg-surface-container" : ""
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`px-2 py-0.5 rounded-sm uppercase text-[10px] font-bold ${
                            idx === 0
                              ? "bg-primary text-on-primary"
                              : "bg-surface-container-high text-on-surface-muted"
                          }`}
                        >
                          {idx === 0 ? "HIGHEST" : "BID"}
                        </span>
                        <span className="text-body-sm text-on-surface font-semibold">
                          {b.team?.name || "Team"}
                        </span>
                      </div>
                      <div className="flex items-center gap-5">
                        <span className="text-body-sm text-on-surface-muted tabular-nums">
                          {formatRelativeTime(b.createdAt)}
                        </span>
                        <span className="text-title-md text-on-surface font-semibold tabular-nums">
                          {formatMoney(b.amount)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>
            </D3Reveal>
          </>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
