import React, { useState } from 'react';
import {
  Backpack,
  Bird,
  Check,
  Coins,
  Fish,
  Lock,
  Store,
  Swords,
  Trees,
  Wrench,
} from 'lucide-react';
import { BagItem, PetId, Upgrades, WeaponId } from '../types/game';
import { getUpgradeCost, UPGRADE_DEFS, UpgradeKey } from '../engine/upgrades';
import { PET_DEFS } from '../engine/progression';
import { MAX_CARRIED_WEAPONS, WEAPON_LIST, WEAPONS } from '../engine/weapons';
import { WeaponSilhouette } from './WeaponHudPanel';
import { ModalTabItem, ResponsiveModalShell } from './ResponsiveModalShell';

type ShopTab = 'TRADE' | 'ARSENAL' | 'SHIPYARD' | 'PETS';
type ArsenalFilter = 'ALL' | 'MELEE' | 'RANGED' | 'OWNED';

interface ShopModalProps {
  gold: number;
  bag: BagItem[];
  upgrades: Upgrades;
  nearDock: boolean;
  wood?: number;
  iron?: number;
  repairKits?: number;
  caughtFishCount?: number;
  ownedPets?: PetId[];
  activePet?: PetId | null;
  unlockedWeapons?: WeaponId[];
  equippedWeapon?: WeaponId | null;
  weaponSlots?: WeaponId[];
  language?: 'tr' | 'en';
  onlineMode?: boolean;
  onSellAll: () => void;
  onSellItem: (uid: string) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onEquipWeapon?: (weaponId: WeaponId, replaceSlotIndex?: number) => void;
  onBuyWeapon?: (weaponId: WeaponId, replaceSlotIndex?: number) => void;
  onSellResources?: () => void;
  onCraftRepairKit?: () => void;
  onUseRepairKit?: () => void;
  onAdoptPet?: (petId: PetId) => void;
  onEquipPet?: (petId: PetId | null) => void;
  onClose: () => void;
}

