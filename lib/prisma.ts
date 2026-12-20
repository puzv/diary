import { PrismaClient } from "@prisma/client";

type PrismaGlobal = typeof globalThis & {
  prisma?: PrismaClient;
};

const globalForPrisma = globalThis as PrismaGlobal;

const TRANSIENT_DB_ERROR_CODES = new Set(["P1001", "P1017", "P2024"]);
const TRANSIENT_DB_MESSAGE_PATTERN =
  /Server has closed the connection|Connection terminated unexpectedly|Can't reach database server|ECONNRESET|ETIMEDOUT|ECONNREFUSED|socket hang up|Connection reset by peer/i;

export function isTransientDbConnectionError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const candidate = error as { code?: unknown; message?: unknown };
  if (typeof candidate.code === "string" && TRANSIENT_DB_ERROR_CODES.has(candidate.code)) {
    return true;
  }

  if (typeof candidate.message === "string" && TRANSIENT_DB_MESSAGE_PATTERN.test(candidate.message)) {
    return true;
  }

  return false;
}

export async function withTransientDbRetry<T>(
  operation: () => Promise<T>,
  options?: { delayMs?: number },
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (!isTransientDbConnectionError(error)) {
      throw error;
    }

    const delayMs = options?.delayMs ?? 250;
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    return operation();
  }
}

/**
 * Create the client lazily. Importing server modules during `next build` must
 * not require DATABASE_URL or open a database connection.
 */
export function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({
      transactionOptions: {
        maxWait: 10_000,
        timeout: 20_000,
      },
    });
  }

  return globalForPrisma.prisma;
}
