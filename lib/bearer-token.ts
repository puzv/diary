const BEARER_HEADER_RE = /^\s*Bearer\s+([A-Za-z0-9_-]{20,128})\s*$/i;
const BEARER_PREFIX_RE = /^\s*Bearer(?:\s|$)/i;

export function hasBearerAuthorizationScheme(headerValue: string | null): boolean {
  return typeof headerValue === "string" && BEARER_PREFIX_RE.test(headerValue);
}

/**
 * Extracts a URL-safe opaque session token from an `Authorization: Bearer <token>`
 * header. Returns `null` when absent or malformed.
 */
export function readBearerToken(headerValue: string | null): string | null {
  if (typeof headerValue !== "string") {
    return null;
  }

  const match = BEARER_HEADER_RE.exec(headerValue);
  return match ? match[1] : null;
}
