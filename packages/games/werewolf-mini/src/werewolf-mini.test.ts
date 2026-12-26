import { describe, expect, it } from 'vitest';
import { createMulberry32, type PlayerSlot } from '@arenaverse/game-sdk';
import {
  DAWN_REVEAL_DURATION_MS,
  DAY_DISCUSS_DURATION_MS,
  DAY_VOTE_DURATION_MS,
  NIGHT_DURATION_MS,
  type WerewolfState,
} from './core';
import { werewolfMiniGame } from './bot';
import * as pureIndex from './index';

function makePlayers(count: number, isBot = false): PlayerSlot[] {
  return Array.from({ length: count }, (_, idx) => ({
    playerId: `p${idx + 1}`,
    nickname: `Warga${idx + 1}`,
    avatarConfig: '{}',
    isBot,
    botDifficulty: isBot ? (['easy', 'medium', 'hard'][idx % 3] as 'easy' | 'medium' | 'hard') : undefined,
    seatIndex: idx,
  }));
}

describe('@arenaverse/game-werewolf-mini', () => {
  it('exports pure TS modules only and never re-exports client', () => {
    expect(pureIndex.werewolfMiniGame.id).toBe('werewolf-mini');
    expect(pureIndex.werewolfMiniGame.minPlayers).toBe(5);
    expect(pureIndex.werewolfMiniGame.maxPlayers).toBe(10);
    expect(pureIndex.werewolfMiniGame.profile).toBe('turn-based');
    expect(pureIndex.werewolfMiniGame.tickRateHz).toBe(2);
    expect(pureIndex.werewolfMiniGame.rankedEnabled).toBe(false);
    expect('WerewolfMiniStage' in pureIndex).toBe(false);
  });

  it('scales role counts accurately for 5, 6, 7, 8, and 10 players', () => {
    const cases = [
      { count: 5, wolves: 1, seers: 1, doctors: 1, villagers: 2 },
      { count: 6, wolves: 1, seers: 1, doctors: 1, villagers: 3 },
      { count: 7, wolves: 2, seers: 1, doctors: 1, villagers: 3 },
      { count: 8, wolves: 2, seers: 1, doctors: 1, villagers: 4 },
      { count: 10, wolves: 2, seers: 1, doctors: 1, villagers: 6 },
    ];

    for (const c of cases) {
      const state = werewolfMiniGame.createInitialState(
        makePlayers(c.count),
        { seed: 100 + c.count, locale: 'id', mode: 'party' },
        0,
      );
      expect(state.players.filter((p) => p.role === 'werewolf')).toHaveLength(c.wolves);
      expect(state.players.filter((p) => p.role === 'seer')).toHaveLength(c.seers);
      expect(state.players.filter((p) => p.role === 'doctor')).toHaveLength(c.doctors);
      expect(state.players.filter((p) => p.role === 'villager')).toHaveLength(c.villagers);
    }
  });

  it('strictly isolates secret roles, packmates, seerReports, and nightActions', () => {
    const state = werewolfMiniGame.createInitialState(
      makePlayers(7),
      { seed: 42, locale: 'id', mode: 'party' },
      1000,
    );
    const wolves = state.players.filter((p) => p.role === 'werewolf');
    const seer = state.players.find((p) => p.role === 'seer')!;
    const doctor = state.players.find((p) => p.role === 'doctor')!;
    const villager = state.players.find((p) => p.role === 'villager')!;

    // Submit partial night action (wolf targets villager) before projecting
    const afterWolfAct = werewolfMiniGame.applyAction(
      state,
      wolves[0].playerId,
      { type: 'NIGHT_ACT', targetId: villager.playerId },
      1500,
    );

    const vVillager = werewolfMiniGame.projectStateForPlayer(afterWolfAct, villager.playerId);
    const vWolf0 = werewolfMiniGame.projectStateForPlayer(afterWolfAct, wolves[0].playerId);
    const vSeer = werewolfMiniGame.projectStateForPlayer(afterWolfAct, seer.playerId);
    const vDoctor = werewolfMiniGame.projectStateForPlayer(afterWolfAct, doctor.playerId);
    const vSpec = werewolfMiniGame.projectStateForPlayer(afterWolfAct, null);

    // Villager sees ONLY own role, no packmates, no seerReports, no nightActions
    expect(vVillager.myRole).toBe('villager');
    expect(vVillager.packmateIds).toEqual([]);
    expect(vVillager.seerReports).toEqual([]);
    expect(vVillager.myNightTargetId).toBeNull();
    expect('nightActions' in vVillager).toBe(false);
    expect(vVillager.players.every((p) => p.revealedRole === null)).toBe(true);

    // Werewolf sees packmate ID only
    expect(vWolf0.myRole).toBe('werewolf');
    expect(vWolf0.packmateIds).toEqual([wolves[1].playerId]);
    expect(vWolf0.seerReports).toEqual([]);
    expect(vWolf0.myNightTargetId).toBe(villager.playerId);

    // Seer & Doctor never see packmates or wolf's pending target
    expect(vSeer.packmateIds).toEqual([]);
    expect(vSeer.myNightTargetId).toBeNull();
    expect(vDoctor.packmateIds).toEqual([]);
    expect(vDoctor.myNightTargetId).toBeNull();

    // Spectator sees no role, no packmates, no seerReports
    expect(vSpec.myRole).toBeNull();
    expect(vSpec.packmateIds).toEqual([]);
    expect(vSpec.seerReports).toEqual([]);
    expect(vSpec.players.every((p) => p.revealedRole === null)).toBe(true);
  });

  it('prevents night death when Doctor protects the attacked player and records private Seer report', () => {
    let state = werewolfMiniGame.createInitialState(
      makePlayers(6),
      { seed: 77, locale: 'id', mode: 'party' },
      0,
    );
    const wolf = state.players.find((p) => p.role === 'werewolf')!;
    const seer = state.players.find((p) => p.role === 'seer')!;
    const doctor = state.players.find((p) => p.role === 'doctor')!;
    const villager = state.players.find((p) => p.role === 'villager')!;

    state = werewolfMiniGame.applyAction(state, wolf.playerId, { type: 'NIGHT_ACT', targetId: villager.playerId }, 1000);
    state = werewolfMiniGame.applyAction(state, seer.playerId, { type: 'NIGHT_ACT', targetId: wolf.playerId }, 1200);
    state = werewolfMiniGame.applyAction(state, doctor.playerId, { type: 'NIGHT_ACT', targetId: villager.playerId }, 1400);

    // Early resolution triggered once all 3 active night roles submitted
    expect(state.phase).toBe('dawn_reveal');
    expect(state.lastNightSaved).toBe(true);
    expect(state.lastNightKilledId).toBeNull();
    expect(state.dawnMessage).toContain('Tabib menyelamatkan');
    expect(state.players.every((p) => p.alive)).toBe(true);

    // Seer sees private report; villager & wolf do NOT
    const seerView = werewolfMiniGame.projectStateForPlayer(state, seer.playerId);
    expect(seerView.seerReports).toHaveLength(1);
    expect(seerView.seerReports[0].playerId).toBe(wolf.playerId);
    expect(seerView.seerReports[0].isWerewolf).toBe(true);

    expect(werewolfMiniGame.projectStateForPlayer(state, villager.playerId).seerReports).toEqual([]);
    expect(werewolfMiniGame.projectStateForPlayer(state, wolf.playerId).seerReports).toEqual([]);
  });

  it('kills target on night when unprotected and lets Village win when Werewolf is voted out', () => {
    let state = werewolfMiniGame.createInitialState(
      makePlayers(5),
      { seed: 21, locale: 'id', mode: 'party' },
      0,
    );
    const wolf = state.players.find((p) => p.role === 'werewolf')!;
    const seer = state.players.find((p) => p.role === 'seer')!;
    const doctor = state.players.find((p) => p.role === 'doctor')!;
    const villagers = state.players.filter((p) => p.role === 'villager');

    // Wolf kills villagers[0], doctor protects self
    state = werewolfMiniGame.applyAction(state, wolf.playerId, { type: 'NIGHT_ACT', targetId: villagers[0].playerId }, 500);
    state = werewolfMiniGame.applyAction(state, seer.playerId, { type: 'NIGHT_ACT', targetId: wolf.playerId }, 600);
    state = werewolfMiniGame.applyAction(state, doctor.playerId, { type: 'NIGHT_ACT', targetId: doctor.playerId }, 700);

    expect(state.phase).toBe('dawn_reveal');
    expect(state.lastNightKilledId).toBe(villagers[0].playerId);
    expect(state.dawnMessage).toContain('disergap semalam');

    // Dawn expires -> day_discuss
    state = werewolfMiniGame.tick!(state, DAWN_REVEAL_DURATION_MS, 700 + DAWN_REVEAL_DURATION_MS);
    expect(state.phase).toBe('day_discuss');

    // Majority skips discussion -> day_vote
    const now1 = 700 + DAWN_REVEAL_DURATION_MS + 1000;
    state = werewolfMiniGame.applyAction(state, seer.playerId, { type: 'SKIP_DISCUSS' }, now1);
    state = werewolfMiniGame.applyAction(state, doctor.playerId, { type: 'SKIP_DISCUSS' }, now1);
    state = werewolfMiniGame.applyAction(state, villagers[1].playerId, { type: 'SKIP_DISCUSS' }, now1);
    expect(state.phase).toBe('day_vote');

    // All alive non-wolves vote wolf out
    state = werewolfMiniGame.applyAction(state, seer.playerId, { type: 'VOTE_LYNCH', targetId: wolf.playerId }, now1 + 500);
    state = werewolfMiniGame.applyAction(state, doctor.playerId, { type: 'VOTE_LYNCH', targetId: wolf.playerId }, now1 + 500);
    state = werewolfMiniGame.applyAction(state, villagers[1].playerId, { type: 'VOTE_LYNCH', targetId: wolf.playerId }, now1 + 500);
    state = werewolfMiniGame.applyAction(state, wolf.playerId, { type: 'VOTE_LYNCH', targetId: villagers[1].playerId }, now1 + 500);

    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('village');
    const outcome = werewolfMiniGame.getOutcome(state)!;
    expect(outcome).not.toBeNull();
    expect(outcome.matchSummary.winnerTeam).toBe('village');

    // Once finished, all roles are revealed
    const finalView = werewolfMiniGame.projectStateForPlayer(state, null);
    expect(finalView.players.every((p) => p.revealedRole !== null)).toBe(true);
  });

  it('produces no elimination on an exact tie vote during day_vote', () => {
    let state = werewolfMiniGame.createInitialState(
      makePlayers(5),
      { seed: 55, locale: 'en', mode: 'party' },
      0,
    );
    const [p1, p2, p3, p4] = state.players;
    // Place directly into day_vote with 4 alive players
    const voteState: WerewolfState = {
      ...state,
      phase: 'day_vote',
      players: state.players.map((p, idx) => (idx === 4 ? { ...p, alive: false } : p)),
      phaseRemainingMs: DAY_VOTE_DURATION_MS,
      phaseDurationMs: DAY_VOTE_DURATION_MS,
      phaseEndsAt: DAY_VOTE_DURATION_MS,
    };

    let next = werewolfMiniGame.applyAction(voteState, p1.playerId, { type: 'VOTE_LYNCH', targetId: p2.playerId }, 1000);
    next = werewolfMiniGame.applyAction(next, p2.playerId, { type: 'VOTE_LYNCH', targetId: p1.playerId }, 1000);
    next = werewolfMiniGame.applyAction(next, p3.playerId, { type: 'VOTE_LYNCH', targetId: p2.playerId }, 1000);
    next = werewolfMiniGame.applyAction(next, p4.playerId, { type: 'VOTE_LYNCH', targetId: p1.playerId }, 1000);

    expect(next.phase).toBe('night');
    expect(next.round).toBe(2);
    expect(next.lastDayWasTie).toBe(true);
    expect(next.lastDayEliminatedId).toBeNull();
    expect(next.players.filter((p) => p.alive)).toHaveLength(4);
  });

  it('declares Werewolves winners when aliveWerewolves >= aliveNonWerewolves', () => {
    const base = werewolfMiniGame.createInitialState(
      makePlayers(5),
      { seed: 88, locale: 'id', mode: 'party' },
      0,
    );
    const wolf = base.players.find((p) => p.role === 'werewolf')!;
    const nonWolves = base.players.filter((p) => p.role !== 'werewolf');

    // Only 1 wolf and 2 non-wolves left -> wolf kills one at night -> 1 vs 1 -> Werewolf wins after dawn
    let state: WerewolfState = {
      ...base,
      players: base.players.map((p) =>
        p.playerId === wolf.playerId ||
        p.playerId === nonWolves[0].playerId ||
        p.playerId === nonWolves[1].playerId
          ? p
          : { ...p, alive: false, eliminatedRound: 1 },
      ),
      phase: 'night',
      phaseRemainingMs: NIGHT_DURATION_MS,
      phaseDurationMs: NIGHT_DURATION_MS,
      phaseEndsAt: NIGHT_DURATION_MS,
    };

    // Submit actions for alive active roles
    for (const p of state.players.filter((x) => x.alive && x.role !== 'villager')) {
      const targetId =
        p.role === 'werewolf'
          ? nonWolves[0].playerId
          : p.role === 'seer'
            ? wolf.playerId
            : nonWolves[1].playerId;
      state = werewolfMiniGame.applyAction(state, p.playerId, { type: 'NIGHT_ACT', targetId }, 500);
    }

    expect(state.phase).toBe('dawn_reveal');
    state = werewolfMiniGame.tick!(state, DAWN_REVEAL_DURATION_MS, 500 + DAWN_REVEAL_DURATION_MS);
    expect(state.phase).toBe('finished');
    expect(state.winnerTeam).toBe('werewolves');
  });

  it('throttles tick updates to 1Hz boundaries', () => {
    const state = werewolfMiniGame.createInitialState(
      makePlayers(5),
      { seed: 12, locale: 'id', mode: 'party' },
      1000,
    );
    // 250ms elapsed -> still ceil(19750/1000) === 20 === ceil(20000/1000) -> same reference
    const t1 = werewolfMiniGame.tick!(state, 250, 1250);
    expect(t1).toBe(state);

    // 1050ms elapsed -> ceil(18950/1000) === 19 -> new state emitted
    const t2 = werewolfMiniGame.tick!(state, 800, 2050);
    expect(t2).not.toBe(state);
    expect(Math.ceil(t2.phaseRemainingMs / 1000)).toBe(19);
  });

  it('completes a full 6-bot match cleanly to finished outcome', () => {
    const rng = createMulberry32(2026);
    let nowMs = 0;
    let state = werewolfMiniGame.createInitialState(
      makePlayers(6, true),
      { seed: 2026, locale: 'id', mode: 'party' },
      nowMs,
    );

    let guard = 0;
    while (state.phase !== 'finished' && guard < 200) {
      guard += 1;

      if (state.phase === 'dawn_reveal') {
        nowMs += DAWN_REVEAL_DURATION_MS;
        state = werewolfMiniGame.tick!(state, DAWN_REVEAL_DURATION_MS, nowMs);
        continue;
      }

      let acted = false;
      for (const p of state.players) {
        if (!p.alive) continue;
        const view = werewolfMiniGame.projectStateForPlayer(state, p.playerId);
        const action = werewolfMiniGame.computeBotAction(
          view,
          p.playerId,
          p.botDifficulty ?? 'medium',
          rng,
          nowMs,
        );
        if (action) {
          const prevPhase: WerewolfState['phase'] = state.phase;
          const next: WerewolfState = werewolfMiniGame.applyAction(state, p.playerId, action, nowMs);
          if (next !== state) {
            state = next;
            acted = true;
            if (state.phase !== prevPhase) break;
          }
        }
      }

      if (!acted) {
        const advanceMs =
          state.phase === 'day_discuss'
            ? DAY_DISCUSS_DURATION_MS
            : state.phase === 'day_vote'
              ? DAY_VOTE_DURATION_MS
              : NIGHT_DURATION_MS;
        nowMs += advanceMs;
        state = werewolfMiniGame.tick!(state, advanceMs, nowMs);
      } else {
        nowMs += 500;
      }
    }

    expect(state.phase).toBe('finished');
    expect(state.winnerTeam === 'village' || state.winnerTeam === 'werewolves').toBe(true);
    const outcome = werewolfMiniGame.getOutcome(state);
    expect(outcome).not.toBeNull();
    expect(outcome!.rankings).toHaveLength(6);
  });
});
