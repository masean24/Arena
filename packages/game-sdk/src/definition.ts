export type RoomProfile = 'turn-based' | 'realtime-tick';
export type OverflowPolicy = 'spectate-rotate';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type GameMode = 'solo' | 'party' | 'public' | 'ranked';

export interface PlayerSlot {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
}

export interface GameConfig {
  seed: number;
  locale: 'id' | 'en';
  mode: GameMode;
  houseRules?: Record<string, boolean | number | string>;
}

export interface GameOutcome {
  rankings: Array<{ playerId: string; nickname: string; rank: number; score: number; isBot: boolean }>;
  matchSummary: Record<string, unknown>;
}

export interface GameDefinition<TState, TPlayerView, TAction> {
  id: string;
  profile: RoomProfile;
  tickRateHz?: number;
  minPlayers: number;
  maxPlayers: number;
  publicMaxPlayers?: number;
  rankedEnabled: boolean;
  overflowPolicy: OverflowPolicy;

  createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): TState;
  validateAction(state: TState, playerId: string, action: TAction): { ok: true } | { ok: false; reason: string };
  applyAction(state: TState, playerId: string, action: TAction, nowMs: number): TState;
  tick?(state: TState, dtMs: number, nowMs: number): TState;

  /**
   * Filters hidden information before leaving the server.
   * Pass playerId = null for spectators.
   */
  projectStateForPlayer(state: TState, playerId: string | null): TPlayerView;

  /**
   * Computes a deterministic bot move given only the projected view for that bot.
   */
  computeBotAction(
    view: TPlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
    nowMs: number,
  ): TAction | null;

  botCadenceMs?(difficulty: BotDifficulty, rng: () => number): number;

  getOutcome(state: TState): GameOutcome | null;
}
