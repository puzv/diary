"use client";

import React, { useState } from "react";

import { CAT_CARD_POOL } from "@/lib/nook-catalog";
import type { ResolvedRiveInputBindings, RiveInputMap } from "@/lib/nook/rive-manifest";
import type { InspectedRiveFile } from "@/lib/nook/rive-runtime";
import styles from "./rive-cat-workbench.module.css";
import type { WorkbenchAlignState } from "./use-rive-workbench";

const ALIAS_FIELDS: {
  key: keyof RiveInputMap;
  label: string;
  kind: "boolean" | "number" | "trigger";
}[] = [
  { key: "poseNumber", label: "姿态枚举 (Number)", kind: "number" },
  { key: "isWalking", label: "行走开关 (Boolean)", kind: "boolean" },
  { key: "isSleeping", label: "睡觉开关 (Boolean)", kind: "boolean" },
  { key: "isHappy", label: "开心开关 (Boolean)", kind: "boolean" },
  { key: "isEating", label: "进食开关 (Boolean)", kind: "boolean" },
  { key: "isPlaying", label: "玩耍开关 (Boolean)", kind: "boolean" },
  { key: "isGrooming", label: "舔毛开关 (Boolean)", kind: "boolean" },
  { key: "isStretching", label: "伸懒腰 (Boolean)", kind: "boolean" },
  { key: "speed", label: "步速 (Number 0~1)", kind: "number" },
  { key: "petTrigger", label: "摸头 (Trigger)", kind: "trigger" },
  { key: "lookX", label: "视线 X (Number)", kind: "number" },
  { key: "lookY", label: "视线 Y (Number)", kind: "number" },
];

