import { authorizeAnyUser } from "@/lib/noon/serverAuth";
import { createClient } from "@supabase/supabase-js";

import { fetchSkuPricing, sellerConfigured } from "@/lib/spapi/sellerClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Sync own price + Buy Box for the SKUs in the cost/expected-in-hand master. */
export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return Response.json({ ok: false, error: "Server DB not configured." }, { status: 500 });

  if (!(await authorizeAnyUser(request))) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  if (!sellerConfigured()) return Response.json({ ok: false, error: "Seller SP-API not configured." }, { status: 500 });

  const svc = createClient(url, service, { auth: { persistSession: false } });
  // SKUs to price = the expected-in-hand master ∪ every SKU we've seen in orders,
  // so pricing works even before any expected-in-hand is uploaded.
  const [{ data: costRows }, { data: itemRows }] = await Promise.all([
    svc.from("seller_sku_costs").select("seller_sku"),
    svc.from("seller_order_items").select("seller_sku, asin").not("seller_sku", "is", null).limit(20000),
  ]);
  const set = new Set<string>();
  const asinBySku = new Map<string, string>();
  for (const r of costRows ?? []) { const s = (r as { seller_sku: string | null }).seller_sku; if (s) set.add(s); }
  for (const r of itemRows ?? []) {
    const row = r as { seller_sku: string | null; asin: string | null };
    if (row.seller_sku) { set.add(row.seller_sku); if (row.asin && !asinBySku.has(row.seller_sku)) asinBySku.set(row.seller_sku, row.asin); }
  }
  const skus = [...set];
  if (skus.length === 0) {
    return Response.json({ ok: true, count: 0, note: "No SKUs known yet — run Sync now (orders) or import your product list first." });
  }

  // Carry forward Buy Box already fetched in prior runs, so this run's cap is
  // spent only on SKUs that still need it (progressive backfill).
  const { data: priorRows } = await svc
    .from("seller_sku_pricing")
    .select("seller_sku, asin, buybox_price, lowest_price, is_buybox_winner, offer_count");
  const prior = new Map<string, { buyboxPrice: number | null; lowestPrice: number | null; isBuyboxWinner: boolean | null; offerCount: number | null; asin: string | null }>();
  for (const r of priorRows ?? []) {
    const x = r as { seller_sku: string; asin: string | null; buybox_price: number | null; lowest_price: number | null; is_buybox_winner: boolean | null; offer_count: number | null };
    prior.set(x.seller_sku, { buyboxPrice: x.buybox_price, lowestPrice: x.lowest_price, isBuyboxWinner: x.is_buybox_winner, offerCount: x.offer_count, asin: x.asin });
  }

  const nowIso = new Date().toISOString();
  try {
    const pricing = await fetchSkuPricing(skus, { offersCap: 200, asinBySku, prior });
    const rows = pricing.map((p) => ({
      seller_sku: p.sellerSku,
      asin: p.asin,
      currency: p.currency,
      my_price: p.myPrice,
      buybox_price: p.buyboxPrice,
      lowest_price: p.lowestPrice,
      is_buybox_winner: p.isBuyboxWinner,
      offer_count: p.offerCount,
      raw: p.raw as never,
      synced_at: nowIso,
    }));
    if (rows.length) {
      const { error } = await svc.from("seller_sku_pricing").upsert(rows, { onConflict: "seller_sku" });
      if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
    }
    const withBuyBox = rows.filter((r) => r.buybox_price != null).length;
    // SKUs that have an ASIN but still no Buy Box → will be picked up next run.
    const remaining = rows.filter((r) => r.asin != null && r.buybox_price == null).length;
    return Response.json({ ok: true, count: rows.length, withBuyBox, remaining, lastSync: nowIso });
  } catch (e) {
    return Response.json({ ok: false, error: e instanceof Error ? e.message : "Price sync failed." }, { status: 500 });
  }
}
