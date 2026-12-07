# Dual Mode, UI & Brand Icon Reference

Load this before modifying mode styles, layout grids, `<BrandIcon />`, or `<ViewTransition>` animations.

## 1. Dual-Mode Architecture (`lib/edition.ts`)

| Mode Key | Display Name | Scope & Status |
| :--- | :--- | :--- |
| `minimal` | **今日** | Core distraction-free journaling routes (`/timeline`, `/entries/*`, `/revisit`, `/account`) styled by `app/editions/minimal.css`. |
| `hachimi` | **哈基米** | Companion space at `/hachimi` (`app/(app)/hachimi/*`), toggled cleanly from the symmetric `今日 \| 哈基米` `EditionPicker` 3D rocker without slowing down journal entry open/save flows; `DailySupplyBeacon` claims daily `+1 🐾 / +10 🐟` asynchronously in browser idle time. |

- Legacy `山水` (`shanjian`) and `科技` (`tech`) themes, WebGL scenes, bundled font packs, and `AppearancePanel` have been retired.
- **Figma Reference (Minimal Mobile 8-screen design)**: `https://www.figma.com/design/mrvTZ6xJPkQ1FcHQXNStlV?node-id=3-2`

## 2. CSS Isolation & Responsive Contracts

- **Breakpoints**: Mobile `< 760px` (`< 360px` narrow guards), Desktop `>= 760px`.
- **Scoped overrides**:
  - `app/editions/minimal.css` scopes via `html[data-edition="minimal"]`. Keep 2-column directory-reader rules scoped to `[data-desktop-journal]:not([data-minimal-entry-detail])` so standalone `/entries/[id]` stays single-column.
  - Anchor rules inside `minimal.css` (`a:not(...)`) exclude custom cards/chips (`[data-minimal-resume]`, `[data-minimal-tags] > a`, `[data-revisit-memory-preview]`, `.auth-switch`) and `[data-minimal-nav] button:not([data-choice])` so mode picker tabs use clean underline styling.
- **View Transitions**:
  - `minimal-read`: Subtle cross-fade when switching rows/tabs (`minimal.css`).
  - `write-journal` / `return-journal` / `open-paper`: Editorial page transition hooks on links between `/timeline`, `/entries/new`, and `/entries/[id]`.

## 3. Brand Wordmark & Cat-Diary Icon (`components/brand-icon.tsx`)

- **App Icons**: `app/icon.svg`, `public/icon.svg`, `app/apple-icon.tsx` (`180×180` static PNG on `#F2ECE1`), `app/manifest.ts`.
- **In-App `<BrandIcon />`**:
  - `badge` (`EditionToolbar`, `EditionAuth`): Full warm ivory `#FAF6EE` notebook + `#E6DDD0` spine + peeking cat + `#C84B38` vermilion bookmark.
  - `line` / `stamp`: Lightweight monochrome/stamp variants retained in `components/brand-icon.tsx`.

## 4. UI & Motion Reference (`guanmo-ai/ui-moments`)

- **Source & License**: `https://github.com/guanmo-ai/ui-moments` (MIT; preserve `CREDITS.md` attribution when adapting upstream code).
- **Integration Rule**: Extract and adapt lightweight React/CSS primitives (e.g. under `components/moments/`) rather than installing heavy third-party UI bundles (`@fluentui/react-components` or Astryx). Always respect `prefers-reduced-motion`.
- **Two Confirmed Pillars Incorporated**:
  1. **Tactile, elastic original micro-controls (`gallery/originals/` & `gallery/loaders/`)**: Implemented in `components/moments/` (`EditionPicker` symmetric `今日 | 哈基米` 3D rocker with active indicator, `ThemeInkSwitch` ink-drop switch with Sun/Moon for Day/Night `hachimi_theme`, `PaperFoldLoader` diagonal 3-sheet fold, `HoldConfirmButton` damped-spring rewind & pre-completion tremor, `PinBoxes` with WAAPI `code-shake`, `StrengthMeter` staggered wipe + blinking password eye in `AuthForm`, `DownloadRingLink` ring-morph, `CopyMorphButton`, `BookmarkBurstButton`, `SlidingTabs` damped-spring underline cursor, `StrokeChecklist` expandable Markdown strike-through checklist, and `ActionFeedback` paper-plane publish animation), plus cumulative pebble `MoodPicker` (`components/mood-picker.tsx`) and 3D coin-flip recall in `/revisit`. Writing desk body paper remains calm and distraction-free.
  2. **Card border & light/shadow craftsmanship**: Implemented in `app/editions/minimal.css` + `CardLightTracker` with Day warm-paper (`#FAF8F4 / #FFFFFF / #F3F0E9`) & Night warm-obsidian (`#111110 / #191917 / #22211E`) palettes, `10px / 16px / 24px / 999px` radii, negative-spread shadows, and desktop dual-layer cursor spotlight (interior radial beam + `inset: -1px` `1px` edge glow + `140px` proximity pre-lighting; disabled on mobile/touch in favor of springy press feedback).

