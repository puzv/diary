# Architecture, Database & Caching Reference

Load this before editing Prisma queries, drafts/publish flows, photo uploads, auth sessions, `/revisit`, or `/account`.

## 1. PostgreSQL Schema (`prisma/schema.prisma`)

- `users`: Optional local credentials (`username`, `passwordHash` using `crypto.scrypt` `N=32768,r=8,p=1`; both `NULL` for legacy rows or both present).
- `sessions`: SHA-256 hex `tokenDigest` (raw 32-byte base64url token stays in `HttpOnly; SameSite=Strict` cookie `hachimi_session`). Each login cleans up at most 100 expired sessions.
- `entries`: `ownerId`, `entryDate` (`@db.Date`), `title`, `body`, `mood` (`1–5`), `tags` (`TEXT[]`), `version`, `favorite`, `deletedAt`.
- `entry_drafts`: Standalone drafts (`entryId = NULL`) or pending edits linked 1:1 to `entries` (`entryId`), tracked with monotonic `revision` (`entry_draft_revision_seq`) and `baseVersion`.
- `entry_photos`: Inline BYTEA images scoped by `(ownerId, itemId)` (`<= 600 KB`, WebP/JPEG/PNG, max `8192px`, max `6` staged / `3` retained on publish), served via `GET /api/photos/[id]` with `private, max-age=31536000, immutable`.
- `companion_profiles`: Per-user companion ledger (`stamps`, `fish`, `unopenedPacks`, `activeThemeId`, `lastAppCheckinDate`, `lastNookVisitDate`, `lastReunionDate`, `lastDiaryBondDate`, `roamingCatId`) plus JSONB `roomState` (`room_state`), `inventory` (`ownedWalls`, `ownedFloors`, `ownedItems`), `studyCatIds` (`study_cat_ids`, `0–3` co-living cats), `studyFeedState` (`study_feed_state`, `3x/day` `4h` cooldown), isolated `cafeState` (`cafe_state`), and `letters` (`letters`).
- `companion_cats`: Per-user collected cat cards (`template_code` unique per `owner_id`, `name`, `art_style`, `rarity`, `craft`, `has_wax_seal`, `nature_label`, `favorite_food`, `solar_term`, `copies >= 1`, `affection >= 0`, `custom_payload` JSONB).
- `companion_op_keys`: Composite `(ownerId, requestId)` idempotency ledger (`opType`: `CONVERT_STAMP` / `BUY_NOOK_ITEM` / `PULL_CAT_PACK` / `FEED_STUDY_CATS` / `PROMOTE_CAT` / `CLAIM_CAFE_JAR` / `SERVE_CAFE_REGULAR` / `UPGRADE_CAFE_EQUIP` / `CLAIM_LETTER_GIFT`, `resultPayload` JSONB, lazy 7-day pruning).

## 2. Single-CTE Query Consolidation

To avoid paying multiple `~350–400ms` remote DB RTTs or opening extra TLS connections (`~1.8s` cold handshake):
- `lib/notebook-data.ts`:
  - `getNotebook(ownerId, tab, requestedId, day)`: Single CTE query returning directory rows, day counts, tab counts, latest resumable draft, selected item body/timestamp, and selected photos.
  - `getEntryDetailBundle(ownerId, id)`: Single CTE returning entry, `hasDraft`, photos, `previous`, and `next` neighbors.
  - `getEditorBundle(ownerId, id, mode)`: Single CTE returning entry (`edit`), valid draft, and staged photos.
- `app/(app)/revisit/actions.ts`:
  - `getRevisitBootstrap(ownerId, rawTag)`: Single CTE returning top 12 `#tags` and memory preview match (`往年今日` → `上月同日` → `最近的旧日记`).
