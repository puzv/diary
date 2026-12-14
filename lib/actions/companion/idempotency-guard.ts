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
