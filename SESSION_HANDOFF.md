# ArenaVerse — AI Session Handoff Guide

> **Purpose:** Complete engineering context for any AI assistant or developer resuming work on **ArenaVerse** (`https://github.com/masean24/Arena`). Read this first before modifying architecture, adding games, or deploying.

---

## 1. Project Snapshot

- **Name & Positioning:** **ArenaVerse** — bilingual (**Indonesian default `id`** + **English `en`**) unified web game platform (*card, board, party, 3D*) playable **Solo vs Bot (100% offline / PWA)** and **Multiplayer Real-Time** (6-char Private Party Room, Public Room Browser, Quick Match, and **Ranked 100% Human-Only MMR**).
- **Cost Target:** **Free-Tier-First (`\$0/month` launch)** optimized for Indonesia / Southeast Asia (`<50 ms` ping):
  - **Frontend (`apps/web`):** Vercel Hobby (`apps/web/vercel.json`, **Root Directory = `apps/web`**)
  - **Realtime Edge (`apps/realtime`):** Cloudflare Workers Free Tier + SQLite Durable Objects (`new_sqlite_classes`, WebSocket Hibernation, `locationHint: "apac"`)
  - **Database & Auth (`packages/db`):** Supabase Postgres (`ap-southeast-1` Singapore) + Row Level Security (RLS); casual Guests use Worker-signed HMAC JWTs (**0 Supabase MAU consumed**).
  - **Voice Chat:** WebRTC P2P Mesh + `stun.cloudflare.com:3478` (signaling relayed via `PartyRoomDO`).
- **Monetization Status:** Intentionally **disabled** (`BRAND.featureFlags.monetizationEnabled = false` in `packages/config/src/brand.ts`). Database tables (`cosmetic_items`, `user_inventory`) and inactive `packages/db/supabase/seed.sql` are pre-staged for future opt-in activation.
- **Current Build State (`main`):** All 6 original milestones (M1–M6) + Waves 1–4 complete and verified (**12 playable games**, **8 Ranked games**, **15/15 test suites / 84/84 tests**, clean Next.js `15.5.31` build, 0 TypeScript errors across all 17 typed workspaces, 100% passing live Wrangler E2E script, and Desktop `1440×900` + Mobile `390×844` browser QA).

---

## 2. Tech Stack & Monorepo Layout

- **Package Manager:** `pnpm` (`12.21.0`) monorepo (18 workspace packages; see `pnpm-workspace.yaml` with `allowBuilds` for `esbuild` & `workerd`).
- **Frontend (`apps/web`):** Next.js `15.5.31` App Router, React `19`, **strict Vanilla CSS** (*Modern Vibrant Arcade* design system in `packages/ui/src/styles/arcade.css` + `apps/web/src/app/globals.css`, **zero Tailwind**), `lucide-react`, `framer-motion`, Three.js `0.188.0`, `@react-three/fiber` `9.8.2`, `@react-three/drei` `10.7.9`.
- **Realtime (`apps/realtime`):** Cloudflare Workers + Wrangler `4.x`, `zod`, SQLite-backed `LobbyRegistryDO` & `PartyRoomDO`.
- **Testing:** Vitest `3.2.7` (unit tests across packages) + `scripts/verify-realtime.mjs` (live Wrangler DO integration test).

