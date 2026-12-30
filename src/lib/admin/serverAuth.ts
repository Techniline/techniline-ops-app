import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Vihan — the only account that can manage roles and users. */
export const SUPERUSER_UID = "c4abda49-13e9-41fd-acae-88acd4aa7fcb";

export function makeServiceClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return null;
  return createClient(url, service, { auth: { persistSession: false } });
}

/** Returns `{ uid, svc }` for the superuser or any manager, null otherwise. */
export async function authorizeAdmin(
  request: Request,
): Promise<{ uid: string; svc: SupabaseClient } | null> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const auth = createClient(url, anon, { auth: { persistSession: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) return null;

  const uid = data.user.id;
  const svc = makeServiceClient();
  if (!svc) return null;

  if (uid === SUPERUSER_UID) return { uid, svc };

  const { data: row } = await svc.from("users").select("role").eq("id", uid).maybeSingle();
  const role = (row as { role?: string } | null)?.role ?? null;
  if (role !== "manager") return null;

  return { uid, svc };
}
