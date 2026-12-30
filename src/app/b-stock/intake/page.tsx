"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { RouteGuard } from "@/components/RouteGuard";
import { btnPrimary, btnSecondary, inputClass, surface } from "@/components/ui";
import {
  createBStockItem,
  uploadBStockImages,
  B_STOCK_CHANNELS,
  B_STOCK_REASONS,
} from "@/lib/b-stock/queries";

interface Draft {
  channel: string;
  channel_other: string;
  return_ref: string;
  order_ref: string;
  asin: string;
  sku: string;
  product: string;
  brand: string;
  qty: string;
  received_date: string;
  serial_number: string;
  serial_number_skipped: boolean;
  reason: string;
  return_reason_other: string;
  notes: string;
  dispute_raised: boolean;
  dispute_id: string;
  claim_amount: string;
}

const EMPTY: Draft = {
  channel: "", channel_other: "", return_ref: "", order_ref: "", asin: "",
  sku: "", product: "", brand: "", qty: "1", received_date: "",
  serial_number: "", serial_number_skipped: false,
  reason: "", return_reason_other: "", notes: "",
  dispute_raised: false, dispute_id: "", claim_amount: "",
};

function Field({
  label, required, wide, children,
}: {
  label: string; required?: boolean; wide?: boolean; children: React.ReactNode;
}) {
  return (
    <label className={`block${wide ? " sm:col-span-2" : ""}`}>
      <span className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
        {label}{required && <span className="ml-0.5 text-red-500">*</span>}
      </span>
      {children}
    </label>
  );
}

