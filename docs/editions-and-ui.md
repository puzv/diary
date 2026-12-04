# Dual Mode, UI & Brand Icon Reference

Load this before modifying mode styles, layout grids, `<BrandIcon />`, or `<ViewTransition>` animations.

## 1. Dual-Mode Architecture (`lib/edition.ts`)

| Mode Key | Display Name | Scope & Status |
| :--- | :--- | :--- |
| `minimal` | **极简** | Core journaling only: distraction-free reading/writing (`app/editions/minimal.css`). |
| `hachimi` | **哈基米** | Companion mode cookie & `html[data-mode="hachimi"]` hook are live; currently shares the clean `minimal` layout baseline until the dedicated visual & pet companion designs are planned and approved. |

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
- **Two Confirmed Pillars to Incorporate**:
  1. **Tactile, elastic original micro-controls (`gallery/originals/` & `gallery/loaders/`)**: Implemented in `components/moments/` (`InkModeSwitch` in `edition.tsx`, `PaperFoldLoader`, `HoldConfirmButton`, `PinBoxes` with `code-shake`, `StrengthMeter`, `DownloadRingLink` & `CopyMorphButton`, plus `useSlidingCursor` on tabs). Writing desk body paper remains calm and distraction-free.
  2. **Card border & light/shadow craftsmanship**: Implemented in `app/editions/minimal.css` + `CardLightTracker` with warm-paper 3-tier surfaces (`#FAF8F4` / `#FFFFFF` / `#F3F0E9`), `10px / 16px / 24px / 999px` radii, negative-spread shadows, and desktop Option B cursor-following `1px` masked border glow across all cards (disabled on mobile/touch in favor of `45ms` press feedback).
