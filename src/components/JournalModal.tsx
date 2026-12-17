import React, { useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  Coins,
  Compass,
  Crown,
  Gem,
  Lock,
  ScrollText,
  Ship,
  Swords,
  X,
} from 'lucide-react';
import { SaveData } from '../types/game';
import {
  ACHIEVEMENTS,
  CAMPAIGN_MILESTONES,
  CampaignStatsInput,
  CAPTAIN_LOGS,
  getCaptainLogBonuses,
  getRelicSetBonuses,
  RELIC_DEFS,
  RELIC_SETS,
} from '../engine/progression';
import { getShipClass, SHIP_CLASSES } from '../engine/upgrades';
import { usePlatformProfile } from '../utils/platform';

type JournalTab = 'CAMPAIGN' | 'LOGS' | 'RELICS' | 'ACHIEVEMENTS' | 'STATS';

interface JournalModalProps {
  save: SaveData;
  language: 'tr' | 'en';
  onClaimMilestone: (milestoneId: string) => void;
  onClose: () => void;
}

function formatDuration(sec: number, lang: 'tr' | 'en'): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const h = Math.floor(m / 60);
  const rm = m % 60;
  if (h > 0) {
    return lang === 'en' ? `${h}h ${rm}m` : `${h}sa ${rm}dk`;
  }
  return lang === 'en' ? `${m}m ${s}s` : `${m}dk ${s}sn`;
}

// Engraved Golden Relic Silhouettes inside Stone Plaques matching menu_design_journal_1797497301980.jpg
const EngravedRelicIcon: React.FC<{ index: number; found: boolean }> = ({ index, found }) => {
  const color = found ? '#D9AF52' : '#B59B62';
  const opacity = found ? 1 : 0.45;
  const variant = index % 6;
  return (
    <svg
      viewBox="0 0 48 48"
      className="w-10 h-10"
      style={{ color, opacity }}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {variant === 0 && (
        // Golden Sextant
        <>
          <path d="M12 32a18 18 0 0 0 24 0" />
          <path d="M24 10L14 32M24 10l10 22M24 10v24" />
          <circle cx="24" cy="10" r="2.5" fill="currentColor" />
        </>
      )}
      {variant === 1 && (
        // Ancient Coin
        <>
          <circle cx="24" cy="24" r="14" />
          <circle cx="24" cy="24" r="10" />
          <rect x="20" y="20" width="8" height="8" />
        </>
      )}
      {variant === 2 && (
        // Brass Spyglass
        <>
          <path d="M10 34l8-8 14-14 6 6-14 14-8 8z" fill="currentColor" fillOpacity="0.25" />
          <path d="M14 30l4 4M22 22l4 4M29 15l4 4" />
        </>
      )}
      {variant === 3 && (
        // Mermaid Pendant / Medallion
        <>
          <path d="M16 12c0 6 8 10 8 10s8-4 8-10" />
          <ellipse cx="24" cy="30" rx="6" ry="9" fill="currentColor" fillOpacity="0.28" />
          <circle cx="24" cy="21" r="2" />
        </>
      )}
      {variant === 4 && (
        // Compass Rose
        <>
          <circle cx="24" cy="24" r="14" />
          <circle cx="24" cy="24" r="10" />
          <path d="M24 11l3 10 10 3-10 3-3 10-3-10-10-3 10-3z" fill="currentColor" fillOpacity="0.3" />
        </>
      )}
      {variant === 5 && (
        // Ancient Crown / Chalice
        <>
          <path d="M12 32l3-15 9 7 9-7 3 15z" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 36h24" />
          <circle cx="15" cy="14" r="1.8" fill="currentColor" />
          <circle cx="24" cy="12" r="1.8" fill="currentColor" />
          <circle cx="33" cy="14" r="1.8" fill="currentColor" />
        </>
      )}
    </svg>
  );
};

