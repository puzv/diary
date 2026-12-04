"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { BrandIcon } from "@/components/brand-icon";
import { PinBoxes } from "@/components/moments/pin-boxes";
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
  const [shakeCount, setShakeCount] = useState(0);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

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

  async function verifyPinValue(candidate: string) {
    if (!config || candidate.length !== 4) {
      setShakeCount(c => c + 1);
      setError("请输入 4 位数字密码。");
      return;
    }
    const digest = await hashPin(candidate, config.salt);
    if (digest === config.pinHash) {
      setLocked(false);
      setPin("");
      setError("");
    } else {
      setShakeCount(c => c + 1);
      setError("数字密码不正确。");
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => setPin(""), 380);
    }
  }

  async function verifyPin(event: React.FormEvent) {
    event.preventDefault();
    await verifyPinValue(pin);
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
        background: "var(--m-bg, #faf8f4)",
        color: "var(--m-ink, #1c1c1a)",
      }}
    >
      <div
        data-privacy-lock-card=""
        data-lit-card=""
        style={{
          position: "relative",
          width: "min(100%, 368px)",
          display: "grid",
          gap: "16px",
          padding: "28px 24px",
          borderRadius: "var(--m-radius-lg, 24px)",
          border: "1px solid var(--m-line, rgb(28 28 26 / 8.5%))",
          background: "var(--m-surface, #ffffff)",
          boxShadow: "var(--m-card-shadow, 0 14px 30px -18px rgb(36 30 22 / 20%))",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <BrandIcon size={30} />
          <p style={{ margin: 0, fontSize: "12.5px", color: "var(--m-ink-3, #7a776e)", letterSpacing: "0.14em" }}>
            今日哈基米 · 本机隐私锁
          </p>
        </div>
        <h2 id="privacy-lock-heading" style={{ margin: 0, fontFamily: "var(--journal-title-font, var(--font-serif))", fontSize: "24px", fontWeight: 400 }}>
          继续阅读前请解锁
        </h2>
        <form onSubmit={verifyPin} style={{ display: "grid", gap: "14px" }}>
          <div style={{ display: "grid", gap: "8px", fontSize: "12px", color: "var(--m-ink-3, #7a776e)" }}>
            <span>4 位数字密码</span>
            <PinBoxes
              value={pin}
              onChange={next => {
                setPin(next);
                if (error) setError("");
              }}
              onComplete={next => void verifyPinValue(next)}
              shakeCount={shakeCount}
              autoFocus
              required
            />
          </div>
          {error && <p style={{ margin: 0, fontSize: "12px", color: "var(--m-danger, #b43e2b)" }} role="alert">{error}</p>}
          <button
            type="submit"
            data-moment-control=""
            style={{
              minHeight: "42px",
              border: 0,
              borderRadius: "999px",
              background: "var(--m-accent, #1c1c1a)",
              color: "var(--m-accent-ink, #faf8f4)",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            解锁
          </button>
        </form>
        {config.credentialId && (
          <button
            type="button"
            data-moment-control=""
            onClick={unlockBiometric}
            style={{
              minHeight: "40px",
              border: "1px solid var(--m-line-strong, rgb(28 28 26 / 18%))",
              borderRadius: "999px",
              background: "var(--m-inset, #f3f0e9)",
              color: "var(--m-ink-2, #55544f)",
              fontSize: "13px",
              cursor: "pointer",
            }}
          >
            使用 Face ID / 指纹解锁
          </button>
        )}
        <form action={logoutAction} style={{ justifySelf: "start" }}>
          <button
            type="submit"
            data-moment-control=""
            style={{
              border: 0,
              padding: 0,
              minHeight: "34px",
              background: "transparent",
              color: "var(--m-ink-3, #7a776e)",
              fontSize: "13px",
              textDecoration: "underline",
              textUnderlineOffset: "0.25em",
              cursor: "pointer",
            }}
          >
            忘记密码？退出登录
          </button>
        </form>
      </div>
    </div>
  );
}
