# ArenaVerse

> **One Web Arena for Parties, Bots, and Instant Play.**  
> Platform game web terpadu (*card, board, party, 3D*) bilingual (`id` / `en`) yang dapat dimainkan melawan **Hybrid Bot** (offline di browser / PWA) ataupun **multiplayer real-time** via kode room 6 karakter, Public Room Browser, dan **Ranked 100% Human-Only** — dirancang **\$0/bulan Free-Tier-First** dengan **Cloudflare Workers + SQLite Durable Objects**, **Next.js 15 App Router**, dan **Supabase Postgres (`ap-southeast-1`)**.

---

## 12 Game Playable (8 Mode Ranked)

| Game | Kategori | Mode Solo vs Bot | Multiplayer Party | Ranked (Human-Only) |
|---|---|:-:|:-:|:-:|
| **Reflex Blitz** (`warmup-blitz`) | Party | Ya (offline) | Ya (1–8p) | — |
| **Color Clash** (`color-clash`) | Card (UNO-like, hidden hand, stack +2/+4) | Ya (offline) | Ya (2–8p) | Ya |
| **Ludo Klasik** (`ludo-classic`) | Board (15×15 SVG, bintang aman, rotasi spectator) | Ya (offline) | Ya (2–4p) | Ya |
| **Tebak Gambar** (`draw-guess`) | Party (kanvas ID/EN, bot penggambar vektor) | Ya (offline) | Ya (2–8p) | — |
| **3D Mini Golf** (`mini-golf-3d`) | 3D (6 lintasan low-poly R3F + fallback 2D SVG) | Ya (offline) | Ya (1–8p) | Ya |
| **3D Knockout Arena** (`knockout-arena-3d`) | 3D (Hex Drop & Bumper Ring 20Hz + joystick HP) | Ya (offline) | Ya (2–12p) | Ya |
| **Undercover** (`undercover`) | Party (42 pasang kata ID/EN + opsi Mr. White 5–8p) | Ya (offline) | Ya (3–8p) | — |
| **Connect 4 & Gomoku** (`connect-four`) | Board (Connect 4 7×6 & Gomoku 15×15) | Ya (offline) | Ya (2p) | Ya |
| **Trivia Arena** (`trivia-arena`) | Party (100 soal ID/EN, 5 kategori, speed + streak) | Ya (offline) | Ya (1–8p) | — |
| **Capsa Banting** (`capsa-banting`) | Card (Big Two Indonesia: 3♦ mulai, 2♠ tertinggi, combo poker) | Ya (offline) | Ya (2–4p) | Ya |
| **Catur Klasik** (`chess-classic`) | Board (FIDE lengkap + jam Blitz 3+2 & Rapid 10+0) | Ya (offline) | Ya (2p) | Ya |
| **3D Air Hockey** (`air-hockey-3d`) | 3D (First-to-7 neon duel 20Hz + drag HP & fallback 2D SVG) | Ya (offline) | Ya (2p) | Ya |

---

## Fitur Platform Unggulan

- **Modern Vibrant Arcade UI** (Vanilla CSS, nol Tailwind, 100% responsif HP 390px & desktop 1440px) dengan 12 *bespoke 16:9 cover art*.
- **Panduan "Cara Main" (`HowToPlayModal`)** bilingual ID/EN di Lobby, Solo Arena, dan Party Room untuk seluruh 12 game.
- **Audio Arcade Opsional**: SFX Web Audio (menang, tangkap, masuk lubang, dash, benar/salah, tick) + **BGM synth chill-arcade** (default **OFF**, toggle di header).
- **PWA Offline-Ready**: `manifest.webmanifest` + Service Worker (`sw.js`) yang menyimpan aset statis & halaman `/solo/*` agar mode lawan bot tetap berjalan saat offline.
- **Profil Hybrid & Match History (`/profile`)**: statistik lokal (`localStorage`) + sinkronisasi otomatis ke Supabase (rating Ranked, riwayat pertandingan, avatar studio).
- **Party Experience**: Vote Next Game pasca-match, Rematch Ready otomatis, floating emote in-game, tombol Share / WhatsApp, lonceng undangan room real-time (`room_invites`), dan Voice Chat WebRTC Push-to-Talk (**tahan `V`** agar tidak bentrok dengan lompat `Space` di game 3D).
- **Keamanan & Ranked Integrity**: JWKS ES256/RS256 + HS256 JWT verification, RLS hardening (`0002_security_and_invites.sql`), anti-dodge lock pada Ranked (tanpa bot, tanpa stop/remove/switch sepihak), dan throttle SQLite DO `saveState()` 5 detik untuk hemat write quota Free Tier.