- `lib/companion-data.ts` & `lib/actions/companion.ts`:
  - `getHachimiBootstrap(ownerId)`: Single CTE upserting `/hachimi` daily check-in (`+1 stamp`, `+10 fish`, and `+8` affection to stationed Study cats), updating `last_nook_visit_date`, aggregating owned `companion_cats` (including `hasWaxSeal`), and normalizing `inventory`, `studyCatIds`, `studyFeedState`, isolated `cafeState`, `letters` (auto-seeding first-welcome and `>= 3d` reunion postcards), and `room_state`.
  - `lib/actions/entries.ts` (`publish`): Folds daily first-publish `+15` Study cat affection (gated by `last_diary_bond_date`) directly into the existing final `tx.$executeRaw` CTE (`0` extra round-trips) and calls `revalidatePath("/hachimi")`.
  - Single-CTE / single-statement idempotent actions (`claimDailySupplyAction`, `convertStampToFishAction`, `buyNookShopEntryAction`, `pullCatBoosterPackAction`, `dispatchCompanionCatAction`, `feedStudyCatsAction` [`-5 🐟`, `3x/day`, `4h` cooldown, `+15/+18 💛`], `promoteCatCardAction` [`N → R → SR → SSR → UR → UR + has_wax_seal` + keepsake letter], `renameCompanionCatAction` [`R+`], `claimCafeTipJarAction`, `serveCafeRegularAction` [`3/day`, dried fish only — zero affection], `advanceCafeRegularAction`, `upgradeCafeEquipAction`, `openCompanionLetterAction`, `claimCompanionLetterGiftAction`).
  - `saveNookRoomStateAction(rawState)`: Validates geometry, slot references, and overlap rules in `validateRoomStateStructure` (`lib/nook-catalog.ts`), then persists via one `UPDATE` enforcing server-side `inventory` JSONB `@>` containment.
- Concurrency writes (`lib/actions/drafts.ts`, `lib/actions/entries.ts`, `lib/actions/notebook.ts`) serialize per-item via `lockNotebookItem(tx, id)` (`lib/notebook-write.ts`) inside `$transaction` and verify `version` / `revision` + `ownerId`.

## 3. Two-Tier Caching & Invalidations

- **Server Auth (`lib/auth.ts`)**: `React.cache()` deduplicates `getCurrentSessionUser()` across `(app)/layout.tsx` and page RSCs; `globalThis.diarySessionCache` caches `tokenDigest → AuthUser` for `30s` (max 256, LRU). Only populated *after* transaction commit; evicted immediately in `revokeSession` and `evictUserCachedSessions` (`changePasswordAction`).
- **Next.js Client Router (`next.config.ts`)**: `experimental.staleTimes` (`dynamic: 30, static: 180`) + `lib/client-prefetch.ts` (`useIntentPrefetch`, `useIdleRoutePrefetch`, `clearClientPrefetchCache`).
- **Invalidation Checklist**: Every mutation (`publish`, `mutateNotebook`, `saveDraftAction`, `POST /api/photos`, `/hachimi` actions) calls `revalidatePath` on affected routes (`/timeline`, `/entries/new`, `/revisit`, `/account`, `/entries/[id]`, `/entries/[id]/edit`, `/hachimi`) and client callers invoke `clearClientPrefetchCache()`. Auth transitions call `revalidatePath("/", "layout")`.

## 4. `/account` & Exports

- **Almanac (`app/(app)/account/page.tsx`)**: Computes yearly `Asia/Shanghai` recorded days, entry counts, character summary, and 24-solar-term distribution (`lib/solar-terms.ts`, verified by `npm run check:solar-terms`).
- **Exports**: `GET /api/export/markdown` (`hachimi-archive-YYYY-MM-DD.md`) and `GET /api/export/json` (`hachimi-backup-YYYY-MM-DD.json` with base64 photo `dataUrl`s).
- **Local Privacy Lock (`components/privacy-lock.tsx`)**: Client-side 4-digit PIN + optional WebAuthn platform passkey stored in `localStorage` under `hachimi:privacy-lock:${userId}`.
