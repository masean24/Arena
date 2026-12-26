import { z } from 'zod';
import type { BotDifficulty, GameOutcome } from './definition';

export const AvatarConfigSchema = z.object({
  shellColor: z.string().min(4).max(16),
  visorStyle: z.enum(['dots', 'happy', 'shades', 'cyclops']),
  accessory: z.enum(['none', 'crown', 'headphones', 'cap', 'antenna']),
  backdrop: z.string().min(4).max(16),
});

export type AvatarConfig = z.infer<typeof AvatarConfigSchema>;

export interface GuestAuthResponse {
  token: string;
  playerId: string;
  nickname: string;
  avatarConfig: string;
  locale: 'id' | 'en';
  tier: 'guest';
}

export interface PublicRoomSummary {
  code: string;
  roomId: string;
  gameId: string;
  visibility: 'private' | 'public';
  mode?: 'party' | 'public' | 'ranked';
  locale: 'id' | 'en';
  region: string;
  hostNickname: string;
  playerCount: number;
  spectatorCount: number;
  maxPlayers: number;
  status: 'waiting' | 'playing';
  updatedAt: number;
}

export interface RoomPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  seatIndex: number;
  isHost: boolean;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  ready: boolean;
  connectionStatus: 'online' | 'reconnecting';
  standInActive: boolean;
  inVoice: boolean;
  voiceMuted: boolean;
  lastEmote?: { text: string; at: number };
  team?: 'A' | 'B' | null;
  title?: string;
}

export interface TournamentMatchSlot {
  id: string;
  playerAId: string | null;
  playerANickname: string | null;
  playerBId: string | null;
  playerBNickname: string | null;
  winnerId: string | null;
  winnerNickname: string | null;
  isBye?: boolean;
  completed: boolean;
}

export interface TournamentState {
  id: string;
  gameId: string;
  status: 'active' | 'finished';
  rounds: TournamentMatchSlot[][];
  currentRoundIndex: number;
  currentMatchIndex: number;
  championId: string | null;
  championNickname: string | null;
  participantIds: string[];
}

export interface RoomSpectator {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  connectionStatus: 'online' | 'reconnecting';
  joinedAt: number;
  inVoice: boolean;
  voiceMuted: boolean;
}

export interface RoomChatMessage {
  id: string;
  playerId: string;
  nickname: string;
  text: string;
  kind: 'chat' | 'emote' | 'system';
  createdAt: number;
}

export const VoiceSignalPayloadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('offer'),
    sdp: z.string().max(32000),
  }),
  z.object({
    kind: z.literal('answer'),
    sdp: z.string().max(32000),
  }),
  z.object({
    kind: z.literal('ice'),
    candidate: z.record(z.unknown()),
  }),
]);

export type VoiceSignalPayload = z.infer<typeof VoiceSignalPayloadSchema>;

export interface RoomSnapshot {
  code: string;
  gameId: string;
  visibility: 'private' | 'public';
  mode: 'party' | 'public' | 'ranked';
  locale: 'id' | 'en';
  region: string;
  status: 'waiting' | 'playing';
  maxPlayers: number;
  hostPlayerId: string;
  houseRules: Record<string, boolean | number | string>;
  players: RoomPlayer[];
  spectators: RoomSpectator[];
  chat: RoomChatMessage[];
  lastOutcome: GameOutcome | null;
  rankedCountdownEndsAt?: number | null;
  nextGameVotes?: Record<string, string>;
  rematchReadyIds?: string[];
  tournament?: TournamentState | null;
  spectatorPredictions?: Record<string, string>;
}

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('PING'),
    ts: z.number(),
  }),
  z.object({
    type: z.literal('READY'),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('SWITCH_GAME'),
    gameId: z.string().min(2).max(40),
  }),
  z.object({
    type: z.literal('VOTE_NEXT_GAME'),
    gameId: z.string().min(2).max(40),
  }),
  z.object({
    type: z.literal('REMATCH_READY'),
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('SET_VISIBILITY'),
    visibility: z.enum(['private', 'public']),
  }),
  z.object({
    type: z.literal('SET_LOCALE'),
    locale: z.enum(['id', 'en']),
  }),
  z.object({
    type: z.literal('SET_HOUSE_RULES'),
    houseRules: z.record(z.union([z.boolean(), z.number(), z.string()])),
  }),
  z.object({
    type: z.literal('SET_TEAM'),
    playerId: z.string().min(1).max(64).optional(),
    team: z.enum(['A', 'B']).nullable(),
  }),
  z.object({
    type: z.literal('START_TOURNAMENT'),
  }),
  z.object({
    type: z.literal('ADVANCE_TOURNAMENT'),
  }),
  z.object({
    type: z.literal('STOP_TOURNAMENT'),
  }),
  z.object({
    type: z.literal('SPECTATOR_PREDICT'),
    targetPlayerId: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal('SPECTATOR_CHEER'),
    kind: z.enum(['confetti', 'fire', 'clap', 'wow']),
  }),
  z.object({
    type: z.literal('ADD_BOT'),
    difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  }),
  z.object({
    type: z.literal('REMOVE_MEMBER'),
    playerId: z.string().min(1).max(64),
  }),
  z.object({
    type: z.literal('START_MATCH'),
  }),
  z.object({
    type: z.literal('STOP_MATCH'),
  }),
  z.object({
    type: z.literal('GAME_ACTION'),
    action: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal('CHAT_SEND'),
    text: z.string().min(1).max(200),
  }),
  z.object({
    type: z.literal('EMOTE'),
    text: z.string().min(1).max(16),
  }),
  z.object({
    type: z.literal('UPDATE_PROFILE'),
    nickname: z.string().min(2).max(18),
    avatarConfig: z.string().min(2).max(400),
    title: z.string().max(32).optional(),
  }),
  z.object({
    type: z.literal('VOICE_JOIN'),
  }),
  z.object({
    type: z.literal('VOICE_LEAVE'),
  }),
  z.object({
    type: z.literal('VOICE_MUTE'),
    muted: z.boolean(),
  }),
  z.object({
    type: z.literal('VOICE_SIGNAL'),
    toPlayerId: z.string().min(1).max(64),
    payload: VoiceSignalPayloadSchema,
  }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export type ServerMessage =
  | {
      type: 'WELCOME';
      playerId: string;
      reconnectToken: string;
      room: RoomSnapshot;
      gameView: unknown | null;
      isSpectator: boolean;
    }
  | {
      type: 'ROOM_STATE';
      room: RoomSnapshot;
    }
  | {
      type: 'GAME_STATE';
      gameId: string;
      view: unknown;
      isSpectator: boolean;
    }
  | {
      type: 'MATCH_ENDED';
      gameId: string;
      outcome: GameOutcome;
      room: RoomSnapshot;
    }
  | {
      type: 'CHAT_MESSAGE';
      message: RoomChatMessage;
    }
  | {
      type: 'EMOTE_EVENT';
      playerId: string;
      nickname: string;
      text: string;
      at: number;
    }
  | {
      type: 'SPECTATOR_CHEER_EVENT';
      playerId: string;
      nickname: string;
      kind: 'confetti' | 'fire' | 'clap' | 'wow';
      at: number;
    }
  | {
      type: 'VOICE_SIGNAL';
      fromPlayerId: string;
      payload: VoiceSignalPayload;
    }
  | {
      type: 'PONG';
      ts: number;
      serverTs: number;
    }
  | {
      type: 'ERROR';
      code: string;
      message: string;
    };