```text
arenaverse/
├── apps/
│   ├── web/                          # Next.js 15 App Router shell, Lobby, /profile, /solo/[gameId], /room/[code], /join/[code]
│   │   ├── public/art/               # 12 bespoke 16:9 PNG cover arts (one per gameId)
│   │   ├── public/sw.js              # Offline PWA Service Worker (static + /solo/*)
│   │   ├── src/app/manifest.ts       # Web App Manifest
│   │   ├── src/components/           # TopNav, GameStageRenderer, HowToPlayModal, InviteBell, FriendsPanel, LeaderboardPanel, etc.
│   │   ├── src/lib/                  # session.tsx, client-game-registry.ts, history-store.ts, realtime-api.ts
│   │   ├── next.config.ts            # transpilePackages for all workspace packages
│   │   └── vercel.json               # Vercel Hobby monorepo config (Root Directory = apps/web)
│   └── realtime/                     # Cloudflare Worker + SQLite Durable Objects
│       ├── src/index.ts              # HTTP router, CORS (Vary: Origin), Guest JWT mint, Matchmaking, Leaderboard
│       ├── src/auth.ts               # Dual JWT verification: Guest HMAC + Supabase JWKS (ES256/RS256, 10m cache) & HS256
│       ├── src/party-room-do.ts      # Authoritative game loop, Stand-in Bots, Ranked locks, Vote/Rematch, Voice relay
│       ├── src/lobby-registry-do.ts  # Public room index, Ranked queue matcher, SQLite fallback local_ratings
│       ├── src/game-registry.ts      # Server-side pure-TS GameDefinition registry (all 12 games)
│       └── wrangler.toml             # new_sqlite_classes, ALLOWED_ORIGINS, REGION = "apac"
├── packages/
│   ├── config/                       # brand.ts, games-catalog.ts, game-guides.ts (12 ID/EN guides), i18n/, profanity.ts
│   ├── db/                           # Elo MMR (@arenaverse/db), browser client (@arenaverse/db/client), SQL migrations 0001 & 0002
│   ├── game-sdk/                     # GameDefinition<S,V,A>, Mulberry32 PRNG, protocol schemas, 3D helpers, Reflex Blitz, ./voice
│   ├── ui/                           # Vanilla CSS design system, ArcadeButton, GameCard, Avatar, Web Audio sfx.ts & bgm.ts
│   └── games/                        # 11 standalone game packages (Reflex Blitz lives in @arenaverse/game-sdk)
│       ├── color-clash/
│       ├── ludo-classic/
│       ├── draw-guess/
│       ├── mini-golf-3d/
│       ├── knockout-arena-3d/
│       ├── undercover/
│       ├── connect-four/
│       ├── trivia-arena/
│       ├── capsa-banting/
│       ├── chess-classic/
│       └── air-hockey-3d/
├── scripts/verify-realtime.mjs       # Live E2E test against Wrangler (all 12 games + isolation + Vote/Rematch + Ranked)
├── DEPLOY.md                         # Free-tier deployment guide (Supabase + Cloudflare + Vercel)
├── README.md                         # User-facing documentation
└── SESSION_HANDOFF.md                # This file
```

---

## 3. Critical Architecture Invariants (DO NOT BREAK)

1. **Strict Worker Pure-TS Boundary:**
   - Every `packages/games/*/src/index.ts` MUST export **only** pure server-safe TypeScript (`core`, `bot`, types, game instance) and **NEVER** re-export `./client`.
   - Browser React / Three.js stages live exclusively in `packages/games/*/src/client.tsx` (exported via `"./client"` in `package.json`) and are dynamically imported with `next/dynamic(..., { ssr: false })` inside `apps/web/src/components/GameStageRenderer.tsx`.
   - `@arenaverse/game-sdk` root barrel MUST NOT export `./voice` (browser WebRTC APIs).
   - `@arenaverse/db` root barrel MUST NOT export `./client` (`@supabase/supabase-js`).
2. **Cloudflare Free-Tier SQLite DO Budget:**
   - `apps/realtime/wrangler.toml` uses `new_sqlite_classes = ["LobbyRegistryDO", "PartyRoomDO"]` (free-tier compatible; do NOT switch to paid KV-backed classes).
   - `PartyRoomDO` throttles `saveState()` to **5 seconds** during hot-path ticks/actions to avoid burning daily SQLite write quotas, while flushing immediately on critical lifecycle transitions (join/leave/start/end/switch).
