'use client';
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
  PlayerPosition,
  PlayerRecord,
  PlayerStatus,
  SOCKET_URL,
  apiFetch,
  formatMoney,
  resolveMediaUrl,
} from "@/lib/courtside";

type SortOption = "name" | "price_desc" | "price_asc" | "jersey";

export default function PlayerCataloguePage() {
  const [players, setPlayers] = useState<PlayerRecord[]>([]);
  const [snap, setSnap] = useState<AuctionSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [posFilter, setPosFilter] = useState<"ALL" | PlayerPosition>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PlayerStatus>("ALL");
  const [sortBy, setSortBy] = useState<SortOption>("name");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [cat, snapshot] = await Promise.all([
        apiFetch<PlayerRecord[]>(`/auctions/${AUCTION_ID}/catalogue`),
        apiFetch<AuctionSnapshot>(`/auctions/${AUCTION_ID}`).catch(() => null),
      ]);
      setPlayers(Array.isArray(cat) ? cat : []);
      if (snapshot) setSnap(snapshot);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const socket: Socket = io(SOCKET_URL);
    socket.on("connect", () => {
      socket.emit("auction:join", AUCTION_ID);
    });
    socket.on("auction:snapshot", loadData);
    socket.on("auction:player", loadData);
    socket.on("auction:closed", loadData);
    socket.on("auction:status", loadData);
    return () => {
      socket.disconnect();
    };
  }, [loadData]);

  const distinctPositions = useMemo(() => {
    return new Set(players.map((p) => p.position)).size;
  }, [players]);

  const upcomingCount = useMemo(() => {
    return players.filter((p) => p.status === "PENDING").length;
  }, [players]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = players.filter((p) => {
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

    return [...list].sort((a, b) => {
      if (sortBy === "price_desc") return b.basePrice - a.basePrice;
      if (sortBy === "price_asc") return a.basePrice - b.basePrice;
      if (sortBy === "jersey") return (a.jerseyNo ?? 999) - (b.jerseyNo ?? 999);
      return a.name.localeCompare(b.name);
    });
  }, [players, posFilter, statusFilter, sortBy, search]);

  const statusText = snap?.status || "STANDBY";

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        rightSlot={
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-2 border border-outline bg-[#121215] px-3 py-1.5 rounded-sm">
              <D3LiveDot active={statusText === "LIVE"} />
              <span className="text-label-sm font-label text-on-surface uppercase tabular-nums">
                {statusText}
              </span>
            </div>
            <Link
              href="/auction"
              className="inline-flex items-center justify-center gap-1.5 border border-primary/80 bg-[#121215] hover:bg-primary hover:text-on-primary text-primary px-gutter-md py-1.5 rounded-sm uppercase tracking-wider font-label text-label-sm font-bold transition-colors whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                person
              </span>
              <span>ENTER AUCTION</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        }
      />

      {/* Hero Banner Strip */}
      <section className="relative overflow-hidden border-b border-outline bg-[#0A0A0C]">
        <img
          src="/images/hero-court.png"
          alt="Intra Basketball League arena"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[75%_25%] opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,12,0.96)_0%,rgba(10,10,12,0.88)_45%,rgba(10,10,12,0.35)_100%)]"
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 md:px-gutter-xl py-8 md:py-10 flex items-center gap-4">
          <span
            className="w-1.5 h-16 md:h-20 bg-primary -skew-x-[12deg] shrink-0"
            aria-hidden="true"
          />
          <div>
            <span className="text-label-sm md:text-label-md italic font-semibold tracking-[0.22em] text-on-surface uppercase block">
              PLAYER CATALOGUE
            </span>
            <h1 className="font-headline italic text-[40px] sm:text-[52px] md:text-[64px] leading-[0.92] uppercase mt-1">
              <span className="text-on-surface">ALL REGISTERED </span>
              <span className="text-primary">PLAYERS</span>
            </h1>
            <p className="text-body-sm md:text-body-md text-on-surface-muted mt-1.5">
              Browse the complete list of eligible players for the IBL Player Auction.
            </p>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-6 md:py-8 flex flex-col gap-6 pb-24 md:pb-10">
        {/* 4 Orange-Bordered KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <D3Reveal delay={0}>
            <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
              <span
                className="material-symbols-outlined text-primary text-[34px] shrink-0"
                aria-hidden="true"
              >
                groups
              </span>
              <div className="min-w-0">
                <span className="font-headline text-[38px] leading-none text-on-surface tabular-nums block">
                  <D3Odometer value={players.length} />
                </span>
                <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                  TOTAL PLAYERS
                </span>
              </div>
            </div>
          </D3Reveal>

          <D3Reveal delay={55}>
            <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
              <span
                className="material-symbols-outlined text-primary text-[34px] shrink-0"
                aria-hidden="true"
              >
                checkroom
              </span>
              <div className="min-w-0">
                <span className="font-headline text-[38px] leading-none text-on-surface tabular-nums block">
                  <D3Odometer value={distinctPositions} />
                </span>
                <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                  POSITIONS
                </span>
              </div>
            </div>
          </D3Reveal>

          <D3Reveal delay={110}>
            <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
              <span
                className="material-symbols-outlined text-primary text-[34px] shrink-0"
                aria-hidden="true"
              >
                layers
              </span>
              <div className="min-w-0">
                <span className="font-headline text-[38px] leading-none text-on-surface tabular-nums block">
                  <D3Odometer value={upcomingCount} />
                </span>
                <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                  UPCOMING
                </span>
              </div>
            </div>
          </D3Reveal>

          <D3Reveal delay={165}>
            <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
              <span
                className="material-symbols-outlined text-primary text-[34px] shrink-0"
                aria-hidden="true"
              >
                shield
              </span>
              <div className="min-w-0">
                <span className="font-headline text-[38px] leading-none text-on-surface tabular-nums block">
                  <D3Odometer value={snap?.teams.length ?? 0} />
                </span>
                <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                  TEAMS REGISTERED
                </span>
              </div>
            </div>
          </D3Reveal>
        </section>

        {/* Search & Dropdown Filter Bar */}
        <section className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <label className="md:col-span-5 relative flex items-center">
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
              placeholder="Search player by name, pos or #jersey…"
              className="w-full bg-[#121215] border border-outline text-on-surface placeholder-on-surface-muted pl-10 pr-3 py-2.5 rounded-sm text-body-sm focus:border-primary focus:outline-none"
            />
          </label>

          <label className="md:col-span-2 flex items-center relative">
            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value as "ALL" | PlayerPosition)}
              aria-label="Filter by position"
              className="w-full bg-[#121215] border border-outline text-on-surface px-3 py-2.5 rounded-sm text-body-sm focus:border-primary focus:outline-none"
            >
              <option value="ALL">All Positions</option>
              {POSITIONS.map((pos) => (
                <option key={pos} value={pos}>
                  {POSITION_LABEL[pos]}
                </option>
              ))}
            </select>
          </label>

          <label className="md:col-span-2 flex items-center relative">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as "ALL" | PlayerStatus)}
              aria-label="Filter by status"
              className="w-full bg-[#121215] border border-outline text-on-surface px-3 py-2.5 rounded-sm text-body-sm focus:border-primary focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="LIVE">Live</option>
              <option value="PENDING">Upcoming</option>
              <option value="SOLD">Sold</option>
              <option value="UNSOLD">Unsold</option>
            </select>
          </label>

          <label className="md:col-span-3 flex items-center relative">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort players"
              className="w-full bg-[#121215] border border-outline text-on-surface px-3 py-2.5 rounded-sm text-body-sm focus:border-primary focus:outline-none"
            >
              <option value="name">Sort: Name (A–Z)</option>
              <option value="price_desc">Sort: Base Price (High–Low)</option>
              <option value="price_asc">Sort: Base Price (Low–High)</option>
              <option value="jersey">Sort: Jersey #</option>
            </select>
          </label>
        </section>

        {error && (
          <div className="border border-error bg-[#121215] p-gutter-md rounded-sm text-body-sm text-error">
            {error}
          </div>
        )}

        {/* Loading / Empty / Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-80 bg-[#121215] border border-outline rounded-sm d3-shimmer"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <section className="relative overflow-hidden border border-outline bg-[#0F0F12] rounded-sm min-h-[320px] flex flex-col items-center justify-center p-8 text-center">
            <img
              src="/images/hero-court.png"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-bottom opacity-25"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(10,10,12,0.85)_0%,rgba(10,10,12,0.65)_60%,rgba(10,10,12,0.85)_100%)]"
            />
            <div className="relative z-10 flex flex-col items-center gap-3">
              <span className="material-symbols-outlined text-[48px] text-on-surface-muted">
                groups
              </span>
              <h2 className="font-headline italic text-headline-lg text-on-surface uppercase tracking-wider">
                NO PLAYERS FOUND
              </h2>
              <p className="text-body-sm text-on-surface-muted max-w-md">
                {players.length === 0
                  ? "No players have been added to the catalogue yet."
                  : "No players match your current search or filter criteria."}
              </p>
              {players.length === 0 ? (
                <Link
                  href="/admin"
                  className="mt-2 inline-flex items-center gap-2 bg-primary text-on-primary px-6 py-2.5 rounded-sm font-label text-label-md font-bold uppercase tracking-wider hover:bg-burnt-orange hover:text-on-primary-container"
                >
                  <span className="material-symbols-outlined text-[18px]">upload</span>
                  <span>ADD PLAYERS (ADMIN)</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPosFilter("ALL");
                    setStatusFilter("ALL");
                  }}
                  className="mt-2 border border-primary text-primary px-5 py-2 rounded-sm font-label text-label-sm uppercase hover:bg-primary hover:text-on-primary transition-colors"
                >
                  CLEAR FILTERS
                </button>
              )}
            </div>
          </section>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 items-stretch">
            {filtered.map((p, idx) => {
              const img = resolveMediaUrl(p.photoUrl);
              const purchase = p.purchases?.[0];
              const isLive = p.status === "LIVE";
              const isSold = p.status === "SOLD";
              const isUnsold = p.status === "UNSOLD";

              return (
                <D3Reveal key={p.id} delay={Math.min(idx, 7) * 40}>
                  <Link
                    href={`/players/${p.id}`}
                    className={`group d3-card-lift bg-[#121215] border rounded-sm overflow-hidden flex flex-col h-full hover:border-primary ${
                      isLive ? "border-primary" : "border-outline"
                    }`}
                  >
                    <div className="aspect-[3/4] bg-[#0A0A0C] border-b border-outline relative overflow-hidden flex items-center justify-center">
                      {img ? (
                        <img
                          src={img}
                          alt={p.name}
                          className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                        />
                      ) : (
                        <span className="material-symbols-outlined text-display-md text-outline">
                          person
                        </span>
                      )}

                      <span
                        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-sm uppercase font-label text-[10px] font-bold tracking-widest border ${
                          isLive
                            ? "bg-primary border-primary text-on-primary"
                            : isSold
                            ? "bg-success border-success text-on-success"
                            : isUnsold
                            ? "bg-surface-container-highest border-outline text-on-surface-muted"
                            : "bg-[#0A0A0C]/90 border-outline text-on-surface"
                        }`}
                      >
                        {isSold && purchase
                          ? `SOLD • ${purchase.team.shortName}`
                          : p.status === "PENDING"
                          ? "UPCOMING"
                          : p.status}
                      </span>

                      {p.jerseyNo !== null && (
                        <span className="absolute bottom-1.5 right-2.5 font-headline text-[38px] leading-none text-on-surface/90 tabular-nums">
                          #{p.jerseyNo}
                        </span>
                      )}
                    </div>

                    <div className="p-4 flex flex-col gap-1.5 mt-auto">
                      <span className="text-[10px] text-primary uppercase tracking-[0.16em]">
                        {POSITION_LABEL[p.position]}
                      </span>
                      <h2 className="font-headline text-headline-md text-on-surface uppercase truncate group-hover:text-primary transition-colors">
                        {p.name}
                      </h2>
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
          </section>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
