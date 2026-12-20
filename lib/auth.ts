import { randomBytes } from "node:crypto";
import { cache } from "react";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { AUTH_NEXT_HEADER, authPageHref, safeAuthNext } from "@/lib/auth-next";
import { hasBearerAuthorizationScheme, readBearerToken } from "@/lib/bearer-token";
import {
  digestSessionToken,
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/password-crypto";
import { getPrisma, withTransientDbRetry } from "@/lib/prisma";

export { normalizeUsername, passwordValidationMessage } from "@/lib/auth-rules";
export { readBearerToken };
export { digestSessionToken, hashPassword, verifyDummyPassword, verifyPassword };

const SESSION_TOKEN_BYTES = 32;
const EXPIRED_SESSION_CLEANUP_LIMIT = 100;
const SESSION_CACHE_TTL_MS = 30_000;
const SESSION_CACHE_MAX_SIZE = 256;

export const SESSION_COOKIE_NAME = "hachimi_session";
export const SESSION_COOKIE_MAX_AGE = 24 * 60 * 60;
export const REMEMBERED_SESSION_MAX_AGE = 30 * SESSION_COOKIE_MAX_AGE;

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "strict",
  path: "/",
  maxAge: SESSION_COOKIE_MAX_AGE,
  secure: process.env.NODE_ENV === "production",
} as const;

export type AuthUser = {
  id: string;
  displayName: string;
  username: string | null;
};

export type SessionLookupResult =
  | { status: "authenticated"; user: AuthUser }
  | { status: "unauthenticated" }
  | { status: "unavailable" };

type CachedSessionEntry = {
  user: AuthUser;
  sessionExpiresAtMs: number;
  cacheExpiresAtMs: number;
};

const globalForAuth = globalThis as typeof globalThis & {
  diarySessionCache?: Map<string, CachedSessionEntry>;
};

const sessionCache = (globalForAuth.diarySessionCache ??= new Map<string, CachedSessionEntry>());

function readCachedSession(tokenDigest: string): AuthUser | null {
  const entry = sessionCache.get(tokenDigest);
  if (!entry) {
    return null;
  }

  const now = Date.now();
  if (now >= entry.cacheExpiresAtMs || now >= entry.sessionExpiresAtMs) {
    sessionCache.delete(tokenDigest);
    return null;
  }

  // Refresh insertion order for bounded LRU eviction.
  sessionCache.delete(tokenDigest);
  sessionCache.set(tokenDigest, entry);
  return entry.user;
}

function writeCachedSession(
  tokenDigest: string,
  user: AuthUser,
  sessionExpiresAt: Date,
): void {
  const sessionExpiresAtMs = sessionExpiresAt.getTime();
  const now = Date.now();
  if (sessionExpiresAtMs <= now) {
    return;
  }

  if (sessionCache.has(tokenDigest)) {
    sessionCache.delete(tokenDigest);
  } else if (sessionCache.size >= SESSION_CACHE_MAX_SIZE) {
    const oldestKey = sessionCache.keys().next().value;
    if (oldestKey !== undefined) {
      sessionCache.delete(oldestKey);
    }
  }

  sessionCache.set(tokenDigest, {
    user,
    sessionExpiresAtMs,
    cacheExpiresAtMs: Math.min(now + SESSION_CACHE_TTL_MS, sessionExpiresAtMs),
  });
}

function evictCachedSession(tokenDigest: string): void {
  sessionCache.delete(tokenDigest);
}

export function evictUserCachedSessions(
  userId: string,
  keepTokenDigest?: string | null,
): void {
  for (const [digest, entry] of sessionCache) {
    if (entry.user.id === userId && digest !== keepTokenDigest) {
      sessionCache.delete(digest);
    }
  }
}

/**
 * Creates a login session after clearing at most a small batch of expired rows
 * in a single atomic PostgreSQL CTE (1 network RTT).
 * The raw token exists only in this process and in the browser cookie; the
 * database receives its SHA-256 digest.
 */
export async function issueSession(
  userId: string,
  maxAge: number,
  user?: AuthUser,
): Promise<string> {
  const now = new Date();
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  const tokenDigest = digestSessionToken(token);
  const expiresAt = new Date(now.getTime() + maxAge * 1000);

  await getPrisma().$executeRaw`
    WITH cleaned AS (
      DELETE FROM "sessions"
      WHERE "id" IN (
        SELECT "id"
        FROM "sessions"
        WHERE "expires_at" <= ${now}
        ORDER BY "expires_at" ASC
        LIMIT ${EXPIRED_SESSION_CLEANUP_LIMIT}
      )
    )
    INSERT INTO "sessions" ("user_id", "token_digest", "expires_at")
    VALUES (${userId}::uuid, ${tokenDigest}, ${expiresAt})
  `;

  if (user) {
    writeCachedSession(tokenDigest, user, expiresAt);
  }

  return token;
}

