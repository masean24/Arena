import {
  createMulberry32,
  randInt,
  shuffleDeterministic,
  type BotDifficulty,
  type GameConfig,
  type GameDefinition,
  type GameOutcome,
  type PlayerSlot,
} from '@arenaverse/game-sdk';

export const DOMINO_TURN_MS = 20_000;
export const DOMINO_HAND_SIZE = 7;

export interface DominoTile {
  id: string;
  a: number;
  b: number;
}

export interface PlacedTile {
  id: string;
  left: number;
  right: number;
  isDouble: boolean;
  playedBy: string;
}

export type DominoSide = 'left' | 'right';
export type DominoWinReason = 'empty_hand' | 'deadlock';
export type DominoTeamId = 'A' | 'B';

export interface DominoTeamStanding {
  team: DominoTeamId;
  playerIds: string[];
  nicknames: string[];
  totalPips: number;
  totalTiles: number;
  won: boolean;
}

export interface DominoPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  seatIndex: number;
  hand: DominoTile[];
}

export interface DominoGapleState {
  seed: number;
  phase: 'playing' | 'finished';
  players: DominoPlayer[];
  currentTurnIndex: number;
  chain: PlacedTile[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyard: DominoTile[];
  mustPlayOpeningTileId: string | null;
  consecutivePasses: number;
  passedPlayerIds: string[];
  turnRemainingMs: number;
  turnDurationMs: number;
  turnEndsAt: number;
  winnerId: string | null;
  winReason: DominoWinReason | null;
  teamMode: boolean;
  lastEvent: string;
  lastEventAt: number;
  lastPlayKind: 'start' | 'play' | 'double' | 'draw' | 'pass' | 'deadlock' | 'win';
  lastPlayedTileId: string | null;
  lastPlayedSide: DominoSide | null;
  moveCount: number;
  locale: 'id' | 'en';
}

export interface DominoPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  seatIndex: number;
  handCount: number;
  hasPassed: boolean;
  team?: DominoTeamId;
}

export interface DominoGaplePlayerView {
  phase: 'playing' | 'finished';
  players: DominoPublicPlayer[];
  currentTurnPlayerId: string;
  chain: PlacedTile[];
  leftEnd: number | null;
  rightEnd: number | null;
  boneyardCount: number;
  mustPlayOpeningTileId: string | null;
  consecutivePasses: number;
  turnRemainingMs: number;
  turnDurationMs: number;
  /** Strictly projected only for the owning playerId. Always empty for spectators/opponents. */
  myHand: DominoTile[];
  myPlayerId: string | null;
  winnerId: string | null;
  winReason: DominoWinReason | null;
  teamMode: boolean;
  lastEvent: string;
  lastPlayKind: DominoGapleState['lastPlayKind'];
  lastPlayedTileId: string | null;
  lastPlayedSide: DominoSide | null;
  moveCount: number;
  outcome: GameOutcome | null;
}

export type DominoGapleAction =
  | { type: 'PLAY_TILE'; tileId: string; side: DominoSide }
  | { type: 'DRAW_TILE' }
  | { type: 'PASS' };

export interface LegalDominoMove {
  tile: DominoTile;
  sides: DominoSide[];
}

export function buildDominoDeck(): DominoTile[] {
  const tiles: DominoTile[] = [];
  for (let a = 0; a <= 6; a += 1) {
    for (let b = a; b <= 6; b += 1) {
      tiles.push({ id: `d-${a}-${b}`, a, b });
    }
  }
  return tiles;
}

export function isDoubleTile(tile: Pick<DominoTile, 'a' | 'b'>): boolean {
  return tile.a === tile.b;
}

export function tilePipSum(tile: Pick<DominoTile, 'a' | 'b'>): number {
  return tile.a + tile.b;
}

export function handPipSum(hand: readonly Pick<DominoTile, 'a' | 'b'>[]): number {
  let sum = 0;
  for (const t of hand) {
    sum += t.a + t.b;
  }
  return sum;
}

