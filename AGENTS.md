# 今日哈基米 (`puzv/diary`)

Next.js 16 App Router · React 19 · Prisma 6.19.3 · PostgreSQL personal web diary (`https://diary-puzv.vercel.app/`).

## 1. Project Identity & Dual-Mode Baseline

- **App Name**: **今日哈基米** (with a peeking white cat + hardcover diary + vermilion bookmark motif across `app/icon.svg`, `public/icon.svg`, `app/apple-icon.tsx`, `app/manifest.ts`, and `components/brand-icon.tsx`).
- **Dual-Mode & Day/Night Switch (`lib/edition.ts`)**: `极简 ("minimal") | 哈基米 ("hachimi")` mode switcher (`editionCookie = "hachimi_mode"`, rendered as a 3D `EditionPicker` rocker switch) plus a `ThemeInkSwitch` Day/Night ink-drop switch (`themeCookie = "hachimi_theme"`, `light | dark`).
- **DOM & Storage Attributes**: `<html lang="zh-CN" data-edition="minimal" data-mode={mode} data-theme={theme}>` keeps `minimal.css` active as the shared clean visual baseline across both modes (`极简` provides pure distraction-free journaling; `哈基米` mode's visual differentiation and companion/pet system are pending dedicated design plans — do NOT add unrequested visual redesigns or pet widgets before planning them).
- **Cookie & Storage Prefix**: Use `hachimi` prefixes (`hachimi_session`, `hachimi_mode`, `hachimi_theme`, `hachimi:*`).
- **Visual Preservation**: Do not alter desktop (`>= 760px`), mobile (`< 760px`), or `<ViewTransition>` / `transitionTypes` animations unless explicitly requested.

## 2. Database & Security Red Lines

- `.env` connects to a **live remote PostgreSQL database** (`pg.sunway.icu:5432`).
- **NEVER** run `prisma migrate dev`, `prisma migrate reset`, or destructive SQL. Use additive SQL migrations via `npm run db:deploy`.
- **NEVER** create synthetic/fake accounts or test diary entries in the database.
- Every read and mutation MUST scope by `ownerId = user.id` from server-side `requireUser()` or `getCurrentSessionUser()` (`lib/auth.ts`), never from client input.

## 3. Performance & Caching Invariants

- Remote DB has `~350–400ms` network RTT and `~1.8s` cold TLS handshake latency. `instrumentation.ts` pre-warms Prisma on Node server startup.
- Keep reads consolidated into **single PostgreSQL CTE queries** (`lib/notebook-data.ts`, `app/(app)/revisit/actions.ts`). Avoid parallel multi-query `Promise.all` bursts that open extra cold TLS connections.
- `lib/auth.ts` combines `React.cache()` per-request deduplication with a `globalThis` bounded 30s LRU session cache (populated only *after* `$transaction` commits; evicted on `revokeSession` and `changePasswordAction`).
- `next.config.ts` sets `experimental.staleTimes` (`dynamic: 30, static: 180`):
  - Every write Server Action or Route Handler MUST call `revalidatePath` for affected routes (`/timeline`, `/entries/new`, `/revisit`, `/account`, `/entries/[id]`, `/entries/[id]/edit`).
  - Auth actions (`loginAction`, `registerAction`, `logoutAction`) MUST call `revalidatePath("/", "layout")`.
  - Directory/nav links use `lib/client-prefetch.ts` (`45ms` hover debounce + `550ms` staggered idle `full` prefetch) instead of `IntersectionObserver` prefetching; clear client dedupe on mutations via `clearClientPrefetchCache()`.

## 4. Git, Shell & Verification Rules

- **Git Authorship**: Commit as `puzv <1505204847@qq.com>` (author & committer). **NEVER** add `Co-Authored-By` or AI/model attribution anywhere in commits, PR titles, descriptions, or comments. (`gh` CLI is not installed.)
- **Shell & Timezone**: Local shell is Windows PowerShell 5.1 — use `; if ($LASTEXITCODE -eq 0) { ... }` instead of `&&` / `||`. Always compute local calendar dates in `Asia/Shanghai` via `todayInDiaryZone()` (`lib/entries.ts`).
- **Verification**: Before committing or finishing significant edits, verify `npm run lint` (`0` warnings), `npm run typecheck`, `npm run check:solar-terms`, and `npm run build` (stop any running `npm run dev` daemon before `npm run build` to avoid `.next` locks).

## 5. On-Demand Project Memory (Read When Relevant)

- Dual-mode UI, responsive breakpoints, CSS isolation, `<BrandIcon />`, Figma design → [`docs/editions-and-ui.md`](docs/editions-and-ui.md)
- Schema, single-CTE queries, optimistic concurrency, photos, exports, privacy lock → [`docs/architecture-and-data.md`](docs/architecture-and-data.md)
- Opening, reviewing, checking Vercel, and merging PRs → [`.agents/skills/pr-release/SKILL.md`](.agents/skills/pr-release/SKILL.md)
