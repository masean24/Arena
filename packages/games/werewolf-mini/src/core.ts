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

export type WerewolfRole = 'werewolf' | 'seer' | 'doctor' | 'villager';
export type WerewolfPhase =
  | 'night'
  | 'dawn_reveal'
  | 'day_discuss'
  | 'day_vote'
  | 'finished';
export type WerewolfWinnerTeam = 'village' | 'werewolves';

export interface WerewolfPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  role: WerewolfRole;
  alive: boolean;
  eliminatedRound: number | null;
  eliminatedBy: 'werewolf' | 'vote' | null;
}

export interface SeerReport {
  playerId: string;
  nickname: string;
  isWerewolf: boolean;
  round: number;
}

export interface WerewolfState {
  seed: number;
  locale: 'id' | 'en';
  phase: WerewolfPhase;
  round: number;
  players: WerewolfPlayer[];
  /** Secret night actions: actorPlayerId -> targetPlayerId. NEVER exposed in views. */
  nightActions: Record<string, string>;
  /** Secret Seer inspection logs. Exposed ONLY to the Seer. */
  seerReports: SeerReport[];
  /** Public suspicion badges during day_discuss: actorPlayerId -> targetIds */
  suspicions: Record<string, string[]>;
  /** Players who pressed SKIP_DISCUSS during day_discuss */
  skipDiscussIds: string[];
  /** Public votes during day_vote: voterId -> targetPlayerId (null = skip vote) */
  dayVotes: Record<string, string | null>;
  lastNightKilledId: string | null;
  lastNightSaved: boolean;
  dawnMessage: string;
  lastDayEliminatedId: string | null;
  lastDayWasTie: boolean;
  nightSavesCount: number;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  phaseEndsAt: number;
  winnerTeam: WerewolfWinnerTeam | null;
  winnerPlayerIds: string[];
  lastEvent: string;
  lastEventAt: number;
}

export interface WerewolfPublicPlayer {
  playerId: string;
  nickname: string;
  avatarConfig: string;
  isBot: boolean;
  alive: boolean;
  eliminatedRound: number | null;
  eliminatedBy: 'werewolf' | 'vote' | null;
  suspectCount: number;
  readyToVote: boolean;
  hasVotedDay: boolean;
  dayVotesReceived: number;
  dayVoterIds: string[];
  /** Strictly null for ALL alive players until eliminated or phase === 'finished'. */
  revealedRole: WerewolfRole | null;
}

export interface WerewolfPlayerView {
  phase: WerewolfPhase;
  locale: 'id' | 'en';
  round: number;
  phaseRemainingMs: number;
  phaseDurationMs: number;
  players: WerewolfPublicPlayer[];
  /** Strictly projected: ONLY the viewing player's own role; null for spectators. */
  myRole: WerewolfRole | null;
  /** Strictly projected: fellow Werewolf partner IDs visible ONLY to Werewolves. */
  packmateIds: string[];
  /** Strictly projected: inspection results visible ONLY to the Seer. */
  seerReports: SeerReport[];
  myPlayerId: string | null;
  /** Only reflects the viewing player's own night action submission (never reveals others' roles). */
  myNightTargetId: string | null;
  myHasActedNight: boolean;
  /** Aggregate count of alive active night roles (no identity leak). */
  nightTotalActiveCount: number;
  nightCompletedCount: number;
  /** Suspicion badges toggled by the viewing player during day_discuss. */
  mySuspectIds: string[];
  myReadyToVote: boolean;
  skipDiscussReadyCount: number;
  skipDiscussNeededCount: number;
  /** Public day voting info. */
  myHasVotedDay: boolean;
  myDayVoteTargetId: string | null;
  daySkipVoteCount: number;
  daySkipVoterIds: string[];
  /** Dawn & previous day summaries. */
  lastNightKilledId: string | null;
  lastNightSaved: boolean;
  dawnMessage: string;
  lastDayEliminatedId: string | null;
  lastDayWasTie: boolean;
  /** End game state. */
  winnerTeam: WerewolfWinnerTeam | null;
  winnerPlayerIds: string[];
  lastEvent: string;
  outcome: GameOutcome | null;
}

