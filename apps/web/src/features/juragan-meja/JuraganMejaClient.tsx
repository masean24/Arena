'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import {
  BRANCH_MANAGER_DAILY_WAGE,
  BRANCH_MANAGER_HIRE_COST,
  BRANCH_MANAGER_PASSIVE_MULT,
  CAFE_GAME_SHELF,
  CAFE_MENU_ITEMS,
  CAFE_STAFF_ROLES,
  CAFE_TIERS,
  CENTRAL_KITCHEN_LEVELS,
  CENTRAL_KITCHEN_PACK_UNITS,
  CITY_ASSETS,
  CITY_REGIONS,
  JURAGAN_FRIEND_TIP_AMOUNT,
  SUPPORTER_COSMETICS,
  formatRupiah,
  getCafeCityDef,
  getCafeDistrictDef,
  getCafeGameShelfDef,
  getCafeMenuItemDef,
  getCafeStaffRoleDef,
  getCafeTierDef,
  getCentralKitchenLevelDef,
  getCityAssetDef,
  getDistrictsForCity,
  getMarketConditionDef,
  type ActiveGuest,
  type CafeCityId,
  type CafeDistrictId,
  type CafeEmpireState,
  type CafePublicSnapshot,
  type SecondFloorRoomType,
  type SupporterCosmeticId,
} from '@arenaverse/config';
import {
  ArrowLeft,
  Building2,
  Check,
  Coffee,
  Copy,
  Crown,
  ExternalLink,
  FastForward,
  Flame,
  Gift,
  HeartHandshake,
  Home,
  Lock,
  Map as MapIcon,
  MapPin,
  Moon,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Star,
  Store,
  Swords,
  Trophy,
  Truck,
  Users,
  UtensilsCrossed,
  Warehouse,
  X,
} from 'lucide-react';
import { useSession } from '@/lib/session';
import {
  applySupporterEntitlement,
  buildPublicSnapshot,
  buildSecondFloorRoom,
  buyPantryBulkStock,
  cleanTable,
  closeDayAndSummarize,
  computeNetWorth,
  createInitialEmpire,
  declineDuel,
  getActiveBranch,
  getEffectiveGameUnlockCost,
  getEffectivePantryPackCost,
  getEffectiveRestockCost,
  getTotalDailyPassiveIncome,
  getTotalSecondFloorRent,
  hasAsset,
  hireBranchManager,
  hireOrUpgradeStaff,
  maintainSecondFloorRoom,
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
  switchActiveCity,
  tickCafeShift,
  toggleCentralKitchenAuto,
  toggleSupporterCosmetic,
  unlockCity,
  unlockCityBranch,
  unlockGameOnShelf,
  unlockMenuItem,
  unlockSecondFloor,
  upgradeBranchTier,
  upgradeCentralKitchen,
} from './engine';
import {
  fetchCafeLeaderboard,
  fetchFriendCafe,
  fetchSupporterStatus,
  fetchWallOfFame,
  loadLocalEmpire,
  redeemSupporterCode,
  resetLocalEmpire,
  saveLocalEmpire,
  syncCafeToEdge,
  visitFriendCafe,
  type WallOfFameEntry,
} from './storage';
import { CafeDiorama25D, type CafeDioramaProps } from './CafeDiorama25D';
import { CityWorldMap25D } from './CityWorldMap25D';
import { SecondFloorPanel } from './SecondFloorPanel';
import { LiveDuelModal } from './LiveDuelModal';
import './juragan-meja.css';

const CafeDiorama3D = dynamic(
  () => import('./CafeDiorama3D').then((m) => m.CafeDiorama3D),
  {
    ssr: false,
    loading: () => <div className="jm-diorama-fallback">Memuat Diorama 3D...</div>,
  },
);

type MainTab = 'kafe' | 'upgrade' | 'kota' | 'sosial' | 'supporter';
type UpgradeSubTab = 'tempat' | 'lantai2' | 'game' | 'menu' | 'staf';
type ViewMode = '2.5d' | '3d';
type SceneView = 'city' | 'interior';
type FloorView = 1 | 2;

interface ToastState {
  msg: string;
  tone: 'info' | 'ok' | 'warn';
}

const SAWERIA_URL = process.env.NEXT_PUBLIC_SAWERIA_URL || 'https://saweria.co';

const TIER_COLORS: Record<1 | 2 | 3 | 4, string> = {
  1: '#C8973C',
  2: '#3CB8B0',
  3: '#1EA876',
  4: '#F0CB7B',
};

