'use client';

import React from 'react';
import {
  formatRupiah,
  getCafeCityDef,
  getSecondFloorRoomDef,
  SECOND_FLOOR_MAINTAIN_COST,
  SECOND_FLOOR_ROOM_DEFS,
  SECOND_FLOOR_UNLOCK_COST,
  type CafeBranchState,
  type CafeCityId,
  type SecondFloorRoomState,
  type SecondFloorRoomType,
} from '@arenaverse/config';

export interface SecondFloorPanelProps {
  branch: CafeBranchState;
  cityId: CafeCityId;
  cash: number;
  locale: 'id' | 'en';
  onUnlockFloor: () => void;
  onBuildRoom: (slot: 0 | 1 | 2 | 3, type: SecondFloorRoomType) => void;
  onMaintainRoom: (slot: 0 | 1 | 2 | 3) => void;
  onGoUpgradeTier?: () => void;
}

const SLOTS: readonly (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];

function roomRank(type: SecondFloorRoomType): number {
  const idx = SECOND_FLOOR_ROOM_DEFS.findIndex((r) => r.type === type);
  return idx >= 0 ? idx : 0;
}

function conditionTone(condition: number): { className: string; labelId: string; labelEn: string; color: string } {
  if (condition >= 70) {
    return { className: 'jm-progress jm-progress-emerald', labelId: 'Prima', labelEn: 'Great', color: '#4AD69F' };
  }
  if (condition >= 40) {
    return { className: 'jm-progress', labelId: 'Perlu Cek', labelEn: 'Fair', color: '#F0CB7B' };
  }
  return { className: 'jm-progress jm-progress-coral', labelId: 'Aus', labelEn: 'Worn', color: '#F47A73' };
}