export const JournalModal: React.FC<JournalModalProps> = ({
  save,
  language,
  onClaimMilestone,
  onClose,
}) => {
  const [tab, setTab] = useState<JournalTab>('CAMPAIGN');
  const isEn = language === 'en';
  const { profile } = usePlatformProfile();
  const isCompact = profile === 'mobile-portrait';

  const collectedRelicIds = save.collectedRelicIds ?? [];
  const claimedMilestoneIds = save.claimedMilestoneIds ?? [];
  const unlockedAchievementIds = save.unlockedAchievementIds ?? [];
  const discoveredLogIds = save.discoveredLogIds ?? [];
  const relicBonuses = getRelicSetBonuses(collectedRelicIds);
  const logBonuses = getCaptainLogBonuses(discoveredLogIds);
  const conquestHistory = save.conquestHistory ?? [];

  const statsInput: CampaignStatsInput = {
    treasuresFoundCount: save.treasuresFoundCount,
    enemiesSunkCount: save.enemiesSunkCount,
    landEnemiesDefeated: save.landEnemiesDefeated,
    discoveredIslandsCount: save.discoveredIslandIds.length,
    conqueredIslandsCount: save.kingdom.conqueredIslandIds.length,
    kingdomFounded: save.kingdom.founded,
    boatLevel: save.upgrades.boatLevel,
    collectedRelicsCount: collectedRelicIds.length,
    totalGoldEarned: save.totalGoldEarned,
    stormsSurvivedCount: save.stormsSurvivedCount ?? 0,
    soldiersCount: save.kingdom.soldiers.length,
    escortShipCount: save.kingdom.escortShipCount,
  };

  const currentShip = getShipClass(save.upgrades.boatLevel);
  const nextShip = SHIP_CLASSES[save.upgrades.boatLevel] ?? null;

  const claimableCount = CAMPAIGN_MILESTONES.filter(
    (m) => m.isComplete(statsInput) && !claimedMilestoneIds.includes(m.id)
  ).length;

  const tabs: Array<{ id: JournalTab; label: string; icon: React.ReactNode; badge?: string | number }> = [
    {
      id: 'CAMPAIGN',
      label: isEn ? 'Campaign' : 'Hikaye',
      icon: <ScrollText className="w-3.5 h-3.5" />,
      badge: claimableCount > 0 ? claimableCount : undefined,
    },
    {
      id: 'LOGS',
      label: isEn ? 'Chronicles' : 'Günlükler',
      icon: <BookOpen className="w-3.5 h-3.5" />,
    },
    {
      id: 'RELICS',
      label: isEn ? 'Relics' : 'Kalıntılar',
      icon: <Gem className="w-3.5 h-3.5" />,
    },
    {
      id: 'ACHIEVEMENTS',
      label: isEn ? 'Awards' : 'Başarımlar',
      icon: <Award className="w-3.5 h-3.5" />,
    },
    {
      id: 'STATS',
      label: isEn ? 'Stats' : 'İstatistikler',
      icon: <BarChart3 className="w-3.5 h-3.5" />,
    },
  ];

  // Right-page Relics Stone Plaques Grid (used on CAMPAIGN right page AND RELICS right page)
  const renderRelicsLedgerGrid = () => (
    <div className="flex flex-col h-full">
      <div className="text-center pb-3 mb-3 border-b border-[#8C6D3D]/35">
        <h3 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#261D14] uppercase">
          {isEn ? 'RELICS LEDGER - RELICS' : 'KALINTILAR DEFTERİ - KALINTILAR'}
        </h3>
        <div className="text-[11px] font-mono-num text-[#68502D] mt-0.5">
          {collectedRelicIds.length}/{RELIC_DEFS.length}{' '}
          {isEn ? 'Recovered' : 'Kalıntı Toplandı'}
        </div>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 overflow-y-auto pr-1 flex-1 min-h-0 content-start">
        {RELIC_DEFS.map((r, idx) => {
          const found = collectedRelicIds.includes(r.id);
          return (
            <div key={r.id} className="flex flex-col items-center text-center gap-1.5">
              <div
                className={`w-full aspect-square rounded-sm tex-stone-plaque flex items-center justify-center p-2 transition-transform ${
                  found ? 'ring-1 ring-[#E3B85A]/60' : 'opacity-80'
                }`}
                title={isEn ? r.descriptionEn : r.description}
              >
                <EngravedRelicIcon index={idx} found={found} />
              </div>
              <span className="font-serif-body text-[11px] font-semibold text-[#3B2C1B] leading-tight line-clamp-2">
                {found ? (isEn ? r.nameEn : r.name) : isEn ? 'Uncharted Relic' : 'Kayıp Kalıntı'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );

  // Milestones List (Left Page of CAMPAIGN)
  const renderMilestonesPage = () => (
    <div className="flex flex-col h-full">
      <div className="text-center pb-3 mb-3 border-b border-[#8C6D3D]/35">
        <h3 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#261D14] uppercase">
          {isEn ? "CAPTAIN'S JOURNAL - CAMPAIGN" : 'SEYİR DEFTERİ - HİKAYE'}
        </h3>
        <div className="text-xs font-serif-body text-[#4F3E28] mt-0.5 flex items-center justify-between">
          <span>{isEn ? 'Journey Milestones' : 'Yolculuk Dönüm Noktaları'}</span>
          <span className="font-mono-num font-bold">
            {claimedMilestoneIds.length}/{CAMPAIGN_MILESTONES.length}
          </span>
        </div>
      </div>

      <div className="divide-y divide-[#9A7A49]/28 overflow-y-auto pr-1 flex-1 min-h-0">
        {CAMPAIGN_MILESTONES.map((ms) => {
          const done = ms.isComplete(statsInput);
          const claimed = claimedMilestoneIds.includes(ms.id);
          return (
            <div
              key={ms.id}
              className="py-3 flex items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {claimed || done ? (
                    <Check className="w-5 h-5 text-[#A17624] stroke-[2.8]" />
                  ) : (
                    <span className="w-5 h-5 rounded-full border border-[#8A6B3E]/45 text-[10px] font-mono-num font-bold text-[#6E5636] flex items-center justify-center">
                      {ms.chapter}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-serif-body text-sm font-bold text-[#241A10] truncate">
                    {isEn ? ms.titleEn : ms.title}
                  </div>
                  <div className="text-[11px] text-[#58442C] line-clamp-1">
                    {ms.progressText(statsInput)} · +{ms.rewardGold} G
                  </div>
                </div>
              </div>

              <div className="shrink-0">
                {claimed ? (
                  <span className="px-2.5 py-1 rounded-xs bg-[#1E4D3B]/15 border border-[#1E4D3B]/35 text-[#1E4D3B] text-[10px] font-bold uppercase whitespace-nowrap">
                    {isEn ? 'Claimed' : 'Alındı'}
                  </span>
                ) : done ? (
                  <button
                    type="button"
                    onClick={() => onClaimMilestone(ms.id)}
                    className="min-h-[32px] px-3 py-1 rounded-xs btn-leather text-[11px] font-serif-body font-bold tracking-wide uppercase cursor-pointer whitespace-nowrap"
                  >
                    {isEn ? 'CLAIM' : 'HEDİYEYİ AL'}
                  </button>
                ) : (
                  <span className="px-2.5 py-1 rounded-xs bg-[#DFCFA9] border border-[#8A6632]/30 text-[#5C4930] text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap">
                    <Lock className="w-3 h-3" />
                    <span>{isEn ? 'Locked' : 'Sürüyor'}</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // Split Logs across Left & Right book pages
  const midLogs = Math.ceil(CAPTAIN_LOGS.length / 2);
  const renderLogList = (logs: typeof CAPTAIN_LOGS, heading: string) => (
    <div className="flex flex-col h-full">
      <div className="text-center pb-2.5 mb-3 border-b border-[#8C6D3D]/35">
        <h3 className="font-display text-sm sm:text-base font-bold tracking-wider text-[#261D14] uppercase">
          {heading}
        </h3>
        <div className="text-[11px] font-mono-num text-[#1E4D3B] font-bold mt-0.5">
          +{Math.round((logBonuses.treasureValueMult - 1) * 100)}% {isEn ? 'Value' : 'Hazine'} · +
          {(logBonuses.rareLuckBonus * 100).toFixed(1)}% {isEn ? 'Luck' : 'Şans'}
        </div>
      </div>

      <div className="space-y-2.5 overflow-y-auto pr-1 flex-1 min-h-0">
        {logs.map((log) => {
          const unlocked = discoveredLogIds.includes(log.id);
          return (
            <div
              key={log.id}
              className={`p-3 rounded-sm border ${
                unlocked
                  ? 'bg-[#F8EED4]/75 border-[#9A7A49]/40'
                  : 'bg-[#E3D3AD]/55 border-[#9A7A49]/25 opacity-80'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-serif-body text-xs sm:text-sm font-bold text-[#241A10] truncate">
                  #{log.chapter} · {unlocked ? (isEn ? log.titleEn : log.title) : '???'}
                </span>
                {unlocked ? (
                  <CheckCircle2 className="w-4 h-4 text-[#1E4D3B] shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#7A6444] shrink-0" />
                )}
              </div>
              {unlocked ? (
                <>
                  <p className="font-serif-body text-xs text-[#3D2E1D] italic mt-1 leading-relaxed">
                    “{isEn ? log.excerptEn : log.excerpt}”
                  </p>
                  <div className="text-[10px] text-[#1E4D3B] font-semibold mt-1">
                    {isEn ? 'Clue: ' : 'İpucu: '}
                    {isEn ? log.secretClueEn : log.secretClue}
                  </div>
                </>
              ) : (
                <p className="text-[11px] text-[#665339] mt-1">
                  {isEn
                    ? 'Find lost chronicle pages in chests, rafts, or forts.'
                    : 'Kayıp günlük sayfasını sandıklardan veya kalelerden bul.'}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const midAch = Math.ceil(ACHIEVEMENTS.length / 2);
  const renderAchList = (items: typeof ACHIEVEMENTS, heading: string) => (
    <div className="flex flex-col h-full">
      <div className="text-center pb-2.5 mb-3 border-b border-[#8C6D3D]/35">
        <h3 className="font-display text-sm sm:text-base font-bold tracking-wider text-[#261D14] uppercase">
          {heading}
        </h3>
        <div className="text-[11px] font-mono-num text-[#68502D] mt-0.5">
          {unlockedAchievementIds.length}/{ACHIEVEMENTS.length}{' '}
          {isEn ? 'Unlocked' : 'Açıldı'}
        </div>
      </div>

      <div className="divide-y divide-[#9A7A49]/25 overflow-y-auto pr-1 flex-1 min-h-0">
        {items.map((ach) => {
          const unlocked = unlockedAchievementIds.includes(ach.id);
          return (
            <div key={ach.id} className="py-2.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-serif-body text-xs sm:text-sm font-bold text-[#241A10] flex items-center gap-1.5">
                  <Award
                    className={`w-3.5 h-3.5 shrink-0 ${
                      unlocked ? 'text-[#A6781E]' : 'text-[#8C7A5B]'
                    }`}
                  />
                  <span className="truncate">{isEn ? ach.titleEn : ach.title}</span>
                </div>
                <p className="text-[11px] text-[#58442C] mt-0.5">
                  {isEn ? ach.descriptionEn : ach.description}
                </p>
                <div className="text-[10px] font-mono-num font-bold text-[#1E4D3B] mt-0.5">
                  {ach.tier} · +{ach.rewardGold} G
                </div>
              </div>
              {unlocked ? (
                <CheckCircle2 className="w-4 h-4 text-[#1E4D3B] shrink-0 mt-0.5" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-[#8C7A5B] shrink-0 mt-0.5" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B1722]/92 backdrop-blur-md flex flex-col items-center justify-center p-2.5 sm:p-5 lg:p-8 select-none overflow-hidden"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? "Captain's Log & Relics Ledger" : 'Seyir Defteri & Kalıntılar'}
    >
      {/* Top Title + Close X matching menu_design_journal_1797497301980.jpg */}
      <div
        className="w-full max-w-6xl flex items-center justify-between gap-4 pb-3 sm:pb-4 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-9 shrink-0" />
        <h2 className="font-display text-lg sm:text-2xl lg:text-3xl font-bold tracking-[0.1em] text-[#F5ECD5] text-center uppercase truncate">
          {isEn ? "CAPTAIN'S LOG & RELICS LEDGER" : 'SEYİR DEFTERİ & KALINTILAR'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={isEn ? 'Close Journal' : 'Defteri Kapat'}
          className="w-9 h-9 rounded-md hover:bg-white/[0.08] text-[#D8C6A0] hover:text-[#FFF8E7] flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Open Leather-Bound Two-Page Book */}
      <div
        className="w-full max-w-6xl flex-1 min-h-0 flex flex-col lg:flex-row items-stretch"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Wooden Bookmark Tabs (Top strip on mobile, protruding left tabs on desktop) */}
        <nav
          className={`${
            isCompact
              ? 'flex items-center gap-1 overflow-x-auto no-scrollbar pb-1 shrink-0'
              : 'flex lg:flex-col gap-1.5 lg:pt-6 lg:-mr-1 z-20 shrink-0 overflow-x-auto lg:overflow-visible no-scrollbar pb-1.5 lg:pb-0'
          }`}
        >
          {tabs.map((t) => {
            const active = t.id === tab;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`font-serif-body text-xs sm:text-sm font-bold flex items-center justify-between gap-2 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isCompact
                    ? active
                      ? 'px-3.5 py-2 rounded-t-md bg-[#EFE2C1] text-[#261D14] shadow'
                      : 'px-3 py-2 rounded-t-md bg-[#4A3422] text-[#E8DAC0] border border-[#6E5135]'
                    : active
                    ? 'lg:w-36 px-4 py-3 rounded-t-md lg:rounded-t-none lg:rounded-l-md bg-[#EFE2C1] text-[#261D14] shadow-[-6px_4px_14px_rgba(0,0,0,0.4)] lg:translate-x-0.5'
                    : 'lg:w-32 px-3.5 py-2.5 rounded-t-md lg:rounded-t-none lg:rounded-l-md bg-gradient-to-b from-[#5B402A] to-[#412D1C] text-[#EADBC0] border border-[#725337]/60 hover:brightness-110 lg:ml-3'
                }`}
              >
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`font-mono-num text-[10px] px-1.5 py-0.5 rounded-xs ${
                      active ? 'bg-[#1E4D3B] text-white' : 'bg-[#D4A449] text-[#1A1206]'
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Leather Binding & Two Parchment Pages */}
        <div className="flex-1 min-h-0 rounded-lg bg-[#3A2719] p-1.5 sm:p-2 border border-[#6E4F33] shadow-[0_28px_80px_rgba(0,0,0,0.85)] flex overflow-hidden">
          <div className="flex-1 min-h-0 rounded-sm tex-parchment grid grid-cols-1 lg:grid-cols-2 overflow-hidden relative">
            {/* Center Book Spine Shadow (Desktop) */}
            <div
              aria-hidden="true"
              className="hidden lg:block pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-10 bg-gradient-to-r from-transparent via-[#705024]/25 to-transparent z-10"
            />

            {/* LEFT PAGE */}
            <div className="p-4 sm:p-6 lg:pr-8 border-b lg:border-b-0 lg:border-r border-[#A68959]/40 min-h-0 overflow-y-auto flex flex-col">
              {tab === 'CAMPAIGN' && renderMilestonesPage()}

              {tab === 'LOGS' &&
                renderLogList(
                  CAPTAIN_LOGS.slice(0, midLogs),
                  isEn ? 'CHRONICLES — PART I' : 'GÜNLÜKLER — BÖLÜM I'
                )}

              {tab === 'RELICS' && (
                <div className="flex flex-col h-full">
                  <div className="text-center pb-3 mb-3 border-b border-[#8C6D3D]/35">
                    <h3 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#261D14] uppercase">
                      {isEn ? 'RELIC SETS & BLESSINGS' : 'KALINTI SETLERİ & LÜTUFLAR'}
                    </h3>
                    <p className="text-xs text-[#58442C] mt-0.5">
                      {isEn
                        ? 'Complete 3-piece sets for permanent passive buffs.'
                        : '3 parçalı setleri tamamlayarak kalıcı güçlendirmeler kazan.'}
                    </p>
                  </div>
                  <div className="space-y-3 overflow-y-auto pr-1 flex-1 min-h-0">
                    {RELIC_SETS.map((set) => {
                      const complete = relicBonuses.completedSets.includes(set.id);
                      const count = set.relicIds.filter((id) => collectedRelicIds.includes(id)).length;
                      return (
                        <div
                          key={set.id}
                          className={`p-3 rounded-sm border ${
                            complete
                              ? 'bg-[#DFECDD]/80 border-[#1E4D3B]/45'
                              : 'bg-[#F8EED4]/65 border-[#9A7A49]/35'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif-body text-sm font-bold text-[#241A10]">
                              {isEn ? set.nameEn : set.name}
                            </span>
                            <span className="font-mono-num text-xs font-bold text-[#1E4D3B]">
                              {count}/3
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#5C441D] mt-1">
                            {isEn ? set.bonusLabelEn : set.bonusLabel}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {tab === 'ACHIEVEMENTS' &&
                renderAchList(
                  ACHIEVEMENTS.slice(0, midAch),
                  isEn ? 'HONORS & AWARDS — I' : 'BAŞARIMLAR — I'
                )}

              {tab === 'STATS' && (
                <div className="flex flex-col h-full">
                  <div className="text-center pb-3 mb-3 border-b border-[#8C6D3D]/35">
                    <h3 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#261D14] uppercase">
                      {isEn ? 'EXPEDITION LEDGER' : 'SEFER İSTATİSTİKLERİ'}
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 overflow-y-auto pr-1">
                    {[
                      {
                        icon: <Coins className="w-3.5 h-3.5 text-[#A17624]" />,
                        label: isEn ? 'Total Gold' : 'Toplam Altın',
                        value: save.totalGoldEarned.toLocaleString(isEn ? 'en-US' : 'tr-TR'),
                      },
                      {
                        icon: <Gem className="w-3.5 h-3.5 text-[#1E4D3B]" />,
                        label: isEn ? 'Treasures' : 'Bulunan Hazine',
                        value: String(save.treasuresFoundCount),
                      },
                      {
                        icon: <Ship className="w-3.5 h-3.5 text-[#1E4D3B]" />,
                        label: isEn ? 'Ships Sunk' : 'Batırılan Gemi',
                        value: String(save.enemiesSunkCount),
                      },
                      {
                        icon: <Swords className="w-3.5 h-3.5 text-rose-800" />,
                        label: isEn ? 'Land Enemies' : 'Kara Düşmanı',
                        value: String(save.landEnemiesDefeated),
                      },
                      {
                        icon: <Compass className="w-3.5 h-3.5 text-[#1E4D3B]" />,
                        label: isEn ? 'Islands Found' : 'Keşfedilen Ada',
                        value: String(save.discoveredIslandIds.length),
                      },
                      {
                        icon: <Crown className="w-3.5 h-3.5 text-[#A17624]" />,
                        label: isEn ? 'Conquered' : 'Fethedilen Ada',
                        value: String(save.kingdom.conqueredIslandIds.length),
                      },
                      {
                        icon: <Swords className="w-3.5 h-3.5 text-[#8A5A1A]" />,
                        label: isEn ? 'Arena Wins' : 'Arena Zaferi',
                        value: String(save.arenaWinsCount ?? 0),
                      },
                      {
                        icon: <BookOpen className="w-3.5 h-3.5 text-[#58442C]" />,
                        label: isEn ? 'Playtime' : 'Oynama Süresi',
                        value: formatDuration(save.playTimeSec ?? 0, language),
                      },
                    ].map((st, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-sm bg-[#F8EED4]/75 border border-[#9A7A49]/35"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] text-[#58442C]">
                          {st.icon}
                          <span className="truncate">{st.label}</span>
                        </div>
                        <div className="font-mono-num text-sm sm:text-base font-extrabold text-[#241A10] mt-0.5">
                          {st.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT PAGE */}
            <div className="p-4 sm:p-6 lg:pl-8 min-h-0 overflow-y-auto flex flex-col">
              {(tab === 'CAMPAIGN' || tab === 'RELICS') && renderRelicsLedgerGrid()}

              {tab === 'LOGS' &&
                renderLogList(
                  CAPTAIN_LOGS.slice(midLogs),
                  isEn ? 'CHRONICLES — PART II' : 'GÜNLÜKLER — BÖLÜM II'
                )}

              {tab === 'ACHIEVEMENTS' &&
                renderAchList(
                  ACHIEVEMENTS.slice(midAch),
                  isEn ? 'HONORS & AWARDS — II' : 'BAŞARIMLAR — II'
                )}

              {tab === 'STATS' && (
                <div className="flex flex-col gap-4 h-full overflow-y-auto pr-1">
                  <div className="text-center pb-2.5 border-b border-[#8C6D3D]/35">
                    <h3 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#261D14] uppercase">
                      {isEn ? 'FLEET & CONQUEST RECORD' : 'DONANMA & FETİH KAYDI'}
                    </h3>
                  </div>

                  <div className="p-3.5 rounded-sm bg-[#F8EED4]/75 border border-[#9A7A49]/35 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#241A10]">
                      <span>{currentShip.name}</span>
                      <span className="font-mono-num text-[#1E4D3B]">
                        Sv. {save.upgrades.boatLevel}/8
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-[#D9C79E] overflow-hidden border border-[#9A7A49]/40">
                      <div
                        className="h-full bg-[#1E4D3B]"
                        style={{ width: `${(save.upgrades.boatLevel / 8) * 100}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-[#58442C]">
                      {nextShip
                        ? `${isEn ? 'Next Class:' : 'Sonraki Sınıf:'} ${nextShip.name}`
                        : isEn
                        ? 'Maximum ship class reached.'
                        : 'En üst gemi sınıfına ulaşıldı.'}
                    </p>
                  </div>

                  <div className="p-3.5 rounded-sm bg-[#F8EED4]/75 border border-[#9A7A49]/35 flex-1 min-h-0 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs font-bold text-[#241A10]">
                      <span>{isEn ? 'Conquest History' : 'Fetih Geçmişi'}</span>
                      <span className="font-mono-num text-[#68502D]">
                        {save.soldiersLostCount ?? 0} {isEn ? 'Lost' : 'Kayıp'}
                      </span>
                    </div>

                    {conquestHistory.length > 0 ? (
                      <div className="divide-y divide-[#9A7A49]/25 overflow-y-auto">
                        {conquestHistory.slice(-8).reverse().map((entry, idx) => (
                          <div
                            key={`${entry.islandName}_${idx}`}
                            className="py-1.5 text-xs flex items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-[#1E4D3B] truncate">
                              {entry.islandName} ({entry.factionName})
                            </span>
                            <span className="font-mono-num text-[11px] text-[#68502D] shrink-0">
                              {isEn ? `Day ${entry.dayNumber}` : `Gün ${entry.dayNumber}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#58442C]">
                        {isEn
                          ? 'Capture an enemy fort to etch your conquest into history.'
                          : 'Bir düşman adası fethederek tarih sayfasına adını yaz.'}
                      </p>
                    )}

                    <div className="mt-auto pt-2 border-t border-[#9A7A49]/25 text-[11px] font-mono-num text-[#58442C] flex flex-wrap justify-between gap-2">
                      <span>Seed: {save.worldSeed}</span>
                      <span>
                        {isEn ? 'Fish:' : 'Balık:'} {save.caughtFishCount ?? 0}
                      </span>
                      <span>
                        {save.wood ?? 0} {isEn ? 'Wood' : 'Odun'} · {save.iron ?? 0}{' '}
                        {isEn ? 'Iron' : 'Demir'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