3. **Authoritative Server & Hidden-Info Isolation:**
   - All game rules run identically via `GameDefinition.projectStateForPlayer(state, playerId)` both in Cloudflare DO (multiplayer) and in browser `Solo` mode (`apps/web/src/app/solo/[gameId]/page.tsx`).
   - Hidden state MUST NEVER leak to non-owners or spectators:
     - `warmup-blitz`: `mySecretBonusColor` per player (`null` for spectators).
     - `color-clash` & `capsa-banting`: `myHand` only for seat owner; peers see only `handCount`.
     - `draw-guess`: `wordChoices` / `secretWord` only for active drawer.
     - `undercover`: never expose `wordPairId`, `myRole`, or alive players' `revealedRole`; civilian/undercover words revealed only at `'finished'`.
     - `trivia-arena`: `correctIndex` is `null` during `'question'`; `botHintCorrectIndex` is strictly omitted for humans/spectators and attached only when `owner.isBot === true`.
     - `chess-classic`: `legalMoves` populated only for the active player on their turn (`[]` for opponent/spectators).
4. **Ranked 100% Human-Only Integrity:**
   - Only verified Supabase JWT users (verified via JWKS `ES256`/`RS256` or `HS256`) may create/join Ranked queues/rooms; Guests receive `403 ACCOUNT_REQUIRED` on REST and are rejected on WS upgrade.
   - `ADD_BOT`, `SWITCH_GAME`, `STOP_MATCH`, `REMOVE_MEMBER`, `SET_HOUSE_RULES`, `SET_VISIBILITY`, `VOTE_NEXT_GAME`, and `REMATCH_READY` are locked in `mode === 'ranked'`.
   - Mid-match abandoners are tracked in `abandonedRankedIds` and auto-forfeited/ordered last on match completion.
5. **3D R3F & Input Pitfalls Already Solved:**
   - Never bind a JSX `position={...}` prop on Three.js `<group>`/`<mesh>` refs animated via `useFrame` lerp (`knockout-arena-3d`, `air-hockey-3d`); otherwise React re-renders snap objects back to stale snapshots.
   - Every 3D game (`mini-golf-3d`, `knockout-arena-3d`, `air-hockey-3d`) wraps `<Canvas>` in a `WebGLErrorBoundary` with a playable 2D SVG/Canvas fallback for headless or low-GPU devices.
   - Voice Push-to-Talk uses **`KeyV`** (not `Space`, which triggers Jump in 3D Knockout Arena).
6. **UI / Design System Rules:**
   - Maintain **Vanilla CSS** (no Tailwind, no purple-on-dark AI clichés, no background grid patterns).
   - Keep **0px horizontal overflow** at `390×844` mobile viewport (`scrollWidth <= clientWidth`).
   - Keep **100% i18n key parity** between `packages/config/src/i18n/id.ts` and `en.ts` (enforced by `packages/config/src/config.test.ts`).
   - Keep `BRAND.featureFlags.monetizationEnabled = false` unless the user explicitly asks to enable payments/shop.

---

## 4. All 12 Playable Games & House Rules Matrix

| Game ID | Title (ID / EN) | Category | Profile / Tick | Players (Priv / Pub) | Ranked | House Rules (`houseRules` keys) |
|---|---|---|---|:-:|:-:|---|
| `warmup-blitz` | Reflex Blitz | `party` | `realtime-tick` / 10Hz | 1–8 / 1–8 | No | — |
| `color-clash` | Color Clash | `card` | `turn-based` / 2Hz | 2–8 / 2–8 | **Yes** | `stackDrawCards: boolean` (default `true`) |
| `ludo-classic` | Ludo Klasik / Ludo Classic | `board` | `turn-based` / 2Hz | 2–4 / 2–4 | **Yes** | — |
| `draw-guess` | Tebak Gambar / Draw & Guess | `party` | `realtime-tick` / 4Hz | 2–8 / 2–8 | No | — |
| `mini-golf-3d` | 3D Mini Golf | `3d` | `realtime-tick` / 20Hz | 1–8 / 1–8 | **Yes** | — |
| `knockout-arena-3d` | 3D Knockout Arena | `3d` | `realtime-tick` / 20Hz | 2–8 / 2–12 | **Yes** | — |
| `undercover` | Undercover | `party` | `turn-based` / 2Hz | 3–8 / 3–8 | No | `enableMrWhite: boolean` (default `true`, active at 5–8p) |
| `connect-four` | Connect 4 & Gomoku | `board` | `turn-based` / 2Hz | 2 / 2 | **Yes** | `variant: 'connect4' \| 'gomoku'` (7×6 vs 15×15) |
| `trivia-arena` | Trivia Arena | `party` | `realtime-tick` / 4Hz | 1–8 / 1–8 | No | `category: 'all' \| 'indonesia' \| 'science' \| 'pop' \| 'sports' \| 'tech'` |
| `capsa-banting` | Capsa Banting | `card` | `turn-based` / 2Hz | 2–4 / 2–4 | **Yes** | Indonesian Big Two (`3♦` lead, `♦<♣<♥<♠`, `2♠` high) |
| `chess-classic` | Catur Klasik / Chess Classic | `board` | `turn-based` / 2Hz | 2 / 2 | **Yes** | `timeControl: 'blitz' \| 'rapid'` (3+2 vs 10+0) |
| `air-hockey-3d` | 3D Air Hockey | `3d` | `realtime-tick` / 20Hz | 2 / 2 | **Yes** | First to 7 goals (3-min clock + Golden Goal tiebreak) |