export function formatTileLabel(tile: Pick<DominoTile, 'a' | 'b'>): string {
  return `${tile.a}|${tile.b}`;
}

export function sortDominoTiles(tiles: readonly DominoTile[]): DominoTile[] {
  return [...tiles].sort((x, y) => {
    const sumDiff = tilePipSum(x) - tilePipSum(y);
    if (sumDiff !== 0) return sumDiff;
    const xDouble = isDoubleTile(x) ? 1 : 0;
    const yDouble = isDoubleTile(y) ? 1 : 0;
    if (xDouble !== yDouble) return xDouble - yDouble;
    if (x.a !== y.a) return x.a - y.a;
    return x.b - y.b;
  });
}

export function getTeamForSeat(seatIndex: number): DominoTeamId {
  return seatIndex % 2 === 0 ? 'A' : 'B';
}

export function getMatchingSides(
  tile: DominoTile,
  leftEnd: number | null,
  rightEnd: number | null,
  mustPlayOpeningTileId: string | null,
): DominoSide[] {
  if (mustPlayOpeningTileId !== null) {
    return tile.id === mustPlayOpeningTileId ? ['right'] : [];
  }
  if (leftEnd === null || rightEnd === null) {
    return ['right'];
  }
  const sides: DominoSide[] = [];
  if (tile.a === leftEnd || tile.b === leftEnd) {
    sides.push('left');
  }
  if (tile.a === rightEnd || tile.b === rightEnd) {
    sides.push('right');
  }
  return sides;
}

export function getLegalMoves(
  hand: readonly DominoTile[],
  leftEnd: number | null,
  rightEnd: number | null,
  mustPlayOpeningTileId: string | null,
): LegalDominoMove[] {
  const moves: LegalDominoMove[] = [];
  for (const tile of hand) {
    const sides = getMatchingSides(tile, leftEnd, rightEnd, mustPlayOpeningTileId);
    if (sides.length > 0) {
      moves.push({ tile, sides });
    }
  }
  return moves;
}

export function hasLegalPlay(
  hand: readonly DominoTile[],
  leftEnd: number | null,
  rightEnd: number | null,
  mustPlayOpeningTileId: string | null,
): boolean {
  for (const tile of hand) {
    if (getMatchingSides(tile, leftEnd, rightEnd, mustPlayOpeningTileId).length > 0) {
      return true;
    }
  }
  return false;
}

function orientTileForSide(
  tile: DominoTile,
  side: DominoSide,
  leftEnd: number | null,
  rightEnd: number | null,
  playedBy: string,
): PlacedTile | null {
  const isDouble = isDoubleTile(tile);

  // First tile on an empty board
  if (leftEnd === null || rightEnd === null) {
    return {
      id: tile.id,
      left: tile.a,
      right: tile.b,
      isDouble,
      playedBy,
    };
  }

  if (side === 'left') {
    // Touching end is `placed.right === leftEnd`
    if (tile.b === leftEnd) {
      return { id: tile.id, left: tile.a, right: tile.b, isDouble, playedBy };
    }
    if (tile.a === leftEnd) {
      return { id: tile.id, left: tile.b, right: tile.a, isDouble, playedBy };
    }
    return null;
  }

  // side === 'right': touching end is `placed.left === rightEnd`
  if (tile.a === rightEnd) {
    return { id: tile.id, left: tile.a, right: tile.b, isDouble, playedBy };
  }
  if (tile.b === rightEnd) {
    return { id: tile.id, left: tile.b, right: tile.a, isDouble, playedBy };
  }
  return null;
}

