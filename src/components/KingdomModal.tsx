import React, { useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Coins,
  Crown,
  Flag,
  Heart,
  HeartPulse,
  Plus,
  Shield,
  Swords,
  Zap,
} from 'lucide-react';
import { ArmyStance, EnemyFactionId, KingdomState, SoldierType } from '../types/game';
import { OnlineModeRule, RemotePlayerSnapshot } from '../types/online';
import {
  ENEMY_FACTION_LIST,
  getArmyUpgradeCost,
  getSoldierPowerMultiplier,
  KINGDOM_COSTS,
  MAX_ARMY_LEVEL,
  PLAYER_BANNER_OPTIONS,
  SOLDIER_SPECS,
} from '../engine/factions';
import { ModalTabItem, ResponsiveModalShell } from './ResponsiveModalShell';

type KingdomTab = 'ARMY' | 'DIPLOMACY';

interface KingdomModalProps {
  gold: number;
  kingdom: KingdomState;
  nationIslandCounts: Record<EnemyFactionId, number>;
  onlineMode?: boolean;
  onlineRule?: OnlineModeRule;
  onlineSelfId?: string;
  onlinePlayers?: RemotePlayerSnapshot[];
  onlineWarDeclarations?: Record<string, string[]>;
  armyStance?: ArmyStance;
  wood?: number;
  iron?: number;
  fortTurretIslandIds?: string[];
  ownedIslands?: Array<{ id: string; name: string }>;
  language?: 'tr' | 'en';
  onFoundKingdom: (name: string, bannerColor: string) => void;
  onRecruitSoldier: (type: SoldierType, count?: number) => void;
  onUpgradeArmy: () => void;
  onRecruitShip: (count?: number) => void;
  onHealArmy: () => void;
  onDeclareWar: (factionId: EnemyFactionId) => void;
  onDeclareOnlineWar?: (targetPlayerId: string, cancel?: boolean) => void;
  onSetArmyStance?: (stance: ArmyStance) => void;
  onBuildFortTurret?: (islandId: string) => void;
  onClose: () => void;
}