const UpgradeIllustration: React.FC<{ upgradeKey: UpgradeKey }> = ({ upgradeKey }) => {
  switch (upgradeKey) {
    case 'boatLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path d="M12 42c6 14 20 22 40 20 11-1 18-7 21-15l-4-12-49 3z" fill="#7D4F28" stroke="#1E140B" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M16 40c16 4 36 3 52-4l3 7c-14 7-35 9-52 3z" fill="#9E6937" stroke="#1E140B" strokeWidth="2" />
          <path d="M22 46c15 3 32 2 44-3M26 52c13 2 27 1 36-3" stroke="#3D2410" strokeWidth="1.8" fill="none" />
          <path d="M20 28h18v11H20z" fill="#633D1D" stroke="#1E140B" strokeWidth="2" />
          <path d="M24 28V18h10v10" fill="#B5844A" stroke="#1E140B" strokeWidth="2" />
        </svg>
      );
    case 'shovelLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <g transform="rotate(38 40 40)">
            <rect x="36" y="8" width="8" height="10" rx="2" fill="none" stroke="#E4BD5A" strokeWidth="3" />
            <rect x="37" y="18" width="6" height="24" rx="2" fill="#9C6B39" stroke="#1E140B" strokeWidth="2" />
            <path d="M29 42h22v13c0 9-11 16-11 16s-11-7-11-16z" fill="#DFB654" stroke="#1E140B" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M35 45v16" stroke="#F8E2A0" strokeWidth="2" strokeLinecap="round" />
          </g>
        </svg>
      );
    case 'cannonLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path d="M18 38l38-14c5-2 10 2 10 7s-3 8-8 9L20 50c-5 1-8-3-8-7s2-4 6-5z" fill="#465159" stroke="#161B1E" strokeWidth="2.5" />
          <ellipse cx="62" cy="31" rx="4" ry="7" fill="#20262A" stroke="#161B1E" strokeWidth="2" />
          <path d="M18 48h34l4 10H16z" fill="#7D5029" stroke="#1E140B" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="24" cy="58" r="9" fill="#5D3B1E" stroke="#1E140B" strokeWidth="2.5" />
          <circle cx="24" cy="58" r="3" fill="#B68B46" />
          <circle cx="48" cy="58" r="9" fill="#5D3B1E" stroke="#1E140B" strokeWidth="2.5" />
          <circle cx="48" cy="58" r="3" fill="#B68B46" />
        </svg>
      );
    case 'radarLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path d="M18 22c10-6 28-2 42-6l-4 42c-14 4-32 0-42 6z" fill="#E4D2A6" stroke="#3D2B17" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="52" cy="20" r="5" fill="#9E7438" stroke="#3D2B17" strokeWidth="2" />
          <circle cx="38" cy="40" r="15" fill="#F4EAD0" stroke="#C59843" strokeWidth="3.5" />
          <path d="M38 28l4 12-4 12-4-12z" fill="#B91C1C" />
          <path d="M38 28l4 12h-8z" fill="#1F2937" />
          <circle cx="38" cy="40" r="2.5" fill="#EAB94A" />
        </svg>
      );
    case 'luckLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <polygon points="40,12 62,28 54,62 26,62 18,28" fill="#10B981" stroke="#0B3B2B" strokeWidth="2.5" />
          <polygon points="40,12 52,28 40,62 28,28" fill="#34D399" opacity="0.7" />
          <polygon points="28,28 52,28 40,12" fill="#A7F3D0" opacity="0.85" />
        </svg>
      );
    case 'hullPlatingLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path d="M40 12l22 9v18c0 16-9 25-22 30-13-5-22-14-22-30V21z" fill="#5D6B75" stroke="#182026" strokeWidth="2.5" />
          <path d="M40 18l16 6v14c0 12-6 19-16 23-10-4-16-11-16-23V24z" fill="#46535C" stroke="#C89D46" strokeWidth="2" />
          <circle cx="40" cy="38" r="5" fill="#D9AF52" stroke="#2D200C" strokeWidth="1.5" />
        </svg>
      );
    case 'crewSkillLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <circle cx="40" cy="40" r="18" fill="none" stroke="#9C6B39" strokeWidth="6" />
          <circle cx="40" cy="40" r="7" fill="#D9AF52" stroke="#2D200C" strokeWidth="2" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="40"
              y1="40"
              x2="40"
              y2="13"
              stroke="#9C6B39"
              strokeWidth="4"
              strokeLinecap="round"
              transform={`rotate(${deg} 40 40)`}
            />
          ))}
        </svg>
      );
    case 'repairShellsLevel':
      return (
        <svg viewBox="0 0 80 80" className="w-16 h-16 shrink-0 drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <circle cx="40" cy="42" r="20" fill="#2F3B44" stroke="#14191D" strokeWidth="2.5" />
          <path d="M35 30h10v7h7v10h-7v7H35v-7h-7V37h7z" fill="#34D399" stroke="#0B3B2B" strokeWidth="2" />
        </svg>
      );
  }
};

const RARITY_LABELS: Record<BagItem['rarity'], { tr: string; en: string }> = {
  COMMON: { tr: 'Sıradan', en: 'Common' },
  RARE: { tr: 'Nadir', en: 'Rare' },
  EPIC: { tr: 'Destansı', en: 'Epic' },
  LEGENDARY: { tr: 'Efsanevi', en: 'Legendary' },
};

