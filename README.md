# ArenaVerse

> **One Web Arena for Parties, Bots, and Instant Play.**  
> Platform game web terpadu (*card, board, party, 3D*) bilingual (`id` / `en`) dengan **18 game playable**, **11 mode Ranked 100% Human-Only**, dan **Mode Meja 3D Tabletop** (*toggle `3D Meja` / `2D Klasik`*) agar terasa seperti main bareng langsung di satu meja — dirancang **\$0/bulan Free-Tier-First** dengan **Cloudflare Workers + SQLite Durable Objects**, **Next.js 15 App Router**, dan **Supabase Postgres (`ap-southeast-1`)**.

---

## 18 Game Playable (11 Mode Ranked · 7 Meja 3D + 4 Native 3D)

| # | Game | Kategori | Mode 3D | Pemain | Ranked |
|---|---|---|:-:|:-:|:-:|
| 1 | **Reflex Blitz** (`warmup-blitz`) | Party | — | 1–8p | — |
| 2 | **Color Clash** (`color-clash`) | Card (UNO-like, stack `+2`/`+4`, CLASH!) | **3D Meja** | 2–8p | Ya |
| 3 | **Ludo Klasik** (`ludo-classic`) | Board (15×15, bintang aman, dadu 3D) | **3D Meja** | 2–4p | Ya |
| 4 | **Tebak Gambar** (`draw-guess`) | Party (kanvas ID/EN, bot penggambar vektor) | — | 2–8p | — |
| 5 | **3D Mini Golf** (`mini-golf-3d`) | 3D (6 lintasan low-poly R3F + 2D SVG) | **Native 3D** | 1–8p | Ya |
| 6 | **3D Knockout Arena** (`knockout-arena-3d`) | 3D (Hex Drop & Bumper Ring 20Hz + joystick HP) | **Native 3D** | 2–12p | Ya |
| 7 | **Undercover** (`undercover`) | Party (42 pasang kata ID/EN + Mr. White 5–8p) | — | 3–8p | — |
| 8 | **Connect 4 & Gomoku** (`connect-four`) | Board (7×6 rak vertikal & 15×15 Goban kayu) | **3D Meja** | 2p | Ya |
| 9 | **Trivia Arena** (`trivia-arena`) | Party (100 soal ID/EN, 5 kategori, speed+streak) | — | 1–8p | — |
| 10 | **Capsa Banting** (`capsa-banting`) | Card (Big Two Indonesia: `3♦` mulai, `2♠` tertinggi) | **3D Meja** | 2–4p | Ya |
| 11 | **Catur Klasik** (`chess-classic`) | Board (FIDE pure TS, Blitz `3+2` & Rapid `10+0`) | **3D Staunton** | 2p | Ya |
| 12 | **3D Air Hockey** (`air-hockey-3d`) | 3D (First-to-7 neon duel 20Hz + drag HP) | **Native 3D** | 2p | Ya |
| 13 | **Domino Gaple** (`domino-gaple`) | Card (28 batu, Habis Kartu/Palang, opsi **2v2**) | **3D Meja** | 2–4p | Ya |
| 14 | **Congklak** (`congklak`) | Board (Dakonan Nusantara: 98 biji, multi-lap & *nembak*) | **3D Kayu Jati** | 2p | Ya |
| 15 | **Karambol 3D** (`karambol-3d`) | 3D (Carrom 20Hz, Ratu Merah `+30`, drag sentil) | **Native 3D** | 2–4p | Ya |
| 16 | **Werewolf Mini** (`werewolf-mini`) | Party (Malam/Fajar/Diskusi Voice `V`/Voting) | — | 5–10p | — |
| 17 | **Sambung Kata Blitz** (`sambung-kata`) | Party (2.500+ kata ID/EN, bom mengecil, 1/2 huruf) | — | 2–8p | — |
| 18 | **Codenames Spygrid** (`codenames`) | Party (2 Tim Merah vs Biru 5×5 + Assassin) | — | 4–8p | — |

---

## Fitur Platform Unggulan (v3)