function IntakeContent() {
  const router = useRouter();
  const [d, setD] = useState<Draft>(EMPTY);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((p) => ({ ...p, [k]: v }));

  const [files, setFiles]   = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState<string | null>(null);

  const missing: string[] = [];
  if (!d.channel)       missing.push("Channel");
  if (!d.sku)           missing.push("SKU");
  if (!d.qty || Number(d.qty) < 1) missing.push("Qty");
  if (!d.reason)        missing.push("Return reason");
  if (!d.received_date) missing.push("Received date");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (missing.length) return;
    setSaving(true); setErr(null);
    try {
      const item = await createBStockItem({
        channel:              d.channel === "other" ? (d.channel_other || "other") : d.channel,
        return_ref:           d.return_ref || null,
        order_ref:            d.order_ref || null,
        asin:                 d.asin || null,
        sku:                  d.sku || null,
        product:              d.product || null,
        brand:                d.brand || null,
        qty:                  parseInt(d.qty) || 1,
        received_date:        d.received_date || null,
        serial_number:        d.serial_number_skipped ? null : (d.serial_number || null),
        serial_number_skipped:d.serial_number_skipped,
        reason:               d.reason,
        notes:                d.notes || null,
        dispute_raised:       d.dispute_raised,
        dispute_id:           d.dispute_raised ? (d.dispute_id || null) : null,
        claim_amount:         d.dispute_raised && d.claim_amount ? parseFloat(d.claim_amount) : null,
        // new columns via any cast
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ...(({ channel_other: d.channel === "other" ? d.channel_other : null, return_reason_other: d.reason === "other" ? d.return_reason_other : null }) as any),
      });

      if (files.length > 0) {
        const urls = await uploadBStockImages(item.id, files);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await import("@/lib/b-stock/queries").then((m) => m.patchBStockItem(item.id, { image_urls: urls, b_stock_status: "awaiting_grade" } as any));
      }

      router.push("/b-stock");
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="B-Stock Intake"
        subtitle="Log a marketplace return entering the B-stock pipeline."
      />

      <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl">
        {/* Return info */}
        <div className={`${surface} p-5`}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Return Info</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Channel" required>
              <select
                className={inputClass}
                value={d.channel}
                onChange={(e) => set("channel", e.target.value)}
              >
                <option value="">— select —</option>
                {B_STOCK_CHANNELS.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </Field>
            {d.channel === "other" && (
              <Field label="Channel name" required>
                <input
                  className={inputClass}
                  placeholder="Enter channel name"
                  value={d.channel_other}
                  onChange={(e) => set("channel_other", e.target.value)}
                />
              </Field>
            )}
            <Field label="Return ID / RMA">
              <input
                className={inputClass}
                placeholder="Return reference number"
                value={d.return_ref}
                onChange={(e) => set("return_ref", e.target.value)}
              />
            </Field>
            <Field label="Order ID">
              <input
                className={inputClass}
                placeholder="Order reference"
                value={d.order_ref}
                onChange={(e) => set("order_ref", e.target.value)}
              />
            </Field>
            <Field label="Received Date" required>
              <input
                type="date"
                className={inputClass}
                value={d.received_date}
                onChange={(e) => set("received_date", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* Item details */}
        <div className={`${surface} p-5`}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Item</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="SKU / Model" required>
              <input
                className={inputClass}
                placeholder="e.g. TL-WH1000XM5-BLK"
                value={d.sku}
                onChange={(e) => set("sku", e.target.value)}
              />
            </Field>
            <Field label="Product name">
              <input
                className={inputClass}
                placeholder="Full product description"
                value={d.product}
                onChange={(e) => set("product", e.target.value)}
              />
            </Field>
            <Field label="Brand">
              <input
                className={inputClass}
                placeholder="e.g. Sony"
                value={d.brand}
                onChange={(e) => set("brand", e.target.value)}
              />
            </Field>
            <Field label="ASIN">
              <input
                className={inputClass}
                placeholder="B01XXXXX"
                value={d.asin}
                onChange={(e) => set("asin", e.target.value)}
              />
            </Field>
            <Field label="Qty" required>
              <input
                type="number"
                min="1"
                className={inputClass}
                value={d.qty}
                onChange={(e) => set("qty", e.target.value)}
              />
            </Field>
          </div>

          {/* Serial number */}
          <div className="mt-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={d.serial_number_skipped}
                onChange={(e) => set("serial_number_skipped", e.target.checked)}
                className="rounded border-slate-300"
              />
              <span className="text-sm text-slate-600 dark:text-slate-400">No serial number / skip</span>
            </label>
            {!d.serial_number_skipped && (
              <div className="mt-2">
                <input
                  className={inputClass}
                  placeholder="Serial number"
                  value={d.serial_number}
                  onChange={(e) => set("serial_number", e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        {/* Return reason */}
        <div className={`${surface} p-5`}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Return Reason</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Reason" required>
              <select
                className={inputClass}
                value={d.reason}
                onChange={(e) => set("reason", e.target.value)}
              >
                <option value="">— select —</option>
                {B_STOCK_REASONS.map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
            </Field>
            {d.reason === "other" && (
              <Field label="Describe reason" required>
                <input
                  className={inputClass}
                  placeholder="Describe the return reason"
                  value={d.return_reason_other}
                  onChange={(e) => set("return_reason_other", e.target.value)}
                />
              </Field>
            )}
          </div>
          <div className="mt-3">
            <Field label="Notes (optional)" wide>
              <textarea
                rows={2}
                className={inputClass}
                placeholder="Any additional notes about condition or handling"
                value={d.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>
        </div>

        {/* Dispute */}
        <div className={`${surface} p-5`}>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={d.dispute_raised}
              onChange={(e) => set("dispute_raised", e.target.checked)}
              className="rounded border-slate-300"
            />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">Dispute raised with marketplace</span>
          </label>
          {d.dispute_raised && (
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Dispute ID">
                <input
                  className={inputClass}
                  placeholder="DSPT-XXXXX"
                  value={d.dispute_id}
                  onChange={(e) => set("dispute_id", e.target.value)}
                />
              </Field>
              <Field label="Claim amount (AED)">
                <input
                  type="number"
                  step="0.01"
                  className={inputClass}
                  placeholder="0.00"
                  value={d.claim_amount}
                  onChange={(e) => set("claim_amount", e.target.value)}
                />
              </Field>
            </div>
          )}
        </div>

        {/* Images */}
        <div className={`${surface} p-5`}>
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">
            Photos (optional — Kesh can add later)
          </p>
          <input
            type="file"
            accept="image/*"
            multiple
            className="text-sm text-slate-600 dark:text-slate-400"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 5))}
          />
          {files.length > 0 && (
            <p className="mt-1 text-xs text-slate-400">{files.length} photo{files.length !== 1 ? "s" : ""} selected</p>
          )}
        </div>

        {err && <p className="text-sm text-red-600 dark:text-red-400">{err}</p>}

        {missing.length > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Required: {missing.join(", ")}
          </p>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/b-stock")}
            className={btnSecondary}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || missing.length > 0}
            className={`${btnPrimary} disabled:opacity-60`}
          >
            {saving ? "Saving…" : "Log B-stock item"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function BStockIntakePage() {
  return (
    <RouteGuard requireCapability="b_stock">
      <AppShell>
        <IntakeContent />
      </AppShell>
    </RouteGuard>
  );
}
