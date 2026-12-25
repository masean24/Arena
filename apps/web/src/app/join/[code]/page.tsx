import type { Metadata } from 'next';
import { BRAND, getGameById } from '@arenaverse/config';
import type { PublicRoomSummary } from '@arenaverse/game-sdk';
import { JoinRoomClient } from './JoinRoomClient';

const REALTIME_URL = (process.env.NEXT_PUBLIC_REALTIME_URL || 'http://localhost:8787').replace(/\/$/, '');

async function fetchRoomSummary(code: string): Promise<PublicRoomSummary | null> {
  try {
    const res = await fetch(`${REALTIME_URL}/api/rooms/${code.toUpperCase()}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as { room?: PublicRoomSummary };
    return data.room ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const upper = code.toUpperCase();
  const room = await fetchRoomSummary(upper);
  const game = room ? getGameById(room.gameId) : undefined;
  const title = room
    ? `Join ${room.hostNickname}'s ${game?.title.id ?? 'Party'} Room (${upper}) — ${BRAND.name}`
    : `Join Room ${upper} — ${BRAND.name}`;
  const description = room
    ? `${room.playerCount}/${room.maxPlayers} pemain siap mabar di ${game?.title.id ?? BRAND.name}. Klik untuk langsung bergabung!`
    : `Masuk ke Party Room ${upper} di ${BRAND.name} tanpa login ribet.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [`/api/og/room/${upper}`],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [`/api/og/room/${upper}`],
    },
  };
}

export default async function JoinRoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const upper = code.toUpperCase();
  const room = await fetchRoomSummary(upper);
  return <JoinRoomClient code={upper} initialRoom={room} />;
}
