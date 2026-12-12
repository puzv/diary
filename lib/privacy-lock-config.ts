export type PrivacyLockConfig = {
  enabled: boolean;
  salt: string;
  pinHash: string;
  credentialId?: string;
  timeoutMs: number;
};

export const PRIVACY_LOCK_TIMEOUT_MS = 5 * 60 * 1000;

export function parsePrivacyConfig(raw: string | null): PrivacyLockConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PrivacyLockConfig>;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.enabled === "boolean" &&
      typeof parsed.salt === "string" &&
      typeof parsed.pinHash === "string"
    ) {
      return {
        enabled: parsed.enabled,
        salt: parsed.salt,
        pinHash: parsed.pinHash,
        credentialId: typeof parsed.credentialId === "string" ? parsed.credentialId : undefined,
        timeoutMs: typeof parsed.timeoutMs === "number" ? parsed.timeoutMs : PRIVACY_LOCK_TIMEOUT_MS,
      };
    }
    return null;
  } catch {
    return null;
  }
}
