'use client';
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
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
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        rightSlot={
          <Link
            href="/auction"
            className="inline-flex items-center justify-center bg-primary text-on-primary px-gutter-md py-2.5 rounded-sm uppercase tracking-wider font-label text-label-lg hover:bg-burnt-orange hover:text-on-primary-container transition-colors duration-state-change"
          >
            LIVE ROOM
          </Link>
        }
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-lg pb-24 md:pb-gutter-xl">
        <div>
          <Link
            href="/players"
            className="inline-flex items-center gap-gutter-xs text-label-md text-on-surface-muted hover:text-primary uppercase"
          >
            <span className="material-symbols-outlined text-title-md">arrow_back</span>
            BACK TO CATALOGUE
          </Link>
        </div>

        {error && (
          <div className="border border-error bg-surface-container-low p-gutter-md text-body-sm text-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-96 border border-outline bg-surface-container-low rounded-sm" />
        ) : !player ? (
          <div className="border border-outline bg-surface-container-low p-gutter-xl rounded-sm text-center text-on-surface-muted">
            Player not found.
          </div>
        ) : (
          <>
            <section className="bg-surface-container-low border border-outline rounded-sm grid grid-cols-1 md:grid-cols-12 overflow-hidden">
              <div className="md:col-span-5 bg-surface-container-lowest border-b md:border-b-0 md:border-r border-outline relative min-h-[360px] flex items-center justify-center">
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
                  className={`absolute top-gutter-md left-gutter-md px-3 py-1.5 rounded-sm uppercase font-label text-label-md border ${
                    player.status === "LIVE"
                      ? "bg-surface-container-lowest border-primary text-primary"
                      : player.status === "SOLD"
                      ? "bg-success border-success text-on-success"
                      : "bg-surface-container-highest border-outline text-on-surface"
                  }`}
                >
                  {player.status === "PENDING" ? "UPCOMING" : player.status}
                </span>
              </div>

              <div className="md:col-span-7 p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-lg">
                <div>
                  <span className="text-label-md text-primary uppercase block mb-gutter-xs">
                    PLAYER PROFILE
                  </span>
                  <div className="flex items-baseline justify-between gap-gutter-md border-b border-outline pb-gutter-md">
                    <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface uppercase">
                      {player.name}
                    </h1>
                    <span className="font-headline text-display-md text-primary tabular-nums">
                      {player.jerseyNo !== null ? `#${player.jerseyNo}` : "—"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-md mt-gutter-lg">
                    <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        PRIMARY POSITION
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold">
                        {POSITION_LABEL[player.position]}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        SECONDARY POSITION
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold">
                        {player.secondaryPosition ? POSITION_LABEL[player.secondaryPosition] : "—"}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        HEIGHT
                      </span>
                      <span className="text-title-lg text-on-surface font-semibold tabular-nums">
                        {player.heightCm ? `${player.heightCm} cm` : "—"}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        BASE PRICE
                      </span>
                      <span className="text-title-lg text-primary font-semibold tabular-nums">
                        {formatMoney(player.basePrice)}
                      </span>
                    </div>
                    <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm col-span-2">
                      <span className="text-label-sm text-on-surface-muted uppercase block">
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
                      className="inline-flex items-center gap-gutter-sm bg-primary text-on-primary px-gutter-xl py-3 rounded-sm font-label text-label-lg uppercase hover:bg-burnt-orange hover:text-on-primary-container"
                    >
                      <span className="material-symbols-outlined text-title-md">gavel</span>
                      OPEN LIVE BIDDING
                    </Link>
                  </div>
                )}
              </div>
            </section>

            {/* Bid History */}
            <section className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
              <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
                <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                  BID HISTORY
                </h2>
                <span className="text-label-sm text-on-surface-muted uppercase tabular-nums">
                  {player.bids?.length || 0} BIDS
                </span>
              </div>
              <div className="divide-y divide-outline-variant">
                {!player.bids?.length ? (
                  <div className="p-gutter-lg text-center text-body-sm text-on-surface-muted">
                    No bids have been placed on this player.
                  </div>
                ) : (
                  player.bids.map((b, idx) => (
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
                              ? "bg-primary text-on-primary"
                              : "bg-surface-container-high text-on-surface-muted"
                          }`}
                        >
                          {idx === 0 ? "HIGHEST" : "BID"}
                        </span>
                        <span className="text-body-md text-on-surface font-semibold">
                          {b.team?.name || "Team"}
                        </span>
                      </div>
                      <div className="flex items-center gap-gutter-lg">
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
          </>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
