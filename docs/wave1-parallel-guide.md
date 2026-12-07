# Wave 1 Parallel Tracks Guide (`/hachimi` Study Nook · Binder · Typo Letters)

This guide defines the file ownership boundaries, local preview ports, asset specifications, and merge steps for Wave 1 parallel work across three sibling Git Worktrees branched from `feat/wave1-hub`.

## 1. Worktrees, Branches & File Ownership

| Track | Worktree Path | Git Branch | Dev Port | Allowed Files (Exclusive Territory) | Forbidden Files |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Copy (`diary-copy`)** | `..\diary-worktrees\diary-copy` | `feat/wave1-copy` | `3001` | `lib/copy/hachimi.ts` | Any `.tsx`, `.css`, `lib/nook/sprite-manifest.ts`, `prisma/*`, `cafe-*` |
| **2. Art (`diary-art`)** | `..\diary-worktrees\diary-art` | `feat/wave1-art` | `3002` | `public/nook/**/*.webp`, `lib/nook/sprite-manifest.ts` | Any `.tsx` layout, `lib/copy/hachimi.ts`, `prisma/*`, `cafe-*` |
| **3. UI (`diary-ui`)** | `..\diary-worktrees\diary-ui` | `feat/wave1-ui` | `3003` | `app/(app)/hachimi/nook-*.tsx`, `app/(app)/hachimi/hachimi-shell.tsx` (Study/Binder/Postcard UI), `app/(app)/hachimi/hachimi.module.css`, `components/companion/holo-cat-card.tsx`, `components/companion/gacha-stage.module.css` | `lib/copy/hachimi.ts` copy values, `lib/nook/sprite-manifest.ts`, `cafe-bar-stage.tsx`, `lib/nook/cafe-catalog.ts`, `prisma/*` |

> Note: Keep all imports inside `lib/copy/*` and `lib/nook/*` as relative paths with explicit `.ts` extensions (never `@/` aliases) so `npm test` (`node --experimental-strip-types`) passes cleanly.

## 2. Starting Local Preview Servers

Run each worktree on its own port so `.next` caches and ports never collide:

```powershell
# diary-copy
npm run dev -- -p 3001

# diary-art
npm run dev -- -p 3002

# diary-ui
npm run dev -- -p 3003
```

Before running `npm run build` in any worktree, stop that worktree's `npm run dev` process first.

## 3. Watercolor WebP Asset Spec (`diary-art`)

- **Perspective Reference**: Import `public/nook/guides/study-oblique-grid-guide.svg` (`2048×1472`, `viewBox="88 50 512 368"`) into Procreate or Recraft as a locked reference layer.
- **Projection Math (`OBLIQUE_GRID`)**:
  - Rear wall & furniture fronts are **horizontal `0°`** (cabinet/cavalier oblique, not 30°/30° two-point isometric).
  - Side planes & floor lines recede along `colW = 68`, `rowH = 40`, `shearX = -16`, `skew = 0.4` (`21.8°` off vertical).
  - Floor placement anchor `(0, 0)` is at `floorToSvg(gx + gw / 2, gy + gh * 0.72)` (marked with red crosshairs on the guide SVG).
- **File Conventions**:
  - Save transparent-background WebP sprites under `public/nook/items/<kind>.webp` (optional variants: `<kind>_night.webp`, `<kind>_off.webp`, `ceramic_bowl_full.webp`), `public/nook/surfaces/<id>.webp`, and `public/nook/cats/<templateCode>.webp`.
  - Register paths and fine-tune `spriteBox` (`{ x, y, width, height }` relative to anchor `(0, 0)`) in `lib/nook/sprite-manifest.ts`.
  - `NookItemGraphic` automatically applies a soft night tint (`brightness(0.76) saturate(0.88)`) when `isDark` is active and no `spriteNightUrl` is set, and `NookThumbSvg` auto-frames `viewBox` from `spriteBox`.

## 4. Merging Wave 1 Back Into `feat/wave1-hub`

Keep the main directory (`d:\Files\code\codex\diary` on `feat/wave1-hub`) as the integration workspace. After committing work in each worktree, merge in order:

```powershell
git merge --no-ff feat/wave1-copy
git merge --no-ff feat/wave1-art
git merge --no-ff feat/wave1-ui
npm run lint; if ($LASTEXITCODE -eq 0) { npm run typecheck }; if ($LASTEXITCODE -eq 0) { npm test }; if ($LASTEXITCODE -eq 0) { npm run check:solar-terms }; if ($LASTEXITCODE -eq 0) { npm run build }
```

Once Wave 1 is verified and merged into `main`, branch Wave 2 (`diary-motion` / `feat/wave2-motion`) from the updated `main`.
