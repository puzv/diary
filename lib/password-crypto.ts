import {
  createHash,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

// Node's scrypt needs roughly 128 * N * r bytes (32 MiB here) plus overhead.
const SCRYPT_N = 32768;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const PASSWORD_SALT_BYTES = 16;
const PASSWORD_KEY_BYTES = 64;
const SCRYPT_ENCODING_PREFIX = `scrypt$v1$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$`;

const DUMMY_SALT = Buffer.alloc(PASSWORD_SALT_BYTES, 0);
const DUMMY_KEY = Buffer.alloc(PASSWORD_KEY_BYTES, 0);

function derivePasswordKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(
      password,
      salt,
      PASSWORD_KEY_BYTES,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAXMEM,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(derivedKey);
      },
    );
  });
}

function decodeBase64Url(value: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }

  const decoded = Buffer.from(value, "base64url");
  if (decoded.length === 0 || decoded.toString("base64url") !== value) {
    return null;
  }

  return decoded;
}

function parsePasswordHash(
  encoded: string,
): { salt: Buffer; digest: Buffer } | null {
  if (!encoded.startsWith(SCRYPT_ENCODING_PREFIX)) {
    return null;
  }

  const remainder = encoded.slice(SCRYPT_ENCODING_PREFIX.length);
  const separator = remainder.indexOf("$");

  if (separator <= 0 || separator === remainder.length - 1) {
    return null;
  }

  const saltPart = remainder.slice(0, separator);
  const digestPart = remainder.slice(separator + 1);

  // Exactly one separator must remain; extra fields are not a valid digest.
  if (digestPart.includes("$")) {
    return null;
  }

  const salt = decodeBase64Url(saltPart);
  const digest = decodeBase64Url(digestPart);

  if (
    !salt ||
    !digest ||
    salt.length !== PASSWORD_SALT_BYTES ||
    digest.length !== PASSWORD_KEY_BYTES
  ) {
    return null;
  }

  return { salt, digest };
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(PASSWORD_SALT_BYTES);
  const derivedKey = await derivePasswordKey(password, salt);

  return `${SCRYPT_ENCODING_PREFIX}${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
}

/**
 * Strictly parses the versioned encoding and compares fixed-length keys with
 * timingSafeEqual. Any malformed or unexpected digest fails closed.
 */
export async function verifyPassword(
  password: string,
  encoded: string,
): Promise<boolean> {
  const parsed = parsePasswordHash(encoded);
  if (!parsed) {
    return false;
  }

  try {
    const derivedKey = await derivePasswordKey(password, parsed.salt);

    return (
      derivedKey.length === parsed.digest.length &&
      timingSafeEqual(derivedKey, parsed.digest)
    );
  } catch {
    return false;
  }
}

/**
 * A nonexistent account, or a legacy account without a password hash, performs
 * the same expensive scrypt work as a real account and then fails. This keeps
 * the generic invalid-login response from becoming an account oracle.
 */
export async function verifyDummyPassword(password: string): Promise<false> {
  try {
    const derivedKey = await derivePasswordKey(password, DUMMY_SALT);
    timingSafeEqual(derivedKey, DUMMY_KEY);
  } catch {
    // The caller still returns the same generic failure.
  }

  return false;
}

export function digestSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
