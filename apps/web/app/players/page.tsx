'use client';
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import {
  AUCTION_ID,
  POSITIONS,
  POSITION_LABEL,
  PlayerPosition,
  PlayerRecord,
  PlayerStatus,
  apiFetch,
  formatMoney,
  resolveMediaUrl,
} from "@/lib/courtside";

export default function PlayerCataloguePage() {
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [posFilter, setPosFilter] = useState<"ALL" | PlayerPosition>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PlayerStatus>("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    apiFetch<PlayerRecord[]>(`/auctions/${AUCTION_ID}/catalogue`)
      .then(setPlayers)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (posFilter !== "ALL" && p.position !== posFilter) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        POSITION_LABEL[p.position].toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        (p.jerseyNo !== null && `#${p.jerseyNo}`.includes(q)) ||
        (p.jerseyNo !== null && String(p.jerseyNo).includes(q))
      );
    });
  }, [players, posFilter, statusFilter, search]);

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
        {/* Page Title & Search */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
          <div>
            <span className="text-label-md text-primary uppercase block mb-gutter-xs">
              REGISTERED DRAFT POOL
            </span>
            <h1 className="font-headline text-display-md-mobile md:text-display-md text-on-surface uppercase">
              PLAYER CATALOGUE
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <label className="relative flex items-center w-full sm:w-72">
              <span
                className="material-symbols-outlined text-on-surface-muted absolute left-3 text-title-md pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or #jersey"
                className="w-full bg-surface-container-lowest border border-outline text-on-surface placeholder-on-surface-muted pl-10 pr-3 py-2.5 rounded-sm text-body-md focus:border-primary focus:outline-none"
              />
            </label>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | PlayerStatus)}
              aria-label="Filter by status"
              className="bg-surface-container-lowest border border-outline text-on-surface px-3 py-2.5 rounded-sm text-label-md uppercase focus:border-primary focus:outline-none"
            >
              <option value="ALL">ALL STATUS</option>
              <option value="LIVE">LIVE</option>
              <option value="PENDING">UPCOMING</option>
              <option value="SOLD">SOLD</option>
              <option value="UNSOLD">UNSOLD</option>
            </select>
          </div>
        </section>

        {/* Position Filter Tabs */}
        <div role="tablist" aria-label="Position filter" className="flex flex-wrap items-center border-b border-outline gap-gutter-lg">
          <button
            role="tab"
            aria-selected={posFilter === "ALL"}
            onClick={() => setPosFilter("ALL")}
            className={`pb-3 border-b-2 uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ${
              posFilter === "ALL"
                ? "border-primary text-on-surface"
                : "border-transparent text-on-surface-muted hover:text-on-surface"
            }`}
          >
            ALL POSITIONS
          </button>
          {POSITIONS.map((pos) => (
            <button
              key={pos}
              role="tab"
              aria-selected={posFilter === pos}
              onClick={() => setPosFilter(pos)}
              className={`pb-3 border-b-2 uppercase tracking-wider font-label text-label-lg transition-colors duration-state-change ${
                posFilter === pos
                  ? "border-primary text-on-surface"
                  : "border-transparent text-on-surface-muted hover:text-on-surface"
              }`}
            >
              {POSITION_LABEL[pos]}
            </button>
          ))}
        </div>

        {error && (
          <div className="border border-error bg-surface-container-low p-gutter-md text-body-sm text-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-80 bg-surface-container-low border border-outline rounded-sm" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="border border-outline bg-surface-container-low p-gutter-xl rounded-sm text-center text-body-md text-on-surface-muted">
            No players match your current filters.
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-lg items-stretch">
            {filtered.map((p) => {
              const img = resolveMediaUrl(p.photoUrl);
              const purchase = p.purchases?.[0];
              const isLive = p.status === "LIVE";
              const isSold = p.status === "SOLD";
              const isUnsold = p.status === "UNSOLD";

              return (
                <Link
                  key={p.id}
                  href={`/players/${p.id}`}
                  className={`bg-surface-container-low border rounded-sm overflow-hidden flex flex-col h-full transition-colors duration-state-change hover:border-primary ${
                    isLive ? "border-primary" : "border-outline"
                  }`}
                >
                  <div className="aspect-[4/3] bg-surface-container-lowest border-b border-outline relative overflow-hidden flex items-center justify-center">
                    {img ? (
                      <img
                        src={img}
                        alt={p.name}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="material-symbols-outlined text-display-md text-outline">
                        person
                      </span>
                    )}

                    <span
                      className={`absolute top-gutter-sm right-gutter-sm px-gutter-sm py-1 rounded-sm uppercase font-label text-label-md border ${
                        isLive
                          ? "bg-surface-container-lowest border-primary text-primary"
                          : isSold
                          ? "bg-success border-success text-on-success"
                          : isUnsold
                          ? "bg-surface-container-highest border-outline text-on-surface-muted"
                          : "bg-surface-container-highest border-outline text-on-surface"
                      }`}
                    >
                      {isSold && purchase
                        ? `SOLD • ${formatMoney(purchase.amount)}`
                        : p.status === "PENDING"
                        ? "UPCOMING"
                        : p.status}
                    </span>
                  </div>

                  <header className="p-gutter-md border-b border-outline-variant flex items-baseline justify-between gap-gutter-sm">
                    <h2 className="font-headline text-headline-md text-on-surface uppercase truncate">
                      {p.name}
                    </h2>
                    <span className="font-headline text-headline-md text-primary tabular-nums shrink-0">
                      {p.jerseyNo !== null ? `#${p.jerseyNo}` : "—"}
                    </span>
                  </header>

                  <div className="p-gutter-md flex items-center justify-between gap-gutter-sm mt-auto">
                    <span className="text-label-md text-on-surface-muted uppercase">
                      {POSITION_LABEL[p.position]}
                    </span>
                    <span className="text-title-md text-on-surface font-semibold tabular-nums">
                      BASE {formatMoney(p.basePrice)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </section>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