function findOpeningLead(hands: readonly DominoTile[][]): { playerIndex: number; tile: DominoTile } {
  // Priority 1: highest double (6-6 down to 0-0)
  let bestDouble: { playerIndex: number; tile: DominoTile } | null = null;
  for (let i = 0; i < hands.length; i += 1) {
    for (const tile of hands[i]) {
      if (!isDoubleTile(tile)) continue;
      if (!bestDouble || tile.a > bestDouble.tile.a) {
        bestDouble = { playerIndex: i, tile };
      }
    }
  }
  if (bestDouble) return bestDouble;

  // Priority 2: highest pip sum (tiebreak by higher `b`, then lower playerIndex)
  let bestHigh: { playerIndex: number; tile: DominoTile } | null = null;
  for (let i = 0; i < hands.length; i += 1) {
    for (const tile of hands[i]) {
      if (!bestHigh) {
        bestHigh = { playerIndex: i, tile };
        continue;
      }
      const sumDiff = tilePipSum(tile) - tilePipSum(bestHigh.tile);
      if (sumDiff > 0 || (sumDiff === 0 && tile.b > bestHigh.tile.b)) {
        bestHigh = { playerIndex: i, tile };
      }
    }
  }
  return bestHigh ?? { playerIndex: 0, tile: hands[0][0] };
}

function dealDominoes(
  playerCount: number,
  seed: number,
): { hands: DominoTile[][]; boneyard: DominoTile[] } {
  const rng = createMulberry32(seed);
  const shuffled = shuffleDeterministic(buildDominoDeck(), rng);

  const hands: DominoTile[][] = [];
  let cursor = 0;
  for (let i = 0; i < playerCount; i += 1) {
    const slice = shuffled.slice(cursor, cursor + DOMINO_HAND_SIZE);
    hands.push(sortDominoTiles(slice));
    cursor += DOMINO_HAND_SIZE;
  }
  const boneyard = shuffled.slice(cursor);
  return { hands, boneyard };
}

function compareByDeadlockRank(
  a: { hand: DominoTile[]; seatIndex: number },
  b: { hand: DominoTile[]; seatIndex: number },
): number {
  const pipDiff = handPipSum(a.hand) - handPipSum(b.hand);
  if (pipDiff !== 0) return pipDiff;
  const countDiff = a.hand.length - b.hand.length;
  if (countDiff !== 0) return countDiff;
  return a.seatIndex - b.seatIndex;
}

