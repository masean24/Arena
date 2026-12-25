# ArenaVerse

> **One Web Arena for Parties, Bots, and Instant Play.**  
> Platform game web terpadu (*card, board, party, 3D*) yang dapat dimainkan melawan **Hybrid Bot** (bahkan offline di browser) ataupun **multiplayer real-time** via kode room 6 karakter & Public Room Browser — dirancang **\$0/bulan Free-Tier-First** dengan **Cloudflare Workers + SQLite Durable Objects**, **Next.js App Router**, dan **Supabase** (siap di Milestone 6).

---

## Arsitektur Monorepo

```text
arenaverse/
├── apps/
│   ├── web/            # Next.js 15 App Router shell, Lobby Hub, Party Room, OG Cards, Solo Arena
│   └── realtime/       # Cloudflare Worker + SQLite Durable Objects (LobbyRegistryDO & PartyRoomDO)
├── packages/
│   ├── config/         # brand.ts (single-file rename), games-catalog, i18n (ID/EN), profanity filter
│   ├── game-sdk/       # Runtime-agnostic GameDefinition SDK, PRNG, 3D physics math, protocol, WebRTC voice
│   └── ui/             # Modern Vibrant Arcade Vanilla CSS design system, SVG Avatar, Web Audio SFX
└── scripts/
    └── verify-realtime.mjs  # End-to-end integration test against local Wrangler DO runtime
```

## Menjalankan secara Lokal

```bash
# 1. Install dependencies (pnpm v12+)
pnpm install

# 2. Jalankan Cloudflare Worker + SQLite Durable Objects lokal (port 8787)
pnpm dev:realtime

# 3. Di terminal terpisah, jalankan Next.js web shell (port 3000)
pnpm dev:web
```

Buka `http://localhost:3000` di browser.

- **Lobby Hub & Public Room Browser:** `http://localhost:3000`
- **Solo Offline Arena (tanpa server):** `http://localhost:3000/solo/warmup-blitz`
- **Live Party Room:** `http://localhost:3000/room/<KODE>`
- **Shareable Invite Card (OG):** `http://localhost:3000/join/<KODE>`

## Pengujian & Verifikasi

```bash
pnpm typecheck                  # TypeScript strict check di seluruh 5 paket
pnpm test                       # Unit test Vitest (config + game-sdk)
pnpm build                      # Production build Next.js
node scripts/verify-realtime.mjs # Uji integrasi live WS, profanity, voice relay, hidden-info & reconnect
```

## Catatan Deploy Free Tier

- **Frontend (`apps/web`):** Deploy ke **Vercel Hobby** atau **Cloudflare Workers Static Assets** dengan env `NEXT_PUBLIC_REALTIME_URL=https://<worker-url>`.
- **Realtime Edge (`apps/realtime`):** Deploy via `wrangler deploy` di akun Cloudflare Free Tier (menggunakan `new_sqlite_classes` + WebSocket Hibernation API + `locationHint: "apac"`). Set `GUEST_JWT_SECRET` lewat `wrangler secret put GUEST_JWT_SECRET` sebelum produksi.
- **Database & Auth (Milestone 6):** Supabase Postgres (`ap-southeast-1` Singapore) dengan RLS & Hybrid Guest Auth (0 Supabase Auth MAU untuk guest kasual).

## Roadmap Milestone

- [x] **M1 — Fondasi Platform & Realtime Shell** (Monorepo, UI shell *Modern Vibrant Arcade*, Cloudflare DO, Party Room, Chat/Emotes, WebRTC Voice Mesh, **Reflex Blitz** playable)
- [ ] **M2 — Color Clash (UNO-like) & Ludo Klasik**
- [ ] **M3 — Tebak Gambar / Draw & Guess**
- [ ] **M4 — 3D Mini Golf**
- [ ] **M5 — 3D Knockout Arena**
- [ ] **M6 — Supabase Auth/DB/RLS, Ranked MMR (Human-Only), Friends & Production Deploy**
