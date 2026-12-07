# 今日哈基米 (`puzv/diary`)

Next.js 16 App Router · React 19 · Prisma 6.19.3 · PostgreSQL personal web diary (`https://diary-puzv.vercel.app/`).

## 1. Project Identity & Dual-Mode Baseline

- **App Name**: **今日哈基米** (with a peeking white cat + hardcover diary + vermilion bookmark motif across `app/icon.svg`, `public/icon.svg`, `app/apple-icon.tsx`, `app/manifest.ts`, and `components/brand-icon.tsx`).
- **Dual-Mode & Day/Night Switch (`lib/edition.ts`)**: `今日 ("minimal") | 哈基米 ("hachimi")` mode switcher (`editionCookie = "hachimi_mode"`, rendered as a 3D `EditionPicker` rocker switch routing between distraction-free journaling and `/hachimi`), plus a `ThemeInkSwitch` Day/Night ink-drop switch (`themeCookie = "hachimi_theme"`, `light | dark`).
- **DOM & Companion Status**: `<html lang="zh-CN" data-edition="minimal" data-mode={mode} data-theme={theme}>` keeps `minimal.css` active as the shared baseline across both spaces. Phase 2 **Step 1** (PR #28: companion ledger, idle `+1 🐾 / +10 🐟` daily supply, `1 🐾 → 10 🐟` conversion, pebble mood meter, stroke checklist, paper-plane save animation, 3D coin recall), **Step 2** (PR #29 & PR #30 modularization: `/hachimi` oblique study nook, `0.5`-tile floor/wall snapping, tabletop/shelf stacking, Day/Night window beams & lamp halos, editable wall note, fish shop, decoupled `spriteUrl` slots), **Stage 1 of Step 3** (PR #31: `6×4.5` compact oblique nook with `< 460px` mobile `1.56×` close-up pan/zoom, responsive desktop 2-column / mobile stacked permanent 3-tab `NookWorkbench`, `cat_cushion` flat-mat z-layering, 0.5-tile BFS obstacle-avoiding roaming cat), **Stage 2 of Step 3** (PR #32: `companion_cats` additive table, 10-cat Series 01 cross-dimensional pool [`journal | pixel | collage` × `linen N 素笺 | paper R 压纹 | silver SR 烫银 | holo SSR 全息 | gold UR 鎏金`], single-CTE idempotent `pullCatBoosterPackAction` & `equipRoamingCatAction`, WebGL1 3D volumetric foil pack tearing & Web Audio crinkle/chime synth, two-stage 180° flip, zero-bleed parallax & etched metallic relief cards, 10-slot binder), and **Stage 3 of Step 3** (`20261207140000_stage3_cafe_growth_letters` additive columns, `0–3` co-living Study cats, strict affection/fish economy separation [Study affection via `+8 💛` daily check-in, `+15 💛` daily diary publish, and `3x/day` `4h` `-5 🐟` feeding; isolated Cat Cafe `cafe_state` earns dried fish only via offline crystal tip jar + `3/day` regulars], unified Stage 2 3D card `N → R → SR → SSR → UR → UR + 🐾 知己` wax-seal promotion & `R+` nickname rename, scene-aware 3-tab workbench [`🃏 猫包与猫册 | 🛋️ 家具与小铺 / 🍵 特调与吧台 | 📮 手记与来信`], paw-print typo postcards, and `NODE_ENV === "development"` in-memory sandbox) are implemented.
- **Cookie & Storage Prefix**: Use `hachimi` prefixes (`hachimi_session`, `hachimi_mode`, `hachimi_theme`, `hachimi:*`).
- **Visual Preservation**: Do not alter desktop (`>= 760px`), mobile (`< 760px`), or `<ViewTransition>` / `transitionTypes` animations unless explicitly requested.

## 2. Database & Security Red Lines

- `.env` connects to a **live remote PostgreSQL database** (`pg.sunway.icu:5432`).
- **NEVER** run `prisma migrate dev`, `prisma migrate reset`, or destructive SQL. Use additive SQL migrations via `npm run db:deploy`.
- **NEVER** create synthetic/fake accounts or test diary entries in the database.
- Every read and mutation MUST scope by `ownerId = user.id` from server-side `requireUser()` or `getCurrentSessionUser()` (`lib/auth.ts`), never from client input.

## 3. Performance & Caching Invariants

- Remote DB has `~350–400ms` network RTT and `~1.8s` cold TLS handshake latency. `instrumentation.ts` pre-warms Prisma on Node server startup.
- Keep reads and companion state transitions consolidated into **single PostgreSQL CTE / single-statement queries** (`lib/notebook-data.ts`, `app/(app)/revisit/actions.ts`, `lib/companion-data.ts`, `lib/actions/companion.ts`). Avoid parallel multi-query `Promise.all` bursts that open extra cold TLS connections.
- `lib/auth.ts` combines `React.cache()` per-request deduplication with a `globalThis` bounded 30s LRU session cache (populated only *after* `$transaction` commits; evicted on `revokeSession` and `changePasswordAction`).
- `next.config.ts` sets `experimental.staleTimes` (`dynamic: 30, static: 180`):
  - Every write Server Action or Route Handler MUST call `revalidatePath` for affected routes (`/timeline`, `/entries/new`, `/revisit`, `/account`, `/entries/[id]`, `/entries/[id]/edit`, `/hachimi`).
  - Auth actions (`loginAction`, `registerAction`, `logoutAction`) MUST call `revalidatePath("/", "layout")`.
  - Directory/nav links use `lib/client-prefetch.ts` (`45ms` hover debounce + `550ms` staggered idle `full` prefetch) instead of `IntersectionObserver` prefetching; clear client dedupe on mutations via `clearClientPrefetchCache()`.

## 4. Git, Shell & Verification Rules

- **Git Authorship**: Commit as `puzv <1505204847@qq.com>` (author & committer). **NEVER** add `Co-Authored-By` or AI/model attribution anywhere in commits, PR titles, descriptions, or comments. (`gh` CLI is not installed.)
- **Shell & Timezone**: Local shell is Windows PowerShell 5.1 — use `; if ($LASTEXITCODE -eq 0) { ... }` instead of `&&` / `||`. Always compute local calendar dates in `Asia/Shanghai` via `todayInDiaryZone()` (`lib/entries.ts`).
- **Verification**: Before committing or finishing significant edits, verify `npm run lint` (`0` warnings), `npm run typecheck`, `npm test`, `npm run check:solar-terms`, and `npm run build` (stop any running `npm run dev` daemon before `npm run build` to avoid `.next` locks).

## 5. On-Demand Project Memory (Read When Relevant)

- Dual-mode UI, `/hachimi` oblique nook architecture, CSS isolation, `<BrandIcon />`, Figma design → [`docs/editions-and-ui.md`](docs/editions-and-ui.md)
- Schema, single-CTE queries, companion ledger, optimistic concurrency, photos, exports, privacy lock → [`docs/architecture-and-data.md`](docs/architecture-and-data.md)
- Opening, reviewing, checking Vercel, and merging PRs → [`.agents/skills/pr-release/SKILL.md`](.agents/skills/pr-release/SKILL.md)
