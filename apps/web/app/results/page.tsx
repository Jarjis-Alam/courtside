'use client';
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import { D3Odometer, D3Reveal } from "@/components/D3Motion";
import {
  AUCTION_ID,
  POSITION_LABEL,
  ResultsResponse,
  SOCKET_URL,
  apiFetch,
  formatMoney,
} from "@/lib/courtside";

export default function ResultsPage() {
  const [data, setData] = useState<ResultsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadResults = useCallback(() => {
    apiFetch<ResultsResponse>(`/auctions/${AUCTION_ID}/results`)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadResults();
    const socket: Socket = io(SOCKET_URL);
    socket.on("connect", () => {
      socket.emit("auction:join", AUCTION_ID);
    });
    socket.on("auction:closed", loadResults);
    socket.on("auction:status", loadResults);
    socket.on("auction:snapshot", loadResults);
    socket.on("auction:player", loadResults);
    return () => {
      socket.disconnect();
    };
  }, [loadResults]);

  const exportCsv = () => {
    if (!data) return;
    const rows = [
      ["Player", "Jersey", "Position", "Base Price", "Sold Price", "Team"],
      ...data.sold.map((s) => [
        s.player.name,
        s.player.jerseyNo !== null ? String(s.player.jerseyNo) : "",
        s.player.position,
        String(s.player.basePrice),
        String(s.amount),
        s.team.name,
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ibl-auction-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#0A0A0C] text-on-surface">
      <BroadcastHeader
        rightSlot={
          <button
            type="button"
            disabled={!data || data.sold.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 border border-primary/80 bg-[#121215] hover:bg-primary hover:text-on-primary text-primary px-gutter-md py-1.5 rounded-sm uppercase font-label text-label-sm font-bold disabled:opacity-40 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]">download</span>
            EXPORT CSV
          </button>
        }
      />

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
          <div className="flex items-center gap-4">
            <span
              className="w-1.5 h-16 md:h-20 bg-primary -skew-x-[12deg] shrink-0"
              aria-hidden="true"
            />
            <div>
              <span className="text-label-sm md:text-label-md italic font-semibold tracking-[0.22em] text-on-surface uppercase block">
                OFFICIAL DRAFT LEDGER
              </span>
              <h1 className="font-headline italic text-[40px] sm:text-[52px] md:text-[64px] leading-[0.92] uppercase mt-1">
                <span className="text-on-surface">AUCTION </span>
                <span className="text-primary">RESULTS</span>
              </h1>
              <p className="text-body-sm md:text-body-md text-on-surface-muted mt-1.5">
                Live sold player records, unsold list, team expenditure, and final rosters.
              </p>
            </div>
          </div>

          <span className="border border-primary/60 bg-[#121215] px-3 py-1.5 rounded-sm text-label-sm uppercase text-primary font-bold">
            {data?.auction.status || "—"}
          </span>
        </div>
      </section>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-6 md:py-8 flex flex-col gap-6 pb-24 md:pb-10">
        {error && (
          <div className="border border-error bg-[#121215] p-gutter-md rounded-sm text-body-sm text-error">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="border border-outline bg-[#121215] p-gutter-xl rounded-sm text-center text-on-surface-muted d3-shimmer">
            Loading auction results…
          </div>
        ) : (
          <>
            {/* 4 Orange-Bordered KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <D3Reveal delay={0}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    verified
                  </span>
                  <div>
                    <span className="font-headline text-[38px] leading-none text-success tabular-nums block">
                      <D3Odometer value={data.sold.length} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      PLAYERS SOLD
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={55}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    hourglass_empty
                  </span>
                  <div>
                    <span className="font-headline text-[38px] leading-none text-on-surface-muted tabular-nums block">
                      <D3Odometer value={data.unsold.length} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      UNSOLD
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={110}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    database
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-primary tabular-nums block truncate">
                      <D3Odometer value={data.totalSpent} format={formatMoney} />
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      TOTAL SPENT
                    </span>
                  </div>
                </div>
              </D3Reveal>

              <D3Reveal delay={165}>
                <div className="d3-card-lift bg-[#121215] border border-primary/70 px-5 py-4 rounded-sm flex items-center gap-4 h-full">
                  <span className="material-symbols-outlined text-primary text-[34px] shrink-0">
                    emoji_events
                  </span>
                  <div className="min-w-0">
                    <span className="font-headline text-[34px] leading-none text-on-surface tabular-nums block truncate">
                      {data.sold[0] ? <D3Odometer value={data.sold[0].amount} format={formatMoney} /> : "—"}
                    </span>
                    <span className="text-label-sm uppercase tracking-[0.12em] text-on-surface-muted block mt-1">
                      TOP SALE
                    </span>
                  </div>
                </div>
              </D3Reveal>
            </section>

            {/* Sold Players Table */}
            <section className="border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-primary text-[18px]">gavel</span>
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    SOLD PLAYERS
                  </h2>
                </div>
                <span className="text-[10px] text-on-surface-muted uppercase tabular-nums">
                  {data.sold.length} RECORDS
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                    <tr>
                      <th className="px-4 py-2.5">PLAYER</th>
                      <th className="px-4 py-2.5">POS</th>
                      <th className="px-4 py-2.5">WINNING TEAM</th>
                      <th className="px-4 py-2.5 text-right">BASE PRICE</th>
                      <th className="px-4 py-2.5 text-right">FINAL PRICE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {data.sold.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-10 text-center text-label-sm uppercase text-on-surface-muted"
                        >
                          No players have been sold yet.
                        </td>
                      </tr>
                    ) : (
                      data.sold.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-container">
                          <td className="px-4 py-3 text-body-md text-on-surface font-semibold">
                            <Link href={`/players/${s.player.id}`} className="hover:text-primary">
                              {s.player.name}
                              {s.player.jerseyNo !== null ? ` (#${s.player.jerseyNo})` : ""}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface-muted">
                            {POSITION_LABEL[s.player.position]}
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface">
                            <Link href={`/team?teamId=${s.team.id}`} className="hover:text-primary">
                              {s.team.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                            {formatMoney(s.player.basePrice)}
                          </td>
                          <td className="px-4 py-3 text-body-md text-success font-semibold text-right tabular-nums">
                            {formatMoney(s.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Team Expenditure & Unsold */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <section className="lg:col-span-7 border border-primary/50 bg-[#121215] rounded-sm overflow-x-auto">
                <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12]">
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    TEAM EXPENDITURE REPORT
                  </h2>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-[#0A0A0C] border-b border-outline text-[10px] text-on-surface-muted uppercase">
                    <tr>
                      <th className="px-4 py-2.5">TEAM</th>
                      <th className="px-4 py-2.5 text-right">PLAYERS</th>
                      <th className="px-4 py-2.5 text-right">SPENT</th>
                      <th className="px-4 py-2.5 text-right">LEFT</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {data.teamSummaries.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-8 text-center text-label-sm uppercase text-on-surface-muted"
                        >
                          No teams registered yet.
                        </td>
                      </tr>
                    ) : (
                      data.teamSummaries.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-3 text-body-sm font-semibold text-on-surface">
                            <Link href={`/team?teamId=${t.id}`} className="hover:text-primary">
                              {t.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                            {t.playerCount} / {data.auction.squadLimit}
                          </td>
                          <td className="px-4 py-3 text-body-sm text-on-surface text-right tabular-nums">
                            {formatMoney(t.totalSpent)}
                          </td>
                          <td className="px-4 py-3 text-body-sm text-primary font-semibold text-right tabular-nums">
                            {formatMoney(t.purse)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </section>

              <section className="lg:col-span-5 border border-primary/50 bg-[#121215] rounded-sm overflow-hidden">
                <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12]">
                  <h2 className="font-headline italic text-headline-sm text-on-surface uppercase tracking-wider">
                    UNSOLD PLAYERS ({data.unsold.length})
                  </h2>
                </div>
                <div className="divide-y divide-outline-variant">
                  {data.unsold.length === 0 ? (
                    <div className="p-6 text-label-sm uppercase text-on-surface-muted text-center">
                      No unsold players.
                    </div>
                  ) : (
                    data.unsold.map((p) => (
                      <div key={p.id} className="px-4 py-3 flex items-center justify-between">
                        <div>
                          <Link
                            href={`/players/${p.id}`}
                            className="text-body-sm font-semibold text-on-surface hover:text-primary"
                          >
                            {p.name}
                          </Link>
                          <span className="block text-[11px] text-on-surface-muted">
                            {POSITION_LABEL[p.position]}
                          </span>
                        </div>
                        <span className="text-body-sm text-on-surface-muted tabular-nums">
                          Base {formatMoney(p.basePrice)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Final Team Rosters */}
            {data.teamSummaries.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-3 border-b border-outline pb-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-primary text-[20px]">
                      shield
                    </span>
                    <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">
                      FINAL TEAM ROSTERS
                    </h2>
                  </div>
                  <span className="text-label-sm text-on-surface-muted uppercase tabular-nums">
                    {data.teamSummaries.length} CLUBS
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {data.teamSummaries.map((t, idx) => (
                    <D3Reveal key={t.id} delay={idx * 45}>
                    <div
                      className="d3-card-lift border border-primary/50 bg-[#121215] rounded-sm overflow-hidden flex flex-col h-full"
                    >
                      <div className="px-4 py-2.5 border-b border-outline bg-[#0F0F12] flex items-center justify-between gap-2">
                        <Link
                          href={`/team?teamId=${t.id}`}
                          className="font-headline italic text-headline-sm text-on-surface uppercase hover:text-primary truncate"
                        >
                          {t.name}
                        </Link>
                        <span className="text-label-sm text-primary uppercase tabular-nums shrink-0">
                          {formatMoney(t.purse)} LEFT
                        </span>
                      </div>
                      <div className="divide-y divide-outline-variant flex-1">
                        {!t.roster || t.roster.length === 0 ? (
                          <div className="p-5 text-label-sm uppercase text-on-surface-muted text-center">
                            No players acquired.
                          </div>
                        ) : (
                          t.roster.map((r) => (
                            <div
                              key={r.purchaseId}
                              className="px-4 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <Link
                                  href={`/players/${r.playerId}`}
                                  className="text-body-sm font-semibold text-on-surface hover:text-primary truncate block"
                                >
                                  {r.name}
                                  {r.jerseyNo !== null ? ` (#${r.jerseyNo})` : ""}
                                </Link>
                                <span className="text-[10px] text-on-surface-muted uppercase">
                                  {r.position}
                                </span>
                              </div>
                              <span className="text-body-sm text-success font-semibold tabular-nums shrink-0">
                                {formatMoney(r.amount)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                    </D3Reveal>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <BroadcastFooter />
      <MobileBottomNav />
    </div>
  );
}
