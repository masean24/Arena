# ArenaVerse — AI Session Handoff Guide (v3)

> **Purpose:** Complete engineering context for any AI assistant or developer resuming work on **ArenaVerse** (`https://github.com/masean24/Arena`). Read this first before modifying architecture, adding games, or deploying.

---

## 1. Project Snapshot

- **Name & Positioning:** **ArenaVerse** — bilingual (**Indonesian default `id`** + **English `en`**) unified web game platform (*card, board, party, 3D*) with **18 playable games**, **11 Ranked 100% Human-Only games**, and **3D Tabletop Mode** (*toggle `3D Meja` / `2D Klasik`*) powered by **`@arenaverse/tabletop-3d`**.
- **Cost Target:** **Free-Tier-First (`\$0/month` launch)** optimized for Indonesia / Southeast Asia (`<50 ms` ping):
  - **Frontend (`apps/web`):** Vercel Hobby (`apps/web/vercel.json`, **Root Directory = `apps/web`**)
  - **Realtime Edge (`apps/realtime`):** Cloudflare Workers Free Tier + SQLite Durable Objects (`new_sqlite_classes`, WebSocket Hibernation, `locationHint: "apac"`)
  - **Database & Auth (`packages/db`):** Supabase Postgres (`ap-southeast-1` Singapore) + RLS; Guests use Worker-signed HMAC JWTs (**0 Supabase MAU**).
  - **Voice Chat:** WebRTC P2P Mesh + `stun.cloudflare.com:3478` (signaling relayed via `PartyRoomDO`, PTT bound to **`KeyV`**).
- **Monetization Status:** **Disabled** (`BRAND.featureFlags.monetizationEnabled = false` in `packages/config/src/brand.ts`). Tables (`cosmetic_items`, `user_inventory`) and inactive `seed.sql` are pre-staged for future opt-in.
- **Current Build State (`main`):** M1–M6 + Waves 1–9 complete (**25 workspace projects**, **18 playable games**, **11 Ranked**, **7 3D Tabletop Board/Card games + 4 native 3D games**, **all 6 v3 platform features**).

---

## 2. Strict Architecture Invariants (DO NOT BREAK)

1. **Worker Pure-TS Boundary:**
   - Every `packages/games/*/src/index.ts` exports **ONLY** pure server-safe TypeScript (`core`, `bot`, types, game definition) and **NEVER** re-exports `./client` or `./scene-3d`.
   - `@arenaverse/tabletop-3d` MUST ONLY be imported by `apps/web` and `packages/games/*/src/scene-3d.tsx` / `client.tsx` — **NEVER** by `apps/realtime`!
   - `@arenaverse/game-sdk` root barrel NEVER exports `./voice`.
   - `@arenaverse/db` root barrel NEVER exports `./client` (`@supabase/supabase-js`).
2. **Cloudflare Free-Tier SQLite DO Budget:**
   - `new_sqlite_classes = ["LobbyRegistryDO", "PartyRoomDO"]` in `apps/realtime/wrangler.toml`.
   - `PartyRoomDO` throttles `saveState()` to **5s** on hot ticks/actions while flushing immediately on critical lifecycle transitions.
3. **Authoritative Hidden-Info Isolation:**
   - `warmup-blitz`: `mySecretBonusColor` per player (`null` for spectators).
   - `color-clash`, `capsa-banting`, `domino-gaple`: `myHand` only for seat owner; peers see `handCount`.
   - `draw-guess`: `wordChoices` / `secretWord` only for drawer.
   - `undercover`: never expose `wordPairId`, `myRole`, or alive `revealedRole`; words revealed only at `'finished'`.
   - `trivia-arena`: `correctIndex: null` during `'question'`; `botHintCorrectIndex` strictly omitted for humans/spectators.
   - `chess-classic`: `legalMoves` populated only for active player (`[]` for opponent/spectators).
   - `werewolf-mini`: `myRole` private, `packmateIds` only for Werewolves, `seerReports` only for Seer, alive `revealedRole: null`, night targets never exposed.
   - `codenames`: unrevealed card `role` is `'hidden'` for ALL Operatives & Spectators; ONLY Spymasters see unrevealed keycard colors.
4. **Ranked 100% Human-Only Locks:**
   - Guests get `403 ACCOUNT_REQUIRED` on Ranked REST and rejected on WS upgrade.
   - `ADD_BOT`, `SWITCH_GAME`, `STOP_MATCH`, `REMOVE_MEMBER`, `SET_HOUSE_RULES`, `SET_VISIBILITY`, `VOTE_NEXT_GAME`, `REMATCH_READY`, `SET_TEAM`, and `START_TOURNAMENT` are locked in `mode === 'ranked'`.