---

## 5. Key Platform Features Implemented

- **Auth & Profiles:** `apps/web/src/lib/session.tsx` checks cloud `profiles` via `SELECT` before `INSERT` (prevents overwriting existing cloud profiles), syncs `auth.updateUser`, checks Guest JWT `exp`, and exposes `@username`.
- **Hybrid Profile & Match History (`/profile`):** Combines offline `localStorage` match history (`apps/web/src/lib/history-store.ts`) with Supabase `game_ratings` & `match_participants` when signed in.
- **How To Play (`HowToPlayModal.tsx`):** Pulls bilingual ID/EN objectives, desktop/mobile controls, rules, and tips for all 12 games from `packages/config/src/game-guides.ts` (accessible from Lobby cards, `/solo/[gameId]`, and `/room/[code]`).
- **Audio:** `sfx` (`packages/ui/src/sound/sfx.ts`) + optional chill-arcade synth `bgm` (`packages/ui/src/sound/bgm.ts`, default **OFF**, toggled in `TopNav.tsx`).
- **PWA Offline Support:** `apps/web/src/app/manifest.ts`, `apps/web/public/sw.js` (network-first cache for static assets & `/solo/*`, skips `/api/`, WebSockets, and cross-origin requests), and `PwaRegistrar.tsx`.
- **Party QoL:** Post-match `VOTE_NEXT_GAME` (majority auto-switches game without changing room code) & `REMATCH_READY` (auto-starts once all online humans ready), in-game floating emote overlay (2.8s), Web Share / WhatsApp share button, and real-time `room_invites` bell (`InviteBell.tsx` + `FriendsPanel.tsx`).
- **Database Migrations:**
  - `packages/db/supabase/migrations/0001_initial_schema.sql` — core tables (`profiles`, `game_ratings`, `matches`, `match_participants`, `friendships`, `cosmetic_items`, `user_inventory`) + RLS.
  - `packages/db/supabase/migrations/0002_security_and_invites.sql` — fixes `friendships` self-accept RLS loophole (`friendships_addressee_respond`, `friendships_participant_block`) and adds `public.room_invites` + FK indexes + RLS.

---

## 6. Verified Commands & Tooling Notes

Run from repository root (`/home/antigravity/arenaverse` or cloned folder):

```bash
# Install / link workspace dependencies (pnpm v12+)
pnpm install

# Run all Vitest unit tests (15 files, 84 tests)
pnpm test

# Production Next.js build
pnpm build

# TypeScript strict check across all 17 typed packages
pnpm typecheck   # runs `pnpm -r typecheck`

# Local development (two terminals)
pnpm dev:realtime   # Cloudflare Worker + SQLite DO on :8787
pnpm dev:web        # Next.js App Router on :3000

# Full Live E2E test against local Wrangler (all 12 games + Ranked HS256 JWT)
# Terminal 1:
pnpm --filter @arenaverse/realtime exec wrangler dev --port 8787 --local --var SUPABASE_JWT_SECRET:dev-local-supabase-jwt-secret
# Terminal 2:
TEST_SUPABASE_JWT_SECRET=dev-local-supabase-jwt-secret node scripts/verify-realtime.mjs
```