export type WerewolfAction =
  | { type: 'NIGHT_ACT'; targetId: string }
  | { type: 'SUSPECT'; targetId: string }
  | { type: 'SKIP_DISCUSS' }
  | { type: 'VOTE_LYNCH'; targetId: string | null };

export const NIGHT_DURATION_MS = 20_000;
export const DAWN_REVEAL_DURATION_MS = 4_200;
export const DAY_DISCUSS_DURATION_MS = 25_000;
export const DAY_VOTE_DURATION_MS = 20_000;

export function isNightActiveRole(role: WerewolfRole): boolean {
  return role === 'werewolf' || role === 'seer' || role === 'doctor';
}

export function getRoleDistribution(playerCount: number): {
  werewolves: number;
  seers: number;
  doctors: number;
  villagers: number;
} {
  const werewolves = playerCount >= 7 ? 2 : 1;
  const seers = playerCount >= 3 ? 1 : 0;
  const doctors = playerCount >= 4 ? 1 : 0;
  const villagers = Math.max(0, playerCount - werewolves - seers - doctors);
  return { werewolves, seers, doctors, villagers };
}

function assignRoles(playerCount: number, rng: () => number): WerewolfRole[] {
  const dist = getRoleDistribution(playerCount);
  const roles: WerewolfRole[] = [];
  for (let i = 0; i < dist.werewolves; i += 1) roles.push('werewolf');
  for (let i = 0; i < dist.seers; i += 1) roles.push('seer');
  for (let i = 0; i < dist.doctors; i += 1) roles.push('doctor');
  for (let i = 0; i < dist.villagers; i += 1) roles.push('villager');
  return shuffleDeterministic(roles, rng);
}

function evaluateWinCondition(state: WerewolfState): {
  team: WerewolfWinnerTeam;
  winnerIds: string[];
} | null {
  const alive = state.players.filter((p) => p.alive);
  const aliveWerewolves = alive.filter((p) => p.role === 'werewolf');
  const aliveNonWerewolves = alive.filter((p) => p.role !== 'werewolf');

  if (aliveWerewolves.length === 0) {
    return {
      team: 'village',
      winnerIds: state.players.filter((p) => p.role !== 'werewolf').map((p) => p.playerId),
    };
  }

  if (aliveWerewolves.length >= aliveNonWerewolves.length) {
    return {
      team: 'werewolves',
      winnerIds: state.players.filter((p) => p.role === 'werewolf').map((p) => p.playerId),
    };
  }

  return null;
}

function formatWinEvent(team: WerewolfWinnerTeam, locale: 'id' | 'en'): string {
  const isEn = locale === 'en';
  if (team === 'village') {
    return isEn
      ? 'The village survived — all Werewolves have been banished!'
      : 'Warga desa menang — semua Werewolf berhasil diusir!';
  }
  return isEn
    ? 'Darkness falls — the Werewolves overwhelmed the village!'
    : 'Malam abadi — Werewolf menguasai desa!';
}

function finishGame(
  state: WerewolfState,
  team: WerewolfWinnerTeam,
  winnerIds: string[],
  nowMs: number,
  eventMsg?: string,
): WerewolfState {
  return {
    ...state,
    phase: 'finished',
    winnerTeam: team,
    winnerPlayerIds: winnerIds,
    phaseRemainingMs: 0,
    phaseDurationMs: 0,
    phaseEndsAt: nowMs,
    lastEvent: eventMsg ?? formatWinEvent(team, state.locale),
    lastEventAt: nowMs,
  };
}

