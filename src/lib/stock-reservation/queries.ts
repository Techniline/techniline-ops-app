import { supabase as _supabase } from "@/lib/supabaseClient";
import type {
  Impo,
  ImpoLine,
  ImpoLineWithAvailability,
  ImpoWithLines,
  ReservationGroup,
  StockReservation,
} from "./types";

// The new tables (impos, impo_lines, stock_reservations) are not yet in the
// generated database.types.ts — regenerate with `supabase gen types typescript`
// after running the SQL migration. Until then, we bypass strict typing here.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const supabase = _supabase as any;

// ── IMPOs ─────────────────────────────────────────────────────────────────────

export async function fetchImpos(): Promise<Impo[]> {
  const { data, error } = await supabase
    .from("impos")
    .select("*")
    .order("eta", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Impo[];
}

export async function fetchImpoWithLines(impoId: string): Promise<ImpoWithLines | null> {
  const [impoRes, linesRes, reservedRes] = await Promise.all([
    supabase.from("impos").select("*").eq("id", impoId).single(),
    supabase.from("impo_lines").select("*").eq("impo_id", impoId),
    // SECURITY DEFINER RPC bypasses RLS — returns aggregate reserved qty visible to all authenticated users
    supabase.rpc("get_reserved_qty_by_line"),
  ]);

  if (impoRes.error || !impoRes.data) return null;
  const impo = impoRes.data as Impo;
  const lines = (linesRes.data ?? []) as ImpoLine[];

  // Aggregate reserved qty per line
  const reservedMap = new Map<string, number>();
  for (const r of (reservedRes.data ?? []) as { impo_line_id: string; total_reserved: number }[]) {
    reservedMap.set(r.impo_line_id, r.total_reserved);
  }

  const linesWithAvail: ImpoLineWithAvailability[] = lines.map((l) => {
    const reserved = reservedMap.get(l.id) ?? 0;
    return { ...l, qty_reserved: reserved, qty_available: l.qty_incoming - reserved, impo };
  });

  return { ...impo, lines: linesWithAvail };
}

/** All IMPO lines with availability, across all IMPOs — used by the sales view. */
export async function fetchAllLinesWithAvailability(): Promise<ImpoLineWithAvailability[]> {
  // Fetch active IMPOs and reserved qty in parallel first
  const [imposRes, reservedRes] = await Promise.all([
    // Only show lines from active IMPOs — arrived/cancelled are closed for new bookings
    supabase.from("impos").select("*").in("status", ["pending", "in_transit"]).order("eta", { ascending: true }),
    // SECURITY DEFINER RPC bypasses RLS so every authenticated user sees the
    // correct aggregate (pending + approved) reserved qty — not just their own.
    supabase.rpc("get_reserved_qty_by_line"),
  ]);

  const impos = (imposRes.data ?? []) as Impo[];
  const impoIds = impos.map((i) => i.id);
  if (impoIds.length === 0) return [];

  // Filter lines to active IMPOs only — avoids hitting the default Supabase 1000-row cap
  const linesRes = await supabase
    .from("impo_lines")
    .select("*")
    .in("impo_id", impoIds);

  if (linesRes.error) throw new Error(linesRes.error.message);

  const impoMap = new Map<string, Impo>(impos.map((i) => [i.id, i]));
  const reservedMap = new Map<string, number>();
  for (const r of (reservedRes.data ?? []) as { impo_line_id: string; total_reserved: number }[]) {
    reservedMap.set(r.impo_line_id, r.total_reserved);
  }

  return ((linesRes.data ?? []) as ImpoLine[])
    .map((l) => {
      const impo = impoMap.get(l.impo_id);
      if (!impo) return null;
      const reserved = reservedMap.get(l.id) ?? 0;
      return { ...l, qty_reserved: reserved, qty_available: l.qty_incoming - reserved, impo };
    })
    .filter((l): l is ImpoLineWithAvailability => l !== null);
}

export async function updateImpoEta(impoId: string, eta: string): Promise<void> {
  const { error } = await supabase.from("impos").update({ eta }).eq("id", impoId);
  if (error) throw new Error(error.message);
}

// ── Reservations ──────────────────────────────────────────────────────────────

export async function fetchMyReservations(userId: string): Promise<StockReservation[]> {
  const { data, error } = await supabase
    .from("stock_reservations")
    .select("*, impo_line:impo_lines(*, impo:impos(*))")
    .eq("requested_by", userId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockReservation[];
}

/** Manager: all pending reservations with requester name */
export async function fetchPendingReservations(): Promise<StockReservation[]> {
  const { data, error } = await supabase
    .from("stock_reservations")
    .select("*, impo_line:impo_lines(*, impo:impos(*)), requester:users!requested_by(full_name)")
    .eq("status", "pending")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: unknown) => ({
    ...(r as StockReservation),
    requester_name: ((r as Record<string, unknown>).requester as { full_name?: string } | null)?.full_name ?? null,
  }));
}