const TinyWeaponBadgeIcon: React.FC<{ type: SoldierType }> = ({ type }) => {
  switch (type) {
    case 'SWORDSMAN':
      return <Swords className="w-3.5 h-3.5" />;
    case 'MUSKETEER':
      return (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M3 19l15-13 3 2-12 11z" />
        </svg>
      );
    case 'HEAVY_GUARD':
      return <Shield className="w-3.5 h-3.5" />;
    case 'GRENADIER':
      return (
        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="currentColor" aria-hidden="true">
          <circle cx="11" cy="14" r="6" />
          <path d="M15 8l3-3" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
  }
};

// Detailed Hand-Crafted Pirate Character Illustrations matching menu_design_kingdom_1797497299960.jpg
const SoldierFigureIllustration: React.FC<{ type: SoldierType; accentColor?: string }> = ({
  type,
  accentColor = '#1C6843',
}) => {
  switch (type) {
    case 'SWORDSMAN':
      return (
        <svg viewBox="0 0 96 110" className="w-24 h-28 drop-shadow-sm" aria-hidden="true">
          {/* Tricorn Hat */}
          <path d="M29 22c6-9 24-9 30 0l-5 4H34z" fill="#2A2622" stroke="#14110E" strokeWidth="2" />
          {/* Head */}
          <circle cx="44" cy="30" r="8" fill="#E8C7A6" stroke="#14110E" strokeWidth="2" />
          {/* Coat & Shirt */}
          <path d="M33 40h22l3 26H30z" fill={accentColor} stroke="#14110E" strokeWidth="2" />
          <path d="M40 40l4 18 4-18z" fill="#F2ECE0" />
          {/* Boots & Legs */}
          <path d="M34 66h8v24h-8zM46 66h8v24h-8z" fill="#26211D" stroke="#14110E" strokeWidth="2" />
          {/* Cutlass Sword */}
          <path d="M56 52l22-22 3 3-20 22z" fill="#D4D9DD" stroke="#14110E" strokeWidth="1.8" />
          <path d="M54 50l6 6" stroke="#B68B3A" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'MUSKETEER':
      return (
        <svg viewBox="0 0 96 110" className="w-24 h-28 drop-shadow-sm" aria-hidden="true">
          <path d="M28 22c7-9 23-9 29 0l-5 4H33z" fill="#2A2622" stroke="#14110E" strokeWidth="2" />
          <circle cx="43" cy="30" r="8" fill="#E8C7A6" stroke="#14110E" strokeWidth="2" />
          <path d="M33 40h20l3 26H30z" fill={accentColor} stroke="#14110E" strokeWidth="2" />
          <path d="M33 66h8v24h-8zM45 66h8v24h-8z" fill="#B5AB96" stroke="#14110E" strokeWidth="2" />
          <path d="M33 78h8v12h-8zM45 78h8v12h-8z" fill="#241F1B" stroke="#14110E" strokeWidth="1.8" />
          {/* Long Musket */}
          <path d="M26 48l56-4v4l-54 5z" fill="#6D4726" stroke="#14110E" strokeWidth="2" />
          <line x1="56" y1="45" x2="86" y2="43" stroke="#535D63" strokeWidth="3" />
        </svg>
      );
    case 'HEAVY_GUARD':
      return (
        <svg viewBox="0 0 96 110" className="w-24 h-28 drop-shadow-sm" aria-hidden="true">
          {/* Helmet */}
          <path d="M35 28c0-9 16-9 16 0v4H35z" fill="#8B969E" stroke="#14110E" strokeWidth="2" />
          <circle cx="43" cy="32" r="6" fill="#E8C7A6" stroke="#14110E" strokeWidth="1.8" />
          {/* Tunic */}
          <path d="M32 40h22l3 26H29z" fill={accentColor} stroke="#14110E" strokeWidth="2" />
          <path d="M33 66h8v24h-8zM45 66h8v24h-8z" fill="#26211D" stroke="#14110E" strokeWidth="2" />
          {/* Halberd Spear */}
          <line x1="26" y1="16" x2="26" y2="90" stroke="#5D3D22" strokeWidth="3.5" />
          <polygon points="26,8 30,22 22,22" fill="#A0ACB4" stroke="#14110E" strokeWidth="1.8" />
          {/* Heater Shield */}
          <path d="M48 44h22v16c0 10-11 16-11 16s-11-6-11-16z" fill="#A0ACB4" stroke="#14110E" strokeWidth="2.2" />
          <path d="M59 48v20M52 55h14" stroke="#2D363C" strokeWidth="2" />
        </svg>
      );
    case 'GRENADIER':
      return (
        <svg viewBox="0 0 96 110" className="w-24 h-28 drop-shadow-sm" aria-hidden="true">
          <path d="M35 26c0-8 16-8 16 0l2 3H33z" fill="#4A3828" stroke="#14110E" strokeWidth="2" />
          <circle cx="43" cy="31" r="7.5" fill="#E8C7A6" stroke="#14110E" strokeWidth="2" />
          <path d="M33 40h20l3 26H30z" fill="#6F4F37" stroke="#14110E" strokeWidth="2" />
          <path d="M33 66h8v24h-8zM45 66h8v24h-8z" fill="#26211D" stroke="#14110E" strokeWidth="2" />
          {/* Held Bomb & Satchel Bomb */}
          <circle cx="24" cy="58" r="6" fill="#2B3136" stroke="#14110E" strokeWidth="2" />
          <circle cx="66" cy="38" r="6.5" fill="#2B3136" stroke="#14110E" strokeWidth="2" />
          <path d="M68 32l4-4" stroke="#D97706" strokeWidth="2" />
          <circle cx="73" cy="27" r="2" fill="#F59E0B" />
        </svg>
      );
  }
};

export const KingdomModal: React.FC<KingdomModalProps> = ({
  gold,
  kingdom,
  nationIslandCounts,
  onlineMode = false,
  onlineRule = 'PVP',
  onlineSelfId = '',
  onlinePlayers = [],
  onlineWarDeclarations = {},
  armyStance = 'CHARGE',
  wood = 0,
  iron = 0,
  fortTurretIslandIds = [],
  ownedIslands = [],
  language = 'tr',
  onFoundKingdom,
  onRecruitSoldier,
  onUpgradeArmy,
  onRecruitShip,
  onHealArmy,
  onDeclareWar,
  onDeclareOnlineWar,
  onSetArmyStance,
  onBuildFortTurret,
  onClose,
}) => {
  const isEn = language === 'en';
  const [tab, setTab] = useState<KingdomTab>('ARMY');
  const [draftName, setDraftName] = useState(kingdom.name || 'Korsan Krallığı');
  const [draftColor, setDraftColor] = useState(kingdom.bannerColor || '#10B981');
  const lastPurchaseClickRef = useRef<number>(0);

  const runGuardedPurchase = (fn: () => void) => {
    const now = performance.now();
    if (now - lastPurchaseClickRef.current < 120) return;
    lastPurchaseClickRef.current = now;
    fn();
  };

  const incomingWarNames =
    onlineMode && onlineRule === 'PVP' && onlineSelfId
      ? onlinePlayers
          .filter((rp) => rp.id !== onlineSelfId && onlineWarDeclarations[rp.id]?.includes(onlineSelfId))
          .map((rp) => rp.name)
      : [];

  const armyLevel = Math.max(1, kingdom.armyLevel || 1);
  const conqueredCount = kingdom.conqueredIslandIds.length;
  const armyUpgradeCost = getArmyUpgradeCost(armyLevel);
  const { hpMult, dmgMult } = getSoldierPowerMultiplier(armyLevel);

  const unitCounts: Record<SoldierType, number> = {
    SWORDSMAN: kingdom.soldiers.filter((s) => s.type === 'SWORDSMAN').length,
    MUSKETEER: kingdom.soldiers.filter((s) => s.type === 'MUSKETEER').length,
    HEAVY_GUARD: kingdom.soldiers.filter((s) => s.type === 'HEAVY_GUARD').length,
    GRENADIER: kingdom.soldiers.filter((s) => s.type === 'GRENADIER').length,
  };
  const hasInjuredSoldiers = kingdom.soldiers.some((s) => s.hp < s.maxHp);
  const tributeAmount = kingdom.founded ? 10 + conqueredCount * 15 : 0;

  const tabs: ModalTabItem[] | undefined = kingdom.founded
    ? [
        {
          id: 'ARMY',
          label: isEn ? 'Army & Fleet' : 'Ordu & Donanma',
          badge: undefined,
        },
        {
          id: 'DIPLOMACY',
          label: isEn ? 'Diplomacy' : 'Diplomasi',
          badge: incomingWarNames.length > 0 ? incomingWarNames.length : undefined,
          alert: incomingWarNames.length > 0,
        },
      ]
    : undefined;

  const headerGold = (
    <div className="inline-flex items-center gap-2 font-mono-num text-xs sm:text-sm font-bold text-[#F5ECD5] px-3.5 py-1 rounded-sm bg-[#25201A]/90 border border-[#9E7D41]/60 shadow">
      <Coins className="w-3.5 h-3.5 text-[#EAB94A] shrink-0" />
      <span>{gold.toLocaleString(isEn ? 'en-US' : 'tr-TR')} G</span>
    </div>
  );

  // Dark Ash Wood Command Footer matching bottom bar of menu_design_kingdom_1797497299960.jpg
  const kingdomFooter =
    kingdom.founded && tab === 'ARMY' ? (
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {!onlineMode && onSetArmyStance && (
            <>
              <span className="font-serif-body text-xs sm:text-sm font-semibold text-[#E8DFCE] mr-1">
                {isEn ? 'Army Stance' : 'Ordu Düzeni'}
              </span>
              {(
                [
                  { id: 'CHARGE', label: isEn ? 'Charge' : 'Hücum' },
                  { id: 'DEFEND', label: isEn ? 'Defend' : 'Savunma' },
                  { id: 'FOLLOW', label: isEn ? 'Follow' : 'Takip' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSetArmyStance(opt.id)}
                  className={`min-h-[34px] px-4 py-1 rounded-sm text-xs font-serif-body font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    armyStance === opt.id
                      ? 'btn-emerald'
                      : 'bg-[#1D1915] border border-[#5B5042] text-[#D8CFC0] hover:text-[#FFF8E7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={armyLevel >= MAX_ARMY_LEVEL || gold < armyUpgradeCost}
            onClick={() => runGuardedPurchase(onUpgradeArmy)}
            className={`min-h-[34px] px-3.5 py-1 rounded-sm text-xs font-bold font-mono-num flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              armyLevel < MAX_ARMY_LEVEL && gold >= armyUpgradeCost
                ? 'btn-brass cursor-pointer'
                : 'bg-[#363029] text-[#8C8270] border border-[#4E463B] cursor-not-allowed'
            }`}
          >
            <ArrowUpCircle className="w-3.5 h-3.5" />
            <span>
              {armyLevel >= MAX_ARMY_LEVEL
                ? isEn
                  ? 'Barracks Max'
                  : 'Kışla Maks'
                : `${isEn ? 'Barracks' : 'Kışla'} (${armyUpgradeCost})`}
            </span>
          </button>

          <button
            type="button"
            disabled={!hasInjuredSoldiers || gold < KINGDOM_COSTS.HEAL_ARMY || kingdom.soldiers.length === 0}
            onClick={() => runGuardedPurchase(onHealArmy)}
            className={`min-h-[34px] px-3.5 py-1 rounded-sm text-xs font-serif-body font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              hasInjuredSoldiers && gold >= KINGDOM_COSTS.HEAL_ARMY && kingdom.soldiers.length > 0
                ? 'btn-emerald cursor-pointer'
                : 'bg-[#1D3529]/55 text-[#90AA9C] border border-[#3E634F]/50 cursor-not-allowed'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEn ? 'Heal' : 'İyileştir'}</span>
          </button>
        </div>
      </div>
    ) : undefined;

  const pennantColor = kingdom.founded ? kingdom.bannerColor || '#1C6843' : '#1C6843';

  return (
    <ResponsiveModalShell
      variant="kingdom"
      hideHeaderInTabsMode={true}
      onClose={onClose}
      title={kingdom.founded ? kingdom.name : isEn ? 'Found Kingdom' : 'Devlet Kur'}
      subtitle={
        kingdom.founded
          ? isEn
            ? `Barracks Lv.${armyLevel} · +${tributeAmount} Gold / 20s`
            : `Kışla Sv.${armyLevel} · +${tributeAmount} Altın / 20sn`
          : isEn
          ? 'Charter your sovereign fleet'
          : 'Egemen filonu ilan et'
      }
      icon={<Crown className="w-5 h-5" />}
      headerRight={headerGold}
      tabs={tabs}
      activeTab={tab}
      onTabChange={(id) => setTab(id as KingdomTab)}
      footer={kingdomFooter}
      maxWidthClass="max-w-5xl"
    >
      {!kingdom.founded ? (
        <div className="py-2 flex flex-col justify-center items-center">
          <div className="w-full max-w-lg rounded-lg tex-cream-card p-5 sm:p-6 flex flex-col gap-5">
            {incomingWarNames.length > 0 && (
              <div className="px-3.5 py-2.5 rounded-md bg-rose-800/15 border border-rose-700/35 text-xs text-rose-950 flex items-center gap-2">
                <Swords className="w-4 h-4 text-rose-700 shrink-0" />
                <span>
                  <strong>{incomingWarNames.join(', ')}</strong>{' '}
                  {isEn
                    ? 'declared war on you! Found your kingdom to retaliate.'
                    : 'sana savaş ilan etti! Devletini kurup karşılık verebilirsin.'}
                </span>
              </div>
            )}

            <div>
              <h3 className="font-display text-xl font-extrabold text-[#1F1914]">
                {isEn ? 'Proclaim Your Sovereign State' : 'Devlet Fermanını İlan Et'}
              </h3>
              <p className="text-xs sm:text-sm text-[#4F4334] mt-1.5 leading-relaxed">
                {isEn
                  ? 'Starter Harbor becomes your capital. Raise regiments and warships to conquer islands.'
                  : 'Başlangıç Limanı başkentin olur. Kılıç ustaları, tüfekçiler, muhafızlar ve savaş gemileriyle adaları fethet.'}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="kingdom-name-input" className="text-xs font-bold text-[#3B2E1E]">
                {isEn ? 'Kingdom Name' : 'Devlet Adı'}
              </label>
              <input
                id="kingdom-name-input"
                type="text"
                maxLength={28}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Korsan Krallığı"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-md bg-white/80 border border-[#A89A7E] text-[16px] sm:text-sm text-[#1F1914] font-semibold focus:outline-none focus:border-[#1C6843]"
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-bold text-[#3B2E1E]">
                {isEn ? 'Banner Color' : 'Sancak Rengi'}
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PLAYER_BANNER_OPTIONS.map((opt) => {
                  const active = draftColor === opt.color;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDraftColor(opt.color)}
                      className={`min-h-[40px] px-3 py-2 rounded-md border text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[#1D543B] border-[#153D2B] text-[#F6EFE0]'
                          : 'bg-[#EBE1CA] border-[#A89A7E] text-[#2E2418] hover:bg-[#E1D4B7]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                        style={{ backgroundColor: opt.color }}
                      />
                      <span className="truncate">{opt.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={gold < KINGDOM_COSTS.FOUND_KINGDOM || !draftName.trim()}
              onClick={() => onFoundKingdom(draftName.trim(), draftColor)}
              className={`w-full min-h-[46px] py-3 px-4 rounded-md font-serif-body text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                gold >= KINGDOM_COSTS.FOUND_KINGDOM && draftName.trim()
                  ? 'btn-emerald cursor-pointer'
                  : 'bg-[#CBBBA0] text-[#7A6B54] cursor-not-allowed'
              }`}
            >
              <Flag className="w-4 h-4" />
              <span>
                {isEn
                  ? `Found Kingdom (${KINGDOM_COSTS.FOUND_KINGDOM} Gold)`
                  : `Devleti Kur (${KINGDOM_COSTS.FOUND_KINGDOM} Altın)`}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Top Kingdom Parchment Banner with Hanging Center Pennant Emblem */}
          <div className="relative px-5 py-3.5 rounded-md tex-cream-card flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 pr-16 sm:pr-0">
              <h2 className="font-serif-body text-xl sm:text-2xl font-bold text-[#1F1914] truncate">
                {kingdom.name}
              </h2>
            </div>

            {/* Hanging Emerald Pennant Crest in Center (Desktop/Tablet) */}
            <div
              className="hidden sm:flex absolute left-1/2 -top-2 -translate-x-1/2 w-14 h-20 flex-col items-center justify-center shadow-lg z-10 border-x border-t border-[#C49D4C]/80"
              style={{
                backgroundColor: pennantColor,
                clipPath: 'polygon(0 0, 100% 0, 100% 80%, 50% 100%, 0 80%)',
              }}
            >
              <svg viewBox="0 0 40 40" className="w-9 h-9 text-white -mt-1" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="20" cy="17" r="9" />
                <path d="M20 5v24M8 17h24" />
                <path d="M10 29c4 2 6-1 10 1 4-2 6 1 10-1" />
              </svg>
            </div>

            <div className="font-serif-body text-sm sm:text-base font-bold text-[#1F1914] shrink-0">
              {isEn ? 'Conquered Islands:' : 'Fethedilen Adalar:'}{' '}
              <span className="font-mono-num">{conqueredCount}</span>
            </div>
          </div>

          {tab === 'ARMY' && (
            <div className="flex flex-col gap-4">
              {/* 4-Column Cream Soldier Cards matching menu_design_kingdom_1797497299960.jpg */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {(['SWORDSMAN', 'MUSKETEER', 'HEAVY_GUARD', 'GRENADIER'] as SoldierType[]).map(
                  (type) => {
                    const spec = SOLDIER_SPECS[type];
                    const scaledHp = Math.round(spec.maxHp * hpMult);
                    const scaledDmg = Math.round(spec.damage * dmgMult);
                    const activeCount = unitCounts[type];
                    const levelPct = Math.min(100, Math.round((armyLevel / MAX_ARMY_LEVEL) * 100));
                    const canBuy1 = gold >= spec.cost;

                    return (
                      <div
                        key={type}
                        className="relative px-3.5 pt-3 pb-3.5 rounded-md tex-cream-card flex flex-col justify-between gap-2.5"
                      >
                        {/* Top-Right Hanging Notched Bookmark Ribbon with Count */}
                        <div
                          className="absolute right-3 -top-1 w-8 h-12 flex flex-col items-center justify-start pt-1.5 text-white shadow-md"
                          style={{
                            backgroundColor: pennantColor,
                            clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)',
                          }}
                        >
                          <span className="font-mono-num text-xs font-extrabold leading-none">
                            {activeCount}
                          </span>
                          <span className="mt-0.5 opacity-90">
                            <TinyWeaponBadgeIcon type={type} />
                          </span>
                        </div>

                        <div className="pr-9">
                          <div className="font-serif-body text-base font-bold text-[#1F1914] leading-tight truncate">
                            {spec.name}
                          </div>
                          <div className="text-[#6E6455] mt-1">
                            <TinyWeaponBadgeIcon type={type} />
                          </div>
                        </div>

                        <div className="flex items-center justify-center py-1">
                          <SoldierFigureIllustration type={type} accentColor={pennantColor} />
                        </div>

                        {/* Level Bar + Heart + Damage Row */}
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-serif-body font-semibold text-[#3C3327]">
                            {isEn ? 'Level' : 'Seviye'} {armyLevel}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Heart className="w-3.5 h-3.5 text-[#756A5A] fill-[#756A5A] shrink-0" />
                            <div className="flex-1 h-2 rounded-full bg-[#D8D0C0] border border-[#B9AE9A] overflow-hidden">
                              <div
                                className="h-full bg-[#419B56]"
                                style={{ width: `${Math.max(25, levelPct)}%` }}
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-xs font-mono-num text-[#2A2319] pt-0.5">
                            <span className="flex items-center gap-1 font-semibold">
                              <Swords className="w-3 h-3 text-[#6E6455]" />
                              {scaledHp} HP
                            </span>
                            <span className="flex items-center gap-0.5 font-bold">
                              <Zap className="w-3 h-3 text-[#6E6455] fill-[#6E6455]" />
                              {scaledDmg}
                            </span>
                          </div>
                        </div>

                        {/* Solid Emerald Recruit Button + Quick +5 / +10 Row */}
                        <div className="space-y-1.5 pt-0.5">
                          <button
                            type="button"
                            disabled={!canBuy1}
                            onClick={() => runGuardedPurchase(() => onRecruitSoldier(type, 1))}
                            className={`w-full min-h-[34px] px-3 py-1 rounded-sm font-serif-body text-xs font-bold transition-colors ${
                              canBuy1
                                ? 'btn-emerald cursor-pointer'
                                : 'bg-[#CFC5B1] text-[#7D715E] cursor-not-allowed'
                            }`}
                          >
                            {isEn ? `Recruit (${spec.cost})` : `Eğit (${spec.cost})`}
                          </button>

                          <div className="grid grid-cols-2 gap-1">
                            {[5, 10].map((qty) => {
                              const cost = spec.cost * qty;
                              const canBuy = gold >= cost;
                              return (
                                <button
                                  key={qty}
                                  type="button"
                                  disabled={!canBuy}
                                  onClick={() => runGuardedPurchase(() => onRecruitSoldier(type, qty))}
                                  className={`min-h-[26px] px-1.5 rounded-xs text-[10px] font-mono-num font-bold transition-colors ${
                                    canBuy
                                      ? 'bg-[#EAE0CA] hover:bg-[#DFD2B6] border border-[#B0A286] text-[#241C13] cursor-pointer'
                                      : 'bg-[#E2D9C6] text-[#9A8E7A] border border-[#CFC5B1] cursor-not-allowed'
                                  }`}
                                >
                                  +{qty} ({cost})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>

              {/* Escort Warship Horizontal Parchment Card matching menu_design_kingdom_1797497299960.jpg */}
              <div className="flex flex-col gap-1.5">
                <div className="text-xs font-serif-body font-semibold text-[#F2ECE0] tracking-wide">
                  {isEn ? 'Escort Warship' : 'Refakatçi Donanma'}
                </div>
                <div className="px-5 py-3 rounded-md tex-cream-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-4 min-w-0">
                    <svg viewBox="0 0 80 54" className="w-16 h-11 text-[#26323B] shrink-0" fill="currentColor" aria-hidden="true">
                      <path d="M10 38h52l-6 9H16z" />
                      <path d="M26 10l12 22H22zM40 6l14 26H38zM54 14l10 18H52z" />
                      <line x1="25" y1="8" x2="25" y2="38" stroke="currentColor" strokeWidth="2" />
                      <line x1="40" y1="4" x2="40" y2="38" stroke="currentColor" strokeWidth="2" />
                      <line x1="54" y1="12" x2="54" y2="38" stroke="currentColor" strokeWidth="2" />
                    </svg>
                    <div className="min-w-0">
                      <div className="font-serif-body text-base sm:text-lg font-bold text-[#1F1914] truncate">
                        {isEn ? 'Warship' : 'Savaş Gemisi'}
                      </div>
                      <div className="text-xs font-mono-num text-[#3D3428] flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5">
                        <span>{isEn ? `Level ${armyLevel}` : `Seviye ${armyLevel}`}</span>
                        <span>{isEn ? `Fleet: ${kingdom.escortShipCount}` : `Gemi: ${kingdom.escortShipCount}`}</span>
                        <span>{isEn ? `Tax: +${tributeAmount}G` : `Vergi: +${tributeAmount}G`}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {[1, 3].map((qty) => {
                      const cost = KINGDOM_COSTS.ESCORT_SHIP * qty;
                      const canBuy = gold >= cost;
                      return (
                        <button
                          key={qty}
                          type="button"
                          disabled={!canBuy}
                          onClick={() => runGuardedPurchase(() => onRecruitShip(qty))}
                          className={`min-h-[36px] px-4 py-1.5 rounded-sm font-serif-body text-xs font-bold transition-colors whitespace-nowrap ${
                            canBuy
                              ? 'btn-emerald cursor-pointer'
                              : 'bg-[#CFC5B1] text-[#7D715E] cursor-not-allowed'
                          }`}
                        >
                          {qty === 1
                            ? isEn
                              ? `Build (${cost})`
                              : `Geliştir (${cost})`
                            : `+${qty} (${cost})`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'DIPLOMACY' && (
            <div className="flex flex-col gap-4">
              {onlineMode ? (
                <div className="flex flex-col gap-3">
                  {onlinePlayers.filter((rp) => rp.id !== onlineSelfId).length === 0 ? (
                    <div className="p-4 rounded-md tex-cream-card text-xs text-[#3D3428]">
                      {isEn
                        ? 'No other captains in this room yet. Share your room code to invite allies or rivals.'
                        : 'Odada henüz başka kaptan yok. Oda kodunu paylaşarak arkadaşlarını davet edebilirsin.'}
                    </div>
                  ) : (
                    <div className="rounded-md tex-cream-card divide-y divide-[#CFC4AB]">
                      {onlinePlayers
                        .filter((rp) => rp.id !== onlineSelfId)
                        .map((rp) => {
                          const myDecl = Boolean(
                            onlineSelfId && onlineWarDeclarations[onlineSelfId]?.includes(rp.id)
                          );
                          const theirDecl = Boolean(
                            onlineSelfId && onlineWarDeclarations[rp.id]?.includes(onlineSelfId)
                          );
                          const isAtWar = onlineRule === 'PVP' && myDecl && theirDecl;
                          const isIncoming = onlineRule === 'PVP' && !myDecl && theirDecl;
                          const isPending = onlineRule === 'PVP' && myDecl && !theirDecl;

                          return (
                            <div
                              key={rp.id}
                              className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="font-serif-body text-sm font-bold text-[#1F1914] flex items-center gap-2">
                                  <span
                                    className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                                    style={{ backgroundColor: rp.bannerColor }}
                                  />
                                  <span className="truncate">
                                    {rp.kingdomFounded ? rp.kingdomName : rp.name}
                                  </span>
                                  <span className="font-mono-num text-[11px] text-[#5C4E3C] shrink-0">
                                    {rp.conqueredCount} {isEn ? 'Isl' : 'Ada'}
                                  </span>
                                </div>
                                <div className="text-xs mt-1 text-[#4F4334]">
                                  {isEn ? 'Captain' : 'Kaptan'}: {rp.name} ·{' '}
                                  <strong>
                                    {onlineRule === 'COOP'
                                      ? isEn
                                        ? 'Co-op Ally'
                                        : 'Co-op Müttefik'
                                      : isAtWar
                                      ? isEn
                                        ? 'At War'
                                        : 'Savaş Halinde'
                                      : isIncoming
                                      ? isEn
                                        ? 'Challenged You!'
                                        : 'Sana Savaş Açtı!'
                                      : isPending
                                      ? isEn
                                        ? 'Awaiting Response'
                                        : 'Onay Bekleniyor'
                                      : isEn
                                      ? 'At Peace'
                                      : 'Barış Halinde'}
                                  </strong>
                                </div>
                              </div>

                              {onlineRule === 'PVP' && onDeclareOnlineWar && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {isAtWar ? (
                                    <span className="px-3 py-1.5 rounded-sm text-xs font-bold bg-rose-700 text-white whitespace-nowrap">
                                      {isEn ? 'At War' : 'Savaşta'}
                                    </span>
                                  ) : isIncoming ? (
                                    <button
                                      type="button"
                                      onClick={() => onDeclareOnlineWar(rp.id, false)}
                                      className="min-h-[36px] px-3.5 py-1.5 rounded-sm text-xs font-bold bg-rose-700 hover:bg-rose-600 text-white cursor-pointer"
                                    >
                                      {isEn ? 'Accept War' : 'Savaş Aç (Kabul Et)'}
                                    </button>
                                  ) : isPending ? (
                                    <button
                                      type="button"
                                      onClick={() => onDeclareOnlineWar(rp.id, true)}
                                      className="min-h-[36px] px-3 py-1.5 rounded-sm text-xs font-bold btn-brass cursor-pointer"
                                    >
                                      {isEn ? 'Cancel' : 'İptal Et'}
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => onDeclareOnlineWar(rp.id, false)}
                                      className="min-h-[36px] px-3.5 py-1.5 rounded-sm text-xs font-bold bg-rose-700 hover:bg-rose-600 text-white cursor-pointer"
                                    >
                                      {isEn ? 'Declare War' : 'Savaş Aç'}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                  <div className="px-4 py-2.5 rounded-md tex-card border text-xs text-[#E6DAC0] leading-relaxed">
                    {onlineRule === 'PVP'
                      ? isEn
                        ? 'PvP Mutual Rule: Mutual war declarations are required before weapons engage.'
                        : 'PvP Savaş Kuralı: Saldırmadan önce iki oyuncunun da birbirine "Savaş Aç" demesi gerekir.'
                      : isEn
                      ? 'Co-op Team active: Friendly fire is disabled.'
                      : 'Co-op Takım aktif: Dost ateşi kapalıdır.'}
                  </div>
                </div>
              ) : (
                <>
                  <div className="rounded-md tex-cream-card divide-y divide-[#CFC4AB]">
                    {ENEMY_FACTION_LIST.map((faction) => {
                      const atWar = kingdom.atWarWith.includes(faction.id);
                      const heldIslands = nationIslandCounts[faction.id] ?? 0;
                      return (
                        <div
                          key={faction.id}
                          className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-serif-body text-sm font-bold text-[#1F1914] flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-full shrink-0 border border-black/20"
                                style={{ backgroundColor: faction.color }}
                              />
                              <span className="truncate">{faction.name}</span>
                              <span className="font-mono-num text-[11px] text-[#5C4E3C] shrink-0">
                                {heldIslands} {isEn ? 'Islands' : 'Ada'}
                              </span>
                            </div>
                            <p className="text-xs text-[#4F4334] mt-0.5">{faction.description}</p>
                            <div className="text-[11px] mt-1 font-semibold text-[#5C4E3C]">
                              {isEn ? 'Status:' : 'Durum:'}{' '}
                              <strong className={atWar ? 'text-rose-700' : 'text-[#1C6843]'}>
                                {atWar
                                  ? isEn
                                    ? 'At War'
                                    : 'Savaş Halinde'
                                  : isEn
                                  ? 'Neutral'
                                  : 'Tarafsız'}
                              </strong>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={atWar}
                            onClick={() => onDeclareWar(faction.id)}
                            className={`min-h-[36px] w-full sm:w-auto px-4 py-1.5 rounded-sm font-serif-body text-xs font-bold shrink-0 transition-colors whitespace-nowrap ${
                              atWar
                                ? 'bg-[#CFC5B1] text-[#6E6455] cursor-default'
                                : 'bg-rose-700 hover:bg-rose-600 text-white cursor-pointer'
                            }`}
                          >
                            {atWar ? (isEn ? 'At War' : 'Savaşta') : isEn ? 'Declare War' : 'Savaş Aç'}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {onBuildFortTurret && ownedIslands.length > 0 && (
                    <div className="rounded-md tex-cream-card overflow-hidden">
                      <div className="px-4 py-2.5 border-b border-[#CFC4AB] bg-[#EAE1CC] flex items-center justify-between gap-2 text-xs">
                        <span className="font-serif-body font-bold text-[#1F1914]">
                          {isEn ? 'Fort Defense Turrets' : 'Kale Savunma Kuleleri'}
                        </span>
                        <span className="font-mono-num text-[#4F4334] font-semibold">
                          80 Altın · 2 Odun · 1 Demir
                        </span>
                      </div>
                      <div className="divide-y divide-[#D6CCB4] max-h-44 overflow-y-auto">
                        {ownedIslands.map((isl) => {
                          const built = fortTurretIslandIds.includes(isl.id);
                          const canBuild = gold >= 80 && wood >= 2 && iron >= 1;
                          return (
                            <div
                              key={isl.id}
                              className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                            >
                              <span className="text-[#1F1914] font-semibold truncate">{isl.name}</span>
                              {built ? (
                                <span className="text-[#1C6843] font-bold shrink-0">
                                  {isEn ? 'Turret Active' : 'Kule Aktif'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={!canBuild}
                                  onClick={() => onBuildFortTurret(isl.id)}
                                  className={`min-h-[32px] px-3 py-1 rounded-sm text-[11px] font-bold shrink-0 whitespace-nowrap ${
                                    canBuild
                                      ? 'btn-emerald cursor-pointer'
                                      : 'bg-[#CFC5B1] text-[#7D715E] cursor-not-allowed'
                                  }`}
                                >
                                  {isEn ? 'Build Turret' : 'Kule İnşa Et'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </ResponsiveModalShell>
  );
};