---

## Arsitektur Monorepo

```text
arenaverse/
├── apps/
│   ├── web/                 # Next.js 15 App Router shell, Lobby, Public Browser, /profile, Leaderboards, Friends, Party Room, Solo Arena
│   └── realtime/            # Cloudflare Worker + SQLite Durable Objects (LobbyRegistryDO & PartyRoomDO, Ranked auth & MMR)
├── packages/
│   ├── config/              # brand.ts (single-file rename), games-catalog, game-guides (12 game), i18n (ID/EN), profanity filter
│   ├── db/                  # Supabase SQL migrations (0001 + 0002) + RLS + seed, Elo MMR engine (@arenaverse/db), browser client
│   ├── game-sdk/            # Runtime-agnostic GameDefinition SDK, PRNG, 3D physics math, protocol, WebRTC voice
│   ├── ui/                  # Modern Vibrant Arcade Vanilla CSS design system, SVG Avatar, Web Audio SFX & BGM
│   └── games/               # 11 paket game modular (core pure TS untuk Worker + ./client lazy-loaded untuk Next.js)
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
├── scripts/
│   └── verify-realtime.mjs  # End-to-end integration test live Wrangler DO runtime (12 game + Vote/Rematch + Ranked Human-Only)
└── DEPLOY.md                # Panduan deploy Free-Tier ($0/bulan) — Vercel Root Directory: apps/web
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
pnpm test                         # Unit test Vitest di seluruh paket (config, db/mmr, realtime/auth, game-sdk & 11 paket game)
pnpm typecheck                    # TypeScript strict check di seluruh 17 workspace
pnpm build                        # Production build Next.js
node scripts/verify-realtime.mjs  # Uji integrasi live WS: 12 game, hidden-info isolation, vote/rematch, profanity, voice & Ranked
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

- **Frontend (`apps/web`):** Vercel Hobby (set **Root Directory = `apps/web`**; memakai `apps/web/vercel.json`).
- **Realtime Edge (`apps/realtime`):** Cloudflare Workers Free Tier (`new_sqlite_classes` + WebSocket Hibernation + `locationHint: "apac"`).
- **Database & Auth (`packages/db`):** Supabase Postgres (`ap-southeast-1` Singapore) — jalankan `0001_initial_schema.sql`, `0002_security_and_invites.sql`, dan `seed.sql` (monetisasi nonaktif by default: `monetizationEnabled: false`).

---

## Status Milestone & Wave

- [x] **M1 — Fondasi Platform & Realtime Shell** (Monorepo, UI shell *Modern Vibrant Arcade*, Cloudflare DO, Party Room, Chat/Emotes, WebRTC Voice Mesh, **Reflex Blitz**)
- [x] **M2 — Color Clash & Ludo Klasik**
- [x] **M3 — Tebak Gambar / Draw & Guess**
- [x] **M4 — 3D Mini Golf**
- [x] **M5 — 3D Knockout Arena**
- [x] **M6 — Supabase Auth/DB/RLS, Ranked MMR (100% Human-Only), Friends, Leaderboards & Deploy Guide**
- [x] **Wave 1 — Hardening Audit P0/P1** (JWKS RS256/ES256, RLS `friendships` + `room_invites`, DO 5s write throttle, Ranked anti-dodge locks, perbaikan gameplay 5 game & deployment `apps/web/vercel.json`)
- [x] **Wave 2 — Platform Upgrades** (HowToPlay 12 game, BGM opsional, PWA offline SW, `/profile` hybrid history, Vote Next Game, Rematch Ready, WhatsApp Share, `room_invites` bell, Voice PTT `KeyV`)
- [x] **Wave 3 — Undercover, Connect 4 / Gomoku, Trivia Arena & 6 Bespoke Cover Art**
- [x] **Wave 4 — Capsa Banting, Catur Klasik (FIDE pure TS), 3D Air Hockey & Verifikasi Penuh 12 Game**