/** Manager: aggregate stats — reserved units, deposits, still-available units */
export async function fetchManagerStats(): Promise<{
  reservedUnits: number;
  depositsCollected: number;
  availableUnits: number;
}> {
  const [linesRes, reservedRes, groupDepositsRes, standaloneDepositsRes] = await Promise.all([
    supabase.from("impo_lines").select("qty_incoming"),
    supabase.from("stock_reservations").select("qty_requested").in("status", ["pending", "approved"]),
    // Group orders: count the deposit once per group (not once per SKU line)
    supabase.from("reservation_groups").select("amount_paid").neq("status", "cancelled"),
    // Standalone orders: single-SKU reservations with no group
    supabase.from("stock_reservations").select("amount_paid").neq("status", "cancelled").is("group_id", null),
  ]);

  const totalIn = ((linesRes.data ?? []) as { qty_incoming: number }[]).reduce((s, l) => s + l.qty_incoming, 0);
  const reserved = ((reservedRes.data ?? []) as { qty_requested: number }[]).reduce((s, r) => s + r.qty_requested, 0);
  const deposits =
    ((groupDepositsRes.data ?? []) as { amount_paid: number | null }[]).reduce((s, r) => s + (r.amount_paid ?? 0), 0) +
    ((standaloneDepositsRes.data ?? []) as { amount_paid: number | null }[]).reduce((s, r) => s + (r.amount_paid ?? 0), 0);

  return { reservedUnits: reserved, depositsCollected: deposits, availableUnits: Math.max(0, totalIn - reserved) };
}

/** Manager: all reservations (for the activity log view) */
export async function fetchAllReservations(): Promise<StockReservation[]> {
  const { data, error } = await supabase
    .from("stock_reservations")
    .select("*, impo_line:impo_lines(*, impo:impos(*)), requester:users!requested_by(full_name), reviewer:users!reviewed_by(full_name)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: unknown) => ({
    ...(r as StockReservation),
    requester_name: ((r as Record<string, unknown>).requester as { full_name?: string } | null)?.full_name ?? null,
    reviewer_name: ((r as Record<string, unknown>).reviewer as { full_name?: string } | null)?.full_name ?? null,
  }));
}

/** Manager: pending reservations grouped by reservation_group — includes group metadata */
export async function fetchPendingGrouped(): Promise<{
  standalone: StockReservation[];
  groups: Map<string, { group: ReservationGroup; lines: StockReservation[] }>;
}> {
  const [{ data, error }, reservedRes] = await Promise.all([
    supabase
      .from("stock_reservations")
      .select("*, impo_line:impo_lines(*, impo:impos(*)), requester:users!requested_by(full_name), group:reservation_groups(*)")
      .eq("status", "pending")
      .order("created_at", { ascending: true }),
    supabase.rpc("get_reserved_qty_by_line"),
  ]);

  if (error) throw new Error(error.message);

  const reservedMap = new Map<string, number>(
    ((reservedRes.data ?? []) as { impo_line_id: string; total_reserved: number }[])
      .map((r) => [r.impo_line_id, r.total_reserved])
  );

  const standalone: StockReservation[] = [];
  const groupMap = new Map<string, { group: ReservationGroup; lines: StockReservation[] }>();

  for (const row of (data ?? []) as unknown[]) {
    const r = row as StockReservation & { group?: ReservationGroup | null };

    // Attach availability to impo_line
    const impoLine = (r as unknown as Record<string, unknown>).impo_line as (ImpoLineWithAvailability & Record<string, unknown>) | undefined;
    if (impoLine) {
      const totalReserved = reservedMap.get(r.impo_line_id) ?? 0;
      impoLine.qty_reserved = totalReserved;
      impoLine.qty_available = (impoLine.qty_incoming ?? 0) - totalReserved;
    }

    const res: StockReservation = {
      ...(r as StockReservation),
      requester_name: (r as unknown as Record<string, unknown>).requester
        ? ((r as unknown as Record<string, unknown>).requester as { full_name?: string }).full_name ?? null
        : null,
    };

    if (res.group_id && r.group) {
      const existing = groupMap.get(res.group_id);
      if (existing) {
        existing.lines.push(res);
      } else {
        groupMap.set(res.group_id, { group: r.group, lines: [res] });
      }
    } else {
      standalone.push(res);
    }
  }

  return { standalone, groups: groupMap };
}

/** Sales user: my reservations with group info attached */
export async function fetchMyReservationsWithGroups(userId: string): Promise<StockReservation[]> {
  const { data, error } = await supabase
    .from("stock_reservations")
    .select("*, impo_line:impo_lines(*, impo:impos(*)), group:reservation_groups(id, customer_ref, status)")
    .eq("requested_by", userId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as StockReservation[];
}
