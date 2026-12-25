-- Dormant cosmetic items seeded for future optional monetization (is_active = false by default).
-- Monetization remains disabled in packages/config/src/brand.ts.

insert into public.cosmetic_items (id, category, title_id, title_en, rarity, price_idr, is_active, metadata)
values
  (
    'shell-solar-flare',
    'avatar_shell',
    'Kulit Solar Flare',
    'Solar Flare Shell',
    'rare',
    15000,
    false,
    '{"hex":"#FF6B00"}'::jsonb
  ),
  (
    'acc-arcade-crown',
    'avatar_accessory',
    'Mahkota Arcade Emas',
    'Golden Arcade Crown',
    'epic',
    29000,
    false,
    '{"accessory":"crown"}'::jsonb
  ),
  (
    'emote-nusantara-pack',
    'emote_pack',
    'Paket Emote Nusantara',
    'Nusantara Emote Pack',
    'common',
    10000,
    false,
    '{"emotes":["Gaskeun!","Santuy","Mantap Jiwa!","Auto GG"]}'::jsonb
  ),
  (
    'board-emerald-table',
    'board_theme',
    'Meja Zamrud Klasik',
    'Classic Emerald Table',
    'legendary',
    49000,
    false,
    '{"accent":"#10D9A0"}'::jsonb
  )
on conflict (id) do nothing;
