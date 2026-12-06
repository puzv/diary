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

## 5. `/hachimi` Oblique Study Nook & Decoupled Art Slots

- **Diorama Geometry & Snapping (`lib/nook-catalog.ts`, `app/(app)/hachimi/hachimi-shell.tsx`)**:
  - Hand-drawn oblique cutaway room SVG (`viewBox="73 41 657 404"`) driven by `OBLIQUE_GRID` (`8×5` floor parallelogram at `0.5`-tile resolution + rear wall grid).
  - Supports flat rugs (`rug_kilim`, `rug_sage`), floor furniture, wall items (`col` `0..8`, `wallY` `145..198`), and `stackable` tabletop/shelf props snapping into slots on `desk_oak` (2 slots), `side_table` (1 slot), and `shelf_wall` (2 slots).
  - Selection and drag-snap highlights render as dashed polygons/wall rects inside the floor-level layer **before** `room-items` (never use bottom circular halos).
- **Lighting & Interactive Props (`components/companion/nook-decor-art.tsx`)**:
  - Syncs automatically with `useThemeMode()` (`ThemeInkSwitch` Day/Night): windows (`emitsLight`) project sunbeams or moonbeams across the floor, and lamps (`lamp_sconce`, `lamp_desk`) toggle warm night halos on click.
  - Includes 2 presets (`buildReadCornerPreset`, `buildStudyCornerPreset` filtered by owned inventory), editable `wall_note` text (`MAX_NOTE_LENGTH = 28`), and 7 fish-shop unlockables across 18 total items + 2 wallpapers + 2 floorings.
- **Asset Replacement Hook**: Every item in `NookCatalog` accepts optional `spriteUrl` and `spriteBox` (`x`, `y`, `width`, `height`), checked first inside `NookItemGraphic` so custom PNG/WebP/SVG artwork can replace individual vector shapes without touching grid, stacking, or database persistence logic.
