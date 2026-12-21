'use client';
import { useEffect, useState } from "react";
import { AUCTION_ID, AuctionSnapshot, apiFetch } from "../types";

type Props = {
  token: string;
  snap: AuctionSnapshot | null;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
};

export default function SettingsTab({ token, snap, onRefresh, onNotice }: Props) {
  const [name, setName] = useState(snap?.name ?? "");
  const [startingPurse, setStartingPurse] = useState(String(snap?.startingPurse ?? 10000));
  const [squadLimit, setSquadLimit] = useState(String(snap?.squadLimit ?? 8));
  const [minPlayers, setMinPlayers] = useState(String(snap?.minPlayers ?? 5));
  const [bidIncrement, setBidIncrement] = useState(String(snap?.bidIncrement ?? 100));
  const [bidDurationSeconds, setBidDurationSeconds] = useState(
    String(snap?.bidDurationSeconds ?? 15)
  );
  const [lateBidWindow, setLateBidWindow] = useState(String(snap?.lateBidWindow ?? 5));
  const [lateBidExtension, setLateBidExtension] = useState(String(snap?.lateBidExtension ?? 5));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!snap) return;
    setName(snap.name);
    setStartingPurse(String(snap.startingPurse));
    setSquadLimit(String(snap.squadLimit));
    setMinPlayers(String(snap.minPlayers));
    setBidIncrement(String(snap.bidIncrement));
    setBidDurationSeconds(String(snap.bidDurationSeconds));
    setLateBidWindow(String(snap.lateBidWindow));
    setLateBidExtension(String(snap.lateBidExtension));
  }, [
    snap?.id,
    snap?.name,
    snap?.startingPurse,
    snap?.squadLimit,
    snap?.minPlayers,
    snap?.bidIncrement,
    snap?.bidDurationSeconds,
    snap?.lateBidWindow,
    snap?.lateBidExtension,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}`, token, {
        method: "PATCH",
        body: JSON.stringify({
          name: name.trim(),
          startingPurse: Number(startingPurse),
          squadLimit: Number(squadLimit),
          minPlayers: Number(minPlayers),
          bidIncrement: Number(bidIncrement),
          bidDurationSeconds: Number(bidDurationSeconds),
          lateBidWindow: Number(lateBidWindow),
          lateBidExtension: Number(lateBidExtension),
        }),
      });
      onNotice("Auction configuration saved.");
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl rounded-sm border border-primary/50 bg-[#121215] p-gutter-lg flex flex-col gap-gutter-lg"
    >
      <div className="border-b border-outline-variant pb-gutter-sm">
        <span className="text-label-sm text-primary uppercase block mb-gutter-xs">
          OFFICIAL RULES
        </span>
        <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">
          AUCTION CONFIGURATION
        </h2>
      </div>

      <div className="grid gap-gutter-md sm:grid-cols-2">
        <label className="flex flex-col gap-gutter-xs sm:col-span-2">
          <span className="text-label-sm text-on-surface-muted uppercase">AUCTION NAME</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">
            STARTING PURSE (CR)
          </span>
          <input
            required
            type="number"
            min={1}
            value={startingPurse}
            onChange={(e) => setStartingPurse(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">
            BID INCREMENT (CR)
          </span>
          <input
            required
            type="number"
            min={1}
            value={bidIncrement}
            onChange={(e) => setBidIncrement(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">MIN PLAYERS</span>
          <input
            required
            type="number"
            min={1}
            max={30}
            value={minPlayers}
            onChange={(e) => setMinPlayers(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">SQUAD LIMIT</span>
          <input
            required
            type="number"
            min={1}
            max={30}
            value={squadLimit}
            onChange={(e) => setSquadLimit(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">
            SHOT CLOCK (SEC)
          </span>
          <input
            required
            type="number"
            min={5}
            max={300}
            value={bidDurationSeconds}
            onChange={(e) => setBidDurationSeconds(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="text-label-sm text-on-surface-muted uppercase">
            LATE-BID WINDOW (SEC)
          </span>
          <input
            required
            type="number"
            min={0}
            max={60}
            value={lateBidWindow}
            onChange={(e) => setLateBidWindow(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs sm:col-span-2">
          <span className="text-label-sm text-on-surface-muted uppercase">
            LATE-BID EXTENSION (SEC)
          </span>
          <input
            required
            type="number"
            min={0}
            max={60}
            value={lateBidExtension}
            onChange={(e) => setLateBidExtension(e.target.value)}
            className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
          />
        </label>
      </div>

      <div className="flex justify-end border-t border-outline-variant pt-gutter-md">
        <button
          type="submit"
          disabled={busy}
          className="rounded-sm bg-primary px-gutter-xl py-2.5 text-label-lg font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40"
        >
          {busy ? "SAVING…" : "SAVE CONFIGURATION"}
        </button>
      </div>
    </form>
  );
}
