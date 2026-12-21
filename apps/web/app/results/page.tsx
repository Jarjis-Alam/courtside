'use client';
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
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
    a.download = "courtside-auction-results.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <BroadcastHeader
        rightSlot={
          <button
            type="button"
            disabled={!data || data.sold.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-gutter-xs bg-surface-container-high border border-outline hover:border-primary text-on-surface px-gutter-md py-2 rounded-sm uppercase font-label text-label-md disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-title-md">download</span>
            EXPORT CSV
          </button>
        }
      />

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl pb-24 md:pb-gutter-xl">
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md border-b border-outline pb-gutter-lg">
          <div>
            <span className="text-label-md text-primary uppercase block mb-gutter-xs">
              OFFICIAL LEDGER
            </span>
            <h1 className="font-headline text-display-md-mobile md:text-display-md text-on-surface uppercase">
              AUCTION RESULTS &amp; RECORDS
            </h1>
          </div>
          <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
            {data?.auction.status || "—"}
          </span>
        </section>

        {error && (
          <div className="border border-error bg-surface-container-low p-gutter-md text-body-sm text-error">
            {error}
          </div>
        )}

        {loading || !data ? (
          <div className="border border-outline bg-surface-container-low p-gutter-xl text-center text-on-surface-muted">
            Loading auction results…
          </div>
        ) : (
          <>
            {/* Summary KPIs */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  PLAYERS SOLD
                </span>
                <span className="font-headline text-display-md text-success tabular-nums">
                  {data.sold.length}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">UNSOLD</span>
                <span className="font-headline text-display-md text-on-surface-muted tabular-nums">
                  {data.unsold.length}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  TOTAL SPENT
                </span>
                <span className="font-headline text-display-md text-primary tabular-nums">
                  {formatMoney(data.totalSpent)}
                </span>
              </div>
              <div className="bg-surface-container-low border border-outline p-gutter-lg rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  TOP SALE
                </span>
                <span className="font-headline text-display-md text-on-surface tabular-nums">
                  {data.sold[0] ? formatMoney(data.sold[0].amount) : "—"}
                </span>
              </div>
            </section>

            {/* Sold Players Table */}
            <section>
              <div className="flex items-baseline justify-between mb-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface uppercase">
                  SOLD PLAYERS
                </h2>
                <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
                  {data.sold.length} RECORDS
                </span>
              </div>
              <div className="border border-outline bg-surface-container-low rounded-sm overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-surface-container-lowest border-b border-outline">
                    <tr>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        PLAYER
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        POS
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        WINNING TEAM
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase text-right">
                        BASE PRICE
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase text-right">
                        FINAL PRICE
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {data.sold.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-gutter-md py-10 text-center text-body-sm text-on-surface-muted"
                        >
                          No players have been sold yet.
                        </td>
                      </tr>
                    ) : (
                      data.sold.map((s) => (
                        <tr key={s.id} className="hover:bg-surface-container">
                          <td className="px-gutter-md py-3 text-body-md text-on-surface font-semibold">
                            <Link href={`/players/${s.player.id}`} className="hover:text-primary">
                              {s.player.name}
                              {s.player.jerseyNo !== null ? ` (#${s.player.jerseyNo})` : ""}
                            </Link>
                          </td>
                          <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted">
                            {POSITION_LABEL[s.player.position]}
                          </td>
                          <td className="px-gutter-md py-3 text-body-sm text-on-surface">
                            <Link href={`/team?teamId=${s.team.id}`} className="hover:text-primary">
                              {s.team.name}
                            </Link>
                          </td>
                          <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                            {formatMoney(s.player.basePrice)}
                          </td>
                          <td className="px-gutter-md py-3 text-body-md text-success font-semibold text-right tabular-nums">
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
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
              <section className="lg:col-span-7 border border-outline bg-surface-container-low rounded-sm overflow-x-auto">
                <div className="px-gutter-md py-3 border-b border-outline bg-surface-container-lowest">
                  <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                    TEAM EXPENDITURE REPORT
                  </h2>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-lowest border-b border-outline">
                    <tr>
                      <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                        TEAM
                      </th>
                      <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                        PLAYERS
                      </th>
                      <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                        SPENT
                      </th>
                      <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                        LEFT
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {data.teamSummaries.map((t) => (
                      <tr key={t.id}>
                        <td className="px-gutter-md py-3 text-body-sm font-semibold text-on-surface">
                          <Link href={`/team?teamId=${t.id}`} className="hover:text-primary">
                            {t.name}
                          </Link>
                        </td>
                        <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                          {t.playerCount} / {data.auction.squadLimit}
                        </td>
                        <td className="px-gutter-md py-3 text-body-sm text-on-surface text-right tabular-nums">
                          {formatMoney(t.totalSpent)}
                        </td>
                        <td className="px-gutter-md py-3 text-body-sm text-primary font-semibold text-right tabular-nums">
                          {formatMoney(t.purse)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="lg:col-span-5 border border-outline bg-surface-container-low rounded-sm overflow-hidden">
                <div className="px-gutter-md py-3 border-b border-outline bg-surface-container-lowest">
                  <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                    UNSOLD PLAYERS ({data.unsold.length})
                  </h2>
                </div>
                <div className="divide-y divide-outline-variant">
                  {data.unsold.length === 0 ? (
                    <div className="p-gutter-md text-body-sm text-on-surface-muted text-center">
                      No unsold players.
                    </div>
                  ) : (
                    data.unsold.map((p) => (
                      <div key={p.id} className="px-gutter-md py-3 flex items-center justify-between">
                        <div>
                          <Link
                            href={`/players/${p.id}`}
                            className="text-body-sm font-semibold text-on-surface hover:text-primary"
                          >
                            {p.name}
                          </Link>
                          <span className="block text-body-sm text-on-surface-muted">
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
            <section>
              <div className="flex items-baseline justify-between mb-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface uppercase">
                  FINAL TEAM ROSTERS
                </h2>
                <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
                  {data.teamSummaries.length} CLUBS
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                {data.teamSummaries.map((t) => (
                  <div
                    key={t.id}
                    className="border border-outline bg-surface-container-low rounded-sm overflow-hidden flex flex-col"
                  >
                    <div className="px-gutter-md py-3 border-b border-outline bg-surface-container-lowest flex items-center justify-between gap-2">
                      <Link
                        href={`/team?teamId=${t.id}`}
                        className="font-headline text-headline-sm text-on-surface uppercase hover:text-primary truncate"
                      >
                        {t.name}
                      </Link>
                      <span className="text-label-sm text-primary uppercase tabular-nums shrink-0">
                        {formatMoney(t.purse)} LEFT
                      </span>
                    </div>
                    <div className="divide-y divide-outline-variant flex-1">
                      {!t.roster || t.roster.length === 0 ? (
                        <div className="p-gutter-md text-body-sm text-on-surface-muted text-center">
                          No players acquired.
                        </div>
                      ) : (
                        t.roster.map((r) => (
                          <div
                            key={r.purchaseId}
                            className="px-gutter-md py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <Link
                                href={`/players/${r.playerId}`}
                                className="text-body-sm font-semibold text-on-surface hover:text-primary truncate block"
                              >
                                {r.name}
                                {r.jerseyNo !== null ? ` (#${r.jerseyNo})` : ""}
                              </Link>
                              <span className="text-label-sm text-on-surface-muted uppercase">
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
                ))}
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
