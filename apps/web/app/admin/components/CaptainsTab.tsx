'use client';
import { useState } from "react";
import { AUCTION_ID, CaptainRecord, TeamRecord, apiFetch } from "../types";

type Props = {
  token: string;
  captains: CaptainRecord[];
  teams: TeamRecord[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
};

export default function CaptainsTab({ token, captains, teams, onRefresh, onNotice }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [teamId, setTeamId] = useState("");
  const [busy, setBusy] = useState(false);

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setEmail("");
    setPassword("");
    setTeamId("");
    setShowForm(true);
  };

  const openEdit = (c: CaptainRecord) => {
    setEditingId(c.id);
    setName(c.name);
    setEmail(c.email);
    setPassword("");
    setTeamId(c.teamId ?? "");
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (editingId) {
        const payload: any = {
          name: name.trim(),
          email: email.trim(),
          teamId: teamId || null,
        };
        if (password.trim()) payload.password = password;
        await apiFetch(`/auctions/${AUCTION_ID}/captains/${editingId}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated captain ${payload.name}.`);
      } else {
        await apiFetch(`/auctions/${AUCTION_ID}/captains`, token, {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            teamId: teamId || null,
          }),
        });
        onNotice(`Created captain account for ${name.trim()}.`);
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

  const handleQuickAssign = async (captainId: string, nextTeamId: string) => {
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/captains/${captainId}`, token, {
        method: "PATCH",
        body: JSON.stringify({ teamId: nextTeamId || null }),
      });
      onNotice("Captain team assignment updated.");
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (c: CaptainRecord) => {
    if (!confirm(`Delete captain account "${c.name}" (${c.email})?`)) return;
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/captains/${c.id}`, token, { method: "DELETE" });
      onNotice(`Deleted captain ${c.name}.`);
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
            ACCESS CONTROL
          </span>
          <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">CAPTAINS</h2>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="rounded-sm bg-primary px-gutter-md py-2 text-label-md font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container"
        >
          + ADD CAPTAIN
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-sm border border-primary bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
            <h3 className="font-headline text-headline-sm text-primary uppercase">
              {editingId ? "EDIT CAPTAIN" : "CREATE CAPTAIN ACCOUNT"}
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
              <span className="text-label-sm text-on-surface-muted uppercase">FULL NAME *</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Rohan Verma"
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">EMAIL *</span>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="captain@college.edu"
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">
                {editingId ? "NEW PASSWORD (OPTIONAL)" : "PASSWORD (MIN 8 CHARS) *"}
              </span>
              <input
                required={!editingId}
                minLength={editingId ? 0 : 8}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={editingId ? "Leave blank to keep current" : "At least 8 characters"}
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="text-label-sm text-on-surface-muted uppercase">ASSIGN TEAM</span>
              <select
                value={teamId}
                onChange={(e) => setTeamId(e.target.value)}
                className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">Unassigned</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.shortName})
                  </option>
                ))}
              </select>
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
                {busy ? "SAVING…" : editingId ? "SAVE CAPTAIN" : "CREATE CAPTAIN"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-sm border border-primary/50 bg-[#121215]">
        <table className="w-full min-w-[620px] border-collapse text-left">
          <thead className="border-b border-outline bg-surface-container-lowest text-label-sm text-on-surface-muted uppercase">
            <tr>
              <th className="px-gutter-md py-3">CAPTAIN</th>
              <th className="px-gutter-md py-3">EMAIL</th>
              <th className="px-gutter-md py-3">ASSIGNED TEAM</th>
              <th className="px-gutter-md py-3 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {captains.length === 0 ? (
              <tr>
                <td
                  colSpan={4}
                  className="px-gutter-md py-10 text-center text-body-sm text-on-surface-muted"
                >
                  No captain accounts yet.
                </td>
              </tr>
            ) : (
              captains.map((c) => (
                <tr key={c.id} className="hover:bg-surface-container">
                  <td className="px-gutter-md py-3 text-body-sm font-semibold text-on-surface">
                    {c.name}
                  </td>
                  <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted">{c.email}</td>
                  <td className="px-gutter-md py-3">
                    <select
                      disabled={busy}
                      value={c.teamId ?? ""}
                      onChange={(e) => handleQuickAssign(c.id, e.target.value)}
                      aria-label={`Assign team for ${c.name}`}
                      className="rounded-sm border border-outline bg-surface-container-lowest px-2.5 py-1.5 text-body-sm text-on-surface focus:border-primary focus:outline-none"
                    >
                      <option value="">Unassigned</option>
                      {teams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.shortName})
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-gutter-md py-3 text-right">
                    <div className="inline-flex gap-gutter-xs">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => openEdit(c)}
                        className="rounded-sm border border-outline bg-surface-container-high px-2.5 py-1 text-label-sm uppercase text-on-surface hover:border-on-surface"
                      >
                        EDIT
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(c)}
                        className="rounded-sm border border-outline px-2.5 py-1 text-label-sm uppercase text-error hover:border-error"
                      >
                        DELETE
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
