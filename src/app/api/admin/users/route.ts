import { authorizeAdmin } from "@/lib/admin/serverAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/admin/users
 * Body: { email, full_name, role, avatar_initials? }
 * Finds the Supabase Auth user by email and creates/upserts their public.users row.
 */
export async function POST(request: Request): Promise<Response> {
  const admin = await authorizeAdmin(request);
  if (!admin) return Response.json({ ok: false, error: "Unauthorized." }, { status: 403 });

  let body: { email?: string; full_name?: string; role?: string; avatar_initials?: string; uid?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  const email = body.email?.trim().toLowerCase();
  const fullName = body.full_name?.trim();
  const role = body.role?.trim() ?? "logistics";

  if (!email) return Response.json({ ok: false, error: "Email is required." }, { status: 400 });
  if (!fullName) return Response.json({ ok: false, error: "Full name is required." }, { status: 400 });

  let authUid = body.uid?.trim() || null;

  if (!authUid) {
    // Try to find the Supabase Auth user by email — paginate until found or exhausted
    let found: { id: string } | null = null;
    let page = 1;
    while (!found) {
      const { data: listData, error: listErr } = await admin.svc.auth.admin.listUsers({ page, perPage: 1000 });
      if (listErr) return Response.json({ ok: false, error: `Could not query auth users: ${listErr.message}` }, { status: 500 });
      const users = listData?.users ?? [];
      const match = users.find((u) => u.email?.toLowerCase() === email);
      if (match) { found = { id: match.id }; break; }
      if (users.length < 1000) break; // last page
      page++;
    }
    if (!found) {
      return Response.json({
        ok: false,
        error: `No Supabase Auth user found with email ${email}. Paste their UID from the Supabase Auth dashboard into the UID field and try again.`,
      }, { status: 404 });
    }
    authUid = found.id;
  }

  const avatarInitials = body.avatar_initials?.trim()
    || fullName.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);

  const { error: upsertErr } = await admin.svc
    .from("users")
    .upsert(
      { id: authUid, email, full_name: fullName, role, avatar_initials: avatarInitials, active: true },
      { onConflict: "id" }
    );

  if (upsertErr) return Response.json({ ok: false, error: `Could not create user: ${upsertErr.message}` }, { status: 500 });

  return Response.json({ ok: true, id: authUid, email, full_name: fullName });
}

/**
 * PATCH /api/admin/users
 * Body: { id, full_name?, avatar_initials?, role? }
 * Updates a user's profile fields in public.users.
 */
export async function PATCH(request: Request): Promise<Response> {
  const admin = await authorizeAdmin(request);
  if (!admin) return Response.json({ ok: false, error: "Unauthorized." }, { status: 403 });

  let body: { id?: string; full_name?: string; avatar_initials?: string; role?: string };
  try {
    body = await request.json() as typeof body;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON." }, { status: 400 });
  }

  if (!body.id) return Response.json({ ok: false, error: "User id is required." }, { status: 400 });

  const patch: Record<string, string> = {};
  if (body.full_name != null) patch.full_name = body.full_name.trim();
  if (body.avatar_initials != null) patch.avatar_initials = body.avatar_initials.trim().toUpperCase().slice(0, 2);
  if (body.role != null) patch.role = body.role.trim();

  if (Object.keys(patch).length === 0) return Response.json({ ok: false, error: "Nothing to update." }, { status: 400 });

  const { error } = await admin.svc.from("users").update(patch).eq("id", body.id);
  if (error) return Response.json({ ok: false, error: `Update failed: ${error.message}` }, { status: 500 });

  return Response.json({ ok: true });
}