function computeDominoOutcome(state: DominoGapleState): GameOutcome | null {
  if (state.phase !== 'finished') return null;

  const entries = state.players.map((p) => ({
    playerId: p.playerId,
    nickname: p.nickname,
    isBot: p.isBot,
    seatIndex: p.seatIndex,
    handCount: p.hand.length,
    pipSum: handPipSum(p.hand),
    team: state.teamMode ? getTeamForSeat(p.seatIndex) : undefined,
  }));

  entries.sort((a, b) => {
    if (a.playerId === state.winnerId) return -1;
    if (b.playerId === state.winnerId) return 1;
    if (a.pipSum !== b.pipSum) return a.pipSum - b.pipSum;
    if (a.handCount !== b.handCount) return a.handCount - b.handCount;
    return a.seatIndex - b.seatIndex;
  });

  const remainingPips: Record<string, number> = {};
  const remainingTiles: Record<string, number> = {};
  for (const e of entries) {
    remainingPips[e.playerId] = e.pipSum;
    remainingTiles[e.playerId] = e.handCount;
  }

  let teamStandings: DominoTeamStanding[] | undefined;
  let winnerTeam: DominoTeamId | undefined;
  if (state.teamMode && state.players.length === 4) {
    const buildTeam = (team: DominoTeamId): DominoTeamStanding => {
      const members = state.players.filter((p) => getTeamForSeat(p.seatIndex) === team);
      const totalPips = members.reduce((acc, m) => acc + handPipSum(m.hand), 0);
      const totalTiles = members.reduce((acc, m) => acc + m.hand.length, 0);
      const hasWinner =
        state.winReason === 'empty_hand' && members.some((m) => m.playerId === state.winnerId);
      return {
        team,
        playerIds: members.map((m) => m.playerId),
        nicknames: members.map((m) => m.nickname),
        totalPips,
        totalTiles,
        won: hasWinner,
      };
    };

    const teamA = buildTeam('A');
    const teamB = buildTeam('B');
    if (state.winReason === 'deadlock') {
      if (teamA.totalPips < teamB.totalPips) {
        teamA.won = true;
      } else if (teamB.totalPips < teamA.totalPips) {
        teamB.won = true;
      } else if (teamA.totalTiles < teamB.totalTiles) {
        teamA.won = true;
      } else if (teamB.totalTiles < teamA.totalTiles) {
        teamB.won = true;
      } else {
        // Tiebreak to winner's team
        const w = state.players.find((p) => p.playerId === state.winnerId);
        if (w && getTeamForSeat(w.seatIndex) === 'B') teamB.won = true;
        else teamA.won = true;
      }
    }
    teamStandings = [teamA, teamB].sort((x, y) => {
      if (x.won !== y.won) return x.won ? -1 : 1;
      if (x.totalPips !== y.totalPips) return x.totalPips - y.totalPips;
      return x.totalTiles - y.totalTiles;
    });
    winnerTeam = teamStandings[0]?.team;
  }

  return {
    rankings: entries.map((e, idx) => ({
      playerId: e.playerId,
      nickname: e.nickname,
      rank: idx + 1,
      score: e.playerId === state.winnerId ? 100 : Math.max(0, 100 - e.pipSum * 2),
      isBot: e.isBot,
    })),
    matchSummary: {
      winnerId: state.winnerId,
      winReason: state.winReason,
      chainLength: state.chain.length,
      boneyardCount: state.boneyard.length,
      remainingPips,
      remainingTiles,
      ...(teamStandings ? { teamStandings, winnerTeam } : {}),
    },
  };
}

