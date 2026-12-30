import { authorizeManager } from "@/lib/noon/serverAuth";
import { sellerConfigured, sellerMarketplaceId, sellerPing, sellerProbe } from "@/lib/spapi/sellerClient";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Manager-only: verify the Seller SP-API creds and (optionally) probe roles. */
export async function GET(request: Request): Promise<Response> {
  if (!(await authorizeManager(request))) {
    return Response.json({ ok: false, error: "Unauthorized (manager only)." }, { status: 401 });
  }
  if (!sellerConfigured()) {
    return Response.json({ ok: false, configured: false, error: "Seller SP-API env vars not set." });
  }
  const probe = new URL(request.url).searchParams.get("probe") === "1";
  const ping = await sellerPing();
  return Response.json({
    ok: ping.ok,
    configured: true,
    marketplaceId: sellerMarketplaceId(),
    detail: ping.detail,
    ...(probe ? { results: await sellerProbe() } : {}),
  });
}