### Tooling Gotchas
- **Do NOT use `turbo run typecheck` in Linux dev containers** if `turbo` fails with `Exec format error`; root `package.json` uses `pnpm -r typecheck` (`pnpm typecheck`) directly.
- **`next/font/google` is intentionally NOT used** (replaced by Google Fonts `<link>` in `apps/web/src/app/layout.tsx`) so offline/sandboxed CI builds succeed reliably.
- **Dynamic route directories:** When editing files under `apps/web/src/app/room/[code]/` or `solo/[gameId]/`, ensure no duplicate URL-encoded `%5Bcode%5D` folders are created. Check with `find apps/web/src/app -maxdepth 4 -type d`.
- **Clean `.next/types` before typecheck** if routes or dynamic imports change (`rm -rf apps/web/.next/types && pnpm build && pnpm typecheck`).

---

## 7. Deployment Checklist Summary (See `DEPLOY.md`)

1. **Supabase (`ap-southeast-1`):** Run `0001_initial_schema.sql`, then `0002_security_and_invites.sql` (and optionally `seed.sql`). Configure Auth Site URL & Redirect URLs (`https://<vercel-domain>/**`).
2. **Cloudflare Workers (`apps/realtime`):**
   - Run `wrangler secret put` for `GUEST_JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_JWT_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`.
   - Remove the dev `GUEST_JWT_SECRET` line from `apps/realtime/wrangler.toml` and update `ALLOWED_ORIGINS` with the production Vercel domain.
   - Run `pnpm --filter @arenaverse/realtime deploy`.
3. **Vercel Hobby (`apps/web`):**
   - Import GitHub repo `masean24/Arena`.
   - **CRITICAL:** Set **Root Directory = `apps/web`** (uses `apps/web/vercel.json`; there is intentionally NO root `vercel.json`).
   - Add env vars: `NEXT_PUBLIC_REALTIME_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

---

## 8. Playbook for Future AI Sessions

### Adding a New Game (13th+ Game) — 7-Point Checklist
1. Create `packages/games/<slug>/` with `package.json` (`"."` → `./src/index.ts`, `"./client"` → `./src/client.tsx`), pure-TS `src/core.ts` + `src/bot.ts` + `src/index.ts` (NO client export!), `'use client'` `src/client.tsx`, and Vitest `src/<slug>.test.ts`.
2. Add a 16:9 cover art image at `apps/web/public/art/<slug>.png`.
3. Add catalog metadata in `packages/config/src/games-catalog.ts`, bilingual guide in `packages/config/src/game-guides.ts`, and update counts in `packages/config/src/config.test.ts`.
4. Add workspace dep & register in `apps/realtime/package.json` + `apps/realtime/src/game-registry.ts`.
5. Add workspace dep, `transpilePackages`, registry, and lazy `next/dynamic` render branch in `apps/web/package.json`, `apps/web/next.config.ts`, `apps/web/src/lib/client-game-registry.ts`, and `apps/web/src/components/GameStageRenderer.tsx`.
6. If the game has configurable `houseRules`, add toggle chips to both `apps/web/src/app/solo/[gameId]/page.tsx` and `apps/web/src/app/room/[code]/page.tsx`.
7. Add live isolation/state assertion to `scripts/verify-realtime.mjs` and run `pnpm install && pnpm test && pnpm build && pnpm typecheck`.

### Future Ideas (Not Built Yet — By Design)
- **Cosmetic Shop / Payments:** Flip `BRAND.featureFlags.monetizationEnabled = true`, activate items in `cosmetic_items`, wire Midtrans/Xendit/Stripe webhook into a Worker route to grant `user_inventory` rows.
- **Custom Rebrand:** Edit `packages/config/src/brand.ts` (single-file brand config).
- **Turn-based Replays / Spectator Chat Channels / Tournaments:** Can build cleanly on top of `matches.summary` JSONB and `LobbyRegistryDO`.
