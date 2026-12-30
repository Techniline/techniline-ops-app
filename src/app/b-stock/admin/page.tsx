"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { RouteGuard } from "@/components/RouteGuard";
import { surface, tableWrap } from "@/components/ui";
import { formatDate } from "@/lib/format";
import {
  fetchBStockItems,
  gradeColor,
  statusColor,
  statusLabel,
  channelLabel,
  reasonLabel,
  B_STOCK_STATUSES,
  type BStockRow,
  type BStockStatus,
} from "@/lib/b-stock/queries";

type FilterStatus = BStockStatus | "all";

function AdminQueueContent() {
  const [items, setItems]           = useState<BStockRow[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("awaiting_grade");

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const all = await fetchBStockItems();
      setItems(all);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = statusFilter === "all"
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ? items
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    : items.filter((r) => (r as any).b_stock_status === statusFilter);

  // Count per status for filter badges
  const counts = Object.fromEntries(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    B_STOCK_STATUSES.map((s) => [s.value, items.filter((r) => (r as any).b_stock_status === s.value).length])
  ) as Record<string, number>;

  return (
    <div>
      <PageHeader
        title="Grade Queue"
        subtitle="Grade B-stock items and set resale prices."
      />

      {/* Status filter tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            statusFilter === "all"
              ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
          }`}
        >
          All ({items.length})
        </button>
        {B_STOCK_STATUSES.map((s) => (
          <button
            key={s.value}
            type="button"
            onClick={() => setStatusFilter(s.value)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === s.value
                ? `${statusColor(s.value)} ring-1 ring-inset ring-current/30`
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700"
            }`}
          >
            {s.label} {counts[s.value] > 0 ? `(${counts[s.value]})` : ""}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-400">Loading…</div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button onClick={() => void load()} className="mt-2 text-xs underline">Retry</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-14 text-center dark:border-slate-700">
          <p className="text-sm text-slate-500">
            {statusFilter === "awaiting_grade" ? "No items waiting to be graded." : "Nothing here yet."}
          </p>
        </div>
      ) : (
        <div className={tableWrap}>
          <table className="min-w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
              <tr>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Photo</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">SKU / Product</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Channel</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Reason</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Received</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Status</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Grade</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-500">List Price</th>
                <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-500">B-Stock Price</th>
                <th className="whitespace-nowrap px-3 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                const row = item as any;
                const heroImg = (row.image_urls ?? [])[row.hero_image_index ?? 0] as string | undefined;
                return (
                  <tr key={item.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/30">
                    <td className="px-3 py-2">
                      <div className="h-12 w-12 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800">
                        {heroImg ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={heroImg} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center">
                            <svg className="h-5 w-5 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909m-18 3.75h16.5a1.5 1.5 0 001.5-1.5V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5zm10.5-11.25h.008v.008h-.008V8.25zm.375 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                            </svg>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{item.sku ?? "—"}</p>
                      <p className="max-w-[180px] truncate text-xs text-slate-500">{item.product ?? ""}</p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-400">
                      {channelLabel(item.channel)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-400">
                      {reasonLabel(item.reason)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-400">
                      {formatDate(item.received_date ?? item.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${statusColor(row.b_stock_status)}`}>
                        {statusLabel(row.b_stock_status)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {row.grade ? (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${gradeColor(row.grade)}`}>
                          {row.grade}
                        </span>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-400">
                      {row.list_price != null ? `AED ${Number(row.list_price).toFixed(2)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {row.b_stock_price != null ? `AED ${Number(row.b_stock_price).toFixed(2)}` : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <Link
                        href={`/b-stock/admin/${item.id}`}
                        className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {row.grade ? "Edit →" : "Grade →"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function BStockAdminPage() {
  return (
    <RouteGuard requireCapability="b_stock_admin">
      <AppShell>
        <AdminQueueContent />
      </AppShell>
    </RouteGuard>
  );
}
