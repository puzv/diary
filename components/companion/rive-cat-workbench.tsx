"use client";

import Link from "next/link";
import React, { useState } from "react";

import type { CatPose } from "./cat-rig-types";
import styles from "./rive-cat-workbench.module.css";
import { RiveWorkbenchInspector } from "./rive-workbench-inspector";
import { useRiveWorkbench } from "./use-rive-workbench";

const POSES: { id: CatPose; label: string }[] = [
  { id: "sit", label: "坐下 sit" },
  { id: "walk", label: "漫步 walk" },
  { id: "sleep", label: "睡觉 sleep" },
  { id: "eat", label: "吃饭 eat" },
  { id: "play", label: "逗猫 play" },
  { id: "groom", label: "舔毛 groom" },
  { id: "stretch", label: "伸懒腰 stretch" },
];

export function RiveCatWorkbench() {
  const [dragging, setDragging] = useState(false);
  const {
    fileInputRef,
    canvasRef,
    webgl2Ok,
    source,
    isNativeSource,
    urlDraft,
    setUrlDraft,
    loadError,
    inspected,
    rawInputRevision,
    bumpRawInputRevision,
    selection,
    handleChangeArtboard,
    handleChangeStateMachine,
    sim,
    setSim,
    align,
    setAlign,
    resolvedBindings,
    previewCommand,
    configSnippet,
    handleSelectPreviewTemplate,
    handleLoadLocalFile,
    handleLoadFromUrl,
    handlePlayLinearAnimation,
    handleSelectPose,
    handleTriggerPet,
  } = useRiveWorkbench();

  const flipX = sim.dir * align.defaultFacing < 0 ? -1 : 1;
  const stageTransform = isNativeSource
    ? "none"
    : `translate3d(${align.offsetX}px, ${align.offsetY}px, 0) scale(${(align.scale * flipX).toFixed(3)}, ${align.scale.toFixed(3)})`;
  const sourceLabel =
    source.kind === "file"
      ? `本地文件: ${source.name}`
      : source.kind === "url"
        ? `路径: ${source.url}`
        : "尚未载入 .riv";

  return (
    <div className={styles.labPage}>
      <header className={styles.labHeader}>
        <div className={styles.labTitleWrap}>
          <h1 className={styles.labTitle}>今日哈基米 · 猫咪骨骼调试台</h1>
          <span className={styles.labBadge}>
            {isNativeSource ? "Native WebGL2 骨骼引擎 · 零启动闪屏" : "@rive-app/webgl2 · 自托管 WASM"}
          </span>
          <span className={`${styles.statusPill} ${!webgl2Ok ? styles.statusPillWarn : ""}`}>
            {!webgl2Ok ? "未检测到 WebGL2（书房将自动降级静图）" : sourceLabel}
          </span>
        </div>
        <div className={styles.labHeaderLinks}>
          <Link href="/hachimi" className={styles.backLink}>
            ← 返回书房
          </Link>
        </div>
      </header>

      <div className={styles.labGrid}>
        <section className={styles.stageColumn}>
          <div className={styles.toolbarCard}>
            <div className={styles.toolbarGroup}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".riv"
                className={styles.hiddenInput}
                onChange={(e) => handleLoadLocalFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className={styles.primaryBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                选择本地 .riv 文件
              </button>
              <input
                type="text"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="/nook/rig/study-cat-rig.json"
                className={`${styles.urlInput} ${styles.mono}`}
              />
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={handleLoadFromUrl}
              >
                从路径加载
              </button>
            </div>
            <div className={styles.toolbarGroup}>
              {([1, 2, 3] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`${styles.secondaryBtn} ${sim.stageZoom === z ? styles.secondaryBtnActive : ""}`}
                  onClick={() => setSim((prev) => ({ ...prev, stageZoom: z }))}
                >
                  {z}×
                </button>
              ))}
              <button
                type="button"
                className={`${styles.secondaryBtn} ${sim.showGuides ? styles.secondaryBtnActive : ""}`}
                onClick={() => setSim((prev) => ({ ...prev, showGuides: !prev.showGuides }))}
              >
                地板锚线
              </button>
              <button
                type="button"
                className={`${styles.secondaryBtn} ${sim.isDark ? styles.secondaryBtnActive : ""}`}
                onClick={() => setSim((prev) => ({ ...prev, isDark: !prev.isDark }))}
              >
                {sim.isDark ? "🌙 夜间" : "☀️ 日间"}
              </button>
            </div>
          </div>

          {loadError ? <p className={styles.errorBanner}>{loadError}</p> : null}

          <div
            className={`${styles.stageCard} ${dragging ? styles.stageCardDragging : ""} ${sim.isDark ? styles.stageCardDark : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleLoadLocalFile(e.dataTransfer.files?.[0]);
            }}
          >
            <div className={styles.stageTopHud}>
              <span className={styles.labBadge}>书房基准盒 168×164 · 脚底锚点 (84, 128)</span>
              {inspected ? (
                <span className={styles.statusPill}>
                  已就绪 · {inspected.handles.length} 个可控输入
                  {inspected.viewModelName ? ` · VM: ${inspected.viewModelName}` : ""}
                </span>
              ) : null}
            </div>

            {source.kind === "none" ? (
              <div className={styles.emptyPrompt}>
                <h2 className={styles.emptyTitle}>将任意 .riv 猫咪动画拖到这里立即试看</h2>
                <p className={styles.emptyDesc}>
                  支持直接拖入从 Rive Marketplace 下载或在 Rive 编辑器导出的 .riv 文件，无需先放入仓库。
                  调试台会自动扫描画板、状态机、输入项与 ViewModel 换色属性，并生成可直接粘贴的配置片段。
                </p>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  打开本地 .riv 文件
                </button>
              </div>
            ) : (
              <div className={styles.stageViewport}>
                <div
                  className={styles.standeeFrame}
                  style={{ transform: `scale(${sim.stageZoom})` }}
                >
                  {sim.showGuides ? (
                    <>
                      <div className={styles.standeeGuideBox} />
                      <div className={styles.standeeGuideFloor} />
                      <div className={styles.standeeGuideCenter} />
                      <div className={styles.standeeGuideOrigin} />
                    </>
                  ) : null}
                  <div className={styles.motionWrapper} style={{ transform: stageTransform }}>
                    <canvas
                      key={isNativeSource ? "native-canvas" : "rive-canvas"}
                      ref={canvasRef}
                      width={336}
                      height={328}
                      className={styles.riveCanvas}
                      style={{
                        imageRendering: align.pixelated ? "pixelated" : "auto",
                        filter: sim.isDark ? "brightness(0.84) saturate(0.92)" : undefined,
                      }}
                      onClick={handleTriggerPet}
                      title="点击触发摸头互动"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className={styles.simCard}>
            <h2 className={styles.cardTitle}>
              <span>书房状态模拟（映射至弹性状态机契约）</span>
              <span className={styles.mono}>
                有效姿态: {previewCommand.effectivePose}
                {previewCommand.isHappyActive ? " + happy" : ""}
              </span>
            </h2>

            <div className={styles.poseRow}>
              {POSES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`${styles.secondaryBtn} ${sim.pose === p.id ? styles.secondaryBtnActive : ""}`}
                  onClick={() => handleSelectPose(p.id)}
                >
                  {p.label}
                </button>
              ))}
              <button type="button" className={styles.primaryBtn} onClick={handleTriggerPet}>
                🐾 摸头触发 (pet)
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => setSim((prev) => ({ ...prev, dir: prev.dir === 1 ? -1 : 1 }))}
              >
                {sim.dir === 1 ? "朝向: 向右 →" : "朝向: ← 向左"}
              </button>
            </div>

            <div className={styles.sliderGrid}>
              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>步速 speed</span>
                  <span className={styles.mono}>{sim.speed.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={sim.speed}
                  onChange={(e) => setSim((prev) => ({ ...prev, speed: Number(e.target.value) }))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>视线 lookX</span>
                  <span className={styles.mono}>{sim.lookX.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={sim.lookX}
                  onChange={(e) => setSim((prev) => ({ ...prev, lookX: Number(e.target.value) }))}
                />
              </label>

              <label className={styles.fieldRow}>
                <span className={styles.fieldHeader}>
                  <span>视线 lookY</span>
                  <span className={styles.mono}>{sim.lookY.toFixed(2)}</span>
                </span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={sim.lookY}
                  onChange={(e) => setSim((prev) => ({ ...prev, lookY: Number(e.target.value) }))}
                />
              </label>
            </div>

            {previewCommand.useStaticSleepFallback ? (
              <p className={styles.infoBanner}>
                当前绑定未检测到独立睡眠通道，进入 sleep 时会保持静坐姿态并叠加飘浮 zZ。
              </p>
            ) : null}
          </div>
        </section>

        <RiveWorkbenchInspector
          inspected={inspected}
          rawInputRevision={rawInputRevision}
          bumpRawInputRevision={bumpRawInputRevision}
          selection={selection}
          onChangeArtboard={handleChangeArtboard}
          onChangeStateMachine={handleChangeStateMachine}
          onPlayLinearAnimation={handlePlayLinearAnimation}
          align={align}
          onUpdateAlign={setAlign}
          onSelectPreviewTemplate={handleSelectPreviewTemplate}
          resolvedBindings={resolvedBindings}
          configSnippet={configSnippet}
        />
      </div>
    </div>
  );
}
