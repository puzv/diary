"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { logoutAction } from "@/lib/actions/auth";

export type PrivacyLockConfig = {
  enabled: boolean;
  salt: string;
  pinHash: string;
  credentialId?: string;
  timeoutMs: number;
};

const TIMEOUT_MS = 5 * 60 * 1000;
const LOCK_CHANGE_EVENT = "hachimi-privacy-lock-change";

function storageKey(userId: string) {
  return `hachimi:privacy-lock:${userId}`;
}

function hiddenKey(userId: string) {
  return `hachimi:privacy-lock:${userId}:hidden-at`;
}

function readRawConfig(userId: string): string | null {
  try {
    return localStorage.getItem(storageKey(userId));
  } catch {
    return null;
  }
}

export function parsePrivacyConfig(raw: string | null): PrivacyLockConfig | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PrivacyLockConfig>;
    if (
      typeof parsed.enabled === "boolean" &&
      typeof parsed.salt === "string" &&
      typeof parsed.pinHash === "string"
    ) {
      return {
        enabled: parsed.enabled,
        salt: parsed.salt,
        pinHash: parsed.pinHash,
        credentialId: typeof parsed.credentialId === "string" ? parsed.credentialId : undefined,
        timeoutMs: typeof parsed.timeoutMs === "number" ? parsed.timeoutMs : TIMEOUT_MS,
      };
    }
    return null;
  } catch {
    return null;
  }
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function randomSalt(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): ArrayBuffer {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export function usePrivacyLockConfig(userId: string) {
  const subscribe = useCallback((listener: () => void) => {
    window.addEventListener("storage", listener);
    window.addEventListener(LOCK_CHANGE_EVENT, listener);
    return () => {
      window.removeEventListener("storage", listener);
      window.removeEventListener(LOCK_CHANGE_EVENT, listener);
    };
  }, []);

  const raw = useSyncExternalStore(
    subscribe,
    () => readRawConfig(userId),
    () => null,
  );
  const config = parsePrivacyConfig(raw);

  async function enableWithPin(pin: string, registerPasskey = false) {
    const salt = randomSalt();
    const pinHash = await hashPin(pin, salt);
    let credentialId: string | undefined;

    if (registerPasskey && typeof window !== "undefined" && "PublicKeyCredential" in window && navigator.credentials) {
      try {
        const challenge = new Uint8Array(32);
        crypto.getRandomValues(challenge);
        const credential = await navigator.credentials.create({
          publicKey: {
            challenge,
            rp: { name: "今日哈基米" },
            user: {
              id: new TextEncoder().encode(userId),
              name: "今日哈基米私密锁",
              displayName: "今日哈基米私密锁",
            },
            pubKeyCredParams: [{ type: "public-key", alg: -7 }],
            authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required" },
            timeout: 30_000,
          },
        });
        if (credential && "rawId" in credential) {
          credentialId = toBase64Url((credential as PublicKeyCredential).rawId);
        }
      } catch {
        // Platform biometric passkey is optional; 4-digit PIN works on all browsers.
      }
    }

    const next: PrivacyLockConfig = { enabled: true, salt, pinHash, credentialId, timeoutMs: TIMEOUT_MS };
    localStorage.setItem(storageKey(userId), JSON.stringify(next));
    localStorage.removeItem(hiddenKey(userId));
    window.dispatchEvent(new Event(LOCK_CHANGE_EVENT));
  }

  function disableLock() {
    localStorage.removeItem(storageKey(userId));
    localStorage.removeItem(hiddenKey(userId));
    window.dispatchEvent(new Event(LOCK_CHANGE_EVENT));
  }

  return { config, enableWithPin, disableLock };
}

export function PrivacyLockGate({ userId }: { userId: string }) {
  const { config } = usePrivacyLockConfig(userId);
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!config?.enabled) return;

    function handleVisibility() {
      if (!config?.enabled) return;
      if (document.visibilityState === "hidden") {
        try {
          localStorage.setItem(hiddenKey(userId), String(Date.now()));
        } catch { /* ignore storage errors */ }
      } else if (document.visibilityState === "visible") {
        try {
          const hiddenAt = Number(localStorage.getItem(hiddenKey(userId)) || "0");
          if (hiddenAt > 0 && Date.now() - hiddenAt >= config.timeoutMs) {
            setLocked(true);
            setPin("");
            setError("");
          }
          localStorage.removeItem(hiddenKey(userId));
        } catch { /* ignore */ }
      }
    }

    const handleManualLock = () => {
      setLocked(true);
      setPin("");
      setError("");
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("hachimi-lock-now", handleManualLock);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("hachimi-lock-now", handleManualLock);
    };
  }, [config, userId]);

  if (!config?.enabled || !locked) return null;

  async function verifyPin(event: React.FormEvent) {
    event.preventDefault();
    if (!config) return;
    const digest = await hashPin(pin, config.salt);
    if (digest === config.pinHash) {
      setLocked(false);
      setPin("");
      setError("");
    } else {
      setError("数字密码不正确。");
    }
  }

  async function unlockBiometric() {
    if (!config?.credentialId || !navigator.credentials) return;
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: "public-key", id: fromBase64Url(config.credentialId) }],
          userVerification: "required",
          timeout: 30_000,
        },
      });
      if (assertion) {
        setLocked(false);
        setPin("");
        setError("");
      }
    } catch {
      setError("生物识别未完成，请输入 4 位数字密码。");
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-lock-heading"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 100,
        display: "grid",
        placeItems: "center",
        padding: "24px",
        background: "var(--m-bg, #faf9f6)",
        color: "var(--m-ink, #1c1c1a)",
      }}
    >
      <div style={{ width: "min(100%, 340px)", display: "grid", gap: "18px" }}>
        <p style={{ margin: 0, fontSize: "13px", color: "var(--m-ink-3, #66645d)", letterSpacing: "0.2em" }}>
          今日哈基米 · 本机隐私锁
        </p>
        <h2 id="privacy-lock-heading" style={{ margin: 0, fontFamily: "var(--journal-title-font, var(--font-serif))", fontSize: "28px", fontWeight: 400 }}>
          继续阅读前请解锁
        </h2>
        <form onSubmit={verifyPin} style={{ display: "grid", gap: "14px" }}>
          <label style={{ display: "grid", gap: "6px", fontSize: "12px", color: "var(--m-ink-3, #66645d)" }}>
            4 位数字密码
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoFocus
              required
              value={pin}
              onChange={event => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
              style={{
                minHeight: "44px",
                padding: "8px 0",
                border: 0,
                borderBottom: "1px solid var(--m-line-strong, #cfccc4)",
                background: "transparent",
                color: "var(--m-ink, #1c1c1a)",
                fontSize: "20px",
                letterSpacing: "0.4em",
              }}
            />
          </label>
          {error && <p style={{ margin: 0, fontSize: "12px", color: "var(--m-danger, #a3402a)" }} role="alert">{error}</p>}
          <button
            type="submit"
            style={{
              minHeight: "44px",
              border: 0,
              background: "var(--m-accent, #1c1c1a)",
              color: "var(--m-accent-ink, #faf9f6)",
              fontSize: "14px",
            }}
          >
            解锁
          </button>
        </form>
        {config.credentialId && (
          <button
            type="button"
            onClick={unlockBiometric}
            style={{
              minHeight: "40px",
              border: "1px solid var(--m-line-strong, #cfccc4)",
              background: "transparent",
              color: "var(--m-ink-2, #55544f)",
              fontSize: "13px",
            }}
          >
            使用 Face ID / 指纹解锁
          </button>
        )}
        <form action={logoutAction} style={{ justifySelf: "start" }}>
          <button
            type="submit"
            style={{
              border: 0,
              padding: 0,
              minHeight: "36px",
              background: "transparent",
              color: "var(--m-ink-3, #66645d)",
              fontSize: "13px",
              textDecoration: "underline",
              textUnderlineOffset: "0.25em",
            }}
          >
            忘记密码？退出登录
          </button>
        </form>
      </div>
    </div>
  );
}