## 5. `/hachimi` Oblique Study Nook, Camera & Companion Workbench

- **Diorama Geometry, Flat-Mat Z-Sorting & Pathfinding (`lib/nook/*`, `app/(app)/hachimi/*`)**:
  - Compact hand-drawn oblique cutaway room SVG (`viewBox="88 50 512 368"`) driven by `OBLIQUE_GRID` (`6×4.5` floor parallelogram at `0.5`-tile resolution + rear wall grid, `version: 2`, with graceful `normalizeRoomState` migration from legacy `8×5` `version: 1` rows).
  - Supports flat rugs (`rug_kilim`, `rug_sage`), flat floor cushions (`cat_cushion`, `isFlatMat: true` with lowered `z = 200 + (gy + gh * 0.45) * 20` and `computeCatDepthZ` so cats always render above the cushion while the cushion still draws in front of furniture behind it), upright floor furniture, wall items (`col` `0..6`, `wallY` `142..198`), and `stackable` tabletop/shelf props (`desk_oak`, `side_table`, `shelf_wall`).
  - Selection and drag-snap highlights render as dashed polygons/wall rects inside the floor-level layer **before** `room-items` (never use bottom circular halos).
- **Responsive Study-Desk Layout & Permanent 3-Tab Workbench (`nook-workbench.tsx`, `use-nook-camera.ts`)**:
  - Desktop (`>= 880px`): 2-column side-by-side layout (panoramic `NookStage` on left + permanent `NookWorkbench` on right); Mobile (`< 880px`): stacked layout (`NookStage` on top + `NookWorkbench` directly below).
  - `ResizeObserver`-driven viewport zoom auto-enables `1.56×` horizontal close-up only on true phone widths (`< 460px`), defaulting to full unclipped `全景` on tablets, split-screen, and desktop.
  - Permanent `SlidingTabs` underline navigation (`🃏 猫包与猫册 | 🛋️ 家具与小铺 | 📖 伴读手记`) keeps booster pack pedestal / mixed-media binder slots, furniture & fish shop (`NookTrayDrawer`), and daily companion notes accessible without blank page gaps.
- **Ambient Lighting & Mixed-Media Cat Contract (`components/companion/nook-decor-art.tsx`, `nook-cat-art.tsx`, `nook-art.module.css`, `app/(app)/hachimi/use-companion-cat.ts`)**:
  - Syncs automatically with `useThemeMode()` (`ThemeInkSwitch` Day/Night): windows project sunbeams with drifting dust motes or moonbeams across the floor, `win_arch` foliage sways, and lamps toggle breathing night halos on click.
  - Resident cat (`NookCatGraphic`) navigates via 8-neighbor `0.5`-tile BFS (`findCatWalkPath`) around solid floor furniture, wakes/moves aside if furniture is placed on its tile, centers cleanly on `cat_cushion` (`yOffset = -11`), and renders the user's equipped cross-dimensional gacha cat (`artStyle: "journal" | "pixel" | "collage"`, custom `CatCoatPalette`, UR crown, collage sticker rim, plus optional `spriteUrl`).
  - Plain-text `← 写日记` navigation (no capsule), editable `wall_note` text (`MAX_NOTE_LENGTH = 28`), and decoupled `spriteUrl` / `spriteBox` overrides on every `NookCatalog` item.