- **Shared 3D Tabletop Engine (`@arenaverse/tabletop-3d`)**: meja kayu/felt dengan avatar 3D teman duduk di sekeliling meja, pencahayaan arcade hangat, `OrbitControls`, `WebGLErrorBoundary3D`, dan tombol toggle **`3D Meja` / `2D Klasik`** di seluruh game board & kartu (7 game tabletop + 4 game native 3D!).
- **Mini Tournament Bracket (4–8p di 1 Room)**: bagan gugur otomatis untuk game 1v1 (`Connect 4`, `Catur`, `3D Air Hockey`, `Congklak`) lengkap dengan *bye*, rotasi penonton, dan penobatan juara.
- **Daily Challenges & Win Streak**: 3 tantangan harian deterministik + strip progres di Lobby & `/profile`.
- **16 Achievement Badges & Custom Titles**: unlock gelar unik (*Raja 2♠*, *Grandmaster Blitz*, *Raja Gaple*, *Pawang Congklak*, *Striker Karambol*, dll.) yang tampil di profil & roster room.
- **Share Kartu Hasil Match (PNG `1080×1080`)**: unduh atau bagikan kartu skor arcade ke WhatsApp / IG Story langsung dari Solo & Room podium.
- **Spectator Predict & Cheer**: penonton bisa menebak pemenang dan melempar burst cheering (🎉 🔥 👏 🤩) real-time saat match berjalan!
- **Mode Tim 2v2**: untuk `Color Clash`, `Capsa Banting`, `Trivia Arena`, `Domino Gaple`, dan `Codenames`.
- **Fitur Inti Sebelumnya**: 18 panduan **Cara Main** bilingual, **BGM synth** opsional (default OFF), **PWA offline-ready** (`/solo/*`), profil hybrid `/profile`, **Vote Next Game**, **Rematch Ready**, **WhatsApp Share**, lonceng undangan `room_invites`, dan **Voice PTT (`V`)**.
- **Monetisasi**: `monetizationEnabled: false` (Zero P2W); dukungan sukarela **Saweria Fair Supporter** (`supporterSaweriaEnabled: true`) khusus kosmetik hangat di **Juragan Meja** (`NEXT_PUBLIC_SAWERIA_URL`, `SAWERIA_STREAM_KEY`, `SAWERIA_REDEEM_CODES`).

---

## Game Flagship Utama: **Juragan Meja v2.0** (`/juragan-meja`)

Simulator **Board Game Café & Warkop Multi-Kota** ala *Papikos* yang terintegrasi langsung dengan 18 game ArenaVerse:
- **Peta Kota Isometrik 2.5D (`CityWorldMap25D`)**: tampilan utama interaktif lengkap dengan boulevard berliku, air mancur/Tugu Jogja/Candi Bentar Bali, lahan **`DIJUAL`**, gedung bertingkat + Lantai 2 menumpuk di atas kafe, Gudang Pusat, & skuter/mobil box kurir melintas otomatis!
- **3 Kota × 4 Distrik (12 Lokasi)**: *Kota Nusantara* (awal), *Kota Pelajar Jogja* (`+25%` sewa kos Lantai 2), & *Kota Dewata Bali* (`+35%` omzet & tip).
- **Lantai 2: Kos & Gaming Booth**: 4 slot kamar per cabang Tier ≥ 2 (*Kos Mahasiswa*, *Kos AC + WiFi*, *VIP Board Game Suite*, *Private Gaming Booth*) lengkap dengan penyewa, bar kondisi, perawatan, & sewa malam!
- **Central Kitchen, Bursa Bahan & Manajer Cabang (Fase 2A)**: gudang pusat Lv.1–3 dengan *auto-supply*, fluktuasi harga bahan harian (*Panen Kopi `-30%`*, *Festival Kota `+25%` omzet*), & Manajer Cabang (`×1.65` laba pasif).
- **10 Aset & Properti Kota**: *Motor Kurir*, *Genset Senyap*, *Mesin Roastery* (`-25%` restock), *Booth CFD*, *Mobil Box Logistik* (`-20%` pantry), *Ruko Gudang* (`-20%` rak game), *Kontrakan 3 Pintu*, *Saham Koperasi Kopi*, *Ruko Sewa*, & *Villa Board Game Retreat*.
- **Interior 2.5D/3D, 18 Game, Drama & Duel Live**: 18 koleksi rak, 8 menu, 3 karyawan, 18 drama lokal, & duel live langsung pakai engine ArenaVerse!
- **Sosial & Saweria Zero-P2W**: Kunjungi kafe teman via kode `JM-XXXXX` (*Tip* & *Review* 1×/hari), Leaderboard Top 30, *Wall of Fame*, Webhook Saweria HMAC-SHA256, & 4 kosmetik eksklusif (**Si Oyeng Kucing Oren**, **Mesin Espresso Emas**, **Gelar Juragan Supporter**, **Wall of Fame Kafe**).

---

## Pengujian & Verifikasi

```bash
pnpm install                      # Link seluruh 25 workspace
pnpm test                         # Vitest unit tests di seluruh paket (18 game + config + sdk + db + auth)
pnpm typecheck                    # TypeScript strict check di seluruh 24 paket bertipe
pnpm build                        # Production build Next.js 15.5.31
node scripts/verify-realtime.mjs  # Uji integrasi live WS Wrangler: 18 game, Turnamen, Cheer/Predict, Teams & Ranked
```

Untuk panduan deploy Free-Tier (**\$0/bulan**), lihat **[DEPLOY.md](./DEPLOY.md)**.  
Untuk konteks teknis lanjutan AI/developer, lihat **[SESSION_HANDOFF.md](./SESSION_HANDOFF.md)**.
