# Panduan Deploy Free-Tier ArenaVerse (\$0/bulan)

Arsitektur **ArenaVerse** dirancang khusus agar dapat diluncurkan **100% gratis (\$0/bulan)** untuk komunitas Indonesia / Asia Tenggara dengan latensi rendah (`<50 ms` ping).

---

## Ringkasan Komponen & Kuota Gratis

| Lapisan | Layanan (Free Tier) | Kuota Gratis Utama | Region Disarankan |
|---|---|---|---|
| **Frontend Web** | **Vercel Hobby** (atau Cloudflare Static Assets) | 100 GB bandwidth / bulan | Edge Global / SIN1 |
| **Realtime Edge** | **Cloudflare Workers + SQLite Durable Objects** | 100K req/hari, SQLite DO (`new_sqlite_classes`) + WebSocket Hibernation | `apac` (`locationHint: "apac"`) |
| **Database & Auth** | **Supabase Free Tier** | 500 MB Postgres, 50K MAU (Guest pakai HMAC JWT → **0 MAU terpakai!**) | `ap-southeast-1` (Singapore) |
| **Voice Chat** | **WebRTC Mesh + Cloudflare Free STUN** | Gratis (`stun.cloudflare.com:3478`), tanpa biaya media server | P2P langsung antar pemain |

---

## 1. Setup Supabase (`ap-southeast-1` Singapore)

1. Buat project baru di [supabase.com](https://supabase.com), pilih region **Southeast Asia (Singapore / `ap-southeast-1`)**.
2. Buka **SQL Editor** lalu jalankan seluruh isi file migrasi secara berurutan:
   - [`packages/db/supabase/migrations/0001_initial_schema.sql`](./packages/db/supabase/migrations/0001_initial_schema.sql)
   - [`packages/db/supabase/migrations/0002_security_and_invites.sql`](./packages/db/supabase/migrations/0002_security_and_invites.sql)
   - (Opsional) [`packages/db/supabase/seed.sql`](./packages/db/supabase/seed.sql) (item kosmetik non-aktif untuk kesiapan masa depan).
3. Verifikasi tabel aktif dengan **Row Level Security (RLS)** di tab *Table Editor*:
   - `profiles`, `game_ratings`, `matches`, `match_participants`, `friendships`, `room_invites`, `cosmetic_items`, `user_inventory`.
4. Di **Authentication → URL Configuration**:
   - **Site URL**: `https://<domain-web-kamu>.vercel.app`
   - **Redirect URLs**: tambahkan `https://<domain-web-kamu>.vercel.app/**` dan `http://localhost:3000/**`.
5. Di **Authentication → Providers**:
   - Aktifkan **Email** (Magic Link / OTP).
   - (Opsional) Aktifkan **Google OAuth** dengan Client ID/Secret dari Google Cloud Console.
6. Catat 4 nilai dari **Project Settings → API**:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_URL`
   - `anon public key` → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role secret key` → `SUPABASE_SERVICE_ROLE_KEY` (khusus Worker server!)
   - `JWT Secret` → `SUPABASE_JWT_SECRET` (khusus Worker server!)

> **Tips Keamanan:** Jangan pernah menaruh `SUPABASE_SERVICE_ROLE_KEY` atau `SUPABASE_JWT_SECRET` di `apps/web/.env.local` atau variabel `NEXT_PUBLIC_*`.

---

## 2. Deploy Realtime Edge (`apps/realtime` → Cloudflare Workers)

```bash
# Login Wrangler ke akun Cloudflare Free Tier
pnpm --filter @arenaverse/realtime exec wrangler login

# Simpan secret produksi (WAJIB untuk GUEST_JWT_SECRET)
pnpm --filter @arenaverse/realtime exec wrangler secret put GUEST_JWT_SECRET
# (Generate secret acak dengan: openssl rand -hex 32)

# Simpan secret Supabase (agar Ranked 100% Human-Only & Leaderboard Postgres aktif)
pnpm --filter @arenaverse/realtime exec wrangler secret put SUPABASE_URL
pnpm --filter @arenaverse/realtime exec wrangler secret put SUPABASE_JWT_SECRET
pnpm --filter @arenaverse/realtime exec wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

Sebelum deploy, update `ALLOWED_ORIGINS` di `apps/realtime/wrangler.toml`:

```toml
[vars]
ALLOWED_ORIGINS = "https://<domain-web-kamu>.vercel.app,http://localhost:3000"
REGION = "apac"
```

> Hapus baris `GUEST_JWT_SECRET = "dev-local-..."` dari `[vars]` produksi setelah menyimpannya via `wrangler secret put GUEST_JWT_SECRET`.

Deploy Worker + SQLite Durable Objects:

```bash
pnpm --filter @arenaverse/realtime deploy
```

Catat URL Worker yang dihasilkan (contoh: `https://arenaverse-realtime.<subdomain>.workers.dev`).

Verifikasi endpoint health:
```bash
curl https://arenaverse-realtime.<subdomain>.workers.dev/api/health
```

---

## 3. Deploy Frontend (`apps/web` → Vercel Hobby)

1. Push repositori ini ke GitHub.
2. Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repo `Arena`.
3. **PENTING (Monorepo Next.js):** Set **Root Directory** ke `apps/web` (Vercel otomatis mendeteksi `pnpm-workspace.yaml` di parent root dan menggunakan `apps/web/vercel.json`!).
4. Tambahkan Environment Variables di Vercel:
   - `NEXT_PUBLIC_REALTIME_URL=https://arenaverse-realtime.<subdomain>.workers.dev`
   - `NEXT_PUBLIC_APP_URL=https://<domain-web-kamu>.vercel.app`
   - `NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>`
5. Klik **Deploy**.

---

## 4. Pengembangan Lokal Tanpa Supabase

Platform tetap berjalan penuh di lokal meski variabel Supabase kosong:
- Guest JWT ditandatangani oleh Worker secara lokal (`0` dependensi Supabase).
- Semua 12 game dapat dimainkan **Solo vs Bot** (100% offline di browser / PWA) maupun **Private / Public Party Room**.
- Leaderboard otomatis memakai tabel SQLite `local_ratings` pada `LobbyRegistryDO` saat Supabase belum dihubungkan.

Untuk menguji Ranked JWT lokal:
```bash
# Terminal 1
pnpm --filter @arenaverse/realtime exec wrangler dev --port 8787 --local --var SUPABASE_JWT_SECRET:dev-local-supabase-jwt-secret

# Terminal 2
TEST_SUPABASE_JWT_SECRET=dev-local-supabase-jwt-secret node scripts/verify-realtime.mjs
```

---

## 5. Catatan Monetisasi (Non-Aktif)

Saat ini `BRAND.featureFlags.monetizationEnabled = false`. Tabel `cosmetic_items` & `user_inventory` sudah disiapkan dalam migrasi Postgres agar kelak jika ingin mengaktifkan toko kosmetik (*avatar skin, emote pack, board theme*), kamu cukup menambahkan payment gateway (Midtrans/Xendit/Stripe) & mengaktifkan item tanpa perlu merombak skema database.
