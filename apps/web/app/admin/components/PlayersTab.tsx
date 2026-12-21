'use client';
import { useMemo, useRef, useState } from "react";
import {
  AUCTION_ID,
  POSITIONS,
  PlayerPosition,
  PlayerRecord,
  PlayerStatus,
  apiFetch,
  formatMoney,
  resolveMediaUrl,
} from "../types";

type Props = {
  token: string;
  players: PlayerRecord[];
  auctionStatus: string;
  hasLivePlayer: boolean;
  onRefresh: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
};

const emptyForm = {
  name: "",
  jerseyNo: "",
  position: "PG" as PlayerPosition,
  secondaryPosition: "" as "" | PlayerPosition,
  heightCm: "",
  basePrice: "500",
  photoUrl: "",
};

const STATUS_BADGE: Record<PlayerStatus, string> = {
  PENDING: "bg-surface-container-high border-outline text-on-surface",
  LIVE: "bg-primary border-primary text-on-primary",
  SOLD: "bg-success border-success text-on-success",
  UNSOLD: "bg-surface-container-highest border-outline text-on-surface-muted",
};

export default function PlayersTab({
  token,
  players,
  auctionStatus,
  hasLivePlayer,
  onRefresh,
  onNotice,
}: Props) {
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | PlayerStatus>("ALL");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const csvRef = useRef<HTMLInputElement | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [csvRawRows, setCsvRawRows] = useState<Record<string, string>[]>([]);
  const [csvPreview, setCsvPreview] = useState<{
    validCount: number;
    invalidCount: number;
    duplicateCount: number;
    validRows: {
      rowNumber: number;
      name: string;
      position: string;
      basePrice: number;
      jerseyNo: number | null;
    }[];
    invalidRows: { rowNumber: number; name?: string; errors: string[] }[];
    duplicateRows: { rowNumber: number; name: string; reason: string }[];
  } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.position.toLowerCase().includes(q) ||
        (p.jerseyNo !== null && String(p.jerseyNo).includes(q))
      );
    });
  }, [players, search, statusFilter]);

  const counts = useMemo(() => {
    const c = { ALL: players.length, PENDING: 0, LIVE: 0, SOLD: 0, UNSOLD: 0 };
    for (const p of players) c[p.status] += 1;
    return c;
  }, [players]);

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const openEdit = (p: PlayerRecord) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      jerseyNo: p.jerseyNo !== null ? String(p.jerseyNo) : "",
      position: p.position,
      secondaryPosition: p.secondaryPosition ?? "",
      heightCm: p.heightCm !== null ? String(p.heightCm) : "",
      basePrice: String(p.basePrice),
      photoUrl: p.photoUrl ?? "",
    });
    setShowForm(true);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const data = await apiFetch<{ url: string }>("/uploads/player-photo", token, {
        method: "POST",
        body: fd,
      });
      setForm((prev) => ({ ...prev, photoUrl: data.url }));
      onNotice("Photo uploaded.");
    } catch (e: any) {
      onNotice(e.message, true);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const basePrice = Number(form.basePrice);
    if (!Number.isInteger(basePrice) || basePrice <= 0) {
      return onNotice("Base price must be a positive whole number.", true);
    }
    const payload = {
      name: form.name.trim(),
      jerseyNo: form.jerseyNo.trim() ? Number(form.jerseyNo) : null,
      position: form.position,
      secondaryPosition: form.secondaryPosition || null,
      heightCm: form.heightCm.trim() ? Number(form.heightCm) : null,
      basePrice,
      photoUrl: form.photoUrl.trim() || null,
    };

    setBusy(true);
    try {
      if (editingId) {
        await apiFetch(`/auctions/${AUCTION_ID}/players/${editingId}`, token, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated ${payload.name}.`);
      } else {
        await apiFetch(`/auctions/${AUCTION_ID}/players`, token, {
          method: "POST",
          body: JSON.stringify(payload),
        });
        onNotice(`Added ${payload.name} to the pool.`);
      }
      setShowForm(false);
      setEditingId(null);
      setForm(emptyForm);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (p: PlayerRecord) => {
    if (!confirm(`Delete "${p.name}" from the player pool?`)) return;
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/players/${p.id}`, token, { method: "DELETE" });
      onNotice(`Deleted ${p.name}.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleRequeue = async (p: PlayerRecord) => {
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/players/${p.id}/requeue`, token, {
        method: "POST",
      });
      onNotice(`${p.name} re-queued as Pending.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleReverseSale = async (p: PlayerRecord) => {
    const reason = prompt(
      `Reverse sale for "${p.name}" and refund winning team? Reason:`,
      "Admin correction"
    );
    if (reason === null) return;
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/players/${p.id}/reverse-sale`, token, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      onNotice(`Reversed sale for ${p.name}. Purse refunded and player returned to Pending.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const handleOpenOnBlock = async (p: PlayerRecord) => {
    setBusy(true);
    try {
      await apiFetch(`/auctions/${AUCTION_ID}/players/${p.id}/open`, token, { method: "POST" });
      onNotice(`${p.name} is now LIVE on the block.`);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const parseCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };

  const handleCsvSelected = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        throw new Error("CSV must include a header row and at least one player row.");
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.trim());
      const rows = lines.slice(1).map((line) => {
        const vals = parseCsvLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = vals[i] ?? "";
        });
        return obj;
      });
      setCsvRawRows(rows);
      const preview = await apiFetch<any>(`/auctions/${AUCTION_ID}/players/import`, token, {
        method: "POST",
        body: JSON.stringify({ dryRun: true, rows }),
      });
      setCsvPreview(preview);
      setShowImport(true);
      onNotice(
        `CSV validated: ${preview.validCount} valid, ${preview.invalidCount} invalid, ${preview.duplicateCount} duplicates.`
      );
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
      if (csvRef.current) csvRef.current.value = "";
    }
  };

  const handleConfirmImport = async () => {
    if (!csvRawRows.length) return;
    setBusy(true);
    try {
      const res = await apiFetch<any>(`/auctions/${AUCTION_ID}/players/import`, token, {
        method: "POST",
        body: JSON.stringify({ dryRun: false, rows: csvRawRows }),
      });
      onNotice(`Imported ${res.importedCount} player(s) successfully.`);
      setCsvPreview(null);
      setCsvRawRows([]);
      setShowImport(false);
      await onRefresh();
    } catch (err: any) {
      onNotice(err.message, true);
    } finally {
      setBusy(false);
    }
  };

  const downloadCsvTemplate = () => {
    const csv = [
      "name,jerseyNo,position,secondaryPosition,heightCm,basePrice",
      "Vikram Nair,10,PG,SG,180,500",
      "Siddharth Rao,24,SF,,192,700",
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ibl-players-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewUrl = resolveMediaUrl(form.photoUrl);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="flex flex-wrap items-end justify-between gap-gutter-md">
        <div>
          <span className="text-label-sm text-primary uppercase block mb-gutter-xs">
            ROSTER REGISTRY
          </span>
          <h2 className="font-headline italic text-headline-md text-on-surface uppercase tracking-wider">PLAYER POOL</h2>
        </div>

        <div className="flex flex-wrap gap-gutter-sm">
          <input
            ref={csvRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => handleCsvSelected(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="rounded-sm border border-outline bg-surface-container-high px-gutter-md py-2 text-label-md font-label uppercase text-on-surface hover:border-on-surface"
          >
            CSV TEMPLATE
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => csvRef.current?.click()}
            className="rounded-sm border border-primary bg-surface-container-lowest px-gutter-md py-2 text-label-md font-label uppercase text-primary hover:bg-primary hover:text-on-primary disabled:opacity-40"
          >
            IMPORT CSV
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="rounded-sm bg-primary px-gutter-md py-2 text-label-md font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container"
          >
            + ADD PLAYER
          </button>
        </div>
      </div>

      {/* CSV Preview */}
      {showImport && csvPreview && (
        <section className="rounded-sm border border-primary bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
            <div>
              <h3 className="font-headline text-headline-sm text-primary uppercase">
                CSV IMPORT PREVIEW
              </h3>
              <p className="text-body-sm text-on-surface-muted tabular-nums">
                {csvPreview.validCount} valid • {csvPreview.invalidCount} invalid •{" "}
                {csvPreview.duplicateCount} duplicates
              </p>
            </div>
            <div className="flex gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  setShowImport(false);
                  setCsvPreview(null);
                  setCsvRawRows([]);
                }}
                className="rounded-sm border border-outline px-gutter-md py-1.5 text-label-sm uppercase text-on-surface-muted hover:text-on-surface"
              >
                CANCEL
              </button>
              <button
                type="button"
                disabled={busy || csvPreview.validCount === 0}
                onClick={handleConfirmImport}
                className="rounded-sm bg-primary px-gutter-md py-1.5 text-label-sm font-label uppercase text-on-primary disabled:opacity-40"
              >
                {busy ? "IMPORTING…" : `IMPORT ${csvPreview.validCount} VALID`}
              </button>
            </div>
          </div>

          {csvPreview.invalidRows.length > 0 && (
            <div className="rounded-sm border border-error bg-surface-container-lowest p-gutter-md flex flex-col gap-1">
              <p className="text-label-sm uppercase text-error">Invalid rows (not imported)</p>
              {csvPreview.invalidRows.map((r) => (
                <p key={r.rowNumber} className="text-body-sm text-on-surface-muted">
                  Row {r.rowNumber} {r.name ? `(${r.name})` : ""}: {r.errors.join("; ")}
                </p>
              ))}
            </div>
          )}

          {csvPreview.duplicateRows.length > 0 && (
            <div className="rounded-sm border border-outline bg-surface-container-lowest p-gutter-md flex flex-col gap-1">
              <p className="text-label-sm uppercase text-primary">Duplicates (skipped)</p>
              {csvPreview.duplicateRows.map((r) => (
                <p key={r.rowNumber} className="text-body-sm text-on-surface-muted">
                  Row {r.rowNumber} ({r.name}): {r.reason}
                </p>
              ))}
            </div>
          )}

          {csvPreview.validRows.length > 0 && (
            <div className="max-h-56 overflow-y-auto overflow-x-auto border border-outline bg-surface-container-lowest">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead className="border-b border-outline bg-surface-container-low text-label-sm text-on-surface-muted uppercase">
                  <tr>
                    <th className="px-gutter-md py-2">ROW</th>
                    <th className="px-gutter-md py-2">NAME</th>
                    <th className="px-gutter-md py-2">POS</th>
                    <th className="px-gutter-md py-2">JERSEY</th>
                    <th className="px-gutter-md py-2 text-right">BASE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {csvPreview.validRows.map((r) => (
                    <tr key={r.rowNumber}>
                      <td className="px-gutter-md py-2 text-on-surface-muted tabular-nums">
                        {r.rowNumber}
                      </td>
                      <td className="px-gutter-md py-2 font-semibold text-on-surface">{r.name}</td>
                      <td className="px-gutter-md py-2 text-on-surface-muted">{r.position}</td>
                      <td className="px-gutter-md py-2 text-on-surface-muted tabular-nums">
                        {r.jerseyNo !== null ? `#${r.jerseyNo}` : "—"}
                      </td>
                      <td className="px-gutter-md py-2 text-right text-primary tabular-nums">
                        {formatMoney(r.basePrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-sm border border-primary bg-surface-container-low p-gutter-lg flex flex-col gap-gutter-lg"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
            <h3 className="font-headline text-headline-sm text-primary uppercase">
              {editingId ? "EDIT PLAYER" : "REGISTER PLAYER"}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-label-sm uppercase text-on-surface-muted hover:text-on-surface"
            >
              CANCEL
            </button>
          </div>

          <div className="grid gap-gutter-lg md:grid-cols-[180px_1fr]">
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex h-44 w-full items-center justify-center overflow-hidden rounded-sm border border-outline bg-surface-container-lowest">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <span className="text-label-sm uppercase text-on-surface-muted">NO PHOTO</span>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => handlePhotoUpload(e.target.files?.[0])}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className="w-full rounded-sm border border-outline bg-surface-container-high px-3 py-2 text-label-sm font-label uppercase text-on-surface hover:border-primary disabled:opacity-40"
              >
                {uploading ? "UPLOADING…" : "UPLOAD PHOTO"}
              </button>
              {form.photoUrl && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, photoUrl: "" }))}
                  className="text-label-sm uppercase text-on-surface-muted hover:text-error"
                >
                  REMOVE PHOTO
                </button>
              )}
            </div>

            <div className="grid gap-gutter-md sm:grid-cols-2">
              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="text-label-sm text-on-surface-muted uppercase">FULL NAME *</span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Aarav Sen"
                  className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="text-label-sm text-on-surface-muted uppercase">
                  PRIMARY POSITION *
                </span>
                <select
                  value={form.position}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, position: e.target.value as PlayerPosition }))
                  }
                  className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  {POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="text-label-sm text-on-surface-muted uppercase">
                  SECONDARY POSITION
                </span>
                <select
                  value={form.secondaryPosition}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      secondaryPosition: e.target.value as "" | PlayerPosition,
                    }))
                  }
                  className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">None</option>
                  {POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="text-label-sm text-on-surface-muted uppercase">
                  BASE PRICE (CR) *
                </span>
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={form.basePrice}
                  onChange={(e) => setForm((p) => ({ ...p, basePrice: e.target.value }))}
                  className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-sm text-on-surface-muted uppercase">JERSEY #</span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={form.jerseyNo}
                    onChange={(e) => setForm((p) => ({ ...p, jerseyNo: e.target.value }))}
                    placeholder="7"
                    className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-sm text-on-surface-muted uppercase">HEIGHT (CM)</span>
                  <input
                    type="number"
                    min={120}
                    max={250}
                    value={form.heightCm}
                    onChange={(e) => setForm((p) => ({ ...p, heightCm: e.target.value }))}
                    placeholder="185"
                    className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                  />
                </label>
              </div>

              <label className="flex flex-col gap-gutter-xs sm:col-span-2">
                <span className="text-label-sm text-on-surface-muted uppercase">PHOTO URL</span>
                <input
                  value={form.photoUrl}
                  onChange={(e) => setForm((p) => ({ ...p, photoUrl: e.target.value }))}
                  placeholder="/uploads/..., /images/..., or https://..."
                  className="rounded-sm border border-outline bg-surface-container-lowest px-3 py-2.5 text-body-sm text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none"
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
                  disabled={busy || uploading}
                  className="rounded-sm bg-primary px-gutter-lg py-2 text-label-md font-label uppercase text-on-primary hover:bg-burnt-orange hover:text-on-primary-container disabled:opacity-40"
                >
                  {busy ? "SAVING…" : editingId ? "SAVE CHANGES" : "ADD TO POOL"}
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-wrap gap-gutter-xs">
          {(["ALL", "PENDING", "LIVE", "SOLD", "UNSOLD"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-sm border px-3 py-1.5 text-label-sm font-label uppercase tabular-nums transition-colors duration-state-change ${
                statusFilter === st
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline bg-surface-container-low text-on-surface-muted hover:text-on-surface"
              }`}
            >
              {st} ({counts[st]})
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, pos, #..."
          className="w-full rounded-sm border border-outline bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface placeholder-on-surface-muted focus:border-primary focus:outline-none sm:w-64"
        />
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-sm border border-primary/50 bg-[#121215]">
        <table className="w-full min-w-[700px] border-collapse text-left">
          <thead className="border-b border-outline bg-surface-container-lowest text-label-sm text-on-surface-muted uppercase">
            <tr>
              <th className="px-gutter-md py-3">PLAYER</th>
              <th className="px-gutter-md py-3">POS</th>
              <th className="px-gutter-md py-3 text-right">BASE</th>
              <th className="px-gutter-md py-3">STATUS</th>
              <th className="px-gutter-md py-3">ACQUIRED BY</th>
              <th className="px-gutter-md py-3 text-right">ACTIONS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-gutter-md py-10 text-center text-body-sm text-on-surface-muted"
                >
                  No players match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((p) => {
                const img = resolveMediaUrl(p.photoUrl);
                const purchase = p.purchases?.[0];
                const canOpen =
                  p.status === "PENDING" &&
                  !hasLivePlayer &&
                  (auctionStatus === "LIVE" || auctionStatus === "PAUSED");
                return (
                  <tr
                    key={p.id}
                    className={
                      p.status === "LIVE" ? "bg-surface-container" : "hover:bg-surface-container"
                    }
                  >
                    <td className="px-gutter-md py-3">
                      <div className="flex items-center gap-gutter-md">
                        <div className="flex h-11 w-10 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-outline bg-surface-container-lowest text-label-sm text-on-surface-muted">
                          {img ? (
                            <img
                              src={img}
                              alt={p.name}
                              className="h-full w-full object-cover object-top"
                            />
                          ) : p.jerseyNo !== null ? (
                            `#${p.jerseyNo}`
                          ) : (
                            p.position
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-body-sm font-semibold text-on-surface truncate">
                            {p.name}
                          </p>
                          <p className="text-label-sm text-on-surface-muted tabular-nums">
                            {p.jerseyNo !== null ? `#${p.jerseyNo}` : "—"}
                            {p.heightCm ? ` • ${p.heightCm} cm` : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted">
                      {p.position}
                      {p.secondaryPosition ? ` / ${p.secondaryPosition}` : ""}
                    </td>
                    <td className="px-gutter-md py-3 text-right text-body-sm font-semibold text-on-surface tabular-nums">
                      {formatMoney(p.basePrice)}
                    </td>
                    <td className="px-gutter-md py-3">
                      <span
                        className={`inline-block rounded-sm border px-2 py-0.5 text-label-sm uppercase ${STATUS_BADGE[p.status]}`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-gutter-md py-3 text-body-sm text-on-surface-muted tabular-nums">
                      {purchase ? `${purchase.team.shortName} • ${formatMoney(purchase.amount)}` : "—"}
                    </td>
                    <td className="px-gutter-md py-3 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-gutter-xs">
                        {canOpen && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleOpenOnBlock(p)}
                            className="rounded-sm border border-primary px-2.5 py-1 text-label-sm uppercase text-primary hover:bg-primary hover:text-on-primary"
                          >
                            OPEN
                          </button>
                        )}
                        {p.status === "SOLD" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReverseSale(p)}
                            className="rounded-sm border border-error px-2.5 py-1 text-label-sm uppercase text-error hover:bg-error hover:text-on-error"
                          >
                            REVERSE
                          </button>
                        )}
                        {p.status === "UNSOLD" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRequeue(p)}
                            className="rounded-sm border border-primary px-2.5 py-1 text-label-sm uppercase text-primary hover:bg-primary hover:text-on-primary"
                          >
                            RE-QUEUE
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEdit(p)}
                          className="rounded-sm border border-outline bg-surface-container-high px-2.5 py-1 text-label-sm uppercase text-on-surface hover:border-on-surface"
                        >
                          EDIT
                        </button>
                        {p.status !== "LIVE" && p.status !== "SOLD" && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDelete(p)}
                            className="rounded-sm border border-outline px-2.5 py-1 text-label-sm uppercase text-error hover:border-error"
                          >
                            DELETE
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
