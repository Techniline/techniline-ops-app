"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";

import { useAuth } from "@/app/providers/AuthProvider";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { RouteGuard } from "@/components/RouteGuard";
import { btnPrimary, btnSecondary, inputClass, surface } from "@/components/ui";
import { canManageBStock } from "@/lib/permissions";
import {
  fetchBStockItem,
  patchBStockItem,
  uploadBStockImages,
  B_STOCK_GRADES,
  B_STOCK_STATUSES,
  gradeColor,
  statusColor,
  statusLabel,
  channelLabel,
  reasonLabel,
  type BStockRow,
} from "@/lib/b-stock/queries";
import { formatDate } from "@/lib/format";
import { supabase } from "@/lib/supabaseClient";

function PhotoCarousel({ urls, heroIndex, onHeroChange }: {
  urls: string[];
  heroIndex: number;
  onHeroChange?: (i: number) => void;
}) {
  const [current, setCurrent] = useState(heroIndex);

  if (urls.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
        <p className="text-sm text-slate-400">No photos yet</p>
      </div>
    );
  }

  return (
    <div>
      <div className="relative h-56 overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={urls[current]} alt={`Photo ${current + 1}`} className="h-full w-full object-contain" />
        {urls.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setCurrent((p) => (p === 0 ? urls.length - 1 : p - 1))}
              className="absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
            </button>
            <button
              type="button"
              onClick={() => setCurrent((p) => (p === urls.length - 1 ? 0 : p + 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/40 p-1.5 text-white hover:bg-black/60"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
            </button>
          </>
        )}
        {current === heroIndex && (
          <span className="absolute left-2 top-2 rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">Hero</span>
        )}
      </div>
      {urls.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {urls.map((u, i) => (
            <div key={i} className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={u}
                alt={`Thumb ${i + 1}`}
                onClick={() => setCurrent(i)}
                className={`h-14 w-14 cursor-pointer rounded-lg object-cover ring-2 transition-all ${
                  i === current ? "ring-indigo-500" : "ring-transparent"
                }`}
              />
              {onHeroChange && i !== heroIndex && (
                <button
                  type="button"
                  onClick={() => { setCurrent(i); onHeroChange(i); }}
                  className="absolute -right-1 -top-1 rounded-full bg-indigo-600 p-0.5 text-white opacity-0 hover:opacity-100 group-hover:opacity-100"
                  title="Set as hero image"
                >
                  <svg className="h-3 w-3" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GradeButton({
  grade, selected, onClick,
}: { grade: (typeof B_STOCK_GRADES)[0]; selected: boolean; onClick: () => void }) {
  const colors: Record<string, string> = {
    emerald: "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200",
    sky:     "border-sky-400 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200",
    amber:   "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200",
    rose:    "border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-200",
  };
  const unselected = "border-slate-200 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500";

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition-all ${
        selected ? colors[grade.color] : unselected
      }`}
    >
      <span className="text-xl font-black">{grade.value}</span>
      <span className="text-xs font-semibold leading-tight">{grade.label.replace("Grade ", "")}</span>
      <span className="text-[9px] leading-tight opacity-70">{grade.desc}</span>
    </button>
  );
}

function GradingContent() {
  const params = useParams();
  const router = useRouter();
  const { profile } = useAuth();
  const id = params.id as string;

  const [item, setItem]       = useState<BStockRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  // Form state
  const [grade, setGrade]             = useState<string>("");
  const [bStockPrice, setBStockPrice] = useState<string>("");
  const [listPrice, setListPrice]     = useState<string>("");
  const [gradingRemarks, setGradingRemarks] = useState<string>("");
  const [conditionNotes, setConditionNotes] = useState<string>("");
  const [bStockStatus, setBStockStatus]     = useState<string>("awaiting_grade");
  const [heroIndex, setHeroIndex]     = useState<number>(0);
  // Extra images
  const [extraFiles, setExtraFiles]   = useState<File[]>([]);
  const [saving, setSaving]           = useState(false);
  const [saveErr, setSaveErr]         = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isAdmin = canManageBStock(profile);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const data = await fetchBStockItem(id);
      if (!data) { setError("Item not found"); return; }
      setItem(data);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const row = data as any;
      setGrade(row.grade ?? "");
      setBStockPrice(row.b_stock_price != null ? String(row.b_stock_price) : "");
      setListPrice(row.list_price != null ? String(row.list_price) : "");
      setGradingRemarks(row.grading_remarks ?? "");
      setConditionNotes(row.condition_notes ?? "");
      setBStockStatus(row.b_stock_status ?? "awaiting_grade");
      setHeroIndex(row.hero_image_index ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { void load(); }, [load]);

  async function handleSave() {
    if (!item) return;
    setSaving(true); setSaveErr(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const row = item as any;
      let imageUrls: string[] = row.image_urls ?? [];

      if (extraFiles.length > 0) {
        const newUrls = await uploadBStockImages(item.id, extraFiles);
        imageUrls = [...imageUrls, ...newUrls];
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const patch: any = {
        grade: grade || null,
        b_stock_price: bStockPrice ? parseFloat(bStockPrice) : null,
        list_price: listPrice ? parseFloat(listPrice) : null,
        grading_remarks: gradingRemarks || null,
        condition_notes: conditionNotes || null,
        b_stock_status: bStockStatus,
        hero_image_index: heroIndex,
        image_urls: imageUrls,
        graded_by: user?.id ?? null,
        graded_at: new Date().toISOString(),
      };
      if (bStockStatus === "listed" && !row.b_stock_listed_at) {
        patch.b_stock_listed_at = new Date().toISOString();
      }

      await patchBStockItem(item.id, patch);
      router.push("/b-stock/admin");
    } catch (e) {
      setSaveErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row = item as any;
  const imageUrls: string[] = row?.image_urls ?? [];

  return (
    <div>
      <PageHeader
        title={item ? (item.sku ?? "B-Stock Item") : "Loading…"}
        subtitle={item ? (item.product ?? undefined) : undefined}
        actions={
          <Link href="/b-stock/admin" className="text-sm text-indigo-600 hover:underline dark:text-indigo-400">
            ← Grade Queue
          </Link>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-400">Loading…</div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
        </div>
      ) : item ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left — photos + item info */}
          <div className="space-y-4">
            <div className={surface}>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Photos</p>
              </div>
              <div className="p-4">
                <PhotoCarousel
                  urls={imageUrls}
                  heroIndex={heroIndex}
                  onHeroChange={isAdmin ? setHeroIndex : undefined}
                />
                {isAdmin && (
                  <div className="mt-3">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => setExtraFiles(Array.from(e.target.files ?? []).slice(0, 5))}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className={btnSecondary}
                    >
                      Add more photos {extraFiles.length > 0 ? `(${extraFiles.length} selected)` : ""}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className={surface}>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Item Details</p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {[
                  ["SKU", item.sku],
                  ["Product", item.product],
                  ["Brand", item.brand],
                  ["ASIN", item.asin],
                  ["Qty", item.qty],
                  ["Serial #", row.serial_number],
                  ["Channel", channelLabel(item.channel)],
                  ["Return reason", reasonLabel(item.reason)],
                  ["Received", formatDate(item.received_date ?? item.created_at)],
                  ["Return ID", item.return_ref],
                  ["Order ID", item.order_ref],
                  ["Notes", item.notes],
                  ["Kesh remarks", row.kesh_remarks],
                ].map(([label, value]) => value ? (
                  <div key={label as string} className="flex gap-3 px-4 py-2.5 text-sm">
                    <span className="w-28 shrink-0 text-slate-500">{label}</span>
                    <span className="text-slate-900 dark:text-slate-100">{value}</span>
                  </div>
                ) : null)}
              </div>

              {/* Dispute */}
              {row?.dispute_raised && (
                <div className="border-t border-slate-200 p-4 dark:border-slate-800">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-amber-600">Dispute</p>
                  <div className="space-y-1 text-sm">
                    {item.dispute_id && <p><span className="text-slate-500">ID:</span> {item.dispute_id}</p>}
                    {item.claim_amount != null && <p><span className="text-slate-500">Claim:</span> AED {Number(item.claim_amount).toFixed(2)}</p>}
                    {row.dispute_amount_granted != null && <p><span className="text-slate-500">Granted:</span> AED {Number(row.dispute_amount_granted).toFixed(2)}</p>}
                    {row.dispute_rejection_reason && <p><span className="text-slate-500">Rejection:</span> {row.dispute_rejection_reason}</p>}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right — grading + pricing */}
          <div className="space-y-4">
            {/* Status */}
            <div className={surface}>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Status</p>
              </div>
              <div className="p-4">
                {isAdmin ? (
                  <div className="flex flex-wrap gap-2">
                    {B_STOCK_STATUSES.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => setBStockStatus(s.value)}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                          bStockStatus === s.value
                            ? statusColor(s.value) + " ring-1 ring-inset ring-current/30"
                            : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className={`inline-flex rounded-full px-3 py-1.5 text-xs font-semibold uppercase ${statusColor(row.b_stock_status)}`}>
                    {statusLabel(row.b_stock_status)}
                  </span>
                )}
              </div>
            </div>

            {/* Grade */}
            <div className={surface}>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Grade</p>
              </div>
              <div className="p-4">
                {isAdmin ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {B_STOCK_GRADES.map((g) => (
                      <GradeButton
                        key={g.value}
                        grade={g}
                        selected={grade === g.value}
                        onClick={() => setGrade((prev) => prev === g.value ? "" : g.value)}
                      />
                    ))}
                  </div>
                ) : grade ? (
                  <span className={`inline-flex rounded-full px-4 py-1.5 text-sm font-bold ${gradeColor(grade)}`}>
                    Grade {grade} — {B_STOCK_GRADES.find((g) => g.value === grade)?.label.split(" — ")[0] ?? ""}
                  </span>
                ) : (
                  <p className="text-sm text-slate-400">Not graded yet</p>
                )}
              </div>
            </div>

            {/* Pricing */}
            <div className={surface}>
              <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Pricing (AED)</p>
              </div>
              <div className="space-y-3 p-4">
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    List price (reference)
                  </label>
                  {isAdmin ? (
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      placeholder="0.00"
                      value={listPrice}
                      onChange={(e) => setListPrice(e.target.value)}
                    />
                  ) : (
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      {listPrice ? `AED ${parseFloat(listPrice).toFixed(2)}` : "—"}
                    </p>
                  )}
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    B-Stock price (resale)
                  </label>
                  {isAdmin ? (
                    <input
                      type="number"
                      step="0.01"
                      className={inputClass}
                      placeholder="0.00"
                      value={bStockPrice}
                      onChange={(e) => setBStockPrice(e.target.value)}
                    />
                  ) : (
                    <p className="text-lg font-bold text-indigo-700 dark:text-indigo-400">
                      {bStockPrice ? `AED ${parseFloat(bStockPrice).toFixed(2)}` : "—"}
                    </p>
                  )}
                </div>
                {isAdmin && listPrice && bStockPrice && (
                  <div className="rounded-lg bg-slate-50 p-2 text-xs dark:bg-slate-800">
                    <span className="text-slate-500">Discount: </span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {(((parseFloat(listPrice) - parseFloat(bStockPrice)) / parseFloat(listPrice)) * 100).toFixed(0)}% off
                    </span>
                    <span className="ml-2 text-slate-500">
                      (AED {(parseFloat(listPrice) - parseFloat(bStockPrice)).toFixed(2)} saved)
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Remarks */}
            {isAdmin && (
              <div className={surface}>
                <div className="border-b border-slate-200 p-4 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Grading Notes (internal only)</p>
                </div>
                <div className="space-y-3 p-4">
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Grading remarks
                    </label>
                    <textarea
                      rows={2}
                      className={inputClass}
                      placeholder="Internal grading notes — not visible to resellers"
                      value={gradingRemarks}
                      onChange={(e) => setGradingRemarks(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Condition notes (visible to resellers)
                    </label>
                    <textarea
                      rows={2}
                      className={inputClass}
                      placeholder="Describe the item condition for resellers"
                      value={conditionNotes}
                      onChange={(e) => setConditionNotes(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {isAdmin && (
              <div className="space-y-2">
                {saveErr && <p className="text-sm text-red-600 dark:text-red-400">{saveErr}</p>}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => router.push("/b-stock/admin")}
                    className={`${btnSecondary} flex-1`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    disabled={saving}
                    className={`${btnPrimary} flex-1 disabled:opacity-60`}
                  >
                    {saving ? "Saving…" : "Save"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function BStockGradingPage() {
  return (
    <RouteGuard requireCapability="b_stock_admin">
      <AppShell>
        <GradingContent />
      </AppShell>
    </RouteGuard>
  );
}