function formatClockTime(elapsedSec: number, durationSec: number): string {
  const safeDuration = Math.max(1, durationSec);
  const ratio = Math.max(0, Math.min(1, elapsedSec / safeDuration));
  // 09:00 -> 21:00 (12 café hours)
  const totalMinutes = Math.floor(9 * 60 + ratio * 12 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function JuraganMejaClient() {
  const { nickname, locale, ensureToken, t } = useSession();

  const [state, setState] = useState<CafeEmpireState | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(1);
  const [viewMode, setViewMode] = useState<ViewMode>('2.5d');
  const [sceneView, setSceneView] = useState<SceneView>('city');
  const [floorView, setFloorView] = useState<FloorView>(1);
  const [activeTab, setActiveTab] = useState<MainTab>('kafe');
  const [upgradeSubTab, setUpgradeSubTab] = useState<UpgradeSubTab>('tempat');

  // Inline rename
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  // Duel modal state
  const [liveDuelOpen, setLiveDuelOpen] = useState(false);
  const [duelModalDismissedId, setDuelModalDismissedId] = useState<string | null>(null);

  // Toast
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Reset confirm
  const [confirmReset, setConfirmReset] = useState(false);

  // Social state
  const [leaderboard, setLeaderboard] = useState<CafePublicSnapshot[]>([]);
  const [lbLoading, setLbLoading] = useState(false);
  const [syncingEdge, setSyncingEdge] = useState(false);
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [friendLoading, setFriendLoading] = useState(false);
  const [visitingFriend, setVisitingFriend] = useState<CafePublicSnapshot | null>(null);
  const [friendStars, setFriendStars] = useState(5);
  const [friendReviewText, setFriendReviewText] = useState('');
  const [sendingTip, setSendingTip] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Supporter state
  const [redeemInput, setRedeemInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [wallOfFame, setWallOfFame] = useState<WallOfFameEntry[]>([]);
  const [wofLoading, setWofLoading] = useState(false);

  // Save throttling refs
  const saveTimerRef = useRef<number | null>(null);
  const lastSavedAtMsRef = useRef<number>(0);
  const autoSyncedDayRef = useRef<number | null>(null);
  const stateRef = useRef<CafeEmpireState | null>(null);
  stateRef.current = state;

  const showToast = useCallback((msg: string, tone: ToastState['tone'] = 'info') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const commitState = useCallback((next: CafeEmpireState, immediateSave = true) => {
    setState(next);
    stateRef.current = next;
    if (immediateSave) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      saveLocalEmpire(next);
      lastSavedAtMsRef.current = Date.now();
    } else {
      const now = Date.now();
      if (now - lastSavedAtMsRef.current >= 1500) {
        saveLocalEmpire(next);
        lastSavedAtMsRef.current = now;
      } else if (!saveTimerRef.current) {
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          if (stateRef.current) {
            saveLocalEmpire(stateRef.current);
            lastSavedAtMsRef.current = Date.now();
          }
        }, 1200);
      }
    }
  }, []);

  // Hydrate save from localStorage on mount & silently refresh supporter status
  useEffect(() => {
    const saved = loadLocalEmpire();
    const initial = saved ?? createInitialEmpire();
    setState(initial);
    stateRef.current = initial;
    setHydrated(true);
    if (!saved) {
      saveLocalEmpire(initial);
    }

    let cancelled = false;
    (async () => {
      try {
        const token = await ensureToken();
        if (cancelled || !token) return;
        const res = await fetchSupporterStatus(token, initial.cafeCode);
        if (cancelled || !res.ok || !res.entitlement) return;
        setState((prev) => {
          if (!prev) return prev;
          const updated = applySupporterEntitlement(prev, res.entitlement!);
          saveLocalEmpire(updated);
          return updated;
        });
      } catch {
        // Offline/standalone mode — ignore silently
      }
    })();

    return () => {
      cancelled = true;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live simulation loop (250ms tick)
  useEffect(() => {
    if (!hydrated || !state) return;
    if (
      state.phase !== 'open' ||
      paused ||
      state.pendingEvent ||
      state.pendingDuel ||
      liveDuelOpen ||
      visitingFriend
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      const prev = stateRef.current;
      if (
        !prev ||
        prev.phase !== 'open' ||
        prev.pendingEvent ||
        prev.pendingDuel
      ) {
        return;
      }
      const next = tickCafeShift(prev, 0.25 * speed);
      commitState(next, next.phase === 'night' || Boolean(next.pendingEvent) || Boolean(next.pendingDuel));
    }, 250);

    return () => window.clearInterval(timer);
  }, [
    hydrated,
    paused,
    speed,
    liveDuelOpen,
    visitingFriend,
    state?.phase,
    state?.pendingEvent,
    state?.pendingDuel,
    commitState,
  ]);

  // Auto-sync silently once on closing a day
  useEffect(() => {
    if (!state || state.phase !== 'night' || !state.dailySummary) return;
    if (autoSyncedDayRef.current === state.day) return;
    autoSyncedDayRef.current = state.day;

    let cancelled = false;
    (async () => {
      try {
        const token = await ensureToken();
        if (cancelled || !token) return;
        const snapshot = buildPublicSnapshot(state, nickname);
        await syncCafeToEdge(token, snapshot);
      } catch {
        // Silently ignore offline sync errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state, nickname, ensureToken]);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    try {
      const entries = await fetchCafeLeaderboard();
      setLeaderboard(entries);
    } finally {
      setLbLoading(false);
    }
  }, []);

  const loadWallOfFame = useCallback(async () => {
    setWofLoading(true);
    try {
      const entries = await fetchWallOfFame();
      setWallOfFame(entries);
    } finally {
      setWofLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'sosial') {
      void loadLeaderboard();
    } else if (activeTab === 'supporter') {
      void loadWallOfFame();
    }
  }, [activeTab, loadLeaderboard, loadWallOfFame]);

  // Reset dismissed duel flag whenever a new duel arrives
  useEffect(() => {
    if (!state?.pendingDuel) {
      setDuelModalDismissedId(null);
      setLiveDuelOpen(false);
    }
  }, [state?.pendingDuel?.id, state?.pendingDuel]);

  // Core interactive handlers
  const handleGuestAction = useCallback(
    (guest: ActiveGuest) => {
      const current = stateRef.current;
      if (!current || current.phase !== 'open') return;

      if (guest.status === 'waiting_order') {
        const res = startBrewOrder(current, guest.id);
        if (res.ok) {
          commitState(res.state, true);
          const item = getCafeMenuItemDef(guest.menuId);
          showToast(`Meracik ${item?.name[locale] ?? guest.menuId} untuk ${guest.name}...`, 'ok');
        } else if (res.outOfStock) {
          showToast(res.error ?? 'Stok habis! Cek tab Upgrade → Menu.', 'warn');
          setActiveTab('upgrade');
          setUpgradeSubTab('menu');
        } else if (res.error) {
          showToast(res.error, 'warn');
        }
      } else if (guest.status === 'ready') {
        const res = serveGuest(current, guest.id);
        if (res.ok) {
          const earned = res.state.cash - current.cash;
          commitState(res.state, true);
          showToast(`Pesanan ${guest.name} tersaji! +${formatRupiah(earned)}`, 'ok');
        } else if (res.error) {
          showToast(res.error, 'warn');
        }
      } else if (guest.status === 'brewing') {
        showToast(`${guest.name} lagi nunggu pesanan diracik...`, 'info');
      } else if (guest.status === 'playing') {
        const game = getCafeGameShelfDef(guest.gameId);
        showToast(`${guest.name} asyik main ${game?.title[locale] ?? guest.gameId}!`, 'info');
      }
    },
    [commitState, locale, showToast],
  );

  const handleCleanTable = useCallback(
    (tableId: number) => {
      const current = stateRef.current;
      if (!current) return;
      const res = cleanTable(current, tableId);
      if (res.ok) {
        commitState(res.state, true);
        showToast(`Meja #${tableId + 1} kinclong! +${formatRupiah(2000)} & +Rating`, 'ok');
      }
    },
    [commitState, showToast],
  );

  const handleCloseDay = () => {
    if (!state || state.phase !== 'open') return;
    commitState(closeDayAndSummarize(state), true);
  };

  const handleStartNextDay = () => {
    if (!state) return;
    commitState(startNextDay(state), true);
    showToast(`Selamat datang di Hari ke-${state.day + 1}!`, 'ok');
  };

  const handleSaveRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!state) return;
    const res = renameCafe(state, renameDraft);
    if (res.ok) {
      commitState(res.state, true);
      setRenaming(false);
      showToast(`Nama kafe diubah menjadi "${res.state.cafeName}"`, 'ok');
    } else if (res.error) {
      showToast(res.error, 'warn');
    }
  };

  const handleDramaChoice = (choiceId: string) => {
    if (!state) return;
    const res = resolveDramaChoice(state, choiceId);
    if (res.ok) {
      const lastRev = res.state.recentReviews[0];
      commitState(res.state, true);
      showToast(lastRev?.text ?? 'Pilihan selesai!', 'ok');
    } else if (res.error) {
      showToast(res.error, 'warn');
    }
  };

  const handleStaffDuel = () => {
    if (!state) return;
    const res = resolveStaffDuel(state);
    if (!res.ok) {
      showToast(res.error ?? 'Belum punya staf Jagoan Meja.', 'warn');
      return;
    }
    const delta = res.state.cash - state.cash;
    commitState(res.state, true);
    showToast(
      res.won
        ? `${res.staffName} MENANG duel! +${formatRupiah(delta)}`
        : `${res.staffName} kalah tipis kali ini.`,
      res.won ? 'ok' : 'warn',
    );
  };

  const handleLiveDuelFinish = (won: boolean) => {
    if (!state) return;
    const next = resolveDuelOutcome(state, won);
    const delta = next.cash - state.cash;
    setLiveDuelOpen(false);
    commitState(next, true);
    showToast(
      won
        ? `Duel menang! Hadiah +${formatRupiah(delta)}`
        : `Duel selesai. Tetap semangat Juragan!`,
      won ? 'ok' : 'warn',
    );
  };

  const handleDeclineDuel = () => {
    if (!state) return;
    commitState(declineDuel(state), true);
    showToast('Tantangan duel ditolak dengan sopan.', 'info');
  };

  const handleCopyCode = async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.cafeCode);
      setCopiedCode(true);
      showToast(`Kode ${state.cafeCode} disalin!`, 'ok');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Salin manual: ${state.cafeCode}`, 'info');
    }
  };

  const handleManualSync = async () => {
    if (!state || syncingEdge) return;
    setSyncingEdge(true);
    try {
      const token = await ensureToken();
      const snapshot = buildPublicSnapshot(state, nickname);
      const res = await syncCafeToEdge(token, snapshot);
      if (res.ok) {
        showToast('Kafe tersinkron ke Leaderboard Juragan!', 'ok');
        void loadLeaderboard();
      } else {
        showToast(res.error ?? 'Gagal sinkron. Cek koneksi internet.', 'warn');
      }
    } catch {
      showToast('Server leaderboard sedang tidak terjangkau.', 'warn');
    } finally {
      setSyncingEdge(false);
    }
  };

  const handleLoadFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = friendCodeInput.trim().toUpperCase();
    if (!code) return;
    setFriendLoading(true);
    try {
      const snap = await fetchFriendCafe(code);
      if (!snap) {
        showToast(`Kafe ${code} tidak ditemukan.`, 'warn');
        setVisitingFriend(null);
      } else {
        setVisitingFriend(snap);
        showToast(`Mengunjungi "${snap.cafeName}"!`, 'ok');
      }
    } finally {
      setFriendLoading(false);
    }
  };

  const handleSendFriendTip = async () => {
    if (!state || !visitingFriend || sendingTip) return;
    if (state.cash < JURAGAN_FRIEND_TIP_AMOUNT) {
      showToast(`Kas kurang (butuh ${formatRupiah(JURAGAN_FRIEND_TIP_AMOUNT)} untuk tip).`, 'warn');
      return;
    }
    setSendingTip(true);
    try {
      const token = await ensureToken();
      const res = await visitFriendCafe(
        token,
        visitingFriend.cafeCode,
        friendStars,
        friendReviewText || `Kafe keren banget, kopinya mantap!`,
        JURAGAN_FRIEND_TIP_AMOUNT,
      );
      if (res.ok) {
        commitState(
          {
            ...state,
            cash: Math.max(0, state.cash - JURAGAN_FRIEND_TIP_AMOUNT),
          },
          true,
        );
        setFriendReviewText('');
        showToast(
          `Tip ${formatRupiah(JURAGAN_FRIEND_TIP_AMOUNT)} & bintang ${friendStars} terkirim!`,
          'ok',
        );
      } else {
        showToast(res.error ?? 'Gagal mengirim tip & review.', 'warn');
      }
    } catch {
      showToast('Gagal terhubung ke server kunjungan.', 'warn');
    } finally {
      setSendingTip(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state || !redeemInput.trim() || redeeming) return;
    setRedeeming(true);
    try {
      const token = await ensureToken();
      const res = await redeemSupporterCode(token, redeemInput.trim(), state.cafeCode);
      if (res.ok && res.entitlement) {
        const updated = applySupporterEntitlement(state, res.entitlement);
        commitState(updated, true);
        setRedeemInput('');
        showToast('Terima kasih Supporter! Kosmetik eksklusif langsung aktif!', 'ok');
        void loadWallOfFame();
      } else {
        showToast(res.error ?? 'Kode redeem tidak valid atau sudah terpakai.', 'warn');
      }
    } catch {
      showToast('Gagal menghubungi server redeem.', 'warn');
    } finally {
      setRedeeming(false);
    }
  };

  const handleResetSave = () => {
    resetLocalEmpire();
    const fresh = createInitialEmpire();
    setConfirmReset(false);
    setVisitingFriend(null);
    setLiveDuelOpen(false);
    setPaused(false);
    autoSyncedDayRef.current = null;
    commitState(fresh, true);
    showToast('Save direset. Semangat membangun kafe baru!', 'info');
  };

  // Derived view values
  const activeBranch = useMemo(() => (state ? getActiveBranch(state) : null), [state]);
  const activeDistrict = useMemo(
    () => (activeBranch ? getCafeDistrictDef(activeBranch.id) : null),
    [activeBranch],
  );
  const activeTierDef = useMemo(
    () => (activeBranch ? getCafeTierDef(activeBranch.tier) : null),
    [activeBranch],
  );
  const nextTierDef = useMemo(
    () => (activeBranch && activeBranch.tier < 4 ? getCafeTierDef(activeBranch.tier + 1) : null),
    [activeBranch],
  );

  const hasRoastery = state ? hasAsset(state, 'mesin-roastery') : false;
  const hasWarehouse = state ? hasAsset(state, 'ruko-gudang') : false;
  const totalPassiveDaily = state ? getTotalDailyPassiveIncome(state) : 0;
  const netWorth = state ? computeNetWorth(state) : 0;
  const maxTierOwned = state
    ? (Math.max(...state.branches.map((b) => b.tier)) as 1 | 2 | 3 | 4)
    : 1;

  const waitingGuests = useMemo(
    () => (state ? state.activeGuests.filter((g) => g.status === 'waiting_order') : []),
    [state],
  );
  const readyGuests = useMemo(
    () => (state ? state.activeGuests.filter((g) => g.status === 'ready') : []),
    [state],
  );

  const showDuelModal = Boolean(
    state?.pendingDuel && !liveDuelOpen && duelModalDismissedId !== state.pendingDuel.id,
  );

  if (!hydrated || !state || !activeBranch || !activeDistrict || !activeTierDef) {
    return (
      <div className="jm-root">
        <div className="jm-loading-card">
          <Coffee size={32} className="jm-text-brass" />
          <h2 className="jm-loading-title">Menyeduh Juragan Meja...</h2>
          <p className="jm-muted">Menyiapkan meja kayu, papan gaple, dan buku kas kafemu.</p>
        </div>
      </div>
    );
  }

  const clockPct = Math.min(100, Math.round((state.shiftElapsedSec / Math.max(1, state.shiftDurationSec)) * 100));
  const clockLabel = formatClockTime(state.shiftElapsedSec, state.shiftDurationSec);

  const pendingDuelGuestId = state.pendingDuel
    ? state.activeGuests.find((g) => g.npcId === state.pendingDuel?.npcId)?.id ?? null
    : null;

  const dioramaProps: CafeDioramaProps = {
    tier: activeBranch.tier,
    districtId: activeBranch.id,
    unlockedGameCount: state.unlockedGameIds.length,
    guests: state.activeGuests,
    brewQueue: state.brewQueue,
    dirtyTableIds: state.dirtyTableIds,
    staff: activeBranch.staff,
    enabledCosmetics: state.supporter.enabledCosmetics,
    pendingDuelGuestId,
    pendingDuel: state.pendingDuel,
    locale,
    onGuestClick: handleGuestAction,
    onTableClean: handleCleanTable,
    onDuelClick: () => setDuelModalDismissedId(null),
    cafeName: state.cafeName,
    donorName: state.supporter.donorName,
  };

  return (
    <div className="jm-root">
      {/* ── Compact Warm Café Top HUD ── */}
      <header className="jm-hud">
        <div className="jm-hud-row">
          <div className="jm-brand-group">
            {renaming ? (
              <form className="jm-rename-form" onSubmit={handleSaveRename}>
                <input
                  type="text"
                  className="jm-input"
                  value={renameDraft}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  maxLength={32}
                  autoFocus
                  aria-label="Nama kafe"
                />
                <button type="submit" className="jm-btn jm-btn-brass jm-btn-sm">
                  <Check size={14} /> Simpan
                </button>
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost jm-btn-sm"
                  onClick={() => setRenaming(false)}
                >
                  <X size={14} />
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="jm-cafe-name-btn"
                onClick={() => {
                  setRenameDraft(state.cafeName);
                  setRenaming(true);
                }}
                title="Klik untuk ganti nama kafe"
              >
                <Store size={18} className="jm-text-brass" />
                <span className="jm-cafe-name-text">{state.cafeName}</span>
                <Pencil size={13} className="jm-dim" />
              </button>
            )}

            <span className="jm-tag jm-tag-brass">T{activeBranch.tier}</span>
            <span className="jm-tag jm-tag-cyan">
              <MapPin size={11} /> {activeDistrict.name[locale]}
            </span>
            {state.supporter.isSupporter &&
              state.supporter.enabledCosmetics.includes('gelar-supporter') && (
                <span className="jm-tag jm-tag-emerald">
                  <Crown size={11} /> Supporter
                </span>
              )}
          </div>

          <div className="jm-hud-stats">
            <div className="jm-stat-pill jm-stat-cash">
              <span className="jm-mono">{formatRupiah(state.cash)}</span>
            </div>
            <div className="jm-stat-pill jm-stat-rating">
              <Star size={14} fill="#E2B45A" color="#E2B45A" />
              <span className="jm-mono">{state.reputation.toFixed(2)}</span>
            </div>
            <div className="jm-stat-pill">
              <span>{locale === 'en' ? `Day ${state.day}` : `Hari ${state.day}`}</span>
            </div>
          </div>
        </div>

        <div className="jm-hud-controls-row">
          <div className="jm-clock-wrap">
            <span className="jm-clock-label jm-mono">{clockLabel}</span>
            <div className="jm-progress" aria-label="Progres shift harian">
              <div className="jm-progress-fill" style={{ width: `${clockPct}%` }} />
            </div>
            <span className="jm-dim jm-mono">21:00</span>
          </div>

          <div className="jm-control-group">
            <div className="jm-segmented" role="group" aria-label="Kecepatan simulasi">
              <button
                type="button"
                className="jm-seg-btn"
                data-active={paused}
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? t('juragan.resume') : t('juragan.pause')}
              >
                {paused ? <Play size={13} /> : <Pause size={13} />}
              </button>
              <button
                type="button"
                className="jm-seg-btn"
                data-active={!paused && speed === 1}
                onClick={() => {
                  setPaused(false);
                  setSpeed(1);
                }}
              >
                1×
              </button>
              <button
                type="button"
                className="jm-seg-btn"
                data-active={!paused && speed === 2}
                onClick={() => {
                  setPaused(false);
                  setSpeed(2);
                }}
              >
                <FastForward size={12} /> 2×
              </button>
            </div>

            <div className="jm-segmented" role="group" aria-label="Tampilan utama">
              <button
                type="button"
                id="jm-view-city-btn"
                className="jm-seg-btn"
                data-active={sceneView === 'city'}
                onClick={() => setSceneView('city')}
              >
                <MapIcon size={12} /> {t('juragan.cityMapView')}
              </button>
              <button
                type="button"
                id="jm-view-interior-btn"
                className="jm-seg-btn"
                data-active={sceneView === 'interior'}
                onClick={() => setSceneView('interior')}
              >
                <Store size={12} /> {t('juragan.interiorView')}
              </button>
            </div>

            {sceneView === 'interior' && floorView === 1 && (
              <div className="jm-segmented" role="group" aria-label="Mode diorama">
                <button
                  type="button"
                  className="jm-seg-btn"
                  data-active={viewMode === '2.5d'}
                  onClick={() => setViewMode('2.5d')}
                >
                  2.5D
                </button>
                <button
                  type="button"
                  className="jm-seg-btn"
                  data-active={viewMode === '3d'}
                  onClick={() => setViewMode('3d')}
                >
                  3D
                </button>
              </div>
            )}

            <button
              type="button"
              id="jm-close-day-btn"
              className="jm-btn jm-btn-brass jm-btn-sm"
              disabled={state.phase !== 'open'}
              onClick={handleCloseDay}
            >
              <Moon size={13} /> {t('juragan.closeDay')}
            </button>
          </div>
        </div>
      </header>

      {/* ── Main Stage: Papikos-Style 2.5D City World OR Interior Café (Lantai 1 / Lantai 2) ── */}
      <section className="jm-diorama-card" aria-label={sceneView === 'city' ? 'Peta Kota' : 'Diorama Kafe'}>
        {sceneView === 'city' ? (
          <>
            <div className="jm-city-bar">
              <div className="jm-city-pills" role="group" aria-label="Pilih Kota">
                {CITY_REGIONS.map((city) => {
                  const unlocked = state.unlockedCityIds.includes(city.id);
                  const isActive = state.activeCityId === city.id;
                  const canAfford =
                    state.branches.length >= city.requiredBranches && state.cash >= city.unlockCost;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      className={`jm-city-pill ${unlocked ? '' : 'is-locked'}`}
                      data-active={isActive}
                      onClick={() => {
                        if (unlocked) {
                          const res = switchActiveCity(state, city.id);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(
                              locale === 'en'
                                ? `Entered ${city.name.en}!`
                                : `Masuk ke ${city.name.id}!`,
                              'ok',
                            );
                          }
                        } else {
                          const res = unlockCity(state, city.id);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(
                              locale === 'en'
                                ? `${city.name.en} unlocked!`
                                : `${city.name.id} resmi dibuka!`,
                              'ok',
                            );
                          } else {
                            showToast(
                              res.error ||
                                (locale === 'en'
                                  ? `Needs ${city.requiredBranches} branches & ${formatRupiah(city.unlockCost)}`
                                  : `Butuh ${city.requiredBranches} cabang & ${formatRupiah(city.unlockCost)}`),
                              'warn',
                            );
                          }
                        }
                      }}
                      title={city.bonusTag[locale]}
                    >
                      <span>{city.emoji}</span>
                      <span>{city.name[locale]}</span>
                      {!unlocked && (
                        <span
                          className="jm-mono"
                          style={{ fontSize: '0.7rem', color: canAfford ? '#7EE8C0' : '#E2B45A' }}
                        >
                          <Lock size={10} style={{ verticalAlign: 'middle', marginRight: 2 }} />
                          {formatRupiah(city.unlockCost)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {(() => {
                const mkt = getMarketConditionDef(state.marketConditionId);
                return (
                  <span className={`jm-market-ticker is-${mkt.tone}`} title={mkt.description[locale]}>
                    <span>{mkt.emoji}</span>
                    <span>{mkt.name[locale]}</span>
                  </span>
                );
              })()}
            </div>

            <div className="jm-city-viewport">
              <CityWorldMap25D
                activeCityId={state.activeCityId}
                activeBranchId={state.activeBranchId}
                branches={state.branches}
                assets={state.assets}
                centralKitchen={state.centralKitchen}
                activeGuestsCountByBranch={{ [state.activeBranchId]: state.activeGuests.length }}
                pendingDuel={state.pendingDuel}
                enabledCosmetics={state.supporter.enabledCosmetics}
                locale={locale}
                onSelectBranch={(districtId) => {
                  if (districtId !== state.activeBranchId) {
                    const res = switchActiveBranch(state, districtId);
                    if (res.ok) commitState(res.state, true);
                  }
                  setFloorView(1);
                  setSceneView('interior');
                }}
                onBuyBranch={(districtId) => {
                  const dist = getCafeDistrictDef(districtId);
                  const res = unlockCityBranch(state, districtId);
                  if (res.ok) {
                    commitState(res.state, true);
                    showToast(
                      locale === 'en'
                        ? `Opened branch at ${dist.name.en}!`
                        : `Cabang baru di ${dist.name.id} resmi dibuka!`,
                      'ok',
                    );
                  } else {
                    showToast(res.error ?? (locale === 'en' ? 'Cannot buy plot yet' : 'Belum bisa membeli lahan ini'), 'warn');
                  }
                }}
                onOpenSupplyChain={() => {
                  setActiveTab('kota');
                  showToast(
                    locale === 'en'
                      ? 'Manage Central Kitchen & Supply Market below!'
                      : 'Kelola Central Kitchen & Bursa Bahan di tab Kota & Aset!',
                    'info',
                  );
                }}
                onOpenFloor2={(districtId) => {
                  if (districtId !== state.activeBranchId) {
                    const res = switchActiveBranch(state, districtId);
                    if (res.ok) commitState(res.state, true);
                  }
                  setFloorView(2);
                  setSceneView('interior');
                }}
              />
            </div>
          </>
        ) : (
          <>
            <div className="jm-interior-bar">
              <button
                type="button"
                className="jm-btn jm-btn-ghost jm-btn-sm"
                onClick={() => setSceneView('city')}
              >
                <ArrowLeft size={14} /> {t('juragan.cityMapView')}
              </button>

              <div className="jm-floor-switch" role="group" aria-label="Pilih Lantai">
                <button
                  type="button"
                  className="jm-floor-btn"
                  data-active={floorView === 1}
                  onClick={() => setFloorView(1)}
                >
                  <Coffee size={13} /> {t('juragan.floor1Cafe')}
                </button>
                <button
                  type="button"
                  className="jm-floor-btn"
                  data-active={floorView === 2}
                  onClick={() => setFloorView(2)}
                >
                  <Home size={13} /> {t('juragan.floor2Kos')}
                  {activeBranch.secondFloor.unlocked && (
                    <span className="jm-tag jm-tag-emerald" style={{ padding: '1px 6px', fontSize: '0.68rem' }}>
                      {activeBranch.secondFloor.rooms.length}/4
                    </span>
                  )}
                </button>
              </div>
            </div>

            {floorView === 1 ? (
              <div className="jm-diorama-viewport">
                {viewMode === '3d' ? (
                  <CafeDiorama3D {...dioramaProps} />
                ) : (
                  <CafeDiorama25D {...dioramaProps} />
                )}
              </div>
            ) : (
              <div style={{ padding: '6px 4px 10px' }}>
                <SecondFloorPanel
                  branch={activeBranch}
                  cityId={state.activeCityId}
                  cash={state.cash}
                  locale={locale}
                  onUnlockFloor={() => {
                    const res = unlockSecondFloor(state);
                    if (res.ok) {
                      commitState(res.state, true);
                      showToast(
                        locale === 'en' ? 'Floor 2 built! Pick your first room!' : 'Lantai 2 resmi dibangun! Pilih kamar pertamamu!',
                        'ok',
                      );
                    } else if (res.error) showToast(res.error, 'warn');
                  }}
                  onBuildRoom={(slot, roomType: SecondFloorRoomType) => {
                    const res = buildSecondFloorRoom(state, slot, roomType);
                    if (res.ok) {
                      commitState(res.state, true);
                      showToast(
                        locale === 'en' ? 'Room ready & tenant moved in!' : 'Kamar siap & penyewa langsung masuk!',
                        'ok',
                      );
                    } else if (res.error) showToast(res.error, 'warn');
                  }}
                  onMaintainRoom={(slot) => {
                    const res = maintainSecondFloorRoom(state, slot);
                    if (res.ok) {
                      commitState(res.state, true);
                      showToast(locale === 'en' ? 'Room sparkling clean!' : 'Kamar bersih & wangi lagi!', 'ok');
                    } else if (res.error) showToast(res.error, 'warn');
                  }}
                  onGoUpgradeTier={() => {
                    setActiveTab('upgrade');
                    setUpgradeSubTab('tempat');
                  }}
                />
              </div>
            )}
          </>
        )}

        {/* One-Thumb Quick Action Strip */}
        <div className="jm-quick-strip">
          {state.pendingEvent && (
            <button
              type="button"
              className="jm-quick-chip is-alert"
              onClick={() => setPaused(true)}
            >
              <Flame size={14} /> Drama: {state.pendingEvent.title[locale]}
            </button>
          )}
          {state.pendingDuel && (
            <button
              type="button"
              className="jm-quick-chip is-alert"
              onClick={() => setDuelModalDismissedId(null)}
            >
              <Swords size={14} /> Duel: {state.pendingDuel.challengerName}
            </button>
          )}
          {readyGuests.map((guest) => {
            const menu = getCafeMenuItemDef(guest.menuId);
            return (
              <button
                key={`qr-${guest.id}`}
                type="button"
                className="jm-quick-chip is-ready"
                onClick={() => handleGuestAction(guest)}
              >
                <span>{menu?.emoji ?? '☕'}</span> Sajikan Meja #{guest.tableId + 1}
              </button>
            );
          })}
          {waitingGuests.map((guest) => {
            const menu = getCafeMenuItemDef(guest.menuId);
            return (
              <button
                key={`qw-${guest.id}`}
                type="button"
                className="jm-quick-chip is-order"
                onClick={() => handleGuestAction(guest)}
              >
                <span>{menu?.emoji ?? '☕'}</span> Racik {menu?.name[locale] ?? guest.menuId} (#{guest.tableId + 1})
              </button>
            );
          })}
          {state.dirtyTableIds.map((tableId) => (
            <button
              key={`qd-${tableId}`}
              type="button"
              className="jm-quick-chip is-dirty"
              onClick={() => handleCleanTable(tableId)}
            >
              <Sparkles size={13} /> Bersihkan Meja #{tableId + 1}
            </button>
          ))}
          {!state.pendingEvent &&
            !state.pendingDuel &&
            readyGuests.length === 0 &&
            waitingGuests.length === 0 &&
            state.dirtyTableIds.length === 0 && (
              <span className="jm-quick-empty">
                {paused
                  ? 'Simulasi dijeda. Tekan Play untuk lanjut melayani tamu.'
                  : 'Semua meja beres! Sambil menunggu tamu baru, cek tab Upgrade atau Kota & Aset.'}
              </span>
            )}
        </div>
      </section>

      {/* ── 5 Clean Navigation Tabs ── */}
      <nav className="jm-tabs" role="tablist" aria-label="Menu Juragan Meja">
        {(
          [
            { id: 'kafe', label: t('juragan.tabCafe'), icon: Coffee },
            { id: 'upgrade', label: t('juragan.tabUpgrade'), icon: Sparkles },
            { id: 'kota', label: t('juragan.tabCity'), icon: Building2 },
            { id: 'sosial', label: t('juragan.tabSocial'), icon: Users },
            { id: 'supporter', label: t('juragan.tabSupporter'), icon: HeartHandshake },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className="jm-tab-btn"
              data-active={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── TAB 1: KAFE ── */}
      {activeTab === 'kafe' && (
        <section className="jm-panel">
          <div className="jm-section-head">
            <h2 className="jm-section-title">
              <Coffee size={18} className="jm-text-brass" />{' '}
              {locale === 'en' ? 'Active Tables & Queue' : 'Antrean & Meja Aktif'}
            </h2>
            <span className="jm-tag">
              {state.activeGuests.length} / {activeTierDef.tableCount}{' '}
              {locale === 'en' ? 'Tables Occupied' : 'Meja Terisi'}
            </span>
          </div>

          {state.activeGuests.length === 0 ? (
            <div className="jm-card">
              <p className="jm-muted">Belum ada tamu di meja saat ini. Tamu baru segera masuk!</p>
            </div>
          ) : (
            <div className="jm-grid-2">
              {state.activeGuests.map((guest) => {
                const menu = getCafeMenuItemDef(guest.menuId);
                const game = getCafeGameShelfDef(guest.gameId);
                const brew = state.brewQueue.find((o) => o.guestId === guest.id);
                const brewPct = brew
                  ? Math.min(100, Math.round((brew.elapsedSec / Math.max(0.1, brew.durationSec)) * 100))
                  : 0;
                const patiencePct = Math.max(0, Math.min(100, Math.round(guest.patience)));
                const stockLeft = activeBranch.menuStock[guest.menuId] ?? 0;

                return (
                  <div
                    key={guest.id}
                    className={`jm-card ${guest.status === 'ready' ? 'is-highlight' : ''}`}
                  >
                    <div className="jm-card-top">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                        <span
                          className="jm-avatar-dot"
                          style={{ background: guest.shirtColor }}
                        >
                          {guest.name.slice(0, 1)}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <h3 className="jm-card-title">{guest.name}</h3>
                          <span className="jm-dim">
                            Meja #{guest.tableId + 1} · {game?.title[locale] ?? guest.gameId}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`jm-tag ${
                          guest.status === 'ready'
                            ? 'jm-tag-emerald'
                            : guest.status === 'waiting_order'
                              ? 'jm-tag-brass'
                              : guest.status === 'brewing'
                                ? 'jm-tag-cyan'
                                : ''
                        }`}
                      >
                        {guest.status === 'waiting_order'
                          ? 'Pesan'
                          : guest.status === 'brewing'
                            ? 'Diracik'
                            : guest.status === 'ready'
                              ? 'Siap!'
                              : 'Bermain'}
                      </span>
                    </div>

                    <div className="jm-card-meta-row">
                      <span>
                        {menu?.emoji ?? '☕'} {menu?.name[locale] ?? guest.menuId}
                      </span>
                      <span>·</span>
                      <span className="jm-mono jm-text-brass">{formatRupiah(guest.totalBill)}</span>
                      {guest.status === 'waiting_order' && stockLeft <= 0 && (
                        <span className="jm-tag jm-tag-coral">Stok Habis</span>
                      )}
                    </div>

                    {guest.status === 'brewing' && brew && (
                      <div>
                        <div className="jm-card-meta-row" style={{ marginBottom: 4 }}>
                          <span>Sedang meracik...</span>
                          <span className="jm-mono">{brewPct}%</span>
                        </div>
                        <div className="jm-progress jm-progress-emerald">
                          <div className="jm-progress-fill" style={{ width: `${brewPct}%` }} />
                        </div>
                      </div>
                    )}

                    {guest.status !== 'playing' && (
                      <div>
                        <div className="jm-card-meta-row" style={{ marginBottom: 4 }}>
                          <span>Kesabaran</span>
                          <span className="jm-mono">{patiencePct}%</span>
                        </div>
                        <div className={`jm-progress ${patiencePct < 35 ? 'jm-progress-coral' : ''}`}>
                          <div className="jm-progress-fill" style={{ width: `${patiencePct}%` }} />
                        </div>
                      </div>
                    )}

                    <div className="jm-card-footer">
                      {guest.status === 'waiting_order' && (
                        <button
                          type="button"
                          className="jm-btn jm-btn-brass jm-btn-sm jm-btn-block"
                          onClick={() => handleGuestAction(guest)}
                        >
                          {stockLeft > 0 ? 'Racik Pesanan' : 'Restock Menu'}
                        </button>
                      )}
                      {guest.status === 'ready' && (
                        <button
                          type="button"
                          className="jm-btn jm-btn-emerald jm-btn-sm jm-btn-block"
                          onClick={() => handleGuestAction(guest)}
                        >
                          Sajikan & Terima Bayar
                        </button>
                      )}
                      {guest.status === 'brewing' && (
                        <span className="jm-dim">Pesanan sedang disiapkan di bar...</span>
                      )}
                      {guest.status === 'playing' && (
                        <span className="jm-dim">
                          Sisa main ~{Math.max(1, Math.ceil(guest.playTimeRemainingSec))} dtk
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {state.dirtyTableIds.length > 0 && (
            <>
              <div className="jm-section-head" style={{ marginTop: 4 }}>
                <h3 className="jm-section-title" style={{ fontSize: '0.98rem' }}>
                  <Sparkles size={16} className="jm-text-coral" /> Meja Perlu Dibersihkan
                </h3>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {state.dirtyTableIds.map((tableId) => (
                  <button
                    key={tableId}
                    type="button"
                    className="jm-btn jm-btn-coral jm-btn-sm"
                    onClick={() => handleCleanTable(tableId)}
                  >
                    <Sparkles size={13} /> Lap Meja #{tableId + 1} (+Rp 2.000)
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="jm-section-head" style={{ marginTop: 6 }}>
            <h3 className="jm-section-title" style={{ fontSize: '0.98rem' }}>
              <Star size={16} className="jm-text-brass" /> Ulasan Pelanggan Terbaru
            </h3>
            <span className="jm-dim">{state.recentReviews.length} ulasan</span>
          </div>

          {state.recentReviews.length === 0 ? (
            <p className="jm-muted">Belum ada ulasan. Tutup hari pertama atau menangkan duel untuk mendapat review kocak!</p>
          ) : (
            <div className="jm-grid-2">
              {state.recentReviews.slice(0, 6).map((rev) => (
                <div key={rev.id} className="jm-review-item">
                  <div className="jm-review-head">
                    <strong>
                      {rev.author}{' '}
                      {rev.source === 'friend' && <span className="jm-tag jm-tag-cyan">Teman</span>}
                    </strong>
                    <span className="jm-text-brass jm-mono">
                      {'★'.repeat(Math.max(1, Math.min(5, Math.round(rev.stars))))}
                    </span>
                  </div>
                  <p className="jm-muted">{rev.text}</p>
                  <span className="jm-dim">
                    Hari {rev.day}
                    {rev.tip ? ` · Tip +${formatRupiah(rev.tip)}` : ''}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="jm-footer-row">
            {confirmReset ? (
              <>
                <span className="jm-dim">Hapus semua progres lokal?</span>
                <button
                  type="button"
                  className="jm-btn jm-btn-coral jm-btn-sm"
                  onClick={handleResetSave}
                >
                  Ya, Reset
                </button>
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost jm-btn-sm"
                  onClick={() => setConfirmReset(false)}
                >
                  Batal
                </button>
              </>
            ) : (
              <button
                type="button"
                className="jm-link-danger"
                onClick={() => setConfirmReset(true)}
              >
                <RotateCcw size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Reset Save
              </button>
            )}
          </div>
        </section>
      )}

      {/* ── TAB 2: UPGRADE (5 Sub-Pills) ── */}
      {activeTab === 'upgrade' && (
        <section className="jm-panel">
          <div className="jm-subtabs" role="tablist" aria-label="Kategori Upgrade">
            {(
              [
                { id: 'tempat', label: locale === 'en' ? 'Venue (4 Tiers)' : 'Tempat (4 Tier)' },
                { id: 'lantai2', label: locale === 'en' ? 'Floor 2 Kos/Booth' : 'Lantai 2 Kos/Booth' },
                { id: 'game', label: locale === 'en' ? `Shelf (${CAFE_GAME_SHELF.length})` : `Rak ${CAFE_GAME_SHELF.length} Game` },
                { id: 'menu', label: locale === 'en' ? 'Menu & Stock' : 'Menu & Stok' },
                { id: 'staf', label: locale === 'en' ? 'Staff & Manager' : 'Karyawan & Manajer' },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                className="jm-subtab-btn"
                data-active={upgradeSubTab === sub.id}
                onClick={() => setUpgradeSubTab(sub.id)}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {upgradeSubTab === 'lantai2' && (
            <SecondFloorPanel
              branch={activeBranch}
              cityId={state.activeCityId}
              cash={state.cash}
              locale={locale}
              onUnlockFloor={() => {
                const res = unlockSecondFloor(state);
                if (res.ok) {
                  commitState(res.state, true);
                  showToast(locale === 'en' ? 'Floor 2 built!' : 'Lantai 2 resmi dibangun!', 'ok');
                } else if (res.error) showToast(res.error, 'warn');
              }}
              onBuildRoom={(slot, roomType: SecondFloorRoomType) => {
                const res = buildSecondFloorRoom(state, slot, roomType);
                if (res.ok) {
                  commitState(res.state, true);
                  showToast(locale === 'en' ? 'Room built & tenant moved in!' : 'Kamar siap & penyewa masuk!', 'ok');
                } else if (res.error) showToast(res.error, 'warn');
              }}
              onMaintainRoom={(slot) => {
                const res = maintainSecondFloorRoom(state, slot);
                if (res.ok) {
                  commitState(res.state, true);
                  showToast(locale === 'en' ? 'Room maintained!' : 'Kamar dirawat bersih!', 'ok');
                } else if (res.error) showToast(res.error, 'warn');
              }}
              onGoUpgradeTier={() => setUpgradeSubTab('tempat')}
            />
          )}

          {upgradeSubTab === 'tempat' && (
            <>
              <div className="jm-grid-2">
                <div className="jm-card is-owned">
                  <div className="jm-card-top">
                    <div>
                      <span className="jm-tag jm-tag-emerald">Tier Saat Ini · T{activeTierDef.tier}</span>
                      <h3 className="jm-card-title" style={{ marginTop: 6 }}>
                        {activeTierDef.name[locale]}
                      </h3>
                    </div>
                  </div>
                  <p className="jm-muted">{activeTierDef.subtitle[locale]}</p>
                  <div className="jm-card-meta-row">
                    <span>🪑 {activeTierDef.tableCount} meja</span>
                    <span>·</span>
                    <span>👥 Maks {activeTierDef.maxStaffPerRole}/peran</span>
                    <span>·</span>
                    <span>Perawatan {formatRupiah(activeTierDef.dailyMaintenance)}/hari</span>
                  </div>
                </div>

                {nextTierDef ? (
                  <div className="jm-card is-highlight">
                    <div className="jm-card-top">
                      <div>
                        <span className="jm-tag jm-tag-brass">Upgrade Berikutnya · T{nextTierDef.tier}</span>
                        <h3 className="jm-card-title" style={{ marginTop: 6 }}>
                          {nextTierDef.name[locale]}
                        </h3>
                      </div>
                    </div>
                    <p className="jm-muted">{nextTierDef.subtitle[locale]}</p>
                    <div className="jm-card-meta-row">
                      <span>🪑 {activeTierDef.tableCount} → <strong>{nextTierDef.tableCount} meja</strong></span>
                      <span>·</span>
                      <span>⭐ +{nextTierDef.appealBonus.toFixed(2)} daya tarik</span>
                    </div>
                    <div className="jm-card-footer">
                      <span className="jm-mono jm-text-brass" style={{ fontWeight: 800 }}>
                        {formatRupiah(nextTierDef.upgradeCost)}
                      </span>
                      <button
                        type="button"
                        className="jm-btn jm-btn-brass jm-btn-sm"
                        disabled={state.cash < nextTierDef.upgradeCost}
                        onClick={() => {
                          const res = upgradeBranchTier(state);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(`Cabang naik ke ${nextTierDef.name[locale]}!`, 'ok');
                          } else if (res.error) {
                            showToast(res.error, 'warn');
                          }
                        }}
                      >
                        Upgrade Tier {nextTierDef.tier}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="jm-card is-highlight">
                    <h3 className="jm-card-title">Cabang Sudah Tier Maksimal!</h3>
                    <p className="jm-muted">
                      {activeDistrict.name[locale]} sudah menjadi Grand Arena Café. Buka cabang baru di tab Kota &amp; Aset!
                    </p>
                  </div>
                )}
              </div>

              <div className="jm-grid-4">
                {CAFE_TIERS.map((tier) => (
                  <div
                    key={tier.tier}
                    className={`jm-card ${activeBranch.tier >= tier.tier ? 'is-owned' : ''}`}
                  >
                    <div className="jm-card-top">
                      <strong className="jm-mono" style={{ color: TIER_COLORS[tier.tier] }}>
                        Tier {tier.tier}
                      </strong>
                      {activeBranch.tier === tier.tier && (
                        <span className="jm-tag jm-tag-brass">Aktif</span>
                      )}
                    </div>
                    <div className="jm-card-title">{tier.name[locale]}</div>
                    <span className="jm-dim">🪑 {tier.tableCount} Meja · Maks {tier.maxStaffPerRole} staf</span>
                  </div>
                ))}
              </div>
            </>
          )}

          {upgradeSubTab === 'game' && (
            <>
              <div className="jm-section-head">
                <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
                  Rak Koleksi Game ({state.unlockedGameIds.length}/{CAFE_GAME_SHELF.length})
                </h3>
                {hasWarehouse && (
                  <span className="jm-tag jm-tag-emerald">Diskon Ruko Gudang -20%</span>
                )}
              </div>
              <div className="jm-grid-3">
                {CAFE_GAME_SHELF.map((game) => {
                  const owned = state.unlockedGameIds.includes(game.gameId);
                  const cost = getEffectiveGameUnlockCost(state, game.gameId);
                  const lockedTier = maxTierOwned < game.minTier;
                  return (
                    <div
                      key={game.gameId}
                      className={`jm-card ${owned ? 'is-owned' : ''}`}
                    >
                      <div className="jm-card-top">
                        <h3 className="jm-card-title">{game.title[locale]}</h3>
                        {game.duelSupported && (
                          <span className="jm-tag jm-tag-brass">
                            <Swords size={10} /> DUEL 3D
                          </span>
                        )}
                      </div>
                      <div className="jm-card-meta-row">
                        <span>Sewa {formatRupiah(game.tableFee)}</span>
                        <span>·</span>
                        <span>+{game.appealBonus.toFixed(2)}⭐</span>
                        {!owned && <span>· Min T{game.minTier}</span>}
                      </div>
                      <div className="jm-card-footer">
                        {owned ? (
                          <span className="jm-tag jm-tag-emerald">
                            <Check size={11} /> Di Rak
                          </span>
                        ) : (
                          <>
                            <div>
                              {hasWarehouse && game.unlockCost > 0 && (
                                <span className="jm-strike jm-mono">
                                  {formatRupiah(game.unlockCost)}
                                </span>
                              )}
                              <strong className="jm-mono jm-text-brass" style={{ fontSize: '0.82rem' }}>
                                {formatRupiah(cost)}
                              </strong>
                            </div>
                            <button
                              type="button"
                              className="jm-btn jm-btn-brass jm-btn-sm"
                              disabled={lockedTier || state.cash < cost}
                              onClick={() => {
                                const res = unlockGameOnShelf(state, game.gameId);
                                if (res.ok) {
                                  commitState(res.state, true);
                                  showToast(`${game.title[locale]} masuk rak kafe!`, 'ok');
                                } else if (res.error) {
                                  showToast(res.error, 'warn');
                                }
                              }}
                            >
                              {lockedTier ? (
                                <>
                                  <Lock size={12} /> T{game.minTier}
                                </>
                              ) : (
                                'Beli Game'
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {upgradeSubTab === 'menu' && (
            <>
              <div className="jm-section-head">
                <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
                  <UtensilsCrossed size={16} className="jm-text-brass" /> Menu & Stok ({activeDistrict.name[locale]})
                </h3>
                {hasRoastery && (
                  <span className="jm-tag jm-tag-emerald">Diskon Roastery -25%</span>
                )}
              </div>
              <div className="jm-grid-2">
                {CAFE_MENU_ITEMS.map((item) => {
                  const unlocked = state.unlockedMenuIds.includes(item.id);
                  const stock = activeBranch.menuStock[item.id] ?? 0;
                  const restockCost = getEffectiveRestockCost(state, item.id);
                  const lockedTier = maxTierOwned < item.minTier;
                  return (
                    <div
                      key={item.id}
                      className={`jm-card ${unlocked ? (stock === 0 ? '' : 'is-owned') : ''}`}
                    >
                      <div className="jm-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span className="jm-emoji-badge">{item.emoji}</span>
                          <div>
                            <h3 className="jm-card-title">{item.name[locale]}</h3>
                            <span className="jm-dim">
                              Jual {formatRupiah(item.sellPrice)} · Racik {item.brewTimeSec}s
                            </span>
                          </div>
                        </div>
                        {unlocked ? (
                          <span className={`jm-tag ${stock === 0 ? 'jm-tag-coral' : stock <= 2 ? 'jm-tag-brass' : 'jm-tag-emerald'}`}>
                            Stok: {stock}
                          </span>
                        ) : (
                          <span className="jm-tag">Min T{item.minTier}</span>
                        )}
                      </div>
                      <div className="jm-card-footer">
                        {unlocked ? (
                          <>
                            <div>
                              {hasRoastery && (
                                <span className="jm-strike jm-mono">
                                  {formatRupiah(item.restockCost)}
                                </span>
                              )}
                              <strong className="jm-mono jm-text-brass" style={{ fontSize: '0.82rem' }}>
                                {formatRupiah(restockCost)}
                              </strong>
                            </div>
                            <button
                              type="button"
                              className="jm-btn jm-btn-emerald jm-btn-sm"
                              disabled={state.cash < restockCost}
                              onClick={() => {
                                const res = restockMenu(state, item.id);
                                if (res.ok) {
                                  commitState(res.state, true);
                                  showToast(`+${item.restockBatch} ${item.name[locale]} siap disajikan!`, 'ok');
                                } else if (res.error) {
                                  showToast(res.error, 'warn');
                                }
                              }}
                            >
                              +Batch ({item.restockBatch})
                            </button>
                          </>
                        ) : (
                          <>
                            <strong className="jm-mono jm-text-brass" style={{ fontSize: '0.82rem' }}>
                              {formatRupiah(item.unlockCost)}
                            </strong>
                            <button
                              type="button"
                              className="jm-btn jm-btn-brass jm-btn-sm"
                              disabled={lockedTier || state.cash < item.unlockCost}
                              onClick={() => {
                                const res = unlockMenuItem(state, item.id);
                                if (res.ok) {
                                  commitState(res.state, true);
                                  showToast(`Menu baru dibuka: ${item.name[locale]}!`, 'ok');
                                } else if (res.error) {
                                  showToast(res.error, 'warn');
                                }
                              }}
                            >
                              {lockedTier ? (
                                <>
                                  <Lock size={12} /> T{item.minTier}
                                </>
                              ) : (
                                'Buka Menu'
                              )}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {upgradeSubTab === 'staf' && (
            <>
              <div className="jm-section-head">
                <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
                  Tim Karyawan — {activeDistrict.name[locale]}
                </h3>
                <span className="jm-tag">Maks {activeTierDef.maxStaffPerRole} staf / peran</span>
              </div>
              <div className="jm-grid-3">
                {CAFE_STAFF_ROLES.map((roleDef) => {
                  const hired = activeBranch.staff.filter((s) => s.role === roleDef.role);
                  const canHireMore = hired.length < activeTierDef.maxStaffPerRole;
                  const lowestStaff = [...hired]
                    .filter((s) => s.level < roleDef.maxLevel)
                    .sort((a, b) => a.level - b.level)[0];
                  const actionCost = canHireMore
                    ? roleDef.hireCost
                    : lowestStaff
                      ? roleDef.upgradeCosts[lowestStaff.level - 1]
                      : null;
                  const actionLabel = canHireMore
                    ? `Rekrut (${formatRupiah(roleDef.hireCost)})`
                    : lowestStaff
                      ? `Upgrade Lv.${lowestStaff.level + 1} (${formatRupiah(actionCost!)})`
                      : 'Level Maksimal';

                  return (
                    <div key={roleDef.role} className={`jm-card ${hired.length > 0 ? 'is-owned' : ''}`}>
                      <div className="jm-card-top">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <span className="jm-emoji-badge">{roleDef.emoji}</span>
                          <div>
                            <h3 className="jm-card-title">{roleDef.name[locale]}</h3>
                            <span className="jm-dim">
                              {hired.length}/{activeTierDef.maxStaffPerRole} aktif
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="jm-muted">{roleDef.description[locale]}</p>

                      {hired.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {hired.map((s, idx) => (
                            <div key={`${s.name}-${idx}`} className="jm-card-meta-row">
                              <strong style={{ color: 'var(--av-text)' }}>{s.name}</strong>
                              <span className="jm-tag jm-tag-brass">Lv.{s.level}</span>
                              <span className="jm-dim jm-mono">
                                {formatRupiah(roleDef.dailyWageByLevel[s.level - 1])}/hr
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="jm-card-footer">
                        <span className="jm-dim">
                          Gaji: {formatRupiah(roleDef.dailyWageByLevel[0])}–{formatRupiah(roleDef.dailyWageByLevel[2])}/hr
                        </span>
                        <button
                          type="button"
                          className="jm-btn jm-btn-brass jm-btn-sm jm-btn-block"
                          disabled={actionCost === null || state.cash < actionCost}
                          onClick={() => {
                            const res = hireOrUpgradeStaff(state, roleDef.role);
                            if (res.ok) {
                              commitState(res.state, true);
                              showToast(`Tim ${roleDef.name[locale]} diperkuat!`, 'ok');
                            } else if (res.error) {
                              showToast(res.error, 'warn');
                            }
                          }}
                        >
                          {actionLabel}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className={`jm-card ${activeBranch.hasManager ? 'is-owned' : ''}`} style={{ marginTop: 12 }}>
                <div className="jm-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span className="jm-emoji-badge">👔</span>
                    <div>
                      <h3 className="jm-card-title">{t('juragan.branchManager')} — {activeDistrict.name[locale]}</h3>
                      <span className="jm-tag jm-tag-emerald" style={{ marginTop: 4 }}>
                        {locale === 'en'
                          ? `Passive ×${BRANCH_MANAGER_PASSIVE_MULT}`
                          : `Omzet Pasif ×${BRANCH_MANAGER_PASSIVE_MULT}`}
                      </span>
                    </div>
                  </div>
                  {activeBranch.hasManager && (
                    <span className="jm-tag jm-tag-brass">
                      <Check size={11} /> {locale === 'en' ? 'Active' : 'Aktif'}
                    </span>
                  )}
                </div>
                <p className="jm-muted">
                  {locale === 'en'
                    ? `Keeps ${activeDistrict.name.en} thriving while you manage other cities (+65% passive branch profit).`
                    : `Jaga cabang ${activeDistrict.name.id} tetap ramai saat kamu kelola kota lain (laba pasif ×1.65).`}
                </p>
                <div className="jm-card-footer">
                  <span className="jm-dim">
                    {locale === 'en' ? 'Wage' : 'Gaji'}: {formatRupiah(BRANCH_MANAGER_DAILY_WAGE)}/{locale === 'en' ? 'day' : 'hr'}
                  </span>
                  {activeBranch.hasManager ? (
                    <span className="jm-tag jm-tag-emerald">
                      {locale === 'en' ? 'Manager Assigned' : 'Manajer Bertugas'}
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="jm-btn jm-btn-brass jm-btn-sm"
                      disabled={state.cash < BRANCH_MANAGER_HIRE_COST}
                      onClick={() => {
                        const res = hireBranchManager(state);
                        if (res.ok) {
                          commitState(res.state, true);
                          showToast(
                            locale === 'en' ? 'Branch manager hired!' : 'Manajer cabang resmi bertugas!',
                            'ok',
                          );
                        } else if (res.error) showToast(res.error, 'warn');
                      }}
                    >
                      {t('juragan.hireManager')} ({formatRupiah(BRANCH_MANAGER_HIRE_COST)})
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* ── TAB 3: KOTA & ASET (Fase 2A Supply Chain + 3 Kota + 10 Aset Properti) ── */}
      {activeTab === 'kota' && (
        <section className="jm-panel">
          <div className="jm-passive-banner">
            <div>
              <strong>{locale === 'en' ? 'Total Daily Passive Income' : 'Total Income Pasif Harian'}</strong>
              <span className="jm-dim" style={{ marginLeft: 8 }}>
                ({state.branches.length}/12 {locale === 'en' ? 'branches' : 'cabang'} ·{' '}
                {state.unlockedCityIds.length}/{CITY_REGIONS.length} {locale === 'en' ? 'cities' : 'kota'} ·{' '}
                {state.assets.length}/{CITY_ASSETS.length} {locale === 'en' ? 'assets' : 'aset'})
              </span>
            </div>
            <strong className="jm-mono jm-text-emerald">
              +{formatRupiah(totalPassiveDaily)} / {locale === 'en' ? 'day' : 'hari'}
            </strong>
          </div>

          {/* Central Kitchen & Bursa Bahan Supply Hub (Fase 2A) */}
          {(() => {
            const ck = state.centralKitchen;
            const ckDef = getCentralKitchenLevelDef(ck.level);
            const nextCkDef = ck.level < 3 ? CENTRAL_KITCHEN_LEVELS[ck.level + 1] : null;
            const packCost = getEffectivePantryPackCost(state);
            const mkt = getMarketConditionDef(state.marketConditionId);
            const hasVan = hasAsset(state, 'mobil-box');
            const fillPct = ckDef.capacity > 0 ? Math.min(100, Math.round((ck.pantryStock / ckDef.capacity) * 100)) : 0;
            return (
              <div className="jm-supply-card" id="jm-central-kitchen-card">
                <div className="jm-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span className="jm-emoji-badge"><Warehouse size={20} color="#7EE8C0" /></span>
                    <div>
                      <h3 className="jm-card-title">{t('juragan.centralKitchen')}</h3>
                      <span className="jm-dim">
                        Lv.{ck.level} · {ckDef.name[locale]}
                      </span>
                    </div>
                  </div>
                  <span className={`jm-market-ticker is-${mkt.tone}`}>
                    <span>{mkt.emoji}</span>
                    <span>{mkt.name[locale]}</span>
                  </span>
                </div>

                <p className="jm-muted">{mkt.description[locale]}</p>

                {ck.level >= 1 ? (
                  <>
                    <div className="jm-supply-stats">
                      <span className="jm-tag jm-tag-emerald jm-mono">
                        Pantry: {ck.pantryStock}/{ckDef.capacity}
                      </span>
                      <span className="jm-tag">
                        {locale === 'en' ? `Upkeep ${formatRupiah(ckDef.dailyUpkeep)}/day` : `Rawat ${formatRupiah(ckDef.dailyUpkeep)}/hr`}
                      </span>
                      {hasVan && (
                        <span className="jm-tag jm-tag-cyan">
                          <Truck size={11} /> {locale === 'en' ? 'Van -20%' : 'Mobil Box -20%'}
                        </span>
                      )}
                      {getTotalSecondFloorRent(state) > 0 && (
                        <span className="jm-tag jm-tag-brass jm-mono">
                          🏠 Kos: +{formatRupiah(getTotalSecondFloorRent(state))}/{locale === 'en' ? 'day' : 'hr'}
                        </span>
                      )}
                    </div>
                    <div className="jm-progress" aria-label="Stok Central Kitchen">
                      <div className="jm-progress-fill" style={{ width: `${fillPct}%` }} />
                    </div>
                    <div className="jm-card-footer" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <button
                        type="button"
                        className="jm-btn jm-btn-emerald jm-btn-sm"
                        disabled={ck.pantryStock >= ckDef.capacity || state.cash < packCost}
                        onClick={() => {
                          const res = buyPantryBulkStock(state, 1);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(
                              locale === 'en'
                                ? `Bought +${CENTRAL_KITCHEN_PACK_UNITS} bulk pantry units!`
                                : `Berhasil kulak +${CENTRAL_KITCHEN_PACK_UNITS} stok pantry!`,
                              'ok',
                            );
                          } else if (res.error) showToast(res.error, 'warn');
                        }}
                      >
                        +{CENTRAL_KITCHEN_PACK_UNITS} Pantry ({formatRupiah(packCost)})
                      </button>

                      <button
                        type="button"
                        className={`jm-btn jm-btn-sm ${ck.autoDistribute ? 'jm-btn-brass' : 'jm-btn-ghost'}`}
                        onClick={() => {
                          const res = toggleCentralKitchenAuto(state);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(
                              res.state.centralKitchen.autoDistribute
                                ? locale === 'en' ? 'Auto-supply ON!' : 'Distribusi otomatis AKTIF!'
                                : locale === 'en' ? 'Auto-supply PAUSED' : 'Distribusi otomatis NONAKTIF',
                              'info',
                            );
                          }
                        }}
                      >
                        <Truck size={13} />{' '}
                        {ck.autoDistribute
                          ? locale === 'en' ? 'Auto-Supply: ON' : 'Kirim Otomatis: ON'
                          : locale === 'en' ? 'Auto-Supply: OFF' : 'Kirim Otomatis: OFF'}
                      </button>

                      {nextCkDef && (
                        <button
                          type="button"
                          className="jm-btn jm-btn-ghost jm-btn-sm"
                          disabled={state.cash < nextCkDef.upgradeCost}
                          onClick={() => {
                            const res = upgradeCentralKitchen(state);
                            if (res.ok) {
                              commitState(res.state, true);
                              showToast(`Central Kitchen Lv.${res.state.centralKitchen.level}!`, 'ok');
                            } else if (res.error) showToast(res.error, 'warn');
                          }}
                        >
                          Upgrade Lv.{nextCkDef.level} ({formatRupiah(nextCkDef.upgradeCost)})
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="jm-card-footer">
                    <span className="jm-dim">
                      {locale === 'en'
                        ? 'Auto-refill all branches & buy bulk when prices drop!'
                        : 'Refill otomatis semua cabang & borong murah pas harga turun!'}
                    </span>
                    <button
                      type="button"
                      className="jm-btn jm-btn-emerald jm-btn-sm"
                      disabled={!nextCkDef || state.cash < nextCkDef.upgradeCost}
                      onClick={() => {
                        const res = upgradeCentralKitchen(state);
                        if (res.ok) {
                          commitState(res.state, true);
                          showToast(
                            locale === 'en' ? 'Central Kitchen built! (+10 bonus pantry)' : 'Central Kitchen dibangun! (+10 stok awal)',
                            'ok',
                          );
                        } else if (res.error) showToast(res.error, 'warn');
                      }}
                    >
                      {locale === 'en' ? 'Build Hub' : 'Bangun Gudang'} ({formatRupiah(nextCkDef?.upgradeCost ?? 220000)})
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="jm-section-head">
            <h2 className="jm-section-title">
              <MapPin size={18} className="jm-text-brass" /> {getCafeCityDef(state.activeCityId).name[locale]}
            </h2>
            <button
              type="button"
              className="jm-btn jm-btn-ghost jm-btn-sm"
              onClick={() => {
                setSceneView('city');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <MapIcon size={13} /> {locale === 'en' ? 'View City Map' : 'Lihat Peta Kota'}
            </button>
          </div>

          <div className="jm-grid-2">
            {getDistrictsForCity(state.activeCityId).map((dist) => {
              const owned = state.branches.find((b) => b.id === dist.id);
              const isActive = state.activeBranchId === dist.id;
              const meetsReq =
                state.branches.length >= dist.requiredBranchesOrTier ||
                maxTierOwned >= dist.requiredBranchesOrTier;

              return (
                <div
                  key={dist.id}
                  className={`jm-card ${isActive ? 'is-highlight' : owned ? 'is-owned' : ''}`}
                >
                  <div className="jm-card-top">
                    <div>
                      <h3 className="jm-card-title">{dist.name[locale]}</h3>
                      <span className="jm-dim">{dist.crowdTag[locale]}</span>
                    </div>
                    {isActive ? (
                      <span className="jm-tag jm-tag-brass">
                        {locale === 'en' ? 'Active Branch' : 'Cabang Aktif'}
                      </span>
                    ) : owned ? (
                      <span className="jm-tag jm-tag-emerald">
                        {locale === 'en' ? `Owned (T${owned.tier})` : `Dimiliki (T${owned.tier})`}
                      </span>
                    ) : (
                      <span className="jm-tag">{locale === 'en' ? 'For Sale' : 'DIJUAL'}</span>
                    )}
                  </div>
                  <p className="jm-muted">{dist.tagline[locale]}</p>
                  <div className="jm-card-meta-row">
                    <span>{locale === 'en' ? `Rev ×${dist.revenueMultiplier}` : `Omzet ×${dist.revenueMultiplier}`}</span>
                    <span>·</span>
                    <span>Tip ×{dist.tipMultiplier}</span>
                    <span>·</span>
                    <span>
                      {locale === 'en'
                        ? `Rent ${formatRupiah(dist.dailyRent)}/day`
                        : `Sewa ${formatRupiah(dist.dailyRent)}/hr`}
                    </span>
                    {owned?.hasManager && <span>· 👔</span>}
                    {owned?.secondFloor.unlocked && (
                      <span>· 🏠 {owned.secondFloor.rooms.length}/4</span>
                    )}
                  </div>
                  <div className="jm-card-footer">
                    {owned ? (
                      <button
                        type="button"
                        className={`jm-btn jm-btn-sm jm-btn-block ${isActive ? 'jm-btn-brass' : 'jm-btn-emerald'}`}
                        onClick={() => {
                          if (!isActive) {
                            const res = switchActiveBranch(state, dist.id);
                            if (res.ok) commitState(res.state, true);
                          }
                          setFloorView(1);
                          setSceneView('interior');
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <Store size={13} />{' '}
                        {isActive
                          ? locale === 'en' ? 'Enter Active Café' : 'Masuk Kafe Aktif'
                          : locale === 'en' ? 'Switch & Enter' : 'Pindah & Masuk'}
                      </button>
                    ) : (
                      <>
                        <strong className="jm-mono jm-text-brass">
                          {formatRupiah(dist.unlockCost)}
                        </strong>
                        <button
                          type="button"
                          className="jm-btn jm-btn-brass jm-btn-sm"
                          disabled={!meetsReq || state.cash < dist.unlockCost}
                          onClick={() => {
                            const res = unlockCityBranch(state, dist.id);
                            if (res.ok) {
                              commitState(res.state, true);
                              showToast(
                                locale === 'en'
                                  ? `${dist.name[locale]} branch opened!`
                                  : `Cabang ${dist.name[locale]} resmi dibuka!`,
                                'ok',
                              );
                            } else if (res.error) {
                              showToast(res.error, 'warn');
                            }
                          }}
                        >
                          {meetsReq
                            ? locale === 'en'
                              ? 'Open Branch'
                              : 'Buka Cabang'
                            : locale === 'en'
                              ? `Needs T${dist.requiredBranchesOrTier}`
                              : `Butuh T${dist.requiredBranchesOrTier}`}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="jm-section-head" style={{ marginTop: 8 }}>
            <h2 className="jm-section-title">
              <Building2 size={18} className="jm-text-brass" />{' '}
              {locale === 'en'
                ? `City Assets & Properties (${CITY_ASSETS.length})`
                : `Aset & Properti Kota (${CITY_ASSETS.length})`}
            </h2>
            <span className="jm-dim">Net Worth: <strong className="jm-mono jm-text-brass">{formatRupiah(netWorth)}</strong></span>
          </div>

          <div className="jm-grid-3">
            {CITY_ASSETS.map((asset) => {
              const owned = hasAsset(state, asset.id);
              return (
                <div key={asset.id} className={`jm-card ${owned ? 'is-owned' : ''}`}>
                  <div className="jm-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span className="jm-emoji-badge">{asset.emoji}</span>
                      <div>
                        <h3 className="jm-card-title">{asset.name[locale]}</h3>
                        <span className="jm-tag jm-tag-cyan" style={{ marginTop: 4 }}>
                          {asset.perkTag[locale]}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="jm-muted">{asset.description[locale]}</p>
                  <div className="jm-card-meta-row">
                    <span className="jm-text-emerald jm-mono">+{formatRupiah(asset.dailyIncome)}/hari</span>
                    {asset.dailyRatingBonus > 0 && (
                      <span>· +{asset.dailyRatingBonus.toFixed(2)}★/hr</span>
                    )}
                  </div>
                  <div className="jm-card-footer">
                    {owned ? (
                      <span className="jm-tag jm-tag-emerald">
                        <Check size={11} /> Dimiliki
                      </span>
                    ) : (
                      <>
                        <strong className="jm-mono jm-text-brass">{formatRupiah(asset.cost)}</strong>
                        <button
                          type="button"
                          className="jm-btn jm-btn-brass jm-btn-sm"
                          disabled={state.cash < asset.cost}
                          onClick={() => {
                            const res = purchaseCityAsset(state, asset.id);
                            if (res.ok) {
                              commitState(res.state, true);
                              showToast(`Aset baru: ${asset.name[locale]}!`, 'ok');
                            } else if (res.error) {
                              showToast(res.error, 'warn');
                            }
                          }}
                        >
                          {locale === 'en' ? 'Buy Asset' : 'Beli Aset'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── TAB 4: SOSIAL ── */}
      {activeTab === 'sosial' && (
        <section className="jm-panel">
          <div className="jm-code-box">
            <div>
              <div className="jm-dim">Kode Kafe Kamu</div>
              <div className="jm-code-value">{state.cafeCode}</div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="jm-btn jm-btn-ghost jm-btn-sm" onClick={handleCopyCode}>
                {copiedCode ? <Check size={14} /> : <Copy size={14} />}
                {copiedCode ? 'Tersalin' : 'Salin Kode'}
              </button>
              <button
                type="button"
                className="jm-btn jm-btn-brass jm-btn-sm"
                disabled={syncingEdge}
                onClick={handleManualSync}
              >
                <RefreshCw size={14} />
                {syncingEdge ? 'Menyimpan...' : 'Simpan & Sinkron ke Leaderboard'}
              </button>
            </div>
          </div>

          {/* Kunjungi Kafe Teman */}
          <div className="jm-card">
            <h3 className="jm-section-title" style={{ fontSize: '1.02rem' }}>
              <Users size={16} className="jm-text-brass" /> Kunjungi Kafe Teman
            </h3>
            <form className="jm-inline-form" onSubmit={handleLoadFriend}>
              <input
                type="text"
                className="jm-input jm-input-code"
                placeholder="JM-XXXXX"
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                maxLength={10}
              />
              <button
                type="submit"
                className="jm-btn jm-btn-emerald"
                disabled={friendLoading || !friendCodeInput.trim()}
              >
                {friendLoading ? 'Memuat...' : 'Kunjungi'}
              </button>
            </form>

            {visitingFriend && (
              <div className="jm-friend-stage">
                <div className="jm-card-top">
                  <div>
                    <h4 className="jm-card-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {visitingFriend.cafeName}
                      {visitingFriend.isSupporter && <Crown size={14} className="jm-text-brass" />}
                    </h4>
                    <span className="jm-dim">
                      Owner: {visitingFriend.ownerNickname} · Hari {visitingFriend.day} · {visitingFriend.branchCount} Cabang · ★ {visitingFriend.rating.toFixed(2)}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="jm-btn jm-btn-ghost jm-btn-sm"
                    onClick={() => setVisitingFriend(null)}
                  >
                    <X size={14} /> Tutup
                  </button>
                </div>

                <div className="jm-diorama-viewport" style={{ maxHeight: 280 }}>
                  <CafeDiorama25D
                    tier={visitingFriend.tier}
                    districtId={visitingFriend.activeBranchId}
                    unlockedGameCount={visitingFriend.unlockedGamesCount}
                    cafeName={visitingFriend.cafeName}
                    guests={[]}
                    brewQueue={[]}
                    dirtyTableIds={[]}
                    enabledCosmetics={visitingFriend.enabledCosmetics}
                    staff={[]}
                    locale={locale}
                    readonly
                    donorName={visitingFriend.isSupporter ? visitingFriend.ownerNickname : undefined}
                  />
                </div>

                <div className="jm-star-row" role="group" aria-label="Beri rating bintang">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      className="jm-star-btn"
                      data-active={star <= friendStars}
                      onClick={() => setFriendStars(star)}
                    >
                      ★
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  className="jm-input"
                  placeholder="Tulis review hangat untuk kafe temanmu..."
                  value={friendReviewText}
                  onChange={(e) => setFriendReviewText(e.target.value)}
                  maxLength={140}
                />

                <button
                  type="button"
                  className="jm-btn jm-btn-brass"
                  disabled={sendingTip || state.cash < JURAGAN_FRIEND_TIP_AMOUNT}
                  onClick={handleSendFriendTip}
                >
                  <Gift size={15} />
                  {sendingTip
                    ? 'Mengirim...'
                    : `Kirim Tip ${formatRupiah(JURAGAN_FRIEND_TIP_AMOUNT)} & Review`}
                </button>
              </div>
            )}
          </div>

          {/* Leaderboard Juragan */}
          <div className="jm-section-head">
            <h3 className="jm-section-title" style={{ fontSize: '1.02rem' }}>
              <Trophy size={16} className="jm-text-brass" /> Leaderboard Juragan (Top 30)
            </h3>
            <button type="button" className="jm-btn jm-btn-ghost jm-btn-sm" onClick={() => void loadLeaderboard()}>
              <RefreshCw size={13} /> Muat Ulang
            </button>
          </div>

          {lbLoading ? (
            <p className="jm-muted">Memuat peringkat kafe...</p>
          ) : leaderboard.length === 0 ? (
            <div className="jm-card">
              <p className="jm-muted">
                Belum ada data leaderboard online atau sedang offline. Tekan &quot;Simpan &amp; Sinkron&quot; untuk mendaftarkan kafemu!
              </p>
            </div>
          ) : (
            <div className="jm-leaderboard-list">
              {leaderboard.slice(0, 30).map((entry, idx) => (
                <div
                  key={`${entry.cafeCode}-${idx}`}
                  className={`jm-lb-row ${idx < 3 ? 'is-top' : ''}`}
                >
                  <span className="jm-lb-rank">{idx + 1}</span>
                  <div className="jm-lb-main">
                    <span className="jm-lb-name">
                      {entry.cafeName}
                      {entry.isSupporter && <Crown size={13} className="jm-text-brass" />}
                    </span>
                    <span className="jm-lb-sub">
                      {entry.ownerNickname} · Hari {entry.day} · {entry.branchCount} cabang · ★ {entry.rating.toFixed(2)}
                    </span>
                  </div>
                  <div className="jm-lb-value">
                    <div className="jm-mono jm-text-brass" style={{ fontSize: '0.84rem', fontWeight: 800 }}>
                      {formatRupiah(entry.netWorth)}
                    </div>
                    <button
                      type="button"
                      className="jm-link-danger"
                      style={{ color: 'var(--av-cyan)', padding: 0 }}
                      onClick={() => {
                        setFriendCodeInput(entry.cafeCode);
                        setVisitingFriend(entry);
                      }}
                    >
                      Lihat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── TAB 5: SUPPORTER (Saweria Zero-P2W Lounge) ── */}
      {activeTab === 'supporter' && (
        <section className="jm-panel">
          <div className="jm-fair-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <HeartHandshake size={20} className="jm-text-brass" />
              <h2 className="jm-section-title">Fair Zero-P2W Supporter Lounge</h2>
            </div>
            <p className="jm-muted">
              <strong>100% Zero Pay-to-Win</strong> — dukungan Saweria hanya membuka kosmetik hangat di dalam kafe &amp; apresiasi kreator. Tidak ada bonus kas, speed, atau keunggulan leaderboard.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <a
                href={SAWERIA_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="jm-btn jm-btn-brass"
              >
                <Coffee size={16} /> Traktir Kopi via Saweria <ExternalLink size={14} />
              </a>
              <span className="jm-dim">
                Sertakan kode <strong className="jm-mono jm-text-brass">{state.cafeCode}</strong> di pesan Saweria ya!
              </span>
            </div>
          </div>

          <div className="jm-card">
            <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
              <Gift size={16} className="jm-text-brass" /> Punya Kode Redeem?
            </h3>
            <form className="jm-inline-form" onSubmit={handleRedeemCode}>
              <input
                type="text"
                className="jm-input jm-input-code"
                placeholder="Masukkan kode supporter..."
                value={redeemInput}
                onChange={(e) => setRedeemInput(e.target.value)}
                maxLength={40}
              />
              <button
                type="submit"
                className="jm-btn jm-btn-emerald"
                disabled={redeeming || !redeemInput.trim()}
              >
                {redeeming ? 'Memeriksa...' : 'Klaim Hadiah'}
              </button>
            </form>
          </div>

          <div className="jm-section-head">
            <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
              4 Kosmetik Supporter
            </h3>
            <span className={`jm-tag ${state.supporter.isSupporter ? 'jm-tag-emerald' : ''}`}>
              {state.supporter.isSupporter ? 'Status: Supporter Aktif' : 'Belum Aktif'}
            </span>
          </div>

          <div className="jm-grid-2">
            {SUPPORTER_COSMETICS.map((cosmetic) => {
              const unlocked = state.supporter.unlockedCosmetics.includes(cosmetic.id);
              const enabled = state.supporter.enabledCosmetics.includes(cosmetic.id);
              return (
                <div
                  key={cosmetic.id}
                  className={`jm-card ${enabled ? 'is-highlight' : unlocked ? 'is-owned' : ''}`}
                >
                  <div className="jm-card-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                      <span className="jm-emoji-badge">{cosmetic.emoji}</span>
                      <div>
                        <h3 className="jm-card-title">{cosmetic.name[locale]}</h3>
                        <span className="jm-dim">
                          {unlocked ? (enabled ? 'Sedang tampil' : 'Nonaktif') : 'Terkunci'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <p className="jm-muted">{cosmetic.description[locale]}</p>
                  <div className="jm-card-footer">
                    {unlocked ? (
                      <button
                        type="button"
                        className={`jm-btn jm-btn-sm jm-btn-block ${enabled ? 'jm-btn-emerald' : 'jm-btn-ghost'}`}
                        onClick={() => {
                          const res = toggleSupporterCosmetic(state, cosmetic.id as SupporterCosmeticId);
                          if (res.ok) {
                            commitState(res.state, true);
                            showToast(
                              `${cosmetic.name[locale]} ${enabled ? 'disembunyikan' : 'ditampilkan'}!`,
                              'ok',
                            );
                          }
                        }}
                      >
                        {enabled ? 'ON — Tampil di Kafe' : 'OFF — Aktifkan'}
                      </button>
                    ) : (
                      <span className="jm-tag">
                        <Lock size={11} /> Khusus Supporter
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="jm-section-head" style={{ marginTop: 4 }}>
            <h3 className="jm-section-title" style={{ fontSize: '1rem' }}>
              🖼️ Wall of Fame Kafe
            </h3>
            <button type="button" className="jm-btn jm-btn-ghost jm-btn-sm" onClick={() => void loadWallOfFame()}>
              <RefreshCw size={13} /> Segarkan
            </button>
          </div>

          {wofLoading ? (
            <p className="jm-muted">Memuat daftar donatur...</p>
          ) : wallOfFame.length === 0 ? (
            <div className="jm-card">
              <p className="jm-muted">Jadilah donatur pertama yang terpajang di bingkai Wall of Fame ArenaVerse!</p>
            </div>
          ) : (
            <div className="jm-wof-grid">
              {wallOfFame.map((entry, idx) => (
                <div key={`${entry.donorName}-${idx}`} className="jm-wof-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                    <strong style={{ color: '#F4D28A' }}>
                      <Crown size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                      {entry.donorName}
                    </strong>
                    {entry.cafeCode && <span className="jm-dim jm-mono">{entry.cafeCode}</span>}
                  </div>
                  {entry.message && <p className="jm-muted">&ldquo;{entry.message}&rdquo;</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ── MODAL 1: Drama Lokal ── */}
      {state.pendingEvent && (
        <div className="jm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Drama Lokal">
          <div className="jm-modal-card">
            <div className="jm-modal-head">
              <span className="jm-pill jm-pill-amber">
                <Flame size={13} /> Drama Lokal
              </span>
              <span className="jm-dim">Shift dijeda otomatis</span>
            </div>
            <h2 className="jm-modal-title">{state.pendingEvent.title[locale]}</h2>
            <div className="jm-dialogue-box">
              <span className="jm-dialogue-emoji">{state.pendingEvent.emoji}</span>
              <div>
                <strong style={{ color: '#F4D28A' }}>{state.pendingEvent.speaker}</strong>
                <p className="jm-dialogue-text">{state.pendingEvent.dialogue[locale]}</p>
              </div>
            </div>
            <div className="jm-choice-list">
              {state.pendingEvent.choices.map((choice) => {
                const reqAsset = choice.requiresAssetId;
                const locked = Boolean(reqAsset && !hasAsset(state, reqAsset));
                const assetName = reqAsset ? getCityAssetDef(reqAsset)?.name[locale] ?? reqAsset : '';
                return (
                  <button
                    key={choice.id}
                    type="button"
                    className="jm-choice-btn"
                    disabled={locked}
                    onClick={() => handleDramaChoice(choice.id)}
                  >
                    <span className="jm-choice-label">{choice.label[locale]}</span>
                    <span className="jm-choice-hint">
                      {locked ? `🔒 Butuh ${assetName}` : choice.hint[locale]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 2: Duel Challenge Prompt ── */}
      {showDuelModal && state.pendingDuel && (() => {
        const duel = state.pendingDuel;
        const gameDef = getCafeGameShelfDef(duel.gameId);
        const hasPro = activeBranch.staff.some((s) => s.role === 'jagoan');
        return (
          <div className="jm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Tantangan Duel">
            <div className="jm-modal-card">
              <div className="jm-modal-head">
                <span className="jm-pill jm-pill-amber">
                  <Swords size={13} /> Tantangan Duel VIP
                </span>
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost jm-btn-sm"
                  onClick={() => setDuelModalDismissedId(duel.id)}
                >
                  Nanti
                </button>
              </div>
              <h2 className="jm-modal-title">
                {duel.challengerName} menantang {gameDef?.title[locale] ?? duel.gameId}!
              </h2>
              <div className="jm-dialogue-box">
                <span
                  className="jm-avatar-dot"
                  style={{ width: 44, height: 44, background: duel.challengerColor, fontSize: '1.1rem' }}
                >
                  {duel.challengerName.slice(0, 1)}
                </span>
                <div>
                  <strong style={{ color: '#F4D28A' }}>
                    {duel.challengerName} ·{' '}
                    <span className="jm-tag jm-tag-brass">{duel.difficulty.toUpperCase()}</span>
                  </strong>
                  <p className="jm-dialogue-text">&ldquo;{duel.taunt[locale]}&rdquo;</p>
                </div>
              </div>
              <div className="jm-ledger">
                <div className="jm-ledger-row">
                  <span>Hadiah Menang</span>
                  <strong className="jm-mono jm-text-emerald">+{formatRupiah(duel.rewardCash)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Bonus Rating</span>
                  <strong className="jm-mono jm-text-brass">+{duel.rewardRep.toFixed(2)} ★</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Risiko Kalah</span>
                  <strong className="jm-mono jm-text-coral">
                    -{formatRupiah(Math.round(duel.stakeCash * 0.4))}
                  </strong>
                </div>
              </div>
              <div className="jm-modal-actions">
                <button
                  type="button"
                  id="jm-play-duel-btn"
                  className="jm-btn jm-btn-brass jm-btn-lg"
                  onClick={() => setLiveDuelOpen(true)}
                >
                  <Swords size={18} /> Lawan Langsung (3D)
                </button>
                <button
                  type="button"
                  className="jm-btn jm-btn-emerald"
                  disabled={!hasPro}
                  onClick={handleStaffDuel}
                >
                  <Trophy size={16} />{' '}
                  {hasPro ? 'Suruh Jagoan Meja' : 'Suruh Jagoan Meja (Belum Punya Staf)'}
                </button>
                <button
                  type="button"
                  className="jm-btn jm-btn-ghost"
                  onClick={handleDeclineDuel}
                >
                  Tolak Sopan (-0.02 ★)
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── MODAL 3: Live Duel Match Overlay ── */}
      {liveDuelOpen && state.pendingDuel && (
        <LiveDuelModal
          challenge={state.pendingDuel}
          onFinish={handleLiveDuelFinish}
          onCancel={() => setLiveDuelOpen(false)}
        />
      )}

      {/* ── MODAL 4: Night Summary Ledger ── */}
      {state.phase === 'night' && state.dailySummary && (() => {
        const sum = state.dailySummary;
        const profitable = sum.netProfit >= 0;
        return (
          <div className="jm-modal-backdrop" role="dialog" aria-modal="true" aria-label="Rekap Malam">
            <div className="jm-modal-card">
              <div className="jm-modal-head">
                <span className="jm-pill jm-pill-amber">
                  <Moon size={13} /> Tutup Buku Hari {sum.day}
                </span>
                <span className="jm-tag">{sum.activeBranchName[locale]}</span>
              </div>
              <h2 className="jm-modal-title">Rekap Keuangan Malam</h2>

              <div className="jm-ledger">
                <div className="jm-ledger-row">
                  <span>Omzet Meja Aktif ({sum.ordersServed} pesanan)</span>
                  <strong className="jm-mono jm-text-emerald">+{formatRupiah(sum.activeRevenue)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Income Pasif Cabang Lain</span>
                  <strong className="jm-mono jm-text-emerald">+{formatRupiah(sum.branchPassiveIncome)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>{locale === 'en' ? 'Floor 2 Kos & Booth Rent' : 'Sewa Kos & Booth Lantai 2'}</span>
                  <strong className="jm-mono jm-text-emerald">+{formatRupiah(sum.secondFloorRentIncome ?? 0)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>{locale === 'en' ? 'City Assets Income' : 'Income Pasif Aset Kota'}</span>
                  <strong className="jm-mono jm-text-emerald">+{formatRupiah(sum.assetPassiveIncome)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>{locale === 'en' ? 'Supply Market' : 'Bursa Bahan'}</span>
                  <strong className="jm-dim">
                    {getMarketConditionDef(sum.marketConditionId ?? 'normal').emoji}{' '}
                    {getMarketConditionDef(sum.marketConditionId ?? 'normal').name[locale]}
                  </strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Bonus / Taruhan Duel</span>
                  <strong className={`jm-mono ${sum.duelBonus >= 0 ? 'jm-text-emerald' : 'jm-text-coral'}`}>
                    {sum.duelBonus >= 0 ? `+${formatRupiah(sum.duelBonus)}` : formatRupiah(sum.duelBonus)}
                  </strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Sewa &amp; Perawatan</span>
                  <strong className="jm-mono jm-text-coral">-{formatRupiah(sum.rentExpense)}</strong>
                </div>
                <div className="jm-ledger-row">
                  <span>Gaji Karyawan</span>
                  <strong className="jm-mono jm-text-coral">-{formatRupiah(sum.wageExpense)}</strong>
                </div>
                <div className="jm-ledger-row is-total">
                  <span>Laba Bersih</span>
                  <span className={`jm-mono ${profitable ? 'jm-text-emerald' : 'jm-text-coral'}`}>
                    {profitable ? `+${formatRupiah(sum.netProfit)}` : formatRupiah(sum.netProfit)}
                  </span>
                </div>
                <div className="jm-ledger-row">
                  <span>Perubahan Rating</span>
                  <strong className={`jm-mono ${sum.ratingDelta >= 0 ? 'jm-text-brass' : 'jm-text-coral'}`}>
                    {sum.ratingDelta >= 0 ? `+${sum.ratingDelta.toFixed(2)}` : sum.ratingDelta.toFixed(2)} ★
                  </strong>
                </div>
              </div>

              {sum.newReviews.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span className="jm-dim" style={{ fontWeight: 700 }}>Kata Pelanggan Malam Ini:</span>
                  {sum.newReviews.map((rev) => (
                    <div key={rev.id} className="jm-review-item">
                      <div className="jm-review-head">
                        <strong>{rev.author}</strong>
                        <span className="jm-text-brass">{'★'.repeat(Math.max(1, Math.min(5, rev.stars)))}</span>
                      </div>
                      <p className="jm-muted">{rev.text}</p>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                id="jm-next-day-btn"
                className="jm-btn jm-btn-brass jm-btn-lg jm-btn-block"
                onClick={handleStartNextDay}
              >
                <Play size={17} /> Lanjut Hari ke-{state.day + 1}
              </button>
            </div>
          </div>
        );
      })()}

      {/* ── Toast Notification ── */}
      {toast && (
        <div className={`jm-toast ${toast.tone === 'ok' ? 'is-ok' : toast.tone === 'warn' ? 'is-warn' : ''}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
}