export function RiveWorkbenchInspector({
  inspected,
  rawInputRevision,
  bumpRawInputRevision,
  selection,
  onChangeArtboard,
  onChangeStateMachine,
  onPlayLinearAnimation,
  align,
  onUpdateAlign,
  onSelectPreviewTemplate,
  resolvedBindings,
  configSnippet,
}: {
  inspected: InspectedRiveFile | null;
  rawInputRevision: number;
  bumpRawInputRevision: () => void;
  selection: { artboard: string; stateMachine: string; animation: string };
  onChangeArtboard: (artboard: string) => void;
  onChangeStateMachine: (stateMachine: string) => void;
  onPlayLinearAnimation: (animName: string) => void;
  align: WorkbenchAlignState;
  onUpdateAlign: React.Dispatch<React.SetStateAction<WorkbenchAlignState>>;
  onSelectPreviewTemplate: (code: string) => void;
  resolvedBindings: ResolvedRiveInputBindings;
  configSnippet: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(configSnippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard permissions are blocked
    }
  };

  void rawInputRevision;

  return (
    <aside className={styles.inspectorColumn}>
      {/* 1. Artboard & State Machine Picker */}
      <div className={styles.panelCard}>
        <h2 className={styles.cardTitle}>1. 画板与状态机结构</h2>

        <label className={styles.fieldRow}>
          <span>Artboard</span>
          <select
            className={styles.selectInput}
            value={selection.artboard}
            disabled={!inspected || inspected.artboards.length === 0}
            onChange={(e) => onChangeArtboard(e.target.value)}
          >
            {inspected?.artboards.length ? (
              inspected.artboards.map((ab, idx) => (
                <option key={`${ab.name}-${idx}`} value={ab.name}>
                  {ab.name}
                </option>
              ))
            ) : (
              <option value="">（载入 .riv 后自动读取）</option>
            )}
          </select>
        </label>

        <label className={styles.fieldRow}>
          <span>State Machine</span>
          <select
            className={styles.selectInput}
            value={selection.stateMachine}
            disabled={!inspected || inspected.stateMachines.length === 0}
            onChange={(e) => onChangeStateMachine(e.target.value)}
          >
            {inspected?.stateMachines.length ? (
              inspected.stateMachines.map((sm, idx) => (
                <option key={`${sm}-${idx}`} value={sm}>
                  {sm}
                </option>
              ))
            ) : (
              <option value="">（当前画板无 State Machine）</option>
            )}
          </select>
        </label>

        {inspected && inspected.animations.length > 0 ? (
          <label className={styles.fieldRow}>
            <span>时间轴动画预览（Linear Timelines）</span>
            <select
              className={styles.selectInput}
              value={selection.animation}
              onChange={(e) => onPlayLinearAnimation(e.target.value)}
            >
              <option value="">（状态机 StudyCatSM 控制中）</option>
              {inspected.animations.map((anim, idx) => (
                <option key={`${anim}-${idx}`} value={anim}>
                  {anim}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {/* 2. Raw Inputs Inspector */}
      <div className={styles.panelCard}>
        <h2 className={styles.cardTitle}>
          <span>2. 实时状态机输入</span>
          <span className={styles.mono}>{inspected?.handles.length ?? 0}</span>
        </h2>
        {inspected && inspected.handles.length > 0 ? (
          <div className={styles.inputList}>
            {inspected.handles.map((h) => {
              const val = h.getValue?.();
              return (
                <div key={`${h.source}:${h.name}`} className={styles.inputRow}>
                  <div className={styles.inputNameWrap}>
                    <span className={styles.inputTag}>{h.source === "viewModel" ? "VM" : "SM"}</span>
                    <span className={styles.mono}>{h.name}</span>
                  </div>
                  {h.kind === "boolean" ? (
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => {
                        h.setBoolean?.(e.target.checked);
                        bumpRawInputRevision();
                      }}
                    />
                  ) : h.kind === "number" ? (
                    <input
                      type="number"
                      step={0.1}
                      value={typeof val === "number" ? Number(val.toFixed(2)) : 0}
                      style={{ width: 68 }}
                      className={styles.selectInput}
                      onChange={(e) => {
                        h.setNumber?.(Number(e.target.value));
                        bumpRawInputRevision();
                      }}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.secondaryBtn}
                      onClick={() => {
                        h.fire?.();
                        bumpRawInputRevision();
                      }}
                    >
                      Fire
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className={styles.infoBanner}>
            载入含 State Machine 或 Data Binding ViewModel 的 .riv 后，这里会自动列出所有可实时拨动的输入项。
          </p>
        )}
      </div>

      {/* 3. Alignment, Coat Preview & Input Alias Overrides */}
      <div className={styles.panelCard}>
        <h2 className={styles.cardTitle}>3. 书房对齐、换皮与输入别名</h2>

        <label className={styles.fieldRow}>
          <span>切换预览猫咪（全 {CAT_CARD_POOL.length} 只原生图集 / ViewModel）</span>
          <select
            className={styles.selectInput}
            value={align.previewTemplateCode}
            onChange={(e) => onSelectPreviewTemplate(e.target.value)}
          >
            {CAT_CARD_POOL.map((cat) => (
              <option key={cat.templateCode} value={cat.templateCode}>
                {cat.defaultName} ({cat.templateCode})
              </option>
            ))}
          </select>
        </label>

        <div className={styles.sliderGrid}>
          <label className={styles.fieldRow}>
            <span className={styles.fieldHeader}>
              <span>缩放 scale</span>
              <span className={styles.mono}>{align.scale.toFixed(2)}</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.05}
              value={align.scale}
              onChange={(e) => onUpdateAlign((prev) => ({ ...prev, scale: Number(e.target.value) }))}
            />
          </label>

          <label className={styles.fieldRow}>
            <span className={styles.fieldHeader}>
              <span>水平偏移 offsetX</span>
              <span className={styles.mono}>{align.offsetX}px</span>
            </span>
            <input
              type="range"
              min={-60}
              max={60}
              step={1}
              value={align.offsetX}
              onChange={(e) => onUpdateAlign((prev) => ({ ...prev, offsetX: Number(e.target.value) }))}
            />
          </label>

          <label className={styles.fieldRow}>
            <span className={styles.fieldHeader}>
              <span>垂直偏移 offsetY</span>
              <span className={styles.mono}>{align.offsetY}px</span>
            </span>
            <input
              type="range"
              min={-60}
              max={60}
              step={1}
              value={align.offsetY}
              onChange={(e) => onUpdateAlign((prev) => ({ ...prev, offsetY: Number(e.target.value) }))}
            />
          </label>
        </div>

        <div className={styles.toolbarGroup}>
          <label className={styles.checkRow}>
            <input
              type="checkbox"
              checked={align.defaultFacing === -1}
              onChange={(e) =>
                onUpdateAlign((prev) => ({ ...prev, defaultFacing: e.target.checked ? -1 : 1 }))
              }
            />
            <span>原图默认朝左</span>
          </label>
          <label className={styles.checkRow}>
            <input
              type="checkbox"
              checked={align.pixelated}
              onChange={(e) => onUpdateAlign((prev) => ({ ...prev, pixelated: e.target.checked }))}
            />
            <span>像素锐化</span>
          </label>
          <label className={styles.checkRow}>
            <input
              type="checkbox"
              checked={align.fallbackSleepToStatic}
              onChange={(e) =>
                onUpdateAlign((prev) => ({ ...prev, fallbackSleepToStatic: e.target.checked }))
              }
            />
            <span>无睡姿时降级静图</span>
          </label>
        </div>

        {inspected && inspected.availableInputs.length > 0 ? (
          <div className={styles.aliasGrid}>
            {ALIAS_FIELDS.map((field) => {
              const candidates = inspected.availableInputs.filter((i) => i.kind === field.kind);
              return (
                <label key={field.key} className={styles.fieldRow}>
                  <span>{field.label}</span>
                  <select
                    className={styles.selectInput}
                    value={align.inputMap[field.key] ?? ""}
                    onChange={(e) =>
                      onUpdateAlign((prev) => ({
                        ...prev,
                        inputMap: { ...prev.inputMap, [field.key]: e.target.value || undefined },
                      }))
                    }
                  >
                    <option value="">自动 ({resolvedBindings[field.key] ?? "未匹配"})</option>
                    {candidates.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* 4. One-click Manifest Config Export */}
      <div className={styles.panelCard}>
        <h2 className={styles.cardTitle}>
          <span>4. 导出配置到 rive-manifest.ts</span>
          <button type="button" className={styles.secondaryBtn} onClick={() => void handleCopySnippet()}>
            {copied ? "已复制 ✓" : "复制代码"}
          </button>
        </h2>

        <label className={styles.fieldRow}>
          <span>生效层级</span>
          <select
            className={styles.selectInput}
            value={align.exportSlot}
            onChange={(e) => onUpdateAlign((prev) => ({ ...prev, exportSlot: e.target.value }))}
          >
            <option value="defaultCat">defaultCat（全部 {CAT_CARD_POOL.length} 只猫通用）</option>
            <option value="journal">byStyle.journal（水彩绘本猫）</option>
            <option value="pixel">byStyle.pixel（像素猫）</option>
            {CAT_CARD_POOL.map((c) => (
              <option key={c.templateCode} value={c.templateCode}>
                byTemplate.{c.templateCode}（{c.defaultName}）
              </option>
            ))}
          </select>
        </label>

        <pre className={`${styles.codeBlock} ${styles.mono}`}>{configSnippet}</pre>
      </div>
    </aside>
  );
}
