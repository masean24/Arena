import { describe, expect, it } from 'vitest';
import {
  CAFE_GAME_SHELF,
  CITY_ASSETS,
  CITY_DISTRICTS,
  DRAMA_EVENTS,
  JURAGAN_SHIFT_DURATION_SEC,
  SUPPORTER_COSMETICS,
  getCafeGameShelfDef,
  getCafeMenuItemDef,
  getCafeStaffRoleDef,
  getCafeTierDef,
} from '@arenaverse/config';
import {
  applySupporterEntitlement,
  buildPublicSnapshot,
  cleanTable,
  closeDayAndSummarize,
  computeNetWorth,
  createInitialEmpire,
  declineDuel,
  formatRupiah,
  getActiveBranch,
  getEffectiveGameUnlockCost,
  getEffectiveRestockCost,
  getTotalDailyPassiveIncome,
  hasAsset,
  hireOrUpgradeStaff,
  purchaseCityAsset,
  renameCafe,
  resolveDramaChoice,
  resolveDuelOutcome,
  resolveStaffDuel,
  restockMenu,
  serveGuest,
  startBrewOrder,
  startNextDay,
  switchActiveBranch,
  tickCafeShift,
  toggleSupporterCosmetic,
  unlockCityBranch,
  unlockGameOnShelf,
  unlockMenuItem,
  upgradeBranchTier,
} from './engine';

function seqRng(values: number[]): () => number {
  let i = 0;
  return () => {
    const val = values[i % values.length];
    i += 1;
    return val;
  };
}