export function SecondFloorPanel({
  branch,
  cityId,
  cash,
  locale,
  onUnlockFloor,
  onBuildRoom,
  onMaintainRoom,
  onGoUpgradeTier,
}: SecondFloorPanelProps) {
  const cityDef = getCafeCityDef(cityId);
  const kosMult = cityDef.kosRentMultiplier;
  const hasBonus = kosMult > 1;
  const bonusPct = Math.round((kosMult - 1) * 100);
  const isId = locale === 'id';

  const scaledRent = (baseRent: number) => Math.round(baseRent * kosMult);

  // State 1: Branch Tier < 2
  if (branch.tier < 2) {
    return (
      <div className="jm-panel" data-testid="second-floor-locked-tier">
        <div className="jm-section-head">
          <h3 className="jm-section-title">
            🏠 {isId ? 'Lantai 2 — Kos & Booth Privat' : 'Floor 2 — Dorms & Private Booths'}
          </h3>
          <span className="jm-tag jm-tag-brass">
            {isId ? 'Butuh Cabang Tier 2' : 'Requires Tier 2'}
          </span>
        </div>

        <div
          className="jm-card is-highlight"
          style={{
            borderStyle: 'dashed',
            borderColor: 'rgba(226, 180, 90, 0.45)',
            alignItems: 'center',
            textAlign: 'center',
            padding: '28px 20px',
            gap: 12,
          }}
        >
          <div style={{ fontSize: '2.4rem', lineHeight: 1 }}>🏗️</div>
          <h4 className="jm-card-title" style={{ fontSize: '1.08rem' }}>
            {isId
              ? 'Naikkan Cabang ke Tier 2 untuk Bangun Lantai 2!'
              : 'Upgrade Branch to Tier 2 to Unlock Floor 2!'}
          </h4>
          <p className="jm-muted" style={{ maxWidth: 520 }}>
            {isId
              ? 'Lantai 2 mengubah kedai kopimu jadi bangunan 2 tingkat bergaya kos & gaming lounge: 4 kamar sewa harian lengkap dengan penghuni, bonus rating, dan sinergi jajan kopi.'
              : 'Floor 2 turns your café into a cozy 2-story dorm & gaming lounge: 4 nightly rental rooms with tenants, rating boosts, and snack order synergy.'}
          </p>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'center',
              gap: 6,
              marginTop: 2,
            }}
          >
            {SECOND_FLOOR_ROOM_DEFS.map((room) => (
              <span key={room.type} className="jm-tag">
                {room.emoji} {room.name[locale]}
              </span>
            ))}
          </div>

          {onGoUpgradeTier && (
            <button
              type="button"
              className="jm-btn jm-btn-brass jm-btn-lg"
              style={{ marginTop: 8 }}
              onClick={onGoUpgradeTier}
            >
              ⬆️ {isId ? 'Pergi ke Upgrade Cabang' : 'Go to Branch Upgrade'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // State 2: Branch Tier >= 2, Floor 2 not yet unlocked
  if (!branch.secondFloor.unlocked) {
    const canAffordUnlock = cash >= SECOND_FLOOR_UNLOCK_COST;
    return (
      <div className="jm-panel" data-testid="second-floor-unlock-preview">
        <div className="jm-section-head">
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <h3 className="jm-section-title">
              🏠 {isId ? 'Bangun Lantai 2 — Kos & Booth' : 'Build Floor 2 — Dorms & Booths'}
            </h3>
            {hasBonus && (
              <span className="jm-tag jm-tag-emerald">
                ✨ {isId ? `Bonus ${cityDef.name.id.split(' ')[0]} +${bonusPct}% Sewa` : `${cityDef.id.toUpperCase()} +${bonusPct}% Rent`}
              </span>
            )}
          </div>
          <span className="jm-tag jm-tag-cyan">4 {isId ? 'Slot Kamar' : 'Room Slots'}</span>
        </div>

        <p className="jm-muted">
          {isId
            ? 'Tambah lantai dua tepat di atas atap kafe! Pilih sendiri kombinasi kamar kos mahasiswa, kos AC, ruang VIP board game, atau gaming booth privat.'
            : 'Stack a cozy second story right on top of your café roof! Mix and match student dorms, AC rooms, VIP board game suites, or private gaming booths.'}
        </p>

        <div className="jm-grid-2">
          {SECOND_FLOOR_ROOM_DEFS.map((def) => {
            const rent = scaledRent(def.dailyRent);
            return (
              <div key={def.type} className="jm-card">
                <div className="jm-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="jm-emoji-badge">{def.emoji}</div>
                    <div>
                      <h4 className="jm-card-title">{def.name[locale]}</h4>
                      <span className="jm-dim">
                        {isId ? 'Modal bangun' : 'Build cost'}:{' '}
                        <span className="jm-mono jm-text-brass">{formatRupiah(def.buildCost)}</span>
                      </span>
                    </div>
                  </div>
                  <span className="jm-tag jm-tag-emerald jm-mono">
                    {formatRupiah(rent)}/{isId ? 'hr' : 'd'}
                  </span>
                </div>
                <p className="jm-muted" style={{ fontSize: '0.8rem' }}>
                  {def.description[locale]}
                </p>
                <div className="jm-card-meta-row">
                  <span className="jm-tag jm-tag-brass">
                    ⭐ +{def.ratingBonus.toFixed(2)} {isId ? 'rating' : 'rep'}
                  </span>
                  <span className="jm-tag">
                    ☕ +{formatRupiah(def.snackSynergy)}/{isId ? 'hr jajan' : 'd snacks'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="jm-passive-banner"
          style={{
            background: 'linear-gradient(135deg, rgba(226, 180, 90, 0.14) 0%, rgba(30, 168, 118, 0.12) 100%)',
            border: '1px solid rgba(226, 180, 90, 0.36)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <strong style={{ color: '#F4D28A', fontSize: '0.94rem' }}>
              {isId ? 'Siap Cor Dak Lantai 2?' : 'Ready to Construct Floor 2?'}
            </strong>
            <span className="jm-dim">
              {isId
                ? 'Sekali buka, 4 slot kamar siap diisi kapan saja & langsung tampil di Peta Kota.'
                : 'Once built, all 4 room slots unlock and appear visually on the City Map.'}
            </span>
          </div>
          <button
            type="button"
            className="jm-btn jm-btn-brass jm-btn-lg"
            disabled={!canAffordUnlock}
            onClick={onUnlockFloor}
          >
            🏗️{' '}
            {isId
              ? `Bangun Lantai 2 (${formatRupiah(SECOND_FLOOR_UNLOCK_COST)})`
              : `Build Floor 2 (${formatRupiah(SECOND_FLOOR_UNLOCK_COST)})`}
          </button>
        </div>
      </div>
    );
  }

  // State 3: Unlocked — interactive 2x2 architectural floorplan grid
  const roomsBySlot = new Map<number, SecondFloorRoomState>();
  for (const room of branch.secondFloor.rooms) {
    roomsBySlot.set(room.slot, room);
  }

  const occupiedCount = branch.secondFloor.rooms.length;
  const totalDailyRent = branch.secondFloor.rooms.reduce((sum, room) => {
    const def = getSecondFloorRoomDef(room.type);
    const condFactor = Math.max(0.45, Math.min(1, room.condition / 100));
    return sum + Math.round(def.dailyRent * kosMult * condFactor);
  }, 0);
  const totalSynergy = branch.secondFloor.rooms.reduce((sum, room) => {
    return sum + getSecondFloorRoomDef(room.type).snackSynergy;
  }, 0);

  return (
    <div className="jm-panel" data-testid="second-floor-floorplan">
      <div className="jm-section-head">
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h3 className="jm-section-title">
            🏠 {isId ? 'Denah Lantai 2 — Kos & Booth' : 'Floor 2 Blueprint — Dorms & Booths'}
          </h3>
          {hasBonus && (
            <span className="jm-tag jm-tag-emerald">
              ✨ {isId ? `Sewa Kota +${bonusPct}%` : `City Rent +${bonusPct}%`}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <span className="jm-tag jm-tag-cyan jm-mono">
            🚪 {occupiedCount}/4 {isId ? 'Terisi' : 'Filled'}
          </span>
          <span className="jm-tag jm-tag-brass jm-mono">
            💰 {formatRupiah(totalDailyRent)}/{isId ? 'hr' : 'd'}
          </span>
          {totalSynergy > 0 && (
            <span className="jm-tag jm-tag-emerald jm-mono">
              ☕ +{formatRupiah(totalSynergy)}
            </span>
          )}
        </div>
      </div>

      {/* Subtle architectural corridor banner */}
      <div
        style={{
          padding: '6px 12px',
          borderRadius: 10,
          background: 'rgba(18, 13, 10, 0.72)',
          border: '1px dashed rgba(226, 180, 90, 0.25)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.76rem',
          color: 'var(--av-text-muted)',
        }}
      >
        <span>🪜 {isId ? 'Tangga Kafe → Lorong Kamar #1 – #4' : 'Café Stairs → Corridor Rooms #1 – #4'}</span>
        <span className="jm-mono" style={{ color: '#F0CB7B' }}>
          {cityDef.name[locale]} · ×{kosMult.toFixed(2)}
        </span>
      </div>

      {/* 2x2 Architectural Floorplan Grid */}
      <div className="jm-grid-2">
        {SLOTS.map((slot) => {
          const room = roomsBySlot.get(slot);
          const roomNum = slot + 1;

          if (!room) {
            return (
              <div
                key={slot}
                className="jm-card"
                style={{
                  borderStyle: 'dashed',
                  borderColor: 'rgba(226, 180, 90, 0.3)',
                  background: 'rgba(18, 13, 10, 0.6)',
                  gap: 10,
                }}
              >
                <div className="jm-card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="jm-mono"
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '3px 7px',
                        borderRadius: 6,
                        background: 'rgba(226, 180, 90, 0.14)',
                        color: '#F0CB7B',
                        border: '1px solid rgba(226, 180, 90, 0.28)',
                      }}
                    >
                      {isId ? `KAMAR #${roomNum}` : `ROOM #${roomNum}`}
                    </span>
                    <span className="jm-dim">{isId ? 'Kosong — siap dibangun' : 'Empty — ready to build'}</span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 6,
                  }}
                >
                  {SECOND_FLOOR_ROOM_DEFS.map((def) => {
                    const affordable = cash >= def.buildCost;
                    const rent = scaledRent(def.dailyRent);
                    return (
                      <button
                        key={def.type}
                        type="button"
                        disabled={!affordable}
                        onClick={() => onBuildRoom(slot, def.type)}
                        className="jm-btn jm-btn-ghost jm-btn-sm"
                        style={{
                          flexDirection: 'column',
                          alignItems: 'flex-start',
                          justifyContent: 'space-between',
                          minHeight: 74,
                          padding: '8px 9px',
                          whiteSpace: 'normal',
                          textAlign: 'left',
                          borderColor: affordable ? 'rgba(226, 180, 90, 0.28)' : 'rgba(255,255,255,0.08)',
                          background: affordable ? 'rgba(34, 24, 18, 0.92)' : 'rgba(18, 13, 10, 0.4)',
                          gap: 3,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, width: '100%' }}>
                          <span style={{ fontSize: '1rem' }}>{def.emoji}</span>
                          <span style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--av-text)', lineHeight: 1.15 }}>
                            {def.name[locale]}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 4 }}>
                          <span className="jm-mono" style={{ fontSize: '0.72rem', color: '#F0CB7B' }}>
                            {formatRupiah(def.buildCost)}
                          </span>
                          <span className="jm-mono" style={{ fontSize: '0.68rem', color: '#62E1B1' }}>
                            +{Math.round(rent / 1000)}rb
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          const def = getSecondFloorRoomDef(room.type);
          const cond = conditionTone(room.condition);
          const currentRank = roomRank(room.type);
          const baseRentScaled = scaledRent(def.dailyRent);
          const effectiveRent = Math.round(baseRentScaled * Math.max(0.45, Math.min(1, room.condition / 100)));
          const upgradeOptions = SECOND_FLOOR_ROOM_DEFS.filter((r) => roomRank(r.type) > currentRank);
          const canMaintain = room.condition < 100 && cash >= SECOND_FLOOR_MAINTAIN_COST;

          return (
            <div key={slot} className="jm-card is-owned" style={{ gap: 10 }}>
              <div className="jm-card-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <div className="jm-emoji-badge">{def.emoji}</div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span
                        className="jm-mono"
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          color: '#62E1B1',
                          letterSpacing: '0.04em',
                        }}
                      >
                        #{roomNum}
                      </span>
                      <h4 className="jm-card-title" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {def.name[locale]}
                      </h4>
                    </div>
                    <div className="jm-dim" style={{ marginTop: 2 }}>
                      👤 <strong style={{ color: 'var(--av-text)' }}>{room.tenantName}</strong> · {room.tenantRole}
                    </div>
                  </div>
                </div>
                <span className="jm-tag jm-tag-brass jm-mono" style={{ flexShrink: 0 }}>
                  {formatRupiah(effectiveRent)}/{isId ? 'hr' : 'd'}
                </span>
              </div>

              {/* Room condition bar */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                  <span style={{ color: 'var(--av-text-muted)' }}>
                    {isId ? 'Kondisi Kamar' : 'Room Condition'}
                  </span>
                  <span className="jm-mono" style={{ color: cond.color, fontWeight: 700 }}>
                    {Math.round(room.condition)}% · {isId ? cond.labelId : cond.labelEn}
                  </span>
                </div>
                <div className={cond.className} style={{ height: 9 }}>
                  <div
                    className="jm-progress-fill"
                    style={{ width: `${Math.max(0, Math.min(100, room.condition))}%` }}
                  />
                </div>
              </div>

              <div className="jm-card-meta-row">
                <span className="jm-tag jm-tag-emerald">
                  ☕ +{formatRupiah(def.snackSynergy)}/{isId ? 'hr jajan' : 'd snacks'}
                </span>
                <span className="jm-tag">
                  ⭐ +{def.ratingBonus.toFixed(2)}
                </span>
                {room.condition < 95 && (
                  <span className="jm-dim">
                    ({isId ? 'maks' : 'max'} {formatRupiah(baseRentScaled)})
                  </span>
                )}
              </div>

              <div className="jm-card-footer" style={{ paddingTop: 4, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <button
                  type="button"
                  className={room.condition < 65 ? 'jm-btn jm-btn-emerald jm-btn-sm' : 'jm-btn jm-btn-ghost jm-btn-sm'}
                  disabled={!canMaintain}
                  onClick={() => onMaintainRoom(slot)}
                >
                  🧹{' '}
                  {room.condition >= 100
                    ? isId
                      ? 'Sudah Kinclong'
                      : 'Spotless'
                    : isId
                      ? `Rawat Kamar (${formatRupiah(SECOND_FLOOR_MAINTAIN_COST)})`
                      : `Maintain (${formatRupiah(SECOND_FLOOR_MAINTAIN_COST)})`}
                </button>

                {upgradeOptions.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {upgradeOptions.map((up) => (
                      <button
                        key={up.type}
                        type="button"
                        className="jm-btn jm-btn-brass jm-btn-sm"
                        disabled={cash < up.buildCost}
                        onClick={() => onBuildRoom(slot, up.type)}
                        title={`${up.name[locale]} — ${formatRupiah(scaledRent(up.dailyRent))}/${isId ? 'hr' : 'd'}`}
                      >
                        {up.emoji} {formatRupiah(up.buildCost)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default SecondFloorPanel;
