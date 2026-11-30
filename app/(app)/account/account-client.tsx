"use client";

import Link from "next/link";
import { useActionState, useState, useSyncExternalStore } from "react";

import { usePrivacyLockConfig } from "@/components/privacy-lock";
import { changePasswordAction, type ChangePasswordState } from "@/lib/actions/account";
import styles from "./account.module.css";

type AlmanacSegment = {
  label: string;
  percent: number;
};

type AccountProps = {
  userId: string;
  accountName: string;
  year: number;
  recordedDays: number;
  entryCount: number;
  charSummary: string;
  segments: AlmanacSegment[];
};

const BACKUP_EVENT = "shan-jian-backup-recorded";

function backupKey(userId: string) {
  return `shan-jian:last-backup:${userId}`;
}

function subscribeBackup(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(BACKUP_EVENT, listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(BACKUP_EVENT, listener);
  };
}

function readBackupDate(userId: string): string | null {
  try {
    return localStorage.getItem(backupKey(userId));
  } catch {
    return null;
  }
}

export function AccountClient({
  userId,
  accountName,
  year,
  recordedDays,
  entryCount,
  charSummary,
  segments,
}: AccountProps) {
  const { config, enableWithPin, disableLock } = usePrivacyLockConfig(userId);
  const lastBackup = useSyncExternalStore(
    subscribeBackup,
    () => readBackupDate(userId),
    () => null,
  );
  const [pinPanelOpen, setPinPanelOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [useBiometric, setUseBiometric] = useState(false);
  const [pinError, setPinError] = useState("");
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [passwordState, passwordAction, passwordPending] = useActionState<ChangePasswordState, FormData>(
    changePasswordAction,
    { status: "idle" },
  );

  function recordBackup() {
    try {
      const now = new Date();
      const label = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`;
      localStorage.setItem(backupKey(userId), label);
      window.dispatchEvent(new Event(BACKUP_EVENT));
    } catch { /* ignore */ }
  }

  async function savePin(event: React.FormEvent) {
    event.preventDefault();
    if (!/^\d{4}$/.test(pin)) {
      setPinError("请输入 4 位数字密码。");
      return;
    }
    setPinError("");
    await enableWithPin(pin, useBiometric);
    setPin("");
    setPinPanelOpen(false);
  }

  const barClasses = [styles.barSegment0, styles.barSegment1, styles.barSegment2, styles.barSegment3];

  return (
    <main className={styles.page} data-account-page="">
      <Link href="/timeline" className={styles.back} transitionTypes={["return-journal"]}>
        ← 返回目录
      </Link>

      <h1 className={styles.title}>账号与岁时</h1>

      <section className={styles.almanac} aria-labelledby="almanac-heading">
        <p id="almanac-heading" className={styles.sectionLabel}>{year} 岁时节律</p>
        <div className={styles.metricRow}>
          <span className={styles.metricValue}>{recordedDays}</span>
          <span className={styles.metricSummary}>
            天 · {entryCount} 篇 · {charSummary}
          </span>
        </div>
        <div className={styles.bar} aria-hidden="true">
          {segments.length > 0 ? (
            segments.map((segment, index) => (
              <div
                key={segment.label}
                className={barClasses[index % barClasses.length]}
                style={{ flexGrow: Math.max(segment.percent, 2), flexBasis: 0 }}
              />
            ))
          ) : (
            <div className={styles.barSegment3} style={{ flexGrow: 1 }} />
          )}
        </div>
        <p className={styles.sectionLabel}>
          {segments.length > 0
            ? segments.map(segment => `${segment.label} ${segment.percent}%`).join(" · ")
            : `${year} 年尚未标注情绪分布`}
        </p>
      </section>

      <section className={styles.section} aria-labelledby="backup-heading">
        <p id="backup-heading" className={styles.sectionLabel}>数据主权与备份</p>
        <div className={styles.row}>
          <div className={styles.rowCopy}>
            <span className={styles.rowTitle}>导出全部日记 (.md 归档)</span>
            <span className={styles.rowSub}>按年月分卷打包，离线可读</span>
          </div>
          <a href="/api/export/markdown" download className={styles.rowAction} onClick={recordBackup}>
            下载
          </a>
        </div>
        <div className={styles.row}>
          <div className={styles.rowCopy}>
            <span className={styles.rowTitle}>导出 JSON 完整备份</span>
            <span className={styles.rowSub}>包含草稿、标签与修改记录</span>
          </div>
          <a href="/api/export/json" download className={styles.rowAction} onClick={recordBackup}>
            下载
          </a>
        </div>
        <p className={styles.footnote}>
          {lastBackup ? `上次备份：${lastBackup} · ` : ""}所有数据归属当前账号
        </p>
      </section>

      <section className={styles.section} aria-labelledby="privacy-heading">
        <p id="privacy-heading" className={styles.sectionLabel}>本机隐私与账号</p>
        <div className={styles.row}>
          <div className={styles.rowCopy}>
            <span className={styles.rowTitle}>本机隐私锁</span>
            <span className={styles.rowSub}>Face ID / 4 位数字密码 · 离开 5 分钟后锁定</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-label="本机隐私锁"
            aria-checked={Boolean(config?.enabled)}
            className={styles.toggle}
            onClick={() => {
              if (config?.enabled) {
                disableLock();
                setPinPanelOpen(false);
              } else {
                setPin("");
                setPinError("");
                setPinPanelOpen(open => !open);
              }
            }}
          >
            <span className={styles.thumb} />
          </button>
        </div>

        {pinPanelOpen && !config?.enabled && (
          <form className={styles.subPanel} onSubmit={savePin}>
            <div className={styles.field}>
              <label htmlFor="privacy-pin">设置 4 位数字密码</label>
              <input
                id="privacy-pin"
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                placeholder="例如 2026"
                value={pin}
                onChange={event => setPin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                required
              />
            </div>
            <label className={styles.checkboxRow}>
              <input type="checkbox" checked={useBiometric} onChange={event => setUseBiometric(event.target.checked)} />
              同时绑定本机生物识别（Face ID / 指纹）
            </label>
            {pinError && <p className={styles.errorText} role="alert">{pinError}</p>}
            <div className={styles.panelActions}>
              <button type="button" className={styles.cancelBtn} onClick={() => setPinPanelOpen(false)}>取消</button>
              <button type="submit" className={styles.submitBtn}>开启隐私锁</button>
            </div>
          </form>
        )}

        {config?.enabled && (
          <div className={styles.row}>
            <div className={styles.rowCopy}>
              <span className={styles.rowSub}>已在本机启用离开 5 分钟自动锁定</span>
            </div>
            <button
              type="button"
              className={styles.rowAction}
              onClick={() => window.dispatchEvent(new Event("shan-jian-lock-now"))}
            >
              立即锁定
            </button>
          </div>
        )}

        <div className={styles.row}>
          <div className={styles.rowCopy}>
            <span className={styles.rowTitle}>修改登录密码</span>
            <span className={styles.rowSub}>当前登录账号：{accountName}</span>
          </div>
          <button
            type="button"
            className={styles.rowAction}
            aria-expanded={passwordOpen}
            onClick={() => setPasswordOpen(open => !open)}
          >
            {passwordOpen ? "收起" : "修改"}
          </button>
        </div>

        {passwordOpen && (
          <form action={passwordAction} className={styles.subPanel} noValidate>
            <div className={styles.field}>
              <label htmlFor="account-current-password">当前密码</label>
              <input id="account-current-password" name="currentPassword" type="password" autoComplete="current-password" required />
              {passwordState.fieldErrors?.currentPassword && (
                <p className={styles.errorText}>{passwordState.fieldErrors.currentPassword}</p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="account-new-password">新密码（8–128 个字符）</label>
              <input id="account-new-password" name="newPassword" type="password" autoComplete="new-password" required />
              {passwordState.fieldErrors?.newPassword && (
                <p className={styles.errorText}>{passwordState.fieldErrors.newPassword}</p>
              )}
            </div>
            <div className={styles.field}>
              <label htmlFor="account-confirm-password">确认新密码</label>
              <input id="account-confirm-password" name="confirmPassword" type="password" autoComplete="new-password" required />
              {passwordState.fieldErrors?.confirmPassword && (
                <p className={styles.errorText}>{passwordState.fieldErrors.confirmPassword}</p>
              )}
            </div>
            {passwordState.message && (
              <p className={passwordState.status === "success" ? styles.successText : styles.errorText} role="status">
                {passwordState.message}
              </p>
            )}
            <div className={styles.panelActions}>
              <button type="button" className={styles.cancelBtn} onClick={() => setPasswordOpen(false)}>取消</button>
              <button type="submit" className={styles.submitBtn} disabled={passwordPending}>
                {passwordPending ? "保存中…" : "更新密码"}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