5. **3D R3F & Input Rules:**
   - Never bind JSX `position` props directly on Three.js refs animated via `useFrame` lerp.
   - All 3D games and `@arenaverse/tabletop-3d` wrap `<Canvas>` in error boundaries with playable 2D fallbacks.
   - Keep **100% i18n ID/EN parity**, **Vanilla CSS** (zero Tailwind), and **0px horizontal overflow** at `390×844` mobile.

---

## 3. All 18 Playable Games Matrix

| Game ID | Category | 3D Mode | Players (Priv/Pub) | Ranked | Key House Rules |
|---|---|:-:|:-:|:-:|---|
| `warmup-blitz` | `party` | — | 1–8 / 1–8 | No | — |
| `color-clash` | `card` | **3D Table** | 2–8 / 2–8 | **Yes** | `stackDrawCards`, `teamMode` |
| `ludo-classic` | `board` | **3D Table** | 2–4 / 2–4 | **Yes** | — |
| `draw-guess` | `party` | — | 2–8 / 2–8 | No | — |
| `mini-golf-3d` | `3d` | **Native 3D** | 1–8 / 1–8 | **Yes** | — |
| `knockout-arena-3d` | `3d` | **Native 3D** | 2–8 / 2–12 | **Yes** | — |
| `undercover` | `party` | — | 3–8 / 3–8 | No | `enableMrWhite` (5–8p) |
| `connect-four` | `board` | **3D Rack / Goban** | 2 / 2 | **Yes** | `variant: 'connect4' \| 'gomoku'` |
| `trivia-arena` | `party` | — | 1–8 / 1–8 | No | `category`, `teamMode` |
| `capsa-banting` | `card` | **3D Emerald** | 2–4 / 2–4 | **Yes** | `teamMode` (Indonesian Big Two) |
| `chess-classic` | `board` | **3D Staunton** | 2 / 2 | **Yes** | `timeControl: 'blitz' \| 'rapid'` |
| `air-hockey-3d` | `3d` | **Native 3D** | 2 / 2 | **Yes** | First to 7 + Golden Goal |
| `domino-gaple` | `card` | **3D Mahogany** | 2–4 / 2–4 | **Yes** | `teamMode` (2v2 at 4p) |
| `congklak` | `board` | **3D Teak Boat** | 2 / 2 | **Yes** | Authentic 98-seed Dakonan |
| `karambol-3d` | `3d` | **Native 3D** | 2–4 / 2–4 | **Yes** | Red Queen `+30`, 20Hz physics |
| `werewolf-mini` | `party` | — | 5–10 / 5–10 | No | Seer, Doctor, Voice PTT `V` |
| `sambung-kata` | `party` | — | 2–8 / 2–8 | No | `matchLetters: 1 \| 2` |
| `codenames` | `party` | — | 4–8 / 4–8 | No | `humanRole: 'operative' \| 'spymaster'` |

---

## 4. Platform v3 Features & Key Files

- **Shared 3D Tabletop Toolkit:** `packages/tabletop-3d/src/index.tsx` (`TabletopCanvas`, `TabletopSurface`, `SeatedAvatar3D`, `ViewModeToggle3D`, `WebGLErrorBoundary3D`, `supportsWebGL`, canvas texture helpers).
- **Achievements (16 badges + Titles) & Daily Challenges (3/day):** `packages/config/src/achievements.ts`, `apps/web/src/lib/progression-store.ts`, `apps/web/src/app/profile/page.tsx`, Lobby strip in `apps/web/src/app/page.tsx`.
- **1080×1080 Share Scorecard PNG:** `apps/web/src/lib/share-card.ts` (wired into Solo & Room podiums).
- **Mini Tournament Bracket (4–8p on 1v1 games):** `TournamentState` in `packages/game-sdk/src/protocol.ts`, DO orchestration in `apps/realtime/src/party-room-do.ts` (`START_TOURNAMENT`, `ADVANCE_TOURNAMENT`, `STOP_TOURNAMENT`), UI in `apps/web/src/app/room/[code]/page.tsx`.
- **Spectator Predict & Cheer:** `SPECTATOR_PREDICT`, `SPECTATOR_CHEER`, `SPECTATOR_CHEER_EVENT` (1.5s rate limit, accurate predictor chat shoutouts).
- **2v2 Team Mode:** `SET_TEAM`, `houseRules.teamMode`, `outcome.matchSummary.teamStandings`.
- **DB Migrations:** `packages/db/supabase/migrations/0001_initial_schema.sql` and `0002_security_and_invites.sql`.