function computeOutcome(state: WerewolfState): GameOutcome | null {
  if (state.phase !== 'finished' || !state.winnerTeam) return null;
  const winnerSet = new Set(state.winnerPlayerIds);

  const scored = state.players.map((p) => {
    const isWinner = winnerSet.has(p.playerId);
    let score = 0;
    if (isWinner) {
      score = 100;
      if (p.alive) score += 15;
      if (p.role === 'seer' || p.role === 'doctor') score += 5;
    } else if (p.alive) {
      score = 25;
    } else {
      score = Math.min(20, (p.eliminatedRound ?? 1) * 5);
    }
    return { player: p, isWinner, score };
  });

  scored.sort((a, b) => {
    if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    if (a.player.alive !== b.player.alive) return a.player.alive ? -1 : 1;
    return a.player.nickname.localeCompare(b.player.nickname);
  });

  return {
    rankings: scored.map((entry, idx) => ({
      playerId: entry.player.playerId,
      nickname: entry.player.nickname,
      rank: idx + 1,
      score: entry.score,
      isBot: entry.player.isBot,
    })),
    matchSummary: {
      winnerTeam: state.winnerTeam,
      winnerPlayerIds: state.winnerPlayerIds,
      roundsPlayed: state.round,
      werewolfIds: state.players.filter((p) => p.role === 'werewolf').map((p) => p.playerId),
      nightSavesCount: state.nightSavesCount,
    },
  };
}

function getSkipDiscussNeededCount(players: WerewolfPlayer[]): number {
  const alive = players.filter((p) => p.alive);
  const aliveHumans = alive.filter((p) => !p.isBot);
  const poolSize = aliveHumans.length > 0 ? aliveHumans.length : alive.length;
  if (poolSize <= 0) return 1;
  return Math.floor(poolSize / 2) + 1;
}

function getSkipDiscussReadyCount(players: WerewolfPlayer[], skipDiscussIds: string[]): number {
  const skipSet = new Set(skipDiscussIds);
  const alive = players.filter((p) => p.alive);
  const aliveHumans = alive.filter((p) => !p.isBot);
  const pool = aliveHumans.length > 0 ? aliveHumans : alive;
  return pool.filter((p) => skipSet.has(p.playerId)).length;
}

function resolveNight(state: WerewolfState, nowMs: number): WerewolfState {
  const isEn = state.locale === 'en';
  const alive = state.players.filter((p) => p.alive);
  const aliveById = new Map(alive.map((p) => [p.playerId, p]));

  // 1. Seer inspection (private report)
  const seerReports = [...state.seerReports];
  const aliveSeer = alive.find((p) => p.role === 'seer');
  if (aliveSeer) {
    const inspectedId = state.nightActions[aliveSeer.playerId];
    const target = inspectedId ? aliveById.get(inspectedId) : undefined;
    if (target) {
      const alreadyReported = seerReports.some((r) => r.playerId === target.playerId);
      if (!alreadyReported) {
        seerReports.push({
          playerId: target.playerId,
          nickname: target.nickname,
          isWerewolf: target.role === 'werewolf',
          round: state.round,
        });
      }
    }
  }

  // 2. Doctor protection
  const aliveDoctor = alive.find((p) => p.role === 'doctor');
  const protectedId = aliveDoctor ? (state.nightActions[aliveDoctor.playerId] ?? null) : null;

  // 3. Werewolf kill target (majority among alive werewolves; seeded tie-break)
  const aliveWolves = alive.filter((p) => p.role === 'werewolf');
  const wolfTargetCounts = new Map<string, number>();
  for (const wolf of aliveWolves) {
    const targetId = state.nightActions[wolf.playerId];
    const target = targetId ? aliveById.get(targetId) : undefined;
    if (target && target.role !== 'werewolf') {
      wolfTargetCounts.set(target.playerId, (wolfTargetCounts.get(target.playerId) ?? 0) + 1);
    }
  }

  let killTargetId: string | null = null;
  if (wolfTargetCounts.size > 0) {
    let maxVotes = 0;
    let leaders: string[] = [];
    for (const [tid, count] of wolfTargetCounts.entries()) {
      if (count > maxVotes) {
        maxVotes = count;
        leaders = [tid];
      } else if (count === maxVotes) {
        leaders.push(tid);
      }
    }
    if (leaders.length === 1) {
      killTargetId = leaders[0];
    } else {
      const tieRng = createMulberry32(state.seed ^ (state.round * 7919) ^ 0x51a7);
      killTargetId = leaders[Math.floor(tieRng() * leaders.length)];
    }
  }

  let players = state.players;
  let lastNightKilledId: string | null = null;
  let lastNightSaved = false;
  let nightSavesCount = state.nightSavesCount;
  let dawnMessage: string;

  if (!killTargetId) {
    dawnMessage = isEn
      ? 'A quiet night — no attack occurred.'
      : 'Malam berlalu tenang — tidak ada serangan.';
  } else if (protectedId && protectedId === killTargetId) {
    lastNightSaved = true;
    nightSavesCount += 1;
    dawnMessage = isEn
      ? 'Peaceful night — the Doctor saved a villager!'
      : 'Malam damai — Tabib menyelamatkan warga!';
  } else {
    const victim = aliveById.get(killTargetId)!;
    lastNightKilledId = victim.playerId;
    players = state.players.map((p) =>
      p.playerId === victim.playerId
        ? { ...p, alive: false, eliminatedRound: state.round, eliminatedBy: 'werewolf' }
        : p,
    );
    dawnMessage = isEn
      ? `${victim.nickname} was ambushed in the night!`
      : `${victim.nickname} disergap semalam!`;
  }

  return {
    ...state,
    phase: 'dawn_reveal',
    players,
    nightActions: {},
    seerReports,
    suspicions: {},
    skipDiscussIds: [],
    dayVotes: {},
    lastNightKilledId,
    lastNightSaved,
    dawnMessage,
    nightSavesCount,
    phaseRemainingMs: DAWN_REVEAL_DURATION_MS,
    phaseDurationMs: DAWN_REVEAL_DURATION_MS,
    phaseEndsAt: nowMs + DAWN_REVEAL_DURATION_MS,
    lastEvent: dawnMessage,
    lastEventAt: nowMs,
  };
}

