import { ImageResponse } from 'next/og';
import { BRAND, getGameById } from '@arenaverse/config';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';

export const runtime = 'edge';

const REALTIME_URL = (process.env.NEXT_PUBLIC_REALTIME_URL || 'http://localhost:8787').replace(/\/$/, '');

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const upper = code.toUpperCase().slice(0, 6);

  let room: PublicRoomSummary | null = null;
  try {
    const res = await fetch(`${REALTIME_URL}/api/rooms/${upper}`, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { room?: PublicRoomSummary };
      room = data.room ?? null;
    }
  } catch {
    room = null;
  }

  const game = room ? getGameById(room.gameId) : undefined;
  const gameTitle = game?.title.id ?? 'Party Room';
  const subtitle = room
    ? `Host: ${room.hostNickname} • ${room.playerCount}/${room.maxPlayers} Pemain`
    : 'Gabung langsung via kode tanpa login ribet';

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px',
          background: 'linear-gradient(135deg, #0b101b 0%, #15213a 100%)',
          color: '#f3f6fc',
          fontFamily: 'sans-serif',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div
              style={{
                width: 56,
                height: 56,
                borderRadius: 16,
                background: '#ff9f1c',
                color: '#141008',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: 28,
              }}
            >
              AV
            </div>
            <span style={{ fontSize: 36, fontWeight: 800 }}>{BRAND.name}</span>
          </div>
          <div
            style={{
              padding: '12px 24px',
              borderRadius: 16,
              background: '#0c1220',
              border: '2px solid #ff9f1c',
              color: '#ff9f1c',
              fontSize: 32,
              fontWeight: 800,
              letterSpacing: '6px',
            }}
          >
            {upper}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ fontSize: 66, fontWeight: 800, lineHeight: 1.05 }}>{gameTitle}</div>
          <div style={{ fontSize: 30, color: '#98a6c0' }}>{subtitle}</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 24, color: '#10d9a0', fontWeight: 700 }}>
            Klik link untuk langsung masuk mabar
          </div>
          <div style={{ fontSize: 22, color: '#667594' }}>APAC Edge • Free Party Room</div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
