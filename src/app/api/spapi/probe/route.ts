import { authorizeManager } from "@/lib/noon/serverAuth";
import { spapiConfigured, spapiProbe } from "@/lib/spapi/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Manager-only: probe which Vendor APIs / reports our roles allow. */
export async function GET(request: Request): Promise<Response> {
  if (!(await authorizeManager(request))) {
    return Response.json({ ok: false, error: "Unauthorized (manager only)." }, { status: 401 });
  }
  if (!spapiConfigured()) return Response.json({ ok: false, error: "SP-API not configured." });
  const results = await spapiProbe();
  return Response.json({ ok: true, results });
}