function startDayVote(state: WerewolfState, nowMs: number): WerewolfState {
  const isEn = state.locale === 'en';
  return {
    ...state,
    phase: 'day_vote',
    dayVotes: {},
    phaseRemainingMs: DAY_VOTE_DURATION_MS,
    phaseDurationMs: DAY_VOTE_DURATION_MS,
    phaseEndsAt: nowMs + DAY_VOTE_DURATION_MS,
    lastEvent: isEn
      ? 'Time to vote! Choose a suspect or skip.'
      : 'Waktunya voting! Pilih tersangka atau lewati.',
    lastEventAt: nowMs,
  };
}

function resolveDayVote(state: WerewolfState, nowMs: number): WerewolfState {
  const isEn = state.locale === 'en';
  const aliveIds = new Set(state.players.filter((p) => p.alive).map((p) => p.playerId));
  const counts = new Map<string, number>();
  let skipVotes = 0;

  for (const [voterId, targetId] of Object.entries(state.dayVotes)) {
    if (!aliveIds.has(voterId)) continue;
    if (targetId === null) {
      skipVotes += 1;
    } else if (aliveIds.has(targetId) && voterId !== targetId) {
      counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
    }
  }

  let maxVotes = 0;
  let leaders: string[] = [];
  for (const [tid, count] of counts.entries()) {
    if (count > maxVotes) {
      maxVotes = count;
      leaders = [tid];
    } else if (count === maxVotes && count > 0) {
      leaders.push(tid);
    }
  }

  const noElimination = maxVotes === 0 || leaders.length !== 1 || skipVotes >= maxVotes;
  if (noElimination) {
    const msg =
      skipVotes >= maxVotes && maxVotes > 0 && leaders.length === 1
        ? isEn
          ? 'The village chose to skip — no one was banished.'
          : 'Warga memilih lewati — tidak ada yang diusir.'
        : isEn
          ? 'Vote tied! No one was eliminated today.'
          : 'Hasil voting seri! Tidak ada yang tereliminasi hari ini.';
    const nextRound = state.round + 1;
    return {
      ...state,
      phase: 'night',
      round: nextRound,
      nightActions: {},
      suspicions: {},
      skipDiscussIds: [],
      dayVotes: {},
      lastDayEliminatedId: null,
      lastDayWasTie: true,
      phaseRemainingMs: NIGHT_DURATION_MS,
      phaseDurationMs: NIGHT_DURATION_MS,
      phaseEndsAt: nowMs + NIGHT_DURATION_MS,
      lastEvent: msg,
      lastEventAt: nowMs,
    };
  }

  const eliminatedId = leaders[0];
  const players = state.players.map((p) =>
    p.playerId === eliminatedId
      ? { ...p, alive: false, eliminatedRound: state.round, eliminatedBy: 'vote' as const }
      : p,
  );
  const eliminated = players.find((p) => p.playerId === eliminatedId)!;

  const updated: WerewolfState = {
    ...state,
    players,
    nightActions: {},
    suspicions: {},
    skipDiscussIds: [],
    dayVotes: {},
    lastDayEliminatedId: eliminatedId,
    lastDayWasTie: false,
  };

  const win = evaluateWinCondition(updated);
  if (win) {
    const elimEvent = isEn
      ? `${eliminated.nickname} was banished. ${formatWinEvent(win.team, state.locale)}`
      : `${eliminated.nickname} diusir. ${formatWinEvent(win.team, state.locale)}`;
    return finishGame(updated, win.team, win.winnerIds, nowMs, elimEvent);
  }

  return {
    ...updated,
    phase: 'night',
    round: state.round + 1,
    phaseRemainingMs: NIGHT_DURATION_MS,
    phaseDurationMs: NIGHT_DURATION_MS,
    phaseEndsAt: nowMs + NIGHT_DURATION_MS,
    lastEvent: isEn
      ? `${eliminated.nickname} was banished! Night ${state.round + 1} begins.`
      : `${eliminated.nickname} diusir warga! Malam ${state.round + 1} dimulai.`,
    lastEventAt: nowMs,
  };
}

