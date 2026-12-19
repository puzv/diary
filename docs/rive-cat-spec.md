# 今日哈基米 · Rive 书房猫咪制作与接入规范

本文档约定 `/hachimi` 书房舞台中 Rive（`.riv`）猫咪动画的画布标准、状态机输入契约、Data Binding 换皮属性以及两步走接入流程。

---

## 1. 两步走接入流程

### 第 1 步：在 `/hachimi/rig-lab` 试看并接入社区 `.riv`
1. 在 [Rive Marketplace](https://rive.app/marketplace) 下载或 Remix 任意喜欢的猫咪 `.riv` 文件。
2. 本地启动 `npm run dev`，打开 `http://127.0.0.1:3000/hachimi/rig-lab`。
3. 直接将本地 `.riv` 文件拖进调试台舞台：
   - 对照红色**地板锚线**微调 `scale / offsetX / offsetY / defaultFacing`；
   - 在右侧「书房对齐、换皮与输入别名」里把该 `.riv` 的输入名映射到 `isWalking / speed / petTrigger` 等书房通道；
   - 点击「复制代码」导出配置片段。
4. 生产环境 `/hachimi` 舞台由内置 **Native WebGL2 骨骼引擎**直接驱动编译产物（`public/nook/rig/study-cat-rig.json`、`public/nook/rig/pixel-cat-rig.json` 与每只小猫独立 WebP 图集 `public/nook/rig/atlases/*.webp`）；`/hachimi/rig-lab`（仅开发环境启用）同时支持加载编译 JSON 与本地 `.riv` 文件调试，并可复制 `STUDY_RIVE_CAT_MANIFEST` 对齐片段。

### 第 2 步：在 Rive / 编译管线制作专属水彩或像素猫
- 本地调试台 `/hachimi/rig-lab` 使用 `@rive-app/webgl2`（`devDependencies`）与自托管 `public/rive/rive.wasm` 预览 `.riv` 文件，线上生产环境仅运行零额外依赖的原生 WebGL2 蒙皮管线（`lib/nook/native-rig-engine.ts` + `lib/nook/native-rig-webgl2.ts`）。

---

## 2. 画布与锚点规范

| 规范项 | 推荐设定 | 说明 |
| :--- | :--- | :--- |
| **Artboard 尺寸** | `336 × 328 px`（2× 书房基准盒 `168 × 164`） | 保持等比高清，外层按 `Fit.Contain` + `Alignment.BottomCenter` 对齐 |
| **脚底落地线** | 距画板底部约 `22%`（对应基准盒 `y = 128 / 164`） | 留出底部阴影与上方耳朵/跳跃余量 |
| **默认朝向** | **朝右（`defaultFacing = 1`）** | 书房向左走时由外层自动 `scaleX(-1)` 镜像，无需画双方向 |
| **阴影与外层特效** | 可做柔和底影；跳垫子高度、夜间压暗、逗猫棒、摸头爱心由前端统一叠层 | Rive 文件专注纯猫咪本体动作即可 |

---

## 3. 弹性状态机契约（State Machine / Data Binding）

`StudyRiveCat` 同时兼容传统 **State Machine Inputs** 和现代 **Rive Data Binding ViewModel** 属性（大小写不敏感匹配，也可在 `rive-manifest.ts` 的 `inputMap` 里覆写别名）。

### 3.1 必选核心 4 态（MVP）
任选**枚举方式**或**布尔方式**均可，推荐同时保留 `speed` 与 `pet`：

| 通道名 | 类型 | 值说明 |
| :--- | :--- | :--- |
| `pose` | Number | `0 = sit`（坐/待机），`1 = walk`（漫步），`2 = sleep`（睡觉），`3 = happy`（开心蹭蹭） |
| `isWalking` | Boolean | `true` 进入走路循环，`false` 回到坐姿待机 |
| `isSleeping` | Boolean | `true` 进入蜷缩睡姿（若未提供此输入且无 `pose`，则保持静态坐姿待机并叠加飘浮 `zZ`） |
| `isHappy` | Boolean | 摸头/喂食开心状态（可持续约 1.2s） |
| `speed` | Number (`0..1`) | 归一化移速，可接入 Blend State 混合慢步/小跑 |
| `pet` | Trigger | 点击摸头时触发一次性抖耳/眯眼/轻跳反馈 |

### 3.2 可选扩展态（按需逐步补齐）
若 `.riv` 暂未实现下列扩展态，适配器会自动优雅回退到 `sit`，绝不报错：

| 通道名 | 类型 | 说明 |
| :--- | :--- | :--- |
| `pose` 扩展值 | Number | `4 = eat`，`5 = play`，`6 = groom`，`7 = stretch` |
| `isEating` / `isPlaying` / `isGrooming` / `isStretching` | Boolean | 对应吃饭、玩逗猫棒、舔毛、伸懒腰 |
| `lookX` / `lookY` | Number (`-1..1`) | 视线/微转头偏移（接入 Rive Joystick 非常丝滑） |
| `isDark` | Boolean | 书房夜间模式状态（可选让瞳孔放大或毛色偏暖暗） |

---

## 4. 一套骨骼通吃 10 只猫（ViewModel Data Binding 换皮）

若希望 1 份 `.riv` 驱动全部 10 只收集猫，可在 Rive 编辑器创建默认 ViewModel 并绑定以下标准属性名（或通过 `coatBindings` 自定义映射）：

| 属性名 | 类型 | 对应数据源 (`CatCoatPalette`) |
| :--- | :--- | :--- |
| `bodyColor` | Color | 主毛色 `coat.body` |
| `patchColor` | Color | 斑纹/背毛色 `coat.patch` |
| `earColor` | Color | 耳部配色 `coat.ear` |
| `tailColor` | Color | 尾巴配色 `coat.tail` |
| `eyeColor` | Color | 瞳色 `coat.eye` |
| `hasCrown` | Boolean | UR 皇冠配饰开关 `coat.crown` |
| `hasStripes` | Boolean | 虎斑额纹开关 `coat.stripes` |

---

## 5. 自托管 WASM 维护说明

- `npm run sync:rive-wasm`（已挂载到 `postinstall`、`dev`、`build`）会自动把 `node_modules/@rive-app/webgl2/rive.wasm` 和 `rive_fallback.wasm` 同步到 `public/rive/`。
- `public/rive/*.wasm` 已列入 `.gitignore`，升级 `@rive-app/webgl2` 后自动保持版本一致，无国外 CDN 依赖。
