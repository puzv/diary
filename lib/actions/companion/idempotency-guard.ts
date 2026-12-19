export const REQUEST_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Detects PostgreSQL `23505` unique violation (e.g., two concurrent requests with
 * the exact same `(owner_id, request_id)` colliding on `companion_op_keys_pkey`).
 * Handles Prisma `P2002`, raw-query `P2010` (`meta.code === "23505"`), and raw PG errors.
 */
export function isPgUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; meta?: unknown };
  if (err.code === "P2002" || err.code === "23505") return true;
  if (err.code === "P2010" && err.meta && typeof err.meta === "object") {
    return (err.meta as { code?: unknown }).code === "23505";
  }
  return false;
}

/**
 * Runs a single-CTE idempotent write with PostgreSQL `READ COMMITTED` concurrent-race recovery:
 * - Happy path & sequential retries return in 1 RTT (`row.payload != null`).
 * - Normal business rejections where the profile tuple `ctid` did not change (`row.maybe_raced === false`)
 *   also return in 1 RTT without issuing a redundant follow-up snapshot read.
 * - Concurrent duplicate `requestId` collisions that hit `23505` recover the committed payload.
 * - Concurrent duplicate `requestId` collisions on one-shot / last-unit operations (where Tx2
 *   blocked on `FOR UPDATE`, then saw post-commit depleted state via EvalPlanQual while its
 *   statement-start `existing_op` snapshot was still empty, returning `payload = null` without
 *   throwing `23505`) also recover the committed payload via a fresh snapshot read.
 */
export async function runWithIdempotentOpRecovery<
  TRow extends { payload: TPayload | null; maybe_raced?: boolean },
  TPayload,
>(
  executePrimary: () => Promise<TRow | undefined>,
  recoverCommitted: () => Promise<TRow>,
): Promise<TRow | undefined> {
  let row: TRow | undefined;
  try {
    row = await executePrimary();
  } catch (error) {
    if (!isPgUniqueViolation(error)) throw error;
    return recoverCommitted();
  }

  if (row?.payload != null || row?.maybe_raced === false) {
    return row;
  }

  const recovered = await recoverCommitted();
  if (recovered.payload != null) {
    return recovered;
  }
  return row;
}