export type WerewolfBotFn = (
  view: WerewolfPlayerView,
  botId: string,
  difficulty: BotDifficulty,
  rng: () => number,
  nowMs: number,
) => WerewolfAction | null;

export function createWerewolfMiniDefinition(
  botFn: WerewolfBotFn,
): GameDefinition<WerewolfState, WerewolfPlayerView, WerewolfAction> {
  return {
    id: 'werewolf-mini',
    profile: 'turn-based',
    tickRateHz: 2,
    minPlayers: 5,
    maxPlayers: 10,
    publicMaxPlayers: 10,
    rankedEnabled: false,
    overflowPolicy: 'spectate-rotate',

    createInitialState(players: PlayerSlot[], config: GameConfig, nowMs: number): WerewolfState {
      const rng = createMulberry32(config.seed);
      const roles = assignRoles(players.length, rng);
      const isEn = config.locale === 'en';

      const gamePlayers: WerewolfPlayer[] = players.map((slot, idx) => ({
        playerId: slot.playerId,
        nickname: slot.nickname,
        avatarConfig: slot.avatarConfig,
        isBot: slot.isBot,
        botDifficulty: slot.botDifficulty,
        role: roles[idx],
        alive: true,
        eliminatedRound: null,
        eliminatedBy: null,
      }));

      return {
        seed: config.seed,
        locale: config.locale,
        phase: 'night',
        round: 1,
        players: gamePlayers,
        nightActions: {},
        seerReports: [],
        suspicions: {},
        skipDiscussIds: [],
        dayVotes: {},
        lastNightKilledId: null,
        lastNightSaved: false,
        dawnMessage: '',
        lastDayEliminatedId: null,
        lastDayWasTie: false,
        nightSavesCount: 0,
        phaseRemainingMs: NIGHT_DURATION_MS,
        phaseDurationMs: NIGHT_DURATION_MS,
        phaseEndsAt: nowMs + NIGHT_DURATION_MS,
        winnerTeam: null,
        winnerPlayerIds: [],
        lastEvent: isEn
          ? 'Night 1 falls over the village. Check your secret role!'
          : 'Malam 1 menyelimuti desa. Cek peran rahasiamu!',
        lastEventAt: nowMs,
      };
    },

    validateAction(state: WerewolfState, playerId: string, action: WerewolfAction) {
      if (state.phase === 'finished') {
        return { ok: false as const, reason: 'Match already finished.' };
      }

      const actor = state.players.find((p) => p.playerId === playerId);
      if (!actor) {
        return { ok: false as const, reason: 'Player not in match.' };
      }
      if (!actor.alive) {
        return { ok: false as const, reason: 'Eliminated players cannot act.' };
      }

      if (action.type === 'NIGHT_ACT') {
        if (state.phase !== 'night') {
          return { ok: false as const, reason: 'Night actions only allowed during night.' };
        }
        if (!isNightActiveRole(actor.role)) {
          return { ok: false as const, reason: 'Villagers sleep during the night.' };
        }
        if (actor.playerId in state.nightActions) {
          return { ok: false as const, reason: 'Night action already submitted.' };
        }
        const target = state.players.find((p) => p.playerId === action.targetId);
        if (!target || !target.alive) {
          return { ok: false as const, reason: 'Target must be an alive player.' };
        }
        if (actor.role === 'werewolf') {
          if (target.role === 'werewolf') {
            return { ok: false as const, reason: 'Werewolves cannot attack packmates.' };
          }
        } else if (actor.role === 'seer') {
          if (target.playerId === actor.playerId) {
            return { ok: false as const, reason: 'Seer cannot inspect self.' };
          }
        }
        // Doctor may protect self or any alive player.
        return { ok: true as const };
      }

      if (action.type === 'SUSPECT') {
        if (state.phase !== 'day_discuss') {
          return { ok: false as const, reason: 'Suspicions only allowed during day discussion.' };
        }
        const target = state.players.find((p) => p.playerId === action.targetId);
        if (!target || !target.alive) {
          return { ok: false as const, reason: 'Target must be an alive player.' };
        }
        if (target.playerId === actor.playerId) {
          return { ok: false as const, reason: 'Cannot suspect yourself.' };
        }
        return { ok: true as const };
      }

      if (action.type === 'SKIP_DISCUSS') {
        if (state.phase !== 'day_discuss') {
          return { ok: false as const, reason: 'Skip discussion only allowed during day discussion.' };
        }
        if (state.skipDiscussIds.includes(actor.playerId)) {
          return { ok: false as const, reason: 'Already marked ready to vote.' };
        }
        return { ok: true as const };
      }

      if (action.type === 'VOTE_LYNCH') {
        if (state.phase !== 'day_vote') {
          return { ok: false as const, reason: 'Voting is only open during day vote.' };
        }
        if (actor.playerId in state.dayVotes) {
          return { ok: false as const, reason: 'Vote already submitted.' };
        }
        if (action.targetId !== null) {
          if (action.targetId === actor.playerId) {
            return { ok: false as const, reason: 'Cannot vote for yourself.' };
          }
          const target = state.players.find((p) => p.playerId === action.targetId);
          if (!target || !target.alive) {
            return { ok: false as const, reason: 'Target must be an alive player.' };
          }
        }
        return { ok: true as const };
      }

      return { ok: false as const, reason: 'Unknown action.' };
    },

    applyAction(
      state: WerewolfState,
      playerId: string,
      action: WerewolfAction,
      nowMs: number,
    ): WerewolfState {
      const check = this.validateAction(state, playerId, action);
      if (!check.ok) return state;

      if (action.type === 'NIGHT_ACT') {
        const nightActions = { ...state.nightActions, [playerId]: action.targetId };
        const updated: WerewolfState = { ...state, nightActions };
        const activeAlive = state.players.filter((p) => p.alive && isNightActiveRole(p.role));
        const allSubmitted = activeAlive.every((p) => p.playerId in nightActions);
        if (allSubmitted) {
          return resolveNight(updated, nowMs);
        }
        return updated;
      }

      if (action.type === 'SUSPECT') {
        const existing = state.suspicions[playerId] ?? [];
        const has = existing.includes(action.targetId);
        const nextList = has
          ? existing.filter((id) => id !== action.targetId)
          : [...existing, action.targetId];
        return {
          ...state,
          suspicions: { ...state.suspicions, [playerId]: nextList },
        };
      }

      if (action.type === 'SKIP_DISCUSS') {
        const skipDiscussIds = [...state.skipDiscussIds, playerId];
        const updated: WerewolfState = { ...state, skipDiscussIds };
        const ready = getSkipDiscussReadyCount(state.players, skipDiscussIds);
        const needed = getSkipDiscussNeededCount(state.players);
        if (ready >= needed) {
          return startDayVote(updated, nowMs);
        }
        return updated;
      }

      // VOTE_LYNCH
      const dayVotes = { ...state.dayVotes, [playerId]: action.targetId };
      const updated: WerewolfState = { ...state, dayVotes };
      const aliveCount = state.players.filter((p) => p.alive).length;
      if (Object.keys(dayVotes).length >= aliveCount) {
        return resolveDayVote(updated, nowMs);
      }
      return updated;
    },

    tick(state: WerewolfState, dtMs: number, nowMs: number): WerewolfState {
      if (state.phase === 'finished') return state;
      let rem = Math.max(0, state.phaseEndsAt - nowMs);
      if (dtMs >= state.phaseRemainingMs) rem = 0;

      if (rem > 0) {
        // 1Hz throttle to avoid excessive WS/SQLite churn
        if (Math.ceil(rem / 1000) === Math.ceil(state.phaseRemainingMs / 1000)) {
          return state;
        }
        return { ...state, phaseRemainingMs: rem };
      }

      const isEn = state.locale === 'en';

      if (state.phase === 'night') {
        return resolveNight(state, nowMs);
      }

      if (state.phase === 'dawn_reveal') {
        const win = evaluateWinCondition(state);
        if (win) {
          return finishGame(state, win.team, win.winnerIds, nowMs);
        }
        return {
          ...state,
          phase: 'day_discuss',
          suspicions: {},
          skipDiscussIds: [],
          dayVotes: {},
          phaseRemainingMs: DAY_DISCUSS_DURATION_MS,
          phaseDurationMs: DAY_DISCUSS_DURATION_MS,
          phaseEndsAt: nowMs + DAY_DISCUSS_DURATION_MS,
          lastEvent: isEn
            ? 'Day breaks — debate on voice (V) and mark suspects!'
            : 'Hari dimulai — diskusi lewat suara (V) dan tandai tersangka!',
          lastEventAt: nowMs,
        };
      }

      if (state.phase === 'day_discuss') {
        return startDayVote(state, nowMs);
      }

      // day_vote timeout -> resolve with submitted votes
      return resolveDayVote(state, nowMs);
    },

    projectStateForPlayer(state: WerewolfState, playerId: string | null): WerewolfPlayerView {
      const owner = playerId ? state.players.find((p) => p.playerId === playerId) : undefined;
      const isFinished = state.phase === 'finished';

      // Strictly isolate role, packmateIds, and seerReports
      const myRole: WerewolfRole | null = owner ? owner.role : null;
      const packmateIds: string[] =
        owner && owner.role === 'werewolf'
          ? state.players
              .filter((p) => p.role === 'werewolf' && p.playerId !== owner.playerId)
              .map((p) => p.playerId)
          : [];
      const seerReports: SeerReport[] =
        owner && owner.role === 'seer'
          ? state.seerReports.map((r) => ({ ...r }))
          : [];

      // Aggregate suspicion counts (public badges)
      const suspectCounts = new Map<string, number>();
      for (const targets of Object.values(state.suspicions)) {
        for (const tid of targets) {
          suspectCounts.set(tid, (suspectCounts.get(tid) ?? 0) + 1);
        }
      }

      // Live day votes (public during day_vote)
      const dayVoteCounts = new Map<string, number>();
      const dayVotersByTarget = new Map<string, string[]>();
      const daySkipVoterIds: string[] = [];
      if (state.phase === 'day_vote') {
        for (const [voterId, targetId] of Object.entries(state.dayVotes)) {
          if (targetId === null) {
            daySkipVoterIds.push(voterId);
          } else {
            dayVoteCounts.set(targetId, (dayVoteCounts.get(targetId) ?? 0) + 1);
            const list = dayVotersByTarget.get(targetId) ?? [];
            list.push(voterId);
            dayVotersByTarget.set(targetId, list);
          }
        }
      }

      const skipSet = new Set(state.skipDiscussIds);
      const activeAlive = state.players.filter((p) => p.alive && isNightActiveRole(p.role));
      const nightCompletedCount =
        state.phase === 'night'
          ? activeAlive.filter((p) => p.playerId in state.nightActions).length
          : 0;

      const myHasVotedDay = Boolean(owner && owner.playerId in state.dayVotes);
      const myDayVoteTargetId =
        owner && owner.playerId in state.dayVotes ? (state.dayVotes[owner.playerId] ?? null) : null;

      return {
        phase: state.phase,
        locale: state.locale,
        round: state.round,
        phaseRemainingMs: state.phaseRemainingMs,
        phaseDurationMs: state.phaseDurationMs,
        players: state.players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          avatarConfig: p.avatarConfig,
          isBot: p.isBot,
          alive: p.alive,
          eliminatedRound: p.eliminatedRound,
          eliminatedBy: p.eliminatedBy,
          suspectCount: suspectCounts.get(p.playerId) ?? 0,
          readyToVote: skipSet.has(p.playerId),
          hasVotedDay: state.phase === 'day_vote' && p.playerId in state.dayVotes,
          dayVotesReceived: dayVoteCounts.get(p.playerId) ?? 0,
          dayVoterIds: dayVotersByTarget.get(p.playerId) ?? [],
          // NEVER reveal alive players' roles until eliminated or match finished
          revealedRole: isFinished || !p.alive ? p.role : null,
        })),
        myRole,
        packmateIds,
        seerReports,
        myPlayerId: owner ? owner.playerId : null,
        // Own night action only — never exposes other players' nightActions or targets
        myNightTargetId:
          owner && state.phase === 'night' ? (state.nightActions[owner.playerId] ?? null) : null,
        myHasActedNight: Boolean(
          owner && state.phase === 'night' && owner.playerId in state.nightActions,
        ),
        nightTotalActiveCount: state.phase === 'night' ? activeAlive.length : 0,
        nightCompletedCount,
        mySuspectIds: owner ? [...(state.suspicions[owner.playerId] ?? [])] : [],
        myReadyToVote: Boolean(owner && skipSet.has(owner.playerId)),
        skipDiscussReadyCount: getSkipDiscussReadyCount(state.players, state.skipDiscussIds),
        skipDiscussNeededCount: getSkipDiscussNeededCount(state.players),
        myHasVotedDay,
        myDayVoteTargetId,
        daySkipVoteCount: daySkipVoterIds.length,
        daySkipVoterIds,
        lastNightKilledId: state.lastNightKilledId,
        lastNightSaved: state.lastNightSaved,
        dawnMessage: state.dawnMessage,
        lastDayEliminatedId: state.lastDayEliminatedId,
        lastDayWasTie: state.lastDayWasTie,
        winnerTeam: state.winnerTeam,
        winnerPlayerIds: [...state.winnerPlayerIds],
        lastEvent: state.lastEvent,
        outcome: computeOutcome(state),
      };
    },

    computeBotAction(
      view: WerewolfPlayerView,
      botId: string,
      difficulty: BotDifficulty,
      rng: () => number,
      nowMs: number,
    ): WerewolfAction | null {
      return botFn(view, botId, difficulty, rng, nowMs);
    },

    botCadenceMs(difficulty: BotDifficulty, rng: () => number): number {
      if (difficulty === 'easy') return randInt(rng, 1600, 2600);
      if (difficulty === 'medium') return randInt(rng, 1000, 1800);
      return randInt(rng, 650, 1250);
    },

    getOutcome(state: WerewolfState): GameOutcome | null {
      return computeOutcome(state);
    },
  };
}
