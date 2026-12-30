import { authorizeAdmin, SUPERUSER_UID } from "@/lib/admin/serverAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH /api/admin/user-capabilities
 *  Body: { user_id: string, portal_access: string[] }
 *  Directly sets the user's portal_access. Role assignment still recomputes this —
 *  re-apply after role changes if needed. */
export async function PATCH(request: Request): Promise<Response> {
  const admin = await authorizeAdmin(request);
  if (!admin) return Response.json({ ok: false, error: "Unauthorized." }, { status: 403 });

  let body: { user_id: string; portal_access: string[] };
  try {
    body = await request.json() as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const { user_id, portal_access } = body;
  if (!user_id) return Response.json({ ok: false, error: "user_id required." }, { status: 400 });
  if (!Array.isArray(portal_access)) return Response.json({ ok: false, error: "portal_access must be an array." }, { status: 400 });
  if (user_id === SUPERUSER_UID) return Response.json({ ok: false, error: "Cannot modify superuser access." }, { status: 403 });

  const { error } = await admin.svc.from("users").update({ portal_access }).eq("id", user_id);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });

  return Response.json({ ok: true });
}