- **Stage 2 3D Foil Pack Tearing & Etched Collectible Cards (`components/companion/pack-tear-canvas.tsx`, `holo-cat-card.tsx`, `gacha-card-art.tsx`, `gacha-sound.ts`, `gacha-stage.module.css`)**:
  - `PackTearCanvas` renders a WebGL1 subdivided volumetric foil pouch (`40×28` pillowed front/back sheets, inner 3D card back, `42×7` left-to-right progressive spiral-curling top tear strip with brushed-silver aluminum underside via `!gl_FrontFacing`, gaping 3D pouch mouth for `u < tearP`, and additive volumetric rarity beam; graceful slider fallback when WebGL is unavailable). Lower body drags rotate 3D pack; top zone tears monotonically left-to-right with latched `tearP` on release (`>= 0.84` detach or `一键撕到底 ✨`).
  - `GachaRevealModal` runs a two-stage reveal: dark-walnut & 24K gold card back with breathing rarity aura → click for `680ms` 180° flip + specular flash sweep → interactive 3D tilt card with zero-bleed `-16%` `planeBg`, etched relief `.planeEtch` behind `.planeFg`, and 5-tier craft ladder (`linen` `N · 素笺` matte oatmeal-kraft postcard with dashed window & vermilion-margin ruled plaque; `paper` `R · 压纹` rose-copper double-framed cotton grain; `silver` `SR · 烫银` diamond ice-crystal lattice + dual 4-point starbursts; `holo` `SSR · 全息` rainbow diffraction + micro-grating; `gold` `UR · 鎏金` concentric sunburst+wave relief + dual counter-shifting gold glitter + dark bronze plaque). Card thickness layer stays at `translateZ(0px)` strictly between front (`+2px`) and back (`rotateY(180deg) translateZ(2px)`), and bottom collect/return actions render unconditionally when `cardFace === "front"`.
  - `gacha-sound.ts` synthesizes bandpass foil crinkle ticks, tear snap, and craft-specific harmonic flip chords via Web Audio with `hachimi:gacha-muted` persistence in `localStorage`.
- **Stage 3 Multi-Cat Study, Unified `N → UR` Wax-Seal Promotion, Isolated Cat Cafe & Typo Letters (`app/(app)/hachimi/cafe-bar-stage.tsx`, `cafe-bar.module.css`, `dev-sandbox.ts`, `lib/nook/cafe-catalog.ts`, `lib/nook/letters.ts`)**:
  - `useStudyCats` (`use-companion-cat.ts`) drives `0–3` co-living cats simultaneously with sibling separation, shared `cat_cushion` sleeping, per-cat petting, and empty-study guidance when all owned cats are dispatched to the Cafe Bar.
  - `NookWorkbench` stays at 3 crisp tabs: `🃏 猫包与猫册` (with multi-cat Study/Cafe dispatch & affection bars) | scene-aware middle tab (`🛋️ 家具与小铺` in Study, `🍵 特调与吧台` in Cafe) | `📮 手记与来信` (paw-print typo postcards with gift fish claim + preserved daily supply & room summary).
  - `GachaRevealModal` (`holo-cat-card.tsx`) keeps centered Stage 2 card viewing by default and adds an on-demand `✨ 装裱晋升 / 改名` drawer (full 6-step `N → R → SR → SSR → UR → UR · 传世火漆` 180° flip ceremony, embossed vermilion-gold `🐾 知己` wax seal, `R+` 1–10 char rename, and full 5-craft backdrop support across all 3 art styles in `gacha-card-art.tsx`).
  - First-person close-up Cat Cafe (`CafeBarStage`) is strictly isolated in `cafe-bar-stage.tsx` / `cafe-catalog.ts` / `cafe_state` JSONB (day awning + night rain/neon halos, 2 large barista slots with visual quick-picker, seamless walnut coaster rail with signature & dual-cat combo recipes, seated regular customer vignettes, Lv.1–3 back-bar upgrades, and crystal tip jar) for easy future iteration.
  - Strictly development-only (`NODE_ENV === "development"`) in-memory sandbox toggle (`dev-sandbox.ts`) lets local testing exercise full Stage 2 & Stage 3 flows without writing to PostgreSQL.
