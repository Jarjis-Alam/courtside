'use client';
import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { io, Socket } from "socket.io-client";
import BroadcastHeader from "@/components/BroadcastHeader";
import BroadcastFooter from "@/components/BroadcastFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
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

  const loadTeamDetail = useCallback(
    (teamId: string) => {
      if (!teamId) return;
      setError(null);
      apiFetch<TeamDetailResponse>(`/auctions/${AUCTION_ID}/teams/${teamId}/public`)
        .then(setDetail)
        .catch((e) => setError(e.message));
    },
    []
  );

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
    <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 md:px-gutter-xl py-gutter-xl flex flex-col gap-gutter-xl pb-24 md:pb-gutter-xl">
      {/* Team Switcher */}
      {teams.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-outline pb-gutter-sm">
          <div className="flex flex-wrap gap-gutter-sm">
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTeam(t.id)}
                className={`px-gutter-md py-2 rounded-sm text-label-md uppercase font-label border transition-colors duration-state-change ${
                  selectedTeamId === t.id
                    ? "bg-primary border-primary text-on-primary"
                    : "bg-surface-container-low border-outline text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {t.shortName} • {t.name}
              </button>
            ))}
          </div>
          <Link href="/results" className="text-label-md text-primary uppercase hover:underline">
            FULL RESULTS →
          </Link>
        </div>
      )}

      {error && (
        <div className="border border-error bg-surface-container-low p-gutter-md text-body-sm text-error">
          {error}
        </div>
      )}

      {loading || !detail || !team || !auction ? (
        <div className="border border-outline bg-surface-container-low p-gutter-xl rounded-sm text-center text-body-md text-on-surface-muted">
          {loading ? "Loading team roster…" : "No teams registered yet."}
        </div>
      ) : (
        <>
          {/* Team Identity Header */}
          <section className="bg-surface-container-low border border-outline rounded-sm p-gutter-lg flex flex-col lg:flex-row lg:items-center justify-between gap-gutter-lg">
            <div className="flex items-center gap-gutter-lg min-w-0">
              <div className="w-16 h-16 shrink-0 bg-primary text-on-primary flex items-center justify-center font-headline text-headline-lg rounded-sm">
                {team.shortName.slice(0, 3)}
              </div>
              <div className="min-w-0">
                <span className="text-label-md text-primary uppercase block mb-gutter-xs">
                  FRANCHISE ROSTER &amp; PURSE
                </span>
                <h1 className="font-headline text-display-md-mobile md:text-display-md text-on-surface uppercase truncate">
                  {team.name}
                </h1>
                <p className="text-body-md text-on-surface-muted">
                  Captain: {captainNames} • {filledCount} of {squadLimit} Roster Slots Filled
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-md">
              <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  REMAINING PURSE
                </span>
                <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-primary tabular-nums">
                  {formatMoney(team.purse)}
                </span>
              </div>
              <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  TOTAL SPENT
                </span>
                <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                  {formatMoney(detail.totalSpent)}
                </span>
              </div>
              <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  STARTING CAP
                </span>
                <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                  {formatMoney(auction.startingPurse)}
                </span>
              </div>
              <div className="bg-surface-container-lowest border border-outline p-gutter-md rounded-sm">
                <span className="text-label-sm text-on-surface-muted uppercase block">
                  MAX LEGAL BID
                </span>
                <span className="font-headline text-headline-lg-mobile md:text-headline-lg text-on-surface tabular-nums">
                  {formatMoney(detail.maxLegalBid ?? team.purse)}
                </span>
              </div>
            </div>
          </section>

          {/* Position-Wise Squad Composition */}
          <section>
            <div className="flex items-baseline justify-between mb-gutter-md border-b border-outline-variant pb-gutter-sm">
              <h2 className="font-headline text-headline-md text-on-surface uppercase">
                POSITION-WISE SQUAD COMPOSITION
              </h2>
              <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
                {filledCount} ACQUIRED • {openSlots} OPEN
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-gutter-md">
              {POSITIONS.map((pos) => {
                const count = detail.byPosition[pos] ?? 0;
                return (
                  <div
                    key={pos}
                    className="bg-surface-container-low border border-outline p-gutter-md rounded-sm flex items-center justify-between"
                  >
                    <div>
                      <span className="text-label-sm text-on-surface-muted uppercase block">
                        {POSITION_LABEL[pos]}
                      </span>
                      <span className="font-headline text-headline-md text-on-surface tabular-nums">
                        {count}
                      </span>
                    </div>
                    <span
                      className={`px-2 py-1 rounded-sm uppercase text-label-sm ${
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

          {/* Acquired Roster & Ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
            <section className="lg:col-span-8">
              <div className="flex items-baseline justify-between mb-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface uppercase">
                  ACQUIRED PLAYER ROSTER
                </h2>
                <span className="text-label-md text-on-surface-muted uppercase tabular-nums">
                  {filledCount} SIGNED
                </span>
              </div>

              <div className="border border-outline bg-surface-container-low rounded-sm overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead className="bg-surface-container-lowest border-b border-outline">
                    <tr>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        JERSEY
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        PLAYER
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase">
                        POSITION
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase text-right">
                        BASE PRICE
                      </th>
                      <th className="px-gutter-md py-3 text-label-md text-on-surface-muted uppercase text-right">
                        SOLD PRICE
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {team.purchases.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-gutter-md py-10 text-center text-body-sm text-on-surface-muted"
                        >
                          No players acquired yet.
                        </td>
                      </tr>
                    ) : (
                      team.purchases.map((pur) => (
                        <tr key={pur.id} className="hover:bg-surface-container">
                          <td className="px-gutter-md py-3 font-headline text-headline-sm text-primary tabular-nums">
                            {pur.player.jerseyNo !== null ? `#${pur.player.jerseyNo}` : "—"}
                          </td>
                          <td className="px-gutter-md py-3 text-body-md text-on-surface font-semibold">
                            <Link
                              href={`/players/${pur.player.id}`}
                              className="hover:text-primary"
                            >
                              {pur.player.name}
                            </Link>
                          </td>
                          <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted">
                            {POSITION_LABEL[pur.player.position]}
                          </td>
                          <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                            {formatMoney(pur.player.basePrice)}
                          </td>
                          <td className="px-gutter-md py-3 text-body-md text-on-surface text-right tabular-nums font-semibold">
                            {formatMoney(pur.amount)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Purchase History Ledger */}
            <aside className="lg:col-span-4">
              <div className="flex items-baseline justify-between mb-gutter-md">
                <h2 className="font-headline text-headline-md text-on-surface uppercase">
                  PURCHASE HISTORY
                </h2>
                <span className="text-label-md text-on-surface-muted uppercase">LEDGER</span>
              </div>

              <div className="bg-surface-container-low border border-outline rounded-sm divide-y divide-outline-variant">
                {team.purchases.length === 0 ? (
                  <div className="p-gutter-md text-body-sm text-on-surface-muted text-center">
                    No transactions recorded.
                  </div>
                ) : (
                  team.purchases.map((pur, idx) => (
                    <div key={pur.id} className="p-gutter-md flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span
                          className={`text-label-sm uppercase block tabular-nums ${
                            idx === 0 ? "text-primary" : "text-on-surface-muted"
                          }`}
                        >
                          ACQUIRED • {pur.player.position}
                        </span>
                        <span className="text-body-md text-on-surface font-semibold block truncate">
                          {pur.player.name}
                          {pur.player.jerseyNo !== null ? ` (#${pur.player.jerseyNo})` : ""}
                        </span>
                      </div>
                      <span className="text-title-md text-on-surface font-semibold tabular-nums shrink-0">
                        -{formatMoney(pur.amount)}
                      </span>
                    </div>
                  ))
                )}

                <div className="p-gutter-md flex items-center justify-between bg-surface-container-lowest">
                  <span className="text-label-md text-on-surface-muted uppercase">
                    AVAILABLE PURSE
                  </span>
                  <span className="text-title-lg text-primary font-semibold tabular-nums">
                    {formatMoney(team.purse)}
                  </span>
                </div>
              </div>
            </aside>
          </div>
          {/* Bidding History (Won & Outbid) */}
          <section className="bg-surface-container-low border border-outline rounded-sm overflow-hidden">
            <div className="px-gutter-md py-3 border-b border-outline flex items-center justify-between bg-surface-container-lowest">
              <div className="flex items-center gap-gutter-sm">
                <h2 className="font-headline text-headline-sm text-on-surface uppercase">
                  TEAM BIDDING HISTORY
                </h2>
                <span className="px-2 py-0.5 bg-surface-container border border-outline text-label-sm uppercase text-primary">
                  LIVE • {auction.status}
                </span>
              </div>
              <span className="text-label-sm text-on-surface-muted uppercase tabular-nums">
                {detail.bidHistory?.length || 0} BIDS
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[520px]">
                <thead className="bg-surface-container-lowest border-b border-outline">
                  <tr>
                    <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                      PLAYER
                    </th>
                    <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase">
                      OUTCOME
                    </th>
                    <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                      TIME
                    </th>
                    <th className="px-gutter-md py-2.5 text-label-sm text-on-surface-muted uppercase text-right">
                      AMOUNT
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {!detail.bidHistory?.length ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-gutter-md py-8 text-center text-body-sm text-on-surface-muted"
                      >
                        No bids placed by this team yet.
                      </td>
                    </tr>
                  ) : (
                    detail.bidHistory.map((b) => (
                      <tr key={b.id} className="hover:bg-surface-container">
                        <td className="px-gutter-md py-3 text-body-sm text-on-surface font-semibold">
                          <Link href={`/players/${b.player.id}`} className="hover:text-primary">
                            {b.player.name}
                            {b.player.jerseyNo !== null ? ` (#${b.player.jerseyNo})` : ""}
                          </Link>
                          <span className="ml-2 text-on-surface-muted font-normal">
                            {b.player.position}
                          </span>
                        </td>
                        <td className="px-gutter-md py-3">
                          <span
                            className={`px-2 py-0.5 rounded-sm uppercase text-label-sm ${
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
                        <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted text-right tabular-nums">
                          {formatRelativeTime(b.createdAt)}
                        </td>
                        <td className="px-gutter-md py-3 text-body-sm text-on-surface font-semibold text-right tabular-nums">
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
  );
}

export default function TeamDashboardPage() {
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
