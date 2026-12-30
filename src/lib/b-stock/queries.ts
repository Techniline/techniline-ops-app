"use client";

import { supabase } from "@/lib/supabaseClient";
import type { Tables } from "@/lib/types";

export type BStockRow = Tables<"marketplace_returns">;

export type BStockStatus =
  | "received"
  | "awaiting_images"
  | "awaiting_grade"
  | "listed"
  | "sold"
  | "withdrawn";

export type BStockGrade = "A" | "B" | "C" | "D";

export const B_STOCK_STATUSES: { value: BStockStatus; label: string }[] = [
  { value: "received",        label: "Received" },
  { value: "awaiting_images", label: "Awaiting Images" },
  { value: "awaiting_grade",  label: "Awaiting Grade" },
  { value: "listed",          label: "Listed" },
  { value: "sold",            label: "Sold" },
  { value: "withdrawn",       label: "Withdrawn" },
];

export const B_STOCK_GRADES: { value: BStockGrade; label: string; desc: string; color: string }[] = [
  { value: "A", label: "Grade A", desc: "Open box — like new, all accessories included", color: "emerald" },
  { value: "B", label: "Grade B", desc: "Excellent — light use, minor marks, fully functional", color: "sky" },
  { value: "C", label: "Grade C", desc: "Good — visible wear, fully functional", color: "amber" },
  { value: "D", label: "Grade D", desc: "Fair — heavy wear or damage, sold as-is", color: "rose" },
];

export const B_STOCK_CHANNELS: { value: string; label: string }[] = [
  { value: "amazon_vendor",  label: "Amazon Vendor" },
  { value: "amazon_seller",  label: "Amazon Seller" },
  { value: "amazon_flex",    label: "Amazon Flex" },
  { value: "amazon_df",      label: "Amazon DF" },
  { value: "noon",           label: "Noon" },
  { value: "musicmajlis",    label: "MusicMajlis" },
  { value: "other",          label: "Other" },
];

export const B_STOCK_REASONS: { value: string; label: string }[] = [
  { value: "damaged_in_transit",   label: "Damaged in transit" },
  { value: "damaged_packaging",    label: "Damaged packaging / open box" },
  { value: "customer_changed_mind",label: "Customer changed mind" },
  { value: "wrong_item_sent",      label: "Wrong item sent" },
  { value: "faulty",               label: "Faulty / not working" },
  { value: "missing_accessories",  label: "Missing accessories" },
  { value: "other",                label: "Other" },
];

export function gradeColor(grade: string | null | undefined): string {
  switch (grade) {
    case "A": return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300";
    case "B": return "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300";
    case "C": return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
    case "D": return "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300";
    default:  return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
  }
}

export function statusColor(status: string | null | undefined): string {
  switch (status) {
    case "received":        return "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300";
    case "awaiting_images": return "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300";
    case "awaiting_grade":  return "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300";
    case "listed":          return "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300";
    case "sold":            return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
    case "withdrawn":       return "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300";
    default:                return "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400";
  }
}

export function statusLabel(status: string | null | undefined): string {
  return B_STOCK_STATUSES.find((s) => s.value === status)?.label ?? (status ?? "—");
}

export function channelLabel(ch: string | null | undefined): string {
  return B_STOCK_CHANNELS.find((c) => c.value === ch)?.label ?? (ch ?? "—");
}

export function reasonLabel(r: string | null | undefined): string {
  return B_STOCK_REASONS.find((x) => x.value === r)?.label ?? (r ?? "—");
}

/** All B-stock items — those with a b_stock_status set. */
export async function fetchBStockItems(statusFilter?: BStockStatus): Promise<BStockRow[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (supabase.from("marketplace_returns") as any)
    .select("*")
    .not("b_stock_status", "eq", null)
    .order("created_at", { ascending: false })
    .limit(500);
  if (statusFilter) q = q.eq("b_stock_status", statusFilter);
  const { data, error } = await q;
  if (error) throw new Error((error as Error).message);
  return (data ?? []) as BStockRow[];
}

/** Single item by ID. */
export async function fetchBStockItem(id: string): Promise<BStockRow | null> {
  const { data, error } = await supabase
    .from("marketplace_returns")
    .select("*")
    .eq("id", id)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/** Create a new B-stock intake record. */
export async function createBStockItem(payload: Partial<BStockRow>): Promise<BStockRow> {
  const { data: { user } } = await supabase.auth.getUser();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const insert: any = {
    ...payload,
    b_stock_status: "received",
    physical_status: "received",
    doc_status: "pending",
    logged_by: user?.id ?? null,
    logged_by_name: user?.email ?? null,
  };
  const { data, error } = await supabase
    .from("marketplace_returns")
    .insert(insert)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as BStockRow;
}

/** Patch any fields on a B-stock item (accepts new migration columns via any). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function patchBStockItem(id: string, patch: any): Promise<void> {
  const { error } = await (supabase.from("marketplace_returns") as any)
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw new Error((error as Error).message);
}

/** Upload images for a B-stock item (reuses return-images bucket). */
export async function uploadBStockImages(itemId: string, files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) {
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
    const path = `${itemId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
    const { error } = await supabase.storage.from("return-images").upload(path, file);
    if (error) throw new Error(`Upload failed: ${error.message}`);
    const { data } = supabase.storage.from("return-images").getPublicUrl(path);
    urls.push(data.publicUrl);
  }
  return urls;
}

export interface BStockStats {
  total: number;
  received: number;
  awaitingImages: number;
  awaitingGrade: number;
  listed: number;
  sold: number;
}

export async function fetchBStockStats(): Promise<BStockStats> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase.from("marketplace_returns") as any)
    .select("b_stock_status")
    .not("b_stock_status", "eq", null);
  if (error) throw new Error((error as Error).message);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows: any[] = data ?? [];
  return {
    total:         rows.length,
    received:      rows.filter((r) => r.b_stock_status === "received").length,
    awaitingImages:rows.filter((r) => r.b_stock_status === "awaiting_images").length,
    awaitingGrade: rows.filter((r) => r.b_stock_status === "awaiting_grade").length,
    listed:        rows.filter((r) => r.b_stock_status === "listed").length,
    sold:          rows.filter((r) => r.b_stock_status === "sold").length,
  };
}