export function createDominoGapleDefinition(
  botFn: (
    view: DominoGaplePlayerView,
    botId: string,
    difficulty: BotDifficulty,
    rng: () => number,
  ) => DominoGapleAction | null,
): GameDefinition<DominoGapleState, DominoGaplePlayerView, DominoGapleAction> {
  return {
    id: 'domino-gaple',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 2,
    maxPlayers: 4,
    publicMaxPlayers: 4,
    rankedEnabled: true,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): DominoGapleState {
      const { hands, boneyard } = dealDominoes(players.length, config.seed);
      const dominoPlayers: DominoPlayer[] = players.map((p, idx) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        avatarConfig: p.avatarConfig,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        seatIndex: p.seatIndex ?? idx,
        hand: hands[idx] ?? [],
      }));

      const opening = findOpeningLead(dominoPlayers.map((p) => p.hand));
      const starter = dominoPlayers[opening.playerIndex];
      const teamMode = Boolean(config.houseRules?.teamMode) && dominoPlayers.length === 4;
      const isEn = config.locale === 'en';
      const tileLabel = formatTileLabel(opening.tile);

      return {
        seed: config.seed,
        phase: 'playing',
        players: dominoPlayers,
        currentTurnIndex: opening.playerIndex,
        chain: [],
        leftEnd: null,
        rightEnd: null,
        boneyard,
        mustPlayOpeningTileId: opening.tile.id,
        consecutivePasses: 0,
        passedPlayerIds: [],
        turnRemainingMs: DOMINO_TURN_MS,
        turnDurationMs: DOMINO_TURN_MS,
        turnEndsAt: nowMs + DOMINO_TURN_MS,
        winnerId: null,
        winReason: null,
        teamMode,
        lastEvent: starter
          ? isEn
            ? `${starter.nickname} opens with [${tileLabel}]!`
            : `${starter.nickname} membuka dengan [${tileLabel}]!`
          : '',
        lastEventAt: nowMs,
        lastPlayKind: 'start',
        lastPlayedTileId: null,
        lastPlayedSide: null,
        moveCount: 0,
        locale: config.locale,
      };
    },

    validateAction(state: DominoGapleState, playerId: string, action: DominoGapleAction) {
      if (state.phase !== 'playing') {
        return { ok: false as const, reason: 'GAME_FINISHED' };
      }
      const actorIdx = state.players.findIndex((p) => p.playerId === playerId);
      if (actorIdx === -1) {
        return { ok: false as const, reason: 'NOT_IN_MATCH' };
      }
      if (actorIdx !== state.currentTurnIndex) {
        return { ok: false as const, reason: 'NOT_YOUR_TURN' };
      }

      const actor = state.players[actorIdx];

      if (action.type === 'DRAW_TILE') {
        if (state.boneyard.length === 0) {
          return { ok: false as const, reason: 'BONEYARD_EMPTY' };
        }
        if (hasLegalPlay(actor.hand, state.leftEnd, state.rightEnd, state.mustPlayOpeningTileId)) {
          return { ok: false as const, reason: 'HAS_LEGAL_PLAY' };
        }
        return { ok: true as const };
      }

      if (action.type === 'PASS') {
        if (state.boneyard.length > 0) {
          return { ok: false as const, reason: 'MUST_DRAW_FIRST' };
        }
        if (hasLegalPlay(actor.hand, state.leftEnd, state.rightEnd, state.mustPlayOpeningTileId)) {
          return { ok: false as const, reason: 'HAS_LEGAL_PLAY' };
        }
        return { ok: true as const };
      }

      if (action.type === 'PLAY_TILE') {
        if (action.side !== 'left' && action.side !== 'right') {
          return { ok: false as const, reason: 'INVALID_SIDE' };
        }
        const tile = actor.hand.find((t) => t.id === action.tileId);
        if (!tile) {
          return { ok: false as const, reason: 'TILE_NOT_IN_HAND' };
        }
        if (state.mustPlayOpeningTileId && tile.id !== state.mustPlayOpeningTileId) {
          return { ok: false as const, reason: 'MUST_PLAY_OPENING_TILE' };
        }
        const oriented = orientTileForSide(tile, action.side, state.leftEnd, state.rightEnd, actor.playerId);
        if (!oriented) {
          return { ok: false as const, reason: 'TILE_DOES_NOT_MATCH' };
        }
        return { ok: true as const };
      }

      return { ok: false as const, reason: 'UNKNOWN_ACTION' };
    },

    applyAction(
      state: DominoGapleState,
      playerId: string,
      action: DominoGapleAction,
      nowMs: number,
    ): DominoGapleState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      const isEn = state.locale === 'en';
      const players = state.players.map((p) => ({ ...p, hand: p.hand.map((t) => ({ ...t })) }));
      const me = players[state.currentTurnIndex];

      if (action.type === 'DRAW_TILE') {
        const boneyard = state.boneyard.map((t) => ({ ...t }));
        const drawn = boneyard.pop();
        if (!drawn) return state;
        me.hand = sortDominoTiles([...me.hand, drawn]);
        const passedPlayerIds = state.passedPlayerIds.filter((id) => id !== me.playerId);
        return {
          ...state,
          players,
          boneyard,
          passedPlayerIds,
          consecutivePasses: 0,
          turnRemainingMs: DOMINO_TURN_MS,
          turnEndsAt: nowMs + DOMINO_TURN_MS,
          lastEvent: isEn
            ? `${me.nickname} drew a tile (${boneyard.length} left)`
            : `${me.nickname} ambil batu (${boneyard.length} tersisa)`,
          lastEventAt: nowMs,
          lastPlayKind: 'draw',
          lastPlayedTileId: null,
          lastPlayedSide: null,
          moveCount: state.moveCount + 1,
        };
      }

      if (action.type === 'PASS') {
        const nextPasses = state.consecutivePasses + 1;
        const passedPlayerIds = state.passedPlayerIds.includes(me.playerId)
          ? [...state.passedPlayerIds]
          : [...state.passedPlayerIds, me.playerId];

        if (nextPasses >= players.length && state.boneyard.length === 0) {
          const sortedForWin = [...players].sort(compareByDeadlockRank);
          const winner = sortedForWin[0];
          const winnerPips = winner ? handPipSum(winner.hand) : 0;
          return {
            ...state,
            phase: 'finished',
            players,
            consecutivePasses: nextPasses,
            passedPlayerIds,
            winnerId: winner?.playerId ?? null,
            winReason: 'deadlock',
            lastEvent: isEn
              ? `Deadlock! ${winner?.nickname ?? ''} wins with ${winnerPips} pips!`
              : `Palang! ${winner?.nickname ?? ''} menang dengan ${winnerPips} pip!`,
            lastEventAt: nowMs,
            lastPlayKind: 'deadlock',
            moveCount: state.moveCount + 1,
          };
        }

        const nextTurn = (state.currentTurnIndex + 1) % players.length;
        return {
          ...state,
          players,
          currentTurnIndex: nextTurn,
          consecutivePasses: nextPasses,
          passedPlayerIds,
          turnRemainingMs: DOMINO_TURN_MS,
          turnEndsAt: nowMs + DOMINO_TURN_MS,
          lastEvent: isEn ? `${me.nickname} passed` : `${me.nickname} pass`,
          lastEventAt: nowMs,
          lastPlayKind: 'pass',
          moveCount: state.moveCount + 1,
        };
      }

      // PLAY_TILE
      const tile = me.hand.find((t) => t.id === action.tileId)!;
      const placed = orientTileForSide(tile, action.side, state.leftEnd, state.rightEnd, me.playerId)!;
      me.hand = sortDominoTiles(me.hand.filter((t) => t.id !== tile.id));

      const isOpening = state.chain.length === 0;
      const chain = isOpening
        ? [placed]
        : action.side === 'left'
          ? [placed, ...state.chain]
          : [...state.chain, placed];

      const leftEnd = isOpening ? placed.left : action.side === 'left' ? placed.left : state.leftEnd;
      const rightEnd = isOpening ? placed.right : action.side === 'right' ? placed.right : state.rightEnd;
      const label = formatTileLabel({ a: placed.left, b: placed.right });

      if (me.hand.length === 0) {
        return {
          ...state,
          phase: 'finished',
          players,
          chain,
          leftEnd,
          rightEnd,
          mustPlayOpeningTileId: null,
          consecutivePasses: 0,
          passedPlayerIds: [],
          winnerId: me.playerId,
          winReason: 'empty_hand',
          lastEvent: isEn
            ? `${me.nickname} played [${label}] — Out of tiles!`
            : `${me.nickname} main [${label}] — Habis kartu!`,
          lastEventAt: nowMs,
          lastPlayKind: 'win',
          lastPlayedTileId: placed.id,
          lastPlayedSide: action.side,
          moveCount: state.moveCount + 1,
        };
      }

      const nextTurn = (state.currentTurnIndex + 1) % players.length;
      const sideLabel = isOpening
        ? ''
        : action.side === 'left'
          ? isEn
            ? ' (left)'
            : ' (kiri)'
          : isEn
            ? ' (right)'
            : ' (kanan)';

      return {
        ...state,
        players,
        chain,
        leftEnd,
        rightEnd,
        mustPlayOpeningTileId: null,
        consecutivePasses: 0,
        passedPlayerIds: [],
        currentTurnIndex: nextTurn,
        turnRemainingMs: DOMINO_TURN_MS,
        turnEndsAt: nowMs + DOMINO_TURN_MS,
        lastEvent: isEn
          ? `${me.nickname} played [${label}]${sideLabel}`
          : `${me.nickname} main [${label}]${sideLabel}`,
        lastEventAt: nowMs,
        lastPlayKind: placed.isDouble ? 'double' : 'play',
        lastPlayedTileId: placed.id,
        lastPlayedSide: action.side,
        moveCount: state.moveCount + 1,
      };
    },

    tick(state: DominoGapleState, dtMs: number, nowMs: number): DominoGapleState {
      if (state.phase !== 'playing') return state;
      let rem = Math.max(0, state.turnEndsAt - nowMs);
      if (dtMs >= state.turnRemainingMs) rem = 0;
      if (rem > 0) {
        // 1Hz throttle to avoid unnecessary network/storage churn
        if (Math.ceil(rem / 1000) === Math.ceil(state.turnRemainingMs / 1000)) {
          return state;
        }
        return { ...state, turnRemainingMs: rem };
      }

      const active = state.players[state.currentTurnIndex];
      if (!active) return state;

      if (state.mustPlayOpeningTileId) {
        return this.applyAction(
          state,
          active.playerId,
          { type: 'PLAY_TILE', tileId: state.mustPlayOpeningTileId, side: 'right' },
          nowMs,
        );
      }

      const legal = getLegalMoves(active.hand, state.leftEnd, state.rightEnd, null);
      if (legal.length > 0) {
        // Timeout auto-plays lowest-pip legal tile
        legal.sort((x, y) => {
          const diff = tilePipSum(x.tile) - tilePipSum(y.tile);
          if (diff !== 0) return diff;
          return x.tile.a - y.tile.a;
        });
        const chosen = legal[0];
        return this.applyAction(
          state,
          active.playerId,
          { type: 'PLAY_TILE', tileId: chosen.tile.id, side: chosen.sides[0] },
          nowMs,
        );
      }

      if (state.boneyard.length > 0) {
        return this.applyAction(state, active.playerId, { type: 'DRAW_TILE' }, nowMs);
      }

      return this.applyAction(state, active.playerId, { type: 'PASS' }, nowMs);
    },

    projectStateForPlayer(state: DominoGapleState, playerId: string | null): DominoGaplePlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const active = state.players[state.currentTurnIndex];
      const passedSet = new Set(state.passedPlayerIds);

      return {
        phase: state.phase,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          seatIndex: p.seatIndex,
          handCount: p.hand.length,
          hasPassed: passedSet.has(p.playerId),
          ...(state.teamMode ? { team: getTeamForSeat(p.seatIndex) } : {}),
        })),
        currentTurnPlayerId: active?.playerId ?? '',
        chain: state.chain.map((t) => ({ ...t })),
        leftEnd: state.leftEnd,
        rightEnd: state.rightEnd,
        boneyardCount: state.boneyard.length,
        mustPlayOpeningTileId:
          owner && active && owner.playerId === active.playerId ? state.mustPlayOpeningTileId : null,
        consecutivePasses: state.consecutivePasses,
        turnRemainingMs: state.turnRemainingMs,
        turnDurationMs: state.turnDurationMs,
        myHand: owner ? sortDominoTiles(owner.hand).map((t) => ({ ...t })) : [],
        myPlayerId: owner ? owner.playerId : null,
        winnerId: state.winnerId,
        winReason: state.winReason,
        teamMode: state.teamMode,
        lastEvent: state.lastEvent,
        lastPlayKind: state.lastPlayKind,
        lastPlayedTileId: state.lastPlayedTileId,
        lastPlayedSide: state.lastPlayedSide,
        moveCount: state.moveCount,
        outcome: computeDominoOutcome(state),
      };
    },

    computeBotAction(
      view: DominoGaplePlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
    ): DominoGapleAction | null {
      return botFn(view, botId, difficulty, rng);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1000, 1650);
      if (difficulty === 'medium') return randInt(rng, 700, 1180);
      return randInt(rng, 460, 880);
    },

    getOutcome(state: DominoGapleState): GameOutcome | null {
      return computeDominoOutcome(state);
    },
  };
}
