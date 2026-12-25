# ArenaVerse

> **One Web Arena for Parties, Bots, and Instant Play.**  
> Platform game web terpadu (*card, board, party, 3D*) yang dapat dimainkan melawan **Hybrid Bot** (offline di browser) ataupun **multiplayer real-time** via kode room 6 karakter, Public Room Browser, dan **Ranked 100% Human-Only** — dirancang **\$0/bulan Free-Tier-First** dengan **Cloudflare Workers + SQLite Durable Objects**, **Next.js 15 App Router**, dan **Supabase Postgres (`ap-southeast-1`)**.

---

## 6 Game Playable

| Game | Kategori | Mode Solo vs Bot | Multiplayer Party | Ranked (Human-Only) |
|---|---|:-:|:-:|:-:|
| **Reflex Blitz** (`warmup-blitz`) | Party | Ya (offline) | Ya (1–8p) | — |
| **Color Clash** (`color-clash`) | Card (UNO-like, hidden hand, stack +2/+4) | Ya (offline) | Ya (2–8p) | Ya |
| **Ludo Klasik** (`ludo-classic`) | Board (15×15 SVG, bintang aman, rotasi spectator) | Ya (offline) | Ya (2–4p) | Ya |
| **Tebak Gambar** (`draw-guess`) | Party (kanvas ID/EN, bot penggambar vektor) | Ya (offline) | Ya (2–8p) | — |
| **3D Mini Golf** (`mini-golf-3d`) | 3D (6 lintasan low-poly R3F + fallback 2D SVG) | Ya (offline) | Ya (1–8p) | Ya |
| **3D Knockout Arena** (`knockout-arena-3d`) | 3D (Hex Drop & Bumper Ring 20Hz + joystick HP) | Ya (offline) | Ya (2–12p) | Ya |

---

## Arsitektur Monorepo

```text
arenaverse/
├── apps/
│   ├── web/                 # Next.js 15 App Router shell, Lobby, Public Browser, Leaderboard, Friends, Party Room, Solo Arena
│   └── realtime/            # Cloudflare Worker + SQLite Durable Objects (LobbyRegistryDO & PartyRoomDO, Ranked auth & MMR)
├── packages/
│   ├── config/              # brand.ts (single-file rename), games-catalog, i18n (ID/EN), profanity filter
│   ├── db/                  # Supabase SQL migration + RLS + seed, Elo MMR engine (@arenaverse/db), browser client (@arenaverse/db/client)
│   ├── game-sdk/            # Runtime-agnostic GameDefinition SDK, PRNG, 3D physics math, protocol, WebRTC voice
│   ├── ui/                  # Modern Vibrant Arcade Vanilla CSS design system, SVG Avatar, Web Audio SFX
│   └── games/               # 5 paket game modular (core pure TS untuk Worker + ./client lazy-loaded untuk Next.js)
│       ├── color-clash/
│       ├── ludo-classic/
│       ├── draw-guess/
│       ├── mini-golf-3d/
│       └── knockout-arena-3d/
├── scripts/
│   └── verify-realtime.mjs  # End-to-end integration test live Wrangler DO runtime (semua game + Ranked Human-Only)
├── DEPLOY.md                # Panduan deploy Free-Tier ($0/bulan) untuk Indonesia / SEA
└── vercel.json              # Konfigurasi build monorepo untuk Vercel Hobby
```

---

## Menjalankan secara Lokal

```bash
# 1. Install dependencies (pnpm v12+)
pnpm install

# 2. Jalankan Cloudflare Worker + SQLite Durable Objects lokal (port 8787)
pnpm dev:realtime

# 3. Di terminal terpisah, jalankan Next.js web shell (port 3000)
pnpm dev:web
```

Salin template environment bila ingin menguji Supabase secara lokal:
- `apps/web/.env.example` → `apps/web/.env.local`
- `apps/realtime/.dev.vars.example` → `apps/realtime/.dev.vars`

---

## Pengujian & Verifikasi

```bash
pnpm test                         # Unit test Vitest di seluruh paket (config, db/mmr, realtime/auth, game-sdk & 5 games)
pnpm typecheck                    # TypeScript strict check di seluruh 11 paket workspace
pnpm build                        # Production build Next.js
node scripts/verify-realtime.mjs  # Uji integrasi live WS: 6 game, hidden-info isolation, profanity, voice, reconnect & Ranked
```

Untuk verifikasi penuh termasuk simulasi token Supabase HS256 Ranked:
```bash
# Jalankan Worker lokal dengan secret uji:
pnpm --filter @arenaverse/realtime exec wrangler dev --port 8787 --local --var SUPABASE_JWT_SECRET:dev-local-supabase-jwt-secret

# Jalankan script E2E:
TEST_SUPABASE_JWT_SECRET=dev-local-supabase-jwt-secret node scripts/verify-realtime.mjs
```

---

## Deploy Free Tier

Lihat panduan lengkap langkah demi langkah di **[DEPLOY.md](./DEPLOY.md)**.

- **Frontend (`apps/web`):** Vercel Hobby (`vercel.json` siap pakai) atau Cloudflare Workers Static Assets.
- **Realtime Edge (`apps/realtime`):** Cloudflare Workers Free Tier (`new_sqlite_classes` + WebSocket Hibernation + `locationHint: "apac"`).
- **Database & Auth (`packages/db`):** Supabase Postgres (`ap-southeast-1` Singapore) dengan RLS penuh & Hybrid Guest JWT (**0 MAU** untuk guest kasual).

---

## Status Milestone

- [x] **M1 — Fondasi Platform & Realtime Shell** (Monorepo, UI shell *Modern Vibrant Arcade*, Cloudflare DO, Party Room, Chat/Emotes, WebRTC Voice Mesh, **Reflex Blitz**)
- [x] **M2 — Color Clash (UNO-like) & Ludo Klasik**
- [x] **M3 — Tebak Gambar / Draw & Guess**
- [x] **M4 — 3D Mini Golf**
- [x] **M5 — 3D Knockout Arena**
- [x] **M6 — Supabase Auth/DB/RLS, Ranked MMR (100% Human-Only), Friends, Leaderboards & Deploy Guide**