/**
 * Registration creates the user and its first session in one atomic PostgreSQL CTE
 * (1 network RTT), so a session or constraint failure cannot leave a half-registered
 * account behind.
 */
export async function createAccountWithSessionAndUser(
  username: string,
  passwordHash: string,
  maxAge = SESSION_COOKIE_MAX_AGE,
): Promise<{ token: string; user: AuthUser }> {
  const now = new Date();
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  const tokenDigest = digestSessionToken(token);
  const expiresAt = new Date(now.getTime() + maxAge * 1000);

  const [created] = await getPrisma().$queryRaw<AuthUser[]>`
    WITH cleaned AS (
      DELETE FROM "sessions"
      WHERE "id" IN (
        SELECT "id"
        FROM "sessions"
        WHERE "expires_at" <= ${now}
        ORDER BY "expires_at" ASC
        LIMIT ${EXPIRED_SESSION_CLEANUP_LIMIT}
      )
    ),
    created_user AS (
      INSERT INTO "users" ("username", "password_hash", "display_name", "updated_at")
      VALUES (${username}, ${passwordHash}, ${username}, ${now})
      RETURNING "id", "display_name" AS "displayName", "username"
    ),
    created_session AS (
      INSERT INTO "sessions" ("user_id", "token_digest", "expires_at")
      SELECT "id", ${tokenDigest}, ${expiresAt}
      FROM created_user
      RETURNING "id"
    )
    SELECT u."id"::text AS "id", u."displayName", u."username"
    FROM created_user u
    CROSS JOIN created_session s
  `;

  if (!created) {
    throw new Error("Account registration did not return created user");
  }

  writeCachedSession(tokenDigest, created, expiresAt);
  return { token, user: created };
}

export async function createAccountWithSession(
  username: string,
  passwordHash: string,
): Promise<string> {
  const { token } = await createAccountWithSessionAndUser(username, passwordHash, SESSION_COOKIE_MAX_AGE);
  return token;
}

async function lookupSessionUser(token: string): Promise<SessionLookupResult> {
  const tokenDigest = digestSessionToken(token);
  const cached = readCachedSession(tokenDigest);
  if (cached) {
    return { status: "authenticated", user: cached };
  }

  try {
    const session = await withTransientDbRetry(() =>
      getPrisma().session.findUnique({
        where: { tokenDigest },
        select: {
          expiresAt: true,
          user: {
            select: {
              id: true,
              displayName: true,
              username: true,
            },
          },
        },
      }),
    );

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      return { status: "unauthenticated" };
    }

    writeCachedSession(tokenDigest, session.user, session.expiresAt);
    return { status: "authenticated", user: session.user };
  } catch {
    // Callers decide how to surface transient database outages without logging secrets.
    return { status: "unavailable" };
  }
}

/**
 * Reads the active session token from the current request. When an explicit
 * `Authorization: Bearer ...` header is present, never fall back to cookies.
 */
export async function getCurrentRequestToken(): Promise<string | null> {
  const requestHeaders = await headers();
  const authHeader = requestHeaders.get("authorization");
  if (hasBearerAuthorizationScheme(authHeader)) {
    return readBearerToken(authHeader);
  }

  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
}

export const getCurrentSessionLookup = cache(async (): Promise<SessionLookupResult> => {
  const token = await getCurrentRequestToken();
  if (!token) {
    return { status: "unauthenticated" };
  }

  return lookupSessionUser(token);
});

export const getCurrentSessionUser = cache(async (): Promise<AuthUser | null> => {
  const result = await getCurrentSessionLookup();
  // Authentication fails closed on database errors for Web routes.
  return result.status === "authenticated" ? result.user : null;
});

/**
 * Revokes only the presented token. Other browsers signed in as the same user
 * keep their own independent sessions.
 */
export async function revokeSession(token: string | undefined): Promise<void> {
  if (!token) {
    return;
  }

  const tokenDigest = digestSessionToken(token);
  evictCachedSession(tokenDigest);

  await getPrisma().session.deleteMany({
    where: { tokenDigest },
  });
}

/**
 * Guards protected routes and Server Actions. The database session's expiry is
 * enforced server-side before any diary query runs.
 */
export async function requireDiarySession(): Promise<AuthUser> {
  const user = await getCurrentSessionUser();

  if (!user) {
    const next = safeAuthNext((await headers()).get(AUTH_NEXT_HEADER));
    redirect(authPageHref("/login", next));
  }

  return user;
}

/**
 * The single server-side gate for diary pages and actions. Owner identity comes
 * exclusively from the authenticated session, never from client input.
 */
export async function requireUser() {
  const user = await requireDiarySession();

  return { prisma: getPrisma(), user };
}
