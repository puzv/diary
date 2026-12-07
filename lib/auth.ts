import { randomBytes } from "node:crypto";
import { cache } from "react";

import type { Prisma } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { AUTH_NEXT_HEADER, authPageHref, safeAuthNext } from "@/lib/auth-next";
import {
  digestSessionToken,
  hashPassword,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/password-crypto";
import { getPrisma } from "@/lib/prisma";

export { normalizeUsername, passwordValidationMessage } from "@/lib/auth-rules";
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

async function cleanupExpiredSessions(
  tx: Prisma.TransactionClient,
  now: Date,
): Promise<void> {
  // Bounded so session issuance never performs an unbounded table sweep. The
  // expires_at index keeps this cheap even as expired rows accumulate.
  await tx.$executeRaw`
    DELETE FROM "sessions"
    WHERE "id" IN (
      SELECT "id"
      FROM "sessions"
      WHERE "expires_at" <= ${now}
      ORDER BY "expires_at" ASC
      LIMIT ${EXPIRED_SESSION_CLEANUP_LIMIT}
    )
  `;
}

async function createSessionInTransaction(
  tx: Prisma.TransactionClient,
  userId: string,
  now: Date,
  maxAge = SESSION_COOKIE_MAX_AGE,
): Promise<{ token: string; tokenDigest: string; expiresAt: Date }> {
  const token = randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
  const tokenDigest = digestSessionToken(token);
  const expiresAt = new Date(now.getTime() + maxAge * 1000);

  await tx.session.create({
    data: {
      userId,
      tokenDigest,
      expiresAt,
    },
  });

  return { token, tokenDigest, expiresAt };
}

/**
 * Creates a login session after clearing at most a small batch of expired rows.
 * The raw token exists only in this process and in the browser cookie; the
 * database receives its SHA-256 digest.
 */
export async function issueSession(
  userId: string,
  maxAge: number,
  user?: AuthUser,
): Promise<string> {
  const session = await getPrisma().$transaction(async (tx) => {
    const now = new Date();
    await cleanupExpiredSessions(tx, now);

    return createSessionInTransaction(tx, userId, now, maxAge);
  });

  if (user) {
    writeCachedSession(session.tokenDigest, user, session.expiresAt);
  }

  return session.token;
}

/**
 * Registration creates the user and its first session in one transaction, so a
 * session or constraint failure cannot leave a half-registered account behind.
 */
export async function createAccountWithSession(
  username: string,
  passwordHash: string,
): Promise<string> {
  const { session, user } = await getPrisma().$transaction(async (tx) => {
    const now = new Date();
    await cleanupExpiredSessions(tx, now);

    const user = await tx.user.create({
      data: {
        username,
        passwordHash,
        displayName: username,
      },
      select: { id: true, displayName: true, username: true },
    });

    const session = await createSessionInTransaction(tx, user.id, now, SESSION_COOKIE_MAX_AGE);
    return { session, user };
  });

  writeCachedSession(session.tokenDigest, user, session.expiresAt);
  return session.token;
}

async function findSessionUser(token: string): Promise<AuthUser | null> {
  const tokenDigest = digestSessionToken(token);
  const cached = readCachedSession(tokenDigest);
  if (cached) {
    return cached;
  }

  try {
    const session = await getPrisma().session.findUnique({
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
    });

    if (!session || session.expiresAt.getTime() <= Date.now()) {
      return null;
    }

    writeCachedSession(tokenDigest, session.user, session.expiresAt);
    return session.user;
  } catch {
    // Authentication fails closed on database errors. Nothing secret is logged.
    return null;
  }
}

function getSessionUser(
  token: string | undefined,
): Promise<AuthUser | null> {
  if (!token) {
    return Promise.resolve(null);
  }

  return findSessionUser(token);
}

export const getCurrentSessionUser = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();

  return getSessionUser(cookieStore.get(SESSION_COOKIE_NAME)?.value);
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