export const ShopModal: React.FC<ShopModalProps> = ({
  gold,
  bag,
  upgrades,
  nearDock,
  wood = 0,
  iron = 0,
  repairKits = 0,
  caughtFishCount = 0,
  ownedPets = [],
  activePet = null,
  unlockedWeapons = [],
  equippedWeapon = null,
  weaponSlots = [],
  language = 'tr',
  onSellAll,
  onSellItem,
  onBuyUpgrade,
  onEquipWeapon,
  onBuyWeapon,
  onSellResources,
  onCraftRepairKit,
  onUseRepairKit,
  onAdoptPet,
  onEquipPet,
  onClose,
}) => {
  const [tab, setTab] = useState<ShopTab>(bag.length > 0 && nearDock ? 'TRADE' : 'SHIPYARD');
  const [arsenalFilter, setArsenalFilter] = useState<ArsenalFilter>('ALL');
  const [targetReplaceSlot, setTargetReplaceSlot] = useState<number>(0);
  const isEn = language === 'en';
  const carriedFull = weaponSlots.length >= MAX_CARRIED_WEAPONS;
  const effectiveReplaceSlot = carriedFull ? targetReplaceSlot : undefined;
  const totalBagValue = bag.reduce((sum, item) => sum + item.value, 0);
  const resourceSellValue = wood * 12 + iron * 18;
  const canCraftWithRes = wood >= 2 && iron >= 1;
  const canCraftWithGold = gold >= 60;

  const filteredWeapons = WEAPON_LIST.filter((w) => {
    if (arsenalFilter === 'MELEE') return w.kind === 'MELEE';
    if (arsenalFilter === 'RANGED') return w.kind === 'RANGED';
    if (arsenalFilter === 'OWNED') return unlockedWeapons.includes(w.id);
    return true;
  });

  // Matches exact 4 sidebar items in menu_design_shop_1797497302496.jpg
  const tabs: ModalTabItem[] = [
    {
      id: 'TRADE',
      label: isEn ? 'Trade' : 'Ticaret',
      icon: <Store className="w-4 h-4" />,
      badge: bag.length > 0 ? bag.length : undefined,
      alert: bag.length > 0 && nearDock,
    },
    {
      id: 'ARSENAL',
      label: isEn ? 'Arsenal' : 'Cephanelik',
      icon: <Swords className="w-4 h-4" />,
      badge: `${weaponSlots.length}/${MAX_CARRIED_WEAPONS}`,
    },
    {
      id: 'SHIPYARD',
      label: isEn ? 'Shipyard' : 'Tersane',
      icon: <Wrench className="w-4 h-4" />,
    },
    {
      id: 'PETS',
      label: isEn ? 'Companions' : 'Evcil Dostlar',
      icon: <Bird className="w-4 h-4" />,
    },
  ];

  // Top Left Framed Gold Plaque matching menu_design_shop_1797497302496.jpg
  const headerGold = (
    <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-sm bg-[#1A2A36] border border-[#5C7182] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
      <span className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F4ECDA]">
        {isEn ? 'GOLD:' : 'ALTIN:'}{' '}
        <span className="font-mono-num text-[#F4CB68]">
          {gold.toLocaleString(isEn ? 'en-US' : 'tr-TR')} G
        </span>
      </span>
    </div>
  );

  return (
    <ResponsiveModalShell
      variant="shop"
      hideHeaderInTabsMode={true}
      onClose={onClose}
      title={isEn ? 'Harbor Merchant' : 'Liman Tüccarı'}
      subtitle={isEn ? 'Trade & Shipyard' : 'Ticaret ve Tersane'}
      icon={<Store className="w-5 h-5" />}
      headerRight={headerGold}
      tabs={tabs}
      activeTab={tab}
      onTabChange={(id) => setTab(id as ShopTab)}
      maxWidthClass="max-w-5xl"
    >
      {/* TAB 1: TİCARET (Treasure Bag & Island Resources) */}
      {tab === 'TRADE' && (
        <div className="flex flex-col gap-5">
          {!nearDock && (
            <div className="px-4 py-2.5 rounded-md tex-parchment border text-xs font-medium leading-relaxed">
              {isEn
                ? 'Approach a Trader Dock on the map to sell treasures or island resources.'
                : "Satış yapmak için haritada altın işaretle gösterilen Tüccar İskelesi'ne yanaşın."}
            </div>
          )}

          {/* Treasure Bag */}
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Backpack className="w-4 h-4 text-[#EAB94A] shrink-0" />
                <h3 className="font-serif-body text-base font-bold text-[#F6EFE0]">
                  {isEn ? `Treasure Bag (${bag.length})` : `Hazine Çantası (${bag.length})`}
                </h3>
              </div>
              {bag.length > 0 && (
                <button
                  type="button"
                  onClick={onSellAll}
                  disabled={!nearDock}
                  className={`min-h-[36px] px-4 py-1.5 rounded-sm text-xs font-bold font-mono-num transition-colors whitespace-nowrap shrink-0 ${
                    nearDock
                      ? 'btn-brass cursor-pointer'
                      : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                  }`}
                >
                  {isEn ? `Sell All (+${totalBagValue} G)` : `Tümünü Sat (+${totalBagValue} G)`}
                </button>
              )}
            </div>

            {bag.length === 0 ? (
              <div className="py-5 px-4 rounded-md border border-[#4D6170] tex-card text-center text-xs text-[#C4CCD1]">
                {isEn
                  ? 'Your bag is empty. Dig on islands to uncover treasure chests.'
                  : 'Çantanız şu an boş. Adalarda kazı yaparak hazine sandıkları bulun.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {bag.map((item) => (
                  <div
                    key={item.uid}
                    className="p-3.5 rounded-md tex-card border border-[#4D6170] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-serif-body text-sm font-bold text-[#F6EFE0] truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-[#C2C9CE] flex items-center gap-1.5 mt-0.5">
                        <span style={{ color: item.color }}>
                          {isEn ? RARITY_LABELS[item.rarity].en : RARITY_LABELS[item.rarity].tr}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.islandName}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSellItem(item.uid)}
                      disabled={!nearDock}
                      className={`min-h-[34px] px-3 py-1 rounded-sm font-mono-num text-xs font-bold shrink-0 whitespace-nowrap transition-colors ${
                        nearDock
                          ? 'btn-brass cursor-pointer'
                          : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                      }`}
                    >
                      +{item.value} G
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Island Resources Sale */}
          <section className="p-4 rounded-md tex-card border border-[#4D6170] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <Trees className="w-8 h-8 text-[#5EB166] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="font-serif-body text-base font-bold text-[#F6EFE0]">
                  {isEn ? 'Island Timber & Iron Ore' : 'Ada Kaynakları (Odun & Demir)'}
                </h3>
                <p className="text-xs text-[#C4CCD1] mt-0.5">
                  {isEn
                    ? `Stock: ${wood} Wood (12 G) · ${iron} Iron (18 G)`
                    : `Stok: ${wood} Odun (12 G/ad) · ${iron} Demir (18 G/ad)`}
                </p>
              </div>
            </div>

            {onSellResources && (
              <button
                type="button"
                disabled={!nearDock || resourceSellValue <= 0}
                onClick={onSellResources}
                className={`min-h-[38px] px-4 py-2 rounded-sm text-xs font-bold font-mono-num whitespace-nowrap shrink-0 transition-colors ${
                  nearDock && resourceSellValue > 0
                    ? 'btn-brass cursor-pointer'
                    : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                }`}
              >
                {nearDock
                  ? isEn
                    ? `Sell Resources (+${resourceSellValue} G)`
                    : `Kaynakları Sat (+${resourceSellValue} G)`
                  : isEn
                  ? 'Dock Required'
                  : 'İskeleye Yanaş'}
              </button>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: CEPHANELİK (Arsenal) */}
      {tab === 'ARSENAL' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Swords className="w-4 h-4 text-[#EAB94A] shrink-0" />
                <span className="font-serif-body text-xs font-bold uppercase tracking-wider text-[#E6DAC0] truncate">
                  {isEn
                    ? `Active Loadout (${weaponSlots.length}/${MAX_CARRIED_WEAPONS})`
                    : `Taşınan Silahlar (${weaponSlots.length}/${MAX_CARRIED_WEAPONS})`}
                </span>
              </div>
              {carriedFull && (
                <span className="text-[11px] font-medium text-[#F5D480] whitespace-nowrap">
                  {isEn
                    ? `Replacing Slot ${targetReplaceSlot + 1}`
                    : `Değişim: Slot ${targetReplaceSlot + 1}`}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[0, 1].map((slotIdx) => {
                const slotId = weaponSlots[slotIdx];
                const slotDef = slotId ? WEAPONS[slotId] : null;
                const isActive = Boolean(slotId && equippedWeapon === slotId);
                const isReplaceTarget = carriedFull && targetReplaceSlot === slotIdx;

                return (
                  <button
                    key={slotIdx}
                    type="button"
                    onClick={() => {
                      if (slotId) {
                        onEquipWeapon?.(slotId);
                      }
                      if (carriedFull) {
                        setTargetReplaceSlot(slotIdx);
                      }
                    }}
                    className={`min-h-[64px] p-3 rounded-md border text-left transition-colors flex flex-col justify-between gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-[#213B34] border-[#5CA866]'
                        : isReplaceTarget
                        ? 'tex-card border-[#EAB94A]'
                        : 'tex-card border-[#4D6170] hover:border-[#8C7A52]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono-num font-bold uppercase tracking-wider text-[#B8AE98]">
                        Slot {slotIdx + 1}
                      </span>
                      {isActive ? (
                        <span className="text-[10px] font-bold text-emerald-300 flex items-center gap-0.5">
                          <Check className="w-3 h-3" />
                          {isEn ? 'Active' : 'Aktif'}
                        </span>
                      ) : isReplaceTarget ? (
                        <span className="text-[10px] font-bold text-[#F5D480]">
                          {isEn ? 'Target' : 'Hedef'}
                        </span>
                      ) : null}
                    </div>

                    {slotDef ? (
                      <div className="flex items-center gap-2.5 min-w-0 w-full">
                        <WeaponSilhouette
                          weaponId={slotDef.id}
                          className="w-10 h-4 shrink-0"
                          style={{ color: slotDef.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-serif-body text-xs font-bold text-[#F6EFE0] truncate">
                            {isEn ? slotDef.nameEn : slotDef.name}
                          </div>
                          <div className="text-[10px] text-[#B8AE98] font-mono-num">
                            {slotDef.kind === 'MELEE'
                              ? isEn
                                ? 'Melee · ∞'
                                : 'Yakın · ∞'
                              : `${slotDef.magSize ?? 0} ${isEn ? 'Ammo' : 'Mermi'}`}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-[#8C8270]">
                        {isEn ? 'Empty Slot' : 'Boş Slot'}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-4 sm:inline-flex sm:self-start gap-1 p-1 rounded-sm bg-[#15222C] border border-[#4D6170]">
            {(
              [
                { id: 'ALL', label: isEn ? 'All' : 'Tümü' },
                { id: 'MELEE', label: isEn ? 'Melee' : 'Yakın' },
                { id: 'RANGED', label: isEn ? 'Ranged' : 'Menzilli' },
                { id: 'OWNED', label: isEn ? 'Owned' : 'Bende' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setArsenalFilter(cat.id)}
                className={`min-h-[32px] px-3 rounded-xs text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  arsenalFilter === cat.id
                    ? 'btn-brass'
                    : 'text-[#C2C8CC] hover:text-[#F6EFE0]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredWeapons.map((w) => {
              const unlocked = unlockedWeapons.includes(w.id);
              const slotIdx = weaponSlots.indexOf(w.id);
              const carried = slotIdx >= 0;
              const equipped = equippedWeapon === w.id;
              const canBuy = Boolean(w.shopCost && gold >= w.shopCost);
              const damageText = w.pellets > 1 ? `${w.damage}×${w.pellets}` : `${w.damage}`;

              return (
                <div
                  key={w.id}
                  className={`p-4 rounded-md border flex flex-col justify-between gap-3 transition-colors ${
                    equipped
                      ? 'tex-card border-[#5CA866]'
                      : carried
                      ? 'tex-card border-[#D4A449]/65'
                      : 'tex-card border-[#4D6170]'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <WeaponSilhouette
                      weaponId={w.id}
                      className="w-16 h-10 shrink-0 drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)]"
                      style={{ color: w.color }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-serif-body text-base font-bold text-[#F6EFE0] truncate">
                          {isEn ? w.nameEn : w.name}
                        </span>
                        <span className="text-[11px] font-mono-num text-[#F5D480] shrink-0">
                          Sv.{w.tier}
                        </span>
                      </div>
                      <p className="text-xs text-[#C4CCD1] line-clamp-1 mt-0.5">
                        {isEn ? w.descriptionEn : w.description}
                      </p>
                      <div className="text-[11px] font-mono-num text-[#D7CAAE] mt-1.5 flex items-center gap-2">
                        <span>{isEn ? 'DMG' : 'Hasar'}: {damageText}</span>
                        <span>·</span>
                        <span>{isEn ? 'Range' : 'Menzil'}: {w.range}</span>
                        {w.magSize ? (
                          <>
                            <span>·</span>
                            <span>{w.magSize} {isEn ? 'Ammo' : 'Mermi'}</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {unlocked ? (
                    <button
                      type="button"
                      disabled={equipped}
                      onClick={() => onEquipWeapon?.(w.id, carried ? undefined : effectiveReplaceSlot)}
                      className={`w-full min-h-[36px] py-1.5 px-3 rounded-sm text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        equipped
                          ? 'bg-[#6F7478] text-[#222528] cursor-default'
                          : 'btn-brass cursor-pointer'
                      }`}
                    >
                      {equipped
                        ? isEn
                          ? `Equipped (Slot ${slotIdx + 1})`
                          : `Aktif · Slot ${slotIdx + 1}`
                        : carried
                        ? isEn
                          ? `Use Slot ${slotIdx + 1}`
                          : `Eline Al (Slot ${slotIdx + 1})`
                        : carriedFull
                        ? isEn
                          ? `Equip to Slot ${targetReplaceSlot + 1}`
                          : `Slot ${targetReplaceSlot + 1} Yerine Kuşan`
                        : isEn
                        ? 'Equip Weapon'
                        : 'Kuşan'}
                    </button>
                  ) : w.shopCost ? (
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={() => onBuyWeapon?.(w.id, effectiveReplaceSlot)}
                      className={`w-full min-h-[36px] py-1.5 px-3 rounded-sm text-xs font-bold font-mono-num flex items-center justify-center gap-1.5 transition-colors ${
                        canBuy
                          ? 'btn-brass cursor-pointer'
                          : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                      }`}
                    >
                      <Coins className="w-3.5 h-3.5" />
                      <span>
                        {isEn ? `Buy (${w.shopCost} G)` : `Satın Al (${w.shopCost} G)`}
                      </span>
                    </button>
                  ) : (
                    <div className="w-full min-h-[36px] py-1.5 px-3 rounded-sm bg-[#16232D] border border-[#4D6170] text-xs text-[#C2C8CC] flex items-center justify-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {w.id === 'ANCIENT_HARPOON'
                          ? isEn
                            ? 'Win Battle Arena'
                            : 'Savaş Arenası Ödülü'
                          : isEn
                          ? 'Cave Altar / Island Loot'
                          : 'Mağara Sunağı / Ada Ganimeti'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: TERSANE (Matches 2-Column Illustrated Cards + Hang-Tag Price + Green Bars in menu_design_shop_1797497302496.jpg) */}
      {tab === 'SHIPYARD' && (
        <div className="flex flex-col gap-4">
          {!nearDock && (
            <div className="px-4 py-2 rounded-md tex-parchment border text-xs font-medium leading-relaxed">
              {isEn
                ? 'Approach a Trader Dock on the map to install shipyard upgrades.'
                : "Yükseltme satın almak için haritada Tüccar İskelesi'ne yanaşın."}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {UPGRADE_DEFS.map((def) => {
              const level = upgrades[def.key] ?? 1;
              const isMax = level >= def.maxLevel;
              const cost = getUpgradeCost(def, level);
              const canAfford = gold >= cost;
              const pct = Math.min(100, Math.round((level / def.maxLevel) * 100));

              return (
                <div
                  key={def.key}
                  className="relative p-4 rounded-md tex-card border border-[#4D6170] flex items-center gap-3.5"
                >
                  {/* Unboxed Hand-Crafted SVG Illustration */}
                  <UpgradeIllustration upgradeKey={def.key} />

                  <div className="min-w-0 flex-1 flex flex-col gap-2">
                    <div>
                      <h3 className="font-serif-body text-base font-bold text-[#F6EFE0] leading-tight truncate">
                        {def.title}
                      </h3>
                      <p className="text-xs text-[#C4CCD1] mt-0.5 line-clamp-1">
                        {def.subtitle}
                      </p>
                    </div>

                    {/* Green Beveled Progress Bar + Fraction + Hang-Tag */}
                    <div className="flex items-center gap-2 pr-8">
                      <div className="flex-1 h-2.5 rounded-full bg-[#111C24] border border-[#4B5F6E] overflow-hidden p-[1px]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#458B4B] via-[#5FB463] to-[#4A944F] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#EAE0CC] shrink-0">
                        {level}/{def.maxLevel}
                      </span>
                    </div>

                    {/* Hang-Tag Price Label matching mockup */}
                    {!isMax && (
                      <div
                        aria-hidden="true"
                        className="hidden sm:flex items-center gap-1 absolute right-2 bottom-9 rotate-[24deg] px-2 py-0.5 rounded-xs bg-[#E7D8B6] border border-[#7E643B] text-[10px] font-mono-num font-bold text-[#2B1F12] shadow-md pointer-events-none"
                      >
                        <span className="w-1.5 h-1.5 rounded-full border border-[#7E643B] bg-[#20303C]" />
                        <span>{cost} G</span>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isMax || !canAfford || !nearDock}
                      onClick={() => onBuyUpgrade(def.key)}
                      className={`w-full min-h-[36px] px-3 py-1.5 rounded-sm font-serif-body text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                        isMax
                          ? 'bg-[#6F7478] text-[#282B2D] cursor-default'
                          : nearDock && canAfford
                          ? 'btn-brass cursor-pointer'
                          : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                      }`}
                    >
                      {isMax
                        ? isEn
                          ? 'Maximum'
                          : 'Maksimum'
                        : `${isEn ? 'Upgrade' : 'Yükselt'} (${cost} G)`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Compact Repair Kit Workshop Row */}
          {(onCraftRepairKit || onUseRepairKit) && (
            <div className="p-4 rounded-md tex-card border border-[#4D6170] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <Wrench className="w-7 h-7 text-[#EAB94A] shrink-0" />
                <div className="min-w-0">
                  <div className="font-serif-body text-sm font-bold text-[#F6EFE0]">
                    {isEn ? 'Ship Repair Kits' : 'Gemi Tamir Kiti'}{' '}
                    <span className="font-mono-num text-xs text-emerald-300">
                      ({repairKits} {isEn ? 'In Stock' : 'Stokta'})
                    </span>
                  </div>
                  <p className="text-xs text-[#C4CCD1]">
                    {isEn
                      ? 'Instantly restores +75 Boat HP and +40 Captain HP.'
                      : 'Tek dokunuşla gemine +75 Can ve kaptana +40 Can kazandırır.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onCraftRepairKit && (
                  <button
                    type="button"
                    disabled={!canCraftWithRes && !canCraftWithGold}
                    onClick={onCraftRepairKit}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-sm text-xs font-bold whitespace-nowrap ${
                      canCraftWithRes || canCraftWithGold
                        ? 'btn-emerald cursor-pointer'
                        : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                    }`}
                  >
                    {canCraftWithRes
                      ? isEn
                        ? 'Craft (2 Wood + 1 Iron)'
                        : 'Üret (2 Odun + 1 Demir)'
                      : isEn
                      ? 'Buy (60 G)'
                      : 'Satın Al (60 G)'}
                  </button>
                )}
                {onUseRepairKit && (
                  <button
                    type="button"
                    disabled={repairKits <= 0}
                    onClick={onUseRepairKit}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-sm text-xs font-bold whitespace-nowrap ${
                      repairKits > 0
                        ? 'btn-brass cursor-pointer'
                        : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                    }`}
                  >
                    {isEn ? 'Use Now' : 'Kullan'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: EVCİL DOSTLAR (Pets & Fishing) */}
      {tab === 'PETS' && (
        <div className="flex flex-col gap-4">
          <div className="p-4 rounded-md tex-card border border-[#4D6170] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Fish className="w-6 h-6 text-sky-300 shrink-0" />
              <div className="min-w-0">
                <div className="font-serif-body text-sm font-bold text-[#F6EFE0]">
                  {isEn ? 'Deep Sea Fishing Log' : 'Balıkçılık & İnci Avı'}
                </div>
                <div className="text-xs text-[#C4CCD1]">
                  {isEn
                    ? 'Press [G] near water or while stopped at sea to cast your line.'
                    : 'Kıyıda veya teknede dururken [G] tuşuyla olta at; balık ve Altın İnci yakala.'}
                </div>
              </div>
            </div>
            <div className="font-mono-num text-sm font-bold text-sky-300 shrink-0">
              {caughtFishCount} {isEn ? 'Caught' : 'Yakalandı'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {PET_DEFS.map((pet) => {
              const owned = ownedPets.includes(pet.id);
              const active = activePet === pet.id;
              const canAfford = gold >= pet.cost;
              return (
                <div
                  key={pet.id}
                  className={`p-4 rounded-md border flex flex-col justify-between gap-3 ${
                    active ? 'tex-card border-[#5CA866]' : 'tex-card border-[#4D6170]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif-body text-base font-bold text-[#F6EFE0]">
                        {isEn ? pet.nameEn : pet.name}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: pet.color }}
                      />
                    </div>
                    <div className="text-xs font-semibold text-[#F5D480] mt-1">
                      {isEn ? pet.bonusLabelEn : pet.bonusLabel}
                    </div>
                    <p className="text-xs text-[#C4CCD1] mt-1.5 leading-relaxed">
                      {isEn ? pet.descriptionEn : pet.description}
                    </p>
                  </div>

                  {owned ? (
                    <button
                      type="button"
                      onClick={() => onEquipPet?.(active ? null : pet.id)}
                      className={`w-full min-h-[38px] py-2 px-3 rounded-sm font-serif-body text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? 'btn-emerald'
                          : 'btn-brass'
                      }`}
                    >
                      {active
                        ? isEn
                          ? 'Active (Rest)'
                          : 'Aktif (Dinlendir)'
                        : isEn
                        ? 'Set Active'
                        : 'Yanına Al'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onAdoptPet?.(pet.id)}
                      className={`w-full min-h-[38px] py-2 px-3 rounded-sm font-serif-body text-xs font-bold font-mono-num transition-colors ${
                        canAfford
                          ? 'btn-brass cursor-pointer'
                          : 'bg-[#6F7478] text-[#282B2D] cursor-not-allowed'
                      }`}
                    >
                      {isEn ? `Adopt (${pet.cost} G)` : `Sahiplen (${pet.cost} G)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </ResponsiveModalShell>
  );
};
