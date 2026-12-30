"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

import { useAuth } from "@/app/providers/AuthProvider";
import { AppShell } from "@/components/AppShell";
import { PageHeader } from "@/components/PageHeader";
import { RouteGuard } from "@/components/RouteGuard";
import { surface } from "@/components/ui";
import { canManageBStock } from "@/lib/permissions";
import {
  fetchBStockItems,
  fetchBStockStats,
  gradeColor,
  statusColor,
  statusLabel,
  channelLabel,
  type BStockRow,
  type BStockStats,
} from "@/lib/b-stock/queries";
import { formatDate } from "@/lib/format";

function StatCard({
  label,
  value,
  tone,
  href,
}: {
  label: string;
  value: number;
  tone?: string;
  href?: string;
}) {
  const inner = (
    <div className={`${surface} flex flex-col gap-1 p-5 transition-all hover:shadow-md`}>
      <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className={`text-3xl font-bold tabular-nums ${tone ?? "text-slate-900 dark:text-slate-100"}`}>
        {value}
      </p>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

function PipelineBar({ stats }: { stats: BStockStats }) {
  const steps = [
    { label: "Received",        count: stats.received,       color: "bg-blue-500" },
    { label: "Awaiting Images", count: stats.awaitingImages, color: "bg-amber-500" },
    { label: "Awaiting Grade",  count: stats.awaitingGrade,  color: "bg-violet-500" },
    { label: "Listed",          count: stats.listed,         color: "bg-emerald-500" },
    { label: "Sold",            count: stats.sold,           color: "bg-slate-400" },
  ];

  return (
    <div className={`${surface} p-5`}>
      <p className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Pipeline</p>
      <div className="flex gap-1 overflow-x-auto pb-1">
        {steps.map((s, i) => (
          <div key={s.label} className="flex flex-1 min-w-0 flex-col items-center gap-1.5">
            <div className="w-full flex items-center gap-1">
              <div className={`h-2 flex-1 rounded-full ${s.count > 0 ? s.color : "bg-slate-200 dark:bg-slate-700"}`} />
              {i < steps.length - 1 && (
                <svg className="h-3 w-3 shrink-0 text-slate-300" fill="none" viewBox="0 0 12 12">
                  <path stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" d="M4 2l4 4-4 4" />
                </svg>
              )}
            </div>
            <div className="text-center">
              <p className="text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">{s.count}</p>
              <p className="text-[9px] text-slate-500 leading-tight">{s.label}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BStockContent() {
  const { profile } = useAuth();
  const [stats, setStats]   = useState<BStockStats | null>(null);
  const [recent, setRecent] = useState<BStockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState<string | null>(null);

  const isAdmin = canManageBStock(profile);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const [s, items] = await Promise.all([fetchBStockStats(), fetchBStockItems()]);
      setStats(s);
      setRecent(items.slice(0, 20));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div>
      <PageHeader
        title="B-Stock"
        subtitle="Marketplace returns graded and listed for resale."
        actions={
          <div className="flex items-center gap-2">
            <Link
              href="/b-stock/intake"
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-b from-indigo-500 to-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_2px_6px_-1px_rgba(79,70,229,0.4)] transition-all hover:from-indigo-500 hover:to-indigo-500"
            >
              + New Intake
            </Link>
            {isAdmin && (
              <Link
                href="/b-stock/admin"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-gradient-to-b from-white to-slate-100 px-4 py-2 text-sm font-medium text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200"
              >
                Grade Queue
              </Link>
            )}
            <Link
              href="/b-stock/images"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-gradient-to-b from-white to-slate-100 px-4 py-2 text-sm font-medium text-slate-700 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_1px_2px_rgba(15,23,42,0.08)] dark:border-slate-700 dark:from-slate-800 dark:to-slate-900 dark:text-slate-200"
            >
              Images Queue
            </Link>
          </div>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-20 text-sm text-slate-400">Loading…</div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950">
          <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
          <button onClick={() => void load()} className="mt-2 text-xs underline">Retry</button>
        </div>
      ) : stats ? (
        <div className="space-y-5">
          {/* Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <StatCard label="Total"          value={stats.total}          />
            <StatCard label="Received"       value={stats.received}       tone="text-blue-700 dark:text-blue-400" href="/b-stock/images" />
            <StatCard label="Need Images"    value={stats.awaitingImages} tone="text-amber-700 dark:text-amber-400" href="/b-stock/images" />
            <StatCard label="Need Grade"     value={stats.awaitingGrade}  tone="text-violet-700 dark:text-violet-400" href="/b-stock/admin" />
            <StatCard label="Listed"         value={stats.listed}         tone="text-emerald-700 dark:text-emerald-400" />
            <StatCard label="Sold"           value={stats.sold}           tone="text-slate-500" />
          </div>

          <PipelineBar stats={stats} />

          {/* Recent items */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-widest text-slate-500">Recent items</p>
            {recent.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
                <p className="text-sm text-slate-400">No B-stock items yet. Start by logging an intake.</p>
              </div>
            ) : (
              <div className={`${surface} overflow-x-auto`}>
                <table className="min-w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
                    <tr>
                      <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">SKU / Product</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Channel</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Received</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Status</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-left font-medium text-slate-500">Grade</th>
                      <th className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-slate-500">Price (AED)</th>
                      <th className="whitespace-nowrap px-3 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((r) => {
                      // eslint-disable-next-line @typescript-eslint/no-explicit-any
                      const row = r as any;
                      return (
                        <tr key={r.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/30">
                          <td className="whitespace-nowrap px-3 py-2.5">
                            <p className="font-medium text-slate-900 dark:text-slate-100">{r.sku ?? "—"}</p>
                            <p className="text-xs text-slate-500 truncate max-w-[200px]">{r.product ?? ""}</p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-400">
                            {channelLabel(r.channel)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5 text-slate-600 dark:text-slate-400">
                            {formatDate(r.received_date ?? r.created_at)}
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
                          <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-900 dark:text-slate-100">
                            {row.b_stock_price != null ? `AED ${Number(row.b_stock_price).toFixed(2)}` : "—"}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2.5">
                            {isAdmin && (
                              <Link
                                href={`/b-stock/admin/${r.id}`}
                                className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                Grade →
                              </Link>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function BStockPage() {
  return (
    <RouteGuard requireCapability="b_stock">
      <AppShell>
        <BStockContent />
      </AppShell>
    </RouteGuard>
  );
}