describe('Juragan Meja Engine', () => {
  it('creates initial empire with starter stock, games, menu, and lively Table 0 guest', () => {
    const state = createInitialEmpire('Kopi Santuy', 'jm-abc12');
    expect(state.version).toBe(1);
    expect(state.cafeName).toBe('Kopi Santuy');
    expect(state.cafeCode).toBe('JM-ABC12');
    expect(state.day).toBe(1);
    expect(state.phase).toBe('open');
    expect(state.cash).toBe(150000);
    expect(state.reputation).toBe(4.1);
    expect(state.activeBranchId).toBe('kampus');
    expect(state.branches).toHaveLength(1);
    expect(state.branches[0].tier).toBe(1);
    expect(state.branches[0].menuStock).toEqual({
      'kopi-tubruk': 8,
      'es-teh': 10,
      'indomie-telor': 6,
    });
    expect(state.unlockedGameIds).toEqual(['domino-gaple', 'warmup-blitz']);
    expect(state.unlockedMenuIds).toEqual(['kopi-tubruk', 'es-teh', 'indomie-telor']);
    expect(state.activeGuests).toHaveLength(1);
    expect(state.activeGuests[0].tableId).toBe(0);
    expect(state.activeGuests[0].status).toBe('waiting_order');
    expect(formatRupiah(150000)).toBe('Rp 150.000');
  });

  it('handles renameCafe validation and trimming', () => {
    const state = createInitialEmpire();
    const bad = renameCafe(state, ' ');
    expect(bad.ok).toBe(false);
    expect(bad.state.cafeName).toBe(state.cafeName);

    const good = renameCafe(state, '  Warung   Juara  ');
    expect(good.ok).toBe(true);
    expect(good.state.cafeName).toBe('Warung Juara');
  });

  it('completes full brewing, serving, playing finish, and table cleaning cycle', () => {
    const init = createInitialEmpire();
    const guestId = init.activeGuests[0].id;
    const prevStock = getActiveBranch(init).menuStock['kopi-tubruk'];

    const brewRes = startBrewOrder(init, guestId);
    expect(brewRes.ok).toBe(true);
    expect(brewRes.state.brewQueue).toHaveLength(1);
    expect(brewRes.state.activeGuests[0].status).toBe('brewing');
    expect(getActiveBranch(brewRes.state).menuStock['kopi-tubruk']).toBe(prevStock - 1);

    // Advance past kopi-tubruk brew time (2.2s)
    const afterBrew = tickCafeShift(brewRes.state, 3, seqRng([0.9]));
    expect(afterBrew.brewQueue[0].ready).toBe(true);
    expect(afterBrew.activeGuests[0].status).toBe('ready');

    const serveRes = serveGuest(afterBrew, guestId);
    expect(serveRes.ok).toBe(true);
    expect(serveRes.state.cash).toBeGreaterThan(afterBrew.cash);
    expect(getActiveBranch(serveRes.state).dayOrdersServed).toBe(1);
    expect(getActiveBranch(serveRes.state).dayRevenue).toBeGreaterThan(0);
    expect(serveRes.state.activeGuests[0].status).toBe('playing');

    // Finish playing session with rng < 0.45 so table becomes dirty
    const afterPlay = tickCafeShift(serveRes.state, 20, seqRng([0.1]));
    expect(afterPlay.dirtyTableIds).toContain(0);

    const cashBeforeClean = afterPlay.cash;
    const cleanRes = cleanTable(afterPlay, 0);
    expect(cleanRes.ok).toBe(true);
    expect(cleanRes.state.dirtyTableIds).not.toContain(0);
    expect(cleanRes.state.cash).toBe(cashBeforeClean + 2000);
  });

  it('guards startBrewOrder safely when menu item is out of stock', () => {
    let state = createInitialEmpire();
    const guest = state.activeGuests[0];
    state = {
      ...state,
      branches: state.branches.map((b) => ({
        ...b,
        menuStock: { ...b.menuStock, [guest.menuId]: 0 },
      })),
    };

    const res = startBrewOrder(state, guest.id);
    expect(res.ok).toBe(false);
    expect(res.outOfStock).toBe(true);
    expect(res.error).toBeTruthy();
    expect(res.state.brewQueue).toHaveLength(0);
    expect(res.state.activeGuests[0].status).toBe('waiting_order');
  });

  it('drops patience to zero, loses guest, and lowers reputation without going below 1.0', () => {
    let state = createInitialEmpire();
    state = {
      ...state,
      reputation: 1.03,
      activeGuests: [
        {
          ...state.activeGuests[0],
          patience: 5,
          maxPatienceSec: 20,
        },
      ],
      nextSpawnInSec: 999,
    };

    const after = tickCafeShift(state, 10, seqRng([0.5]));
    expect(after.activeGuests).toHaveLength(0);
    expect(getActiveBranch(after).dayLostGuests).toBe(1);
    expect(after.reputation).toBe(1.0);
  });

  it('automates brewing with Barista and speeds up brew time', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 500000 };
    const hire = hireOrUpgradeStaff(state, 'barista');
    expect(hire.ok).toBe(true);
    expect(getActiveBranch(hire.state).staff[0].role).toBe('barista');

    // kopi-tubruk takes 2.2s base; lv1 barista speed = 1.55x -> ready in ~1.42s
    const afterTick = tickCafeShift(hire.state, 1.6, seqRng([0.5]));
    expect(afterTick.brewQueue).toHaveLength(1);
    expect(afterTick.brewQueue[0].ready).toBe(true);
    expect(afterTick.activeGuests[0].status).toBe('ready');
  });

  it('automates serving ready orders and cleaning dirty tables with Pelayan', () => {
    let state = createInitialEmpire();
    state = {
      ...state,
      cash: 500000,
      dirtyTableIds: [1],
    };
    const hire = hireOrUpgradeStaff(state, 'pelayan');
    expect(hire.ok).toBe(true);

    const guestId = hire.state.activeGuests[0].id;
    const brew = startBrewOrder(hire.state, guestId);
    expect(brew.ok).toBe(true);

    const after = tickCafeShift(brew.state, 3, seqRng([0.9]));
    expect(after.activeGuests[0].status).toBe('playing');
    expect(getActiveBranch(after).dayOrdersServed).toBe(1);
    expect(after.dirtyTableIds).toHaveLength(0);
    expect(after.cash).toBeGreaterThan(brew.state.cash);
  });

  it('upgrades a branch through all 4 tiers and enforces max tier guard', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 5_000_000 };

    for (const expectedTier of [2, 3, 4] as const) {
      const beforeCash = state.cash;
      const cost = getCafeTierDef(expectedTier).upgradeCost;
      const res = upgradeBranchTier(state);
      expect(res.ok).toBe(true);
      state = res.state;
      expect(getActiveBranch(state).tier).toBe(expectedTier);
      expect(state.cash).toBe(beforeCash - cost);
    }

    const overflow = upgradeBranchTier(state);
    expect(overflow.ok).toBe(false);
    expect(getActiveBranch(overflow.state).tier).toBe(4);
  });

  it('unlocks all 18 shelf games with tier gating and ruko-gudang 20% discount', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 10_000_000 };

    // Tier 1 cannot unlock Tier 2 game
    const earlyFail = unlockGameOnShelf(state, 'chess-classic');
    expect(earlyFail.ok).toBe(false);

    // Purchase ruko-gudang and check 20% discount
    const baseChessCost = getCafeGameShelfDef('chess-classic')!.unlockCost;
    expect(getEffectiveGameUnlockCost(state, 'chess-classic')).toBe(baseChessCost);
    state = purchaseCityAsset(state, 'ruko-gudang').state;
    expect(getEffectiveGameUnlockCost(state, 'chess-classic')).toBe(Math.round(baseChessCost * 0.8));

    // Upgrade to Tier 4 so all 18 games are eligible
    state = upgradeBranchTier(state).state;
    state = upgradeBranchTier(state).state;
    state = upgradeBranchTier(state).state;

    for (const game of CAFE_GAME_SHELF) {
      if (state.unlockedGameIds.includes(game.gameId)) continue;
      const cashBefore = state.cash;
      const expectedCost = Math.round(game.unlockCost * 0.8);
      const res = unlockGameOnShelf(state, game.gameId);
      expect(res.ok).toBe(true);
      state = res.state;
      expect(state.cash).toBe(cashBefore - expectedCost);
    }
    expect(state.unlockedGameIds).toHaveLength(18);
  });

  it('unlocks menu items and applies mesin-roastery 25% restock discount', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 2_000_000 };

    const gorengan = getCafeMenuItemDef('gorengan')!;
    const unlock = unlockMenuItem(state, 'gorengan');
    expect(unlock.ok).toBe(true);
    state = unlock.state;
    expect(state.unlockedMenuIds).toContain('gorengan');
    expect(getActiveBranch(state).menuStock.gorengan).toBe(gorengan.restockBatch);

    const baseRestock = gorengan.restockCost;
    expect(getEffectiveRestockCost(state, 'gorengan')).toBe(baseRestock);

    state = purchaseCityAsset(state, 'mesin-roastery').state;
    const discounted = Math.round(baseRestock * 0.75);
    expect(getEffectiveRestockCost(state, 'gorengan')).toBe(discounted);

    const beforeCash = state.cash;
    const beforeStock = getActiveBranch(state).menuStock.gorengan;
    const restocked = restockMenu(state, 'gorengan');
    expect(restocked.ok).toBe(true);
    expect(restocked.state.cash).toBe(beforeCash - discounted);
    expect(getActiveBranch(restocked.state).menuStock.gorengan).toBe(
      beforeStock + gorengan.restockBatch,
    );
  });

  it('hires, upgrades to level 3, and unlocks second staff slot at Tier 3', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 3_000_000 };
    const roleDef = getCafeStaffRoleDef('barista');

    // Hire lv1
    let res = hireOrUpgradeStaff(state, 'barista');
    expect(res.ok).toBe(true);
    state = res.state;
    expect(getActiveBranch(state).staff).toHaveLength(1);
    expect(getActiveBranch(state).staff[0].level).toBe(1);

    // Upgrade lv1 -> lv2 -> lv3
    res = hireOrUpgradeStaff(state, 'barista');
    expect(res.ok).toBe(true);
    expect(getActiveBranch(res.state).staff[0].level).toBe(2);

    res = hireOrUpgradeStaff(res.state, 'barista');
    expect(res.ok).toBe(true);
    expect(getActiveBranch(res.state).staff[0].level).toBe(3);

    // At Tier 1 maxStaffPerRole is 1, so further hire/upgrade fails
    const capped = hireOrUpgradeStaff(res.state, 'barista');
    expect(capped.ok).toBe(false);

    // Upgrade branch to Tier 3 -> maxStaffPerRole becomes 2
    state = upgradeBranchTier(res.state).state;
    state = upgradeBranchTier(state).state;
    const secondHire = hireOrUpgradeStaff(state, 'barista');
    expect(secondHire.ok).toBe(true);
    expect(getActiveBranch(secondHire.state).staff.filter((s) => s.role === 'barista')).toHaveLength(2);
    expect(secondHire.state.cash).toBe(state.cash - roleDef.hireCost);
  });

  it('unlocks city branches with requirements, switches cleanly, and earns passive income', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 10_000_000 };

    // Cannot unlock alun-alun (requires 2 branches or Tier 2) while at 1 branch Tier 1
    expect(unlockCityBranch(state, 'alun-alun').ok).toBe(false);

    // Upgrade kampus to Tier 2
    state = upgradeBranchTier(state).state;
    const unlockAlun = unlockCityBranch(state, 'alun-alun');
    expect(unlockAlun.ok).toBe(true);
    state = unlockAlun.state;
    expect(state.branches).toHaveLength(2);

    // Add transient state before switching
    state = { ...state, dirtyTableIds: [0], brewQueue: [{ id: 'b1', guestId: 'g1', tableId: 0, menuId: 'kopi-tubruk', elapsedSec: 1, durationSec: 2, ready: false }] };
    const cashBeforeSwitch = state.cash;
    const switched = switchActiveBranch(state, 'alun-alun');
    expect(switched.ok).toBe(true);
    state = switched.state;
    expect(state.activeBranchId).toBe('alun-alun');
    expect(state.dirtyTableIds).toHaveLength(0);
    expect(state.brewQueue).toHaveLength(0);
    expect(state.cash).toBe(cashBeforeSwitch);
    expect(state.activeGuests).toHaveLength(1);

    // Kampus (Tier 2) now generates passive income
    const passive = getTotalDailyPassiveIncome(state);
    expect(passive).toBeGreaterThan(0);

    const closed = closeDayAndSummarize(state, seqRng([0.2, 0.5, 0.8]));
    expect(closed.phase).toBe('night');
    expect(closed.dailySummary).not.toBeNull();
    expect(closed.dailySummary!.branchPassiveIncome).toBe(passive);
    expect(closed.dailySummary!.newReviews.length).toBeGreaterThanOrEqual(2);

    const nextDay = startNextDay(closed);
    expect(nextDay.day).toBe(2);
    expect(nextDay.phase).toBe('open');
    expect(nextDay.dailySummary).toBeNull();
    expect(nextDay.activeGuests).toHaveLength(1);
  });

  it('purchases all 6 city assets, gates blackout choice on genset-senyap, and applies daily bonuses', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 10_000_000 };

    const blackout = DRAMA_EVENTS.find((e) => e.id === 'mati-lampu-hujan')!;
    const withBlackout: typeof state = {
      ...state,
      pendingEvent: {
        eventId: blackout.id,
        speaker: blackout.speaker,
        npcId: blackout.npcId,
        emoji: blackout.emoji,
        title: { ...blackout.title },
        dialogue: { ...blackout.dialogue },
        choices: blackout.choices.map((c) => ({ ...c })),
      },
    };

    // Without genset-senyap, choice is rejected
    const blocked = resolveDramaChoice(withBlackout, 'nyalakan-genset');
    expect(blocked.ok).toBe(false);

    // Buy all 6 city assets
    for (const asset of CITY_ASSETS) {
      const res = purchaseCityAsset(state, asset.id);
      expect(res.ok).toBe(true);
      state = res.state;
      expect(hasAsset(state, asset.id)).toBe(true);
    }
    expect(state.assets).toHaveLength(6);

    // Duplicate purchase blocked
    expect(purchaseCityAsset(state, 'genset-senyap').ok).toBe(false);

    // With genset-senyap, choice succeeds
    const withAssetAndEvent = { ...state, pendingEvent: withBlackout.pendingEvent };
    const allowed = resolveDramaChoice(withAssetAndEvent, 'nyalakan-genset');
    expect(allowed.ok).toBe(true);
    expect(allowed.state.pendingEvent).toBeNull();
    expect(allowed.state.cash).toBe(state.cash + 55000);

    // Close day accumulates all asset passive incomes and rating bonuses
    const totalAssetIncome = CITY_ASSETS.reduce((s, a) => s + a.dailyIncome, 0);
    const closed = closeDayAndSummarize(allowed.state, seqRng([0.3]));
    expect(closed.dailySummary!.assetPassiveIncome).toBe(totalAssetIncome);
    expect(closed.reputation).toBeGreaterThan(allowed.state.reputation);
  });

  it('triggers drama event around ~32s and resolves choice effects + affinity', () => {
    let state = createInitialEmpire();
    const after32 = tickCafeShift(state, 33, seqRng([0.0]));
    expect(after32.dayDramaTriggered).toBe(true);
    expect(after32.pendingEvent).not.toBeNull();

    // Shift pauses while pendingEvent is active
    const frozen = tickCafeShift(after32, 10, seqRng([0.5]));
    expect(frozen.shiftElapsedSec).toBe(after32.shiftElapsedSec);

    const chosen = after32.pendingEvent!.choices[0];
    const cashBefore = after32.cash;
    const resolved = resolveDramaChoice(after32, chosen.id);
    expect(resolved.ok).toBe(true);
    expect(resolved.state.pendingEvent).toBeNull();
    expect(resolved.state.eventHistoryIds).toContain(after32.pendingEvent!.eventId);
    expect(resolved.state.recentReviews).toHaveLength(1);
    expect(resolved.state.cash).toBe(Math.max(0, cashBefore + (chosen.effect.cashDelta ?? 0)));
  });

  it('triggers duel around ~68s and handles player win, loss consolation, and decline', () => {
    let state = createInitialEmpire();
    state = { ...state, shiftElapsedSec: 65, dayDramaTriggered: true, cash: 200000 };

    const withDuel = tickCafeShift(state, 4, seqRng([0.2]));
    expect(withDuel.dayDuelTriggered).toBe(true);
    expect(withDuel.pendingDuel).not.toBeNull();

    const duel = withDuel.pendingDuel!;
    const won = resolveDuelOutcome(withDuel, true);
    expect(won.pendingDuel).toBeNull();
    expect(won.duelsPlayed).toBe(1);
    expect(won.duelsWon).toBe(1);
    expect(won.cash).toBe(withDuel.cash + duel.rewardCash);

    const lost = resolveDuelOutcome(withDuel, false);
    expect(lost.pendingDuel).toBeNull();
    expect(lost.duelsPlayed).toBe(1);
    expect(lost.duelsWon).toBe(0);
    expect(lost.cash).toBe(withDuel.cash - Math.round(duel.stakeCash * 0.4));

    const declined = declineDuel(withDuel);
    expect(declined.pendingDuel).toBeNull();
    expect(declined.reputation).toBeCloseTo(withDuel.reputation - 0.02, 2);
  });

  it('resolves jagoan staff duels using level win-rate thresholds', () => {
    let state = createInitialEmpire();
    state = {
      ...state,
      cash: 1_500_000,
      shiftElapsedSec: 65,
      dayDramaTriggered: true,
    };
    const withDuel = tickCafeShift(state, 4, seqRng([0.2]));
    expect(withDuel.pendingDuel).not.toBeNull();

    // Fails cleanly when no jagoan hired
    expect(resolveStaffDuel(withDuel, () => 0.1).ok).toBe(false);

    // Hire lv1 jagoan (55% win rate)
    let hired = hireOrUpgradeStaff(withDuel, 'jagoan').state;
    const lv1Win = resolveStaffDuel(hired, () => 0.54);
    expect(lv1Win.ok).toBe(true);
    expect(lv1Win.won).toBe(true);
    expect(lv1Win.staffName).toBeTruthy();

    const lv1Loss = resolveStaffDuel(hired, () => 0.56);
    expect(lv1Loss.ok).toBe(true);
    expect(lv1Loss.won).toBe(false);

    // Upgrade to lv2 (72%) -> 0.70 wins
    hired = hireOrUpgradeStaff(hired, 'jagoan').state;
    expect(resolveStaffDuel(hired, () => 0.7).won).toBe(true);

    // Upgrade to lv3 (88%) -> 0.85 wins, 0.90 loses
    hired = hireOrUpgradeStaff(hired, 'jagoan').state;
    expect(resolveStaffDuel(hired, () => 0.85).won).toBe(true);
    expect(resolveStaffDuel(hired, () => 0.9).won).toBe(false);
  });

  it('applies supporter entitlements and toggles cosmetics safely', () => {
    const base = createInitialEmpire();
    // Non-supporter cannot toggle cosmetics
    expect(toggleSupporterCosmetic(base, 'kucing-oren').ok).toBe(false);

    const supporter = applySupporterEntitlement(base, {
      isSupporter: true,
      donorName: 'Sultan Kopi',
    });
    expect(supporter.supporter.isSupporter).toBe(true);
    expect(supporter.supporter.donorName).toBe('Sultan Kopi');
    expect(supporter.supporter.unlockedCosmetics).toHaveLength(SUPPORTER_COSMETICS.length);
    expect(supporter.supporter.enabledCosmetics).toContain('kucing-oren');

    const toggledOff = toggleSupporterCosmetic(supporter, 'kucing-oren');
    expect(toggledOff.ok).toBe(true);
    expect(toggledOff.state.supporter.enabledCosmetics).not.toContain('kucing-oren');

    const toggledOn = toggleSupporterCosmetic(toggledOff.state, 'kucing-oren');
    expect(toggledOn.ok).toBe(true);
    expect(toggledOn.state.supporter.enabledCosmetics).toContain('kucing-oren');
  });

  it('computes net worth accurately and builds public snapshots', () => {
    let state = createInitialEmpire('Arena Brew', 'jm-xyz99');
    state = { ...state, cash: 2_000_000 };
    state = upgradeBranchTier(state).state;
    state = unlockCityBranch(state, 'alun-alun').state;
    state = purchaseCityAsset(state, 'motor-kurir').state;
    state = unlockGameOnShelf(state, 'congklak').state;
    state = applySupporterEntitlement(state, { isSupporter: true, donorName: 'Budi' });

    const expectedNetWorth =
      state.cash +
      getCafeTierDef(2).upgradeCost +
      CITY_DISTRICTS.find((d) => d.id === 'alun-alun')!.unlockCost +
      CITY_ASSETS.find((a) => a.id === 'motor-kurir')!.cost +
      getCafeGameShelfDef('congklak')!.unlockCost;

    expect(computeNetWorth(state)).toBe(expectedNetWorth);

    const snap = buildPublicSnapshot(state, 'JuraganBudi');
    expect(snap.cafeCode).toBe('JM-XYZ99');
    expect(snap.cafeName).toBe('Arena Brew');
    expect(snap.ownerNickname).toBe('JuraganBudi');
    expect(snap.branchCount).toBe(2);
    expect(snap.assetCount).toBe(1);
    expect(snap.unlockedGamesCount).toBe(3);
    expect(snap.netWorth).toBe(expectedNetWorth);
    expect(snap.isSupporter).toBe(true);
    expect(snap.enabledCosmetics).toContain('wall-of-fame');
  });

  it('auto-closes shift at shiftDurationSec and floors cash at 0 on high expenses', () => {
    let state = createInitialEmpire();
    state = { ...state, cash: 1000 };
    const closed = tickCafeShift(state, JURAGAN_SHIFT_DURATION_SEC, seqRng([0.5]));
    expect(closed.phase).toBe('night');
    expect(closed.dailySummary).not.toBeNull();
    expect(closed.cash).toBe(0);
    expect(closed.dailySummary!.rentExpense).toBe(25000);
  });
});
