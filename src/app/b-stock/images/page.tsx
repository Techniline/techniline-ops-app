"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/app/providers/AuthProvider";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { RouteGuard } from "@/components/RouteGuard";
import { btnPrimary, btnSecondary, inputClass, surface } from "@/components/ui";
import { formatDate } from "@/lib/format";
import {
  fetchBStockItems,
  patchBStockItem,
  uploadBStockImages,
  channelLabel,
  reasonLabel,
  type BStockRow,
} from "@/lib/b-stock/queries";
import { supabase } from "@/lib/supabaseClient";

function ImageQueueContent() {
  const { profile } = useAuth();
  const [items, setItems]       = useState<BStockRow[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [selected, setSelected] = useState<BStockRow | null>(null);
  const [files, setFiles]       = useState<File[]>([]);
  const [previews, setPreviews] = useState<string[]>([]);
  const [remarks, setRemarks]   = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const all = await fetchBStockItems();
      // Show items that need images: received or awaiting_images
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setItems(all.filter((r) => ["received", "awaiting_images"].includes((r as any).b_stock_status)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  function openItem(item: BStockRow) {
    setSelected(item);
    setFiles([]); setPreviews([]); setRemarks(""); setUploadErr(null);
  }

  function handleFiles(picked: FileList | null) {
    const arr = Array.from(picked ?? []).slice(0, 5);
    setFiles(arr);
    setPreviews(arr.map((f) => URL.createObjectURL(f)));
  }

  async function handleUpload() {
    if (!selected || files.length === 0) return;
    setUploading(true); setUploadErr(null);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const existing: string[] = (selected as any).image_urls ?? [];
      const newUrls = await uploadBStockImages(selected.id, files);
      const allUrls = [...existing, ...newUrls];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await patchBStockItem(selected.id, {
        image_urls: allUrls,
        kesh_remarks: remarks || null,
        images_added_by: user?.id ?? null,
        images_added_at: new Date().toISOString(),
        b_stock_status: "awaiting_grade",
      } as any);
      setSelected(null);
      await load();
    } catch (e) {
      setUploadErr(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Images Queue"
        subtitle="Items waiting for photos before grading."
      />

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-400">Loading…</div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button onClick={() => void load()} className="mt-2 text-xs underline">Retry</button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-14 text-center dark:border-slate-700">
          <svg className="mx-auto mb-3 h-10 w-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.776 48.776 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
          </svg>
          <p className="text-sm text-slate-500">All items have photos — nothing in the queue!</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const row = item as any;
            const hasImages = (row.image_urls ?? []).length > 0;
            return (
              <div key={item.id} className={`${surface} flex flex-col gap-3 p-4`}>
                {/* Thumbnail */}
                <div className="h-36 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
                  {hasImages ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={row.image_urls[0]}
                      alt={item.sku ?? ""}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <svg className="h-10 w-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                      </svg>
                    </div>
                  )}
                </div>

                <div className="flex-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{item.sku ?? "No SKU"}</p>
                  <p className="text-xs text-slate-500 truncate">{item.product ?? "—"}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      {channelLabel(item.channel)}
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                      {reasonLabel(item.reason)}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Received {formatDate(item.received_date ?? item.created_at)}
                  </p>
                  {hasImages && (
                    <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {(row.image_urls as string[]).length} photo{(row.image_urls as string[]).length !== 1 ? "s" : ""} uploaded
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => openItem(item)}
                  className={`${btnPrimary} w-full justify-center`}
                >
                  {hasImages ? "Add more photos" : "Add photos"}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload modal */}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className={`${surface} w-full max-w-lg`}>
            <div className="flex items-start justify-between border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Upload Photos
                </h2>
                <p className="text-sm text-slate-500">{selected.sku} — {selected.product}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Drop zone */}
              <div
                className="relative cursor-pointer rounded-xl border-2 border-dashed border-slate-300 p-8 text-center transition-colors hover:border-indigo-400 dark:border-slate-700 dark:hover:border-indigo-600"
                onClick={() => fileRef.current?.click()}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFiles(e.target.files)}
                />
                <svg className="mx-auto mb-2 h-8 w-8 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                </svg>
                <p className="text-sm text-slate-500">Tap to select photos (up to 5)</p>
              </div>

              {/* Previews */}
              {previews.length > 0 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {previews.map((p, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={i}
                      src={p}
                      alt={`Preview ${i + 1}`}
                      className="h-20 w-20 shrink-0 rounded-lg object-cover"
                    />
                  ))}
                </div>
              )}

              {/* Remarks */}
              <div>
                <label className="mb-0.5 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  Remarks (optional)
                </label>
                <textarea
                  rows={2}
                  className={inputClass}
                  placeholder="Visible scratches on lid, missing remote, etc."
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                />
              </div>

              {uploadErr && <p className="text-sm text-red-600 dark:text-red-400">{uploadErr}</p>}

              <div className="flex gap-2">
                <button type="button" onClick={() => setSelected(null)} className={`${btnSecondary} flex-1`}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpload()}
                  disabled={uploading || files.length === 0}
                  className={`${btnPrimary} flex-1 disabled:opacity-60`}
                >
                  {uploading ? "Uploading…" : `Upload ${files.length > 0 ? files.length : ""} photo${files.length !== 1 ? "s" : ""}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function BStockImagesPage() {
  return (
    <RouteGuard requireCapability="b_stock">
      <AppShell>
        <ImageQueueContent />
      </AppShell>
    </RouteGuard>
  );
}
