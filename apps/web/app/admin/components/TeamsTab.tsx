'use client';
import { useState } from "react";
import { AUCTION_ID, TeamRecord, apiFetch, formatMoney, resolveMediaUrl } from "../types";

type Props = {
  token: string;
  teams: TeamRecord[];
  startingPurse: number;
  squadLimit: number;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
};

export default function TeamsTab({
  token,
  teams,
  startingPurse,
  squadLimit,
  onRefresh,
  onNotice,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [purse, setPurse] = useState(String(startingPurse));
  const [logoUrl, setLogoUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setShortName("");
    setPurse(String(startingPurse));
    setLogoUrl("");
    setShowForm(true);
  };

  const openEdit = (t: TeamRecord) => {
    setEditingId(t.id);
    setName(t.name);
    setShortName(t.shortName);
    setPurse(String(t.purse));
    setLogoUrl(t.logoUrl ?? "");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const purseNum = Number(purse);
    if (!Number.isInteger(purseNum) || purseNum < 0) {
      return onNotice("Purse must be a non-negative whole number.", true);
    }
    const payload = {
      name: name.trim(),
      shortName: shortName.trim().toUpperCase(),
      purse: purseNum,
      logoUrl: logoUrl.trim() || null,
    };

    setBusy(true);
    try {
      if (editingId) {
        await apiFetch(`/auctions/${AUCTION_ID}/teams/${editingId}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated team ${payload.name}.`);
      } else {
        await apiFetch(`/auctions/${AUCTION_ID}/teams`, token, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotice(`Created team ${payload.name}.`);
      }
      setShowForm(false);
      setEditingId(null);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (t: TeamRecord) => {
    if (!confirm(`Delete team "${t.name}"? Assigned captains will become unassigned.`)) return;
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/teams/${t.id}`, token, { method: "DELETE" });
      onNotice(`Deleted team ${t.name}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <span className="text-label-sm text-primary uppercase block mb-gutter-xs">
            FRANCHISE REGISTRY
          </span>
          <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">TEAMS</h2>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="rounded-sm bg-primary px-gutter-md py-2 text-label-md font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container"
        >
          + CREATE TEAM
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-sm border border-primary bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
            <h3 className="font-headline text-headline-sm text-primary uppercase">
              {editingId ? "EDIT TEAM" : "NEW TEAM"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-label-sm uppercase text-on-surface-muted hover:text-on-surface"
            >
              CANCEL
            </button>
          </div>
          <div className="grid gap-gutter-md sm:grid-cols-2">
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">TEAM NAME *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Court Kings"
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">
                SHORT CODE (2–6 CHARS) *
              </span>
              <input
                required
                minLength={2}
                maxLength={6}
                value={shortName}
                onChange={(e) => setShortName(e.target.value.toUpperCase())}
                placeholder="e.g. KING"
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface uppercase placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">PURSE (CR) *</span>
              <input
                required
                type="number"
                min={0}
                step={1}
                value={purse}
                onChange={(e) => setPurse(e.target.value)}
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">LOGO URL</span>
              <input
                value={logoUrl}
                onChange={(e) => setLogoUrl(e.target.value)}
                placeholder="https://... (optional)"
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <div className="flex justify-end gap-gutter-sm pt-2 sm:col-span-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-sm border border-outline bg-surface-container-high px-gutter-md py-2 text-label-md uppercase text-on-surface"
              >
                CANCEL
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-sm bg-primary px-gutter-lg py-2 text-label-md font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40"
              >
                {busy ? "SAVING…" : editingId ? "SAVE TEAM" : "CREATE TEAM"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="grid gap-gutter-md md:grid-cols-2 lg:grid-cols-3">
        {teams.length === 0 ? (
          <div className="col-span-full rounded-sm border border-outline bg-surface-container-low p-gutter-xl text-center text-body-sm text-on-surface-muted">
            No teams yet. Create your first team above.
          </div>
        ) : (
          teams.map((t) => {
            const logo = resolveMediaUrl(t.logoUrl);
            const pct = startingPurse > 0 ? Math.min(100, (t.purse / startingPurse) * 100) : 0;
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between gap-gutter-md rounded-sm border border-primary/50 bg-[#121215] p-gutter-lg"
              >
                <div className="flex flex-col gap-gutter-md">
                  <div className="flex items-center gap-gutter-md">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-sm bg-primary text-on-primary font-headline text-headline-sm">
                      {logo ? (
                        <img src={logo} alt={t.name} className="h-full w-full object-cover" />
                      ) : (
                        t.shortName.slice(0, 3)
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-headline text-headline-sm text-on-surface uppercase truncate">
                        {t.name}
                      </p>
                      <p className="text-label-sm text-on-surface-muted uppercase tabular-nums">
                        {t.shortName} • {t._count.purchases}/{squadLimit} PLAYERS
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-label-sm uppercase">
                      <span className="text-on-surface-muted">REMAINING PURSE</span>
                      <span className="text-primary tabular-nums">{formatMoney(t.purse)}</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-surface-container-highest">
                      <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <div className="border-t border-outline-variant pt-gutter-sm">
                    <p className="text-label-sm uppercase text-on-surface-muted">CAPTAINS</p>
                    {t.users.length === 0 ? (
                      <p className="mt-1 text-body-sm text-primary">No captain assigned</p>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {t.users.map((u) => (
                          <li key={u.id} className="text-body-sm text-on-surface truncate">
                            {u.name} <span className="text-on-surface-muted">({u.email})</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex justify-end gap-gutter-xs border-t border-outline-variant pt-gutter-sm">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openEdit(t)}
                    className="rounded-sm border border-outline bg-surface-container-high px-3 py-1.5 text-label-sm uppercase text-on-surface hover:border-on-surface"
                  >
                    EDIT
                  </button>
                  <button
                    type="button"
                    disabled={busy || t._count.purchases > 0 || t._count.bids > 0}
                    onClick={() => handleDelete(t)}
                    title={
                      t._count.purchases > 0 || t._count.bids > 0
                        ? "Teams with bids or purchases cannot be deleted"
                        : "Delete team"
                    }
                    className="rounded-sm border border-outline px-3 py-1.5 text-label-sm uppercase text-error hover:border-error disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    DELETE
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