---

## 5. Verified Commands & Tooling Notes

```bash
pnpm install
rm -rf apps/web/.next/types
pnpm test         # Vitest across all packages
pnpm build        # Next.js 15.5.31 production build
pnpm typecheck    # pnpm -r typecheck across all 24 typed packages

# Live Wrangler E2E (Terminal 1 + Terminal 2):
pnpm --filter @arenaverse/realtime exec wrangler dev --port 8787 --local --var SUPABASE_JWT_SECRET:dev-local-supabase-jwt-secret
TEST_SUPABASE_JWT_SECRET=dev-local-supabase-jwt-secret node scripts/verify-realtime.mjs
```

- Avoid `turbo` in dev containers (`Exec format error`); use `pnpm -r typecheck` (`pnpm typecheck`).
- `next/font/google` is intentionally omitted in favor of `<link>` tags in `layout.tsx` so offline builds work.
- Deploy via **[DEPLOY.md](./DEPLOY.md)** (Vercel Root Directory = **`apps/web`**).

---

## 6. v4 Warm Café + Pure First-Person 3D & v5 Flagship: Juragan Meja

- **v4 Warm Board Game Café Theme (`apps/web`, `packages/ui`, `packages/tabletop-3d`):** Espresso (`#120D0A`), antique brass (`#E2B45A`), emerald felt (`#1EA876`), `Fraunces` editorial display font, **all 18 cover art PNGs untouched**.
- **Pure First-Person 3D Tabletop (8 games):** `CafeLoungeRoom3D`, `DiegeticPlaque3D`, `DiegeticButton3D`, `FirstPersonHud`, zero `<Html>` face bubbles, zero 2D docks in default `'3d'` mode (`shadow-mapSize 1024×1024`, `dpr [1, 1.5]`, 2 fill `pointLight`s).
- **Flagship Game — Juragan Meja (`/juragan-meja`):**
  - **Config:** `packages/config/src/juragan-meja.ts` (4 Cafe Tiers, 4 City Districts, 6 City Assets, 18 Shelf Games, 8 Menu items, 3 Staff roles, 10 NPC archetypes, 18 bilingual Drama events, 4 Fair Zero-P2W Saweria cosmetics).
  - **Engine & Storage:** `apps/web/src/features/juragan-meja/{engine,storage,engine.test}.ts` (**19 deterministic unit tests**; `localStorage` auto-save + optional Supabase cloud sync via `0003_juragan_meja_and_supporter.sql`).
  - **Dioramas & Live Duels:** `CafeDiorama25D.tsx` (60 FPS isometric SVG, default), `CafeDiorama3D.tsx` (toggleable Three.js diorama w/ 2D fallback), `LiveDuelModal.tsx` (mounts real playable ArenaVerse engines for live NPC duels).
  - **Backend & Saweria (Zero-P2W):** `apps/realtime/src/{env,lobby-registry-do,index}.ts` adding `/api/cafe/sync`, `/api/cafe/leaderboard`, `/api/cafe/wall-of-fame`, `/api/cafe/:code`, `/api/cafe/:code/visit` (1 tip+review/visitor/day), `/api/supporter/status`, `/api/supporter/redeem`, and `/api/webhooks/saweria` (WebCrypto HMAC-SHA256 verification).
  - **Env Vars (optional until Saweria goes live):**
    - `apps/web`: `NEXT_PUBLIC_SAWERIA_URL` (link to creator's Saweria page)
    - `apps/realtime`: `SAWERIA_STREAM_KEY` (webhook HMAC secret), `SAWERIA_REDEEM_CODES` (comma-separated voucher codes; local dev fallback `ARENACAFE2026` / `SAWERIA-TEST` ONLY when `SAWERIA_STREAM_KEY` is unset).
  - **Feature Flag:** `BRAND.featureFlags.monetizationEnabled = false`, `BRAND.featureFlags.supporterSaweriaEnabled = true`.
- **Phase 2 Expansion Roadmap (Papikos-Style Empire):** Franchise Wars antar kota, Supply Chain & Central Kitchen antar cabang, Custom Floorplan Editor drag-and-drop, Festival Board Game Kota mingguan, dan Co-op Shift 2–4p bareng teman di 1 cabang!

