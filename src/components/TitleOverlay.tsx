import React, { useState } from 'react';
import {
  Anchor,
  Compass,
  Globe,
  Languages,
  Settings,
  Ship,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { usePlatformProfile } from '../utils/platform';
import crestImg from '../assets/images/pirate_compass_crest.webp';
import keyartImg from '../assets/images/tropical_cove_keyart.webp';

const CREST_IMAGE_SRC = crestImg;
const KEYART_IMAGE_SRC = keyartImg;

interface TitleOverlayProps {
  hasSavedProgress: boolean;
  savedGold: number;
  discoveredCount: number;
  treasuresFoundCount?: number;
  boatLevel?: number;
  captainName?: string;
  inviteRoomCode?: string;
  language?: 'tr' | 'en';
  soundEnabled?: boolean;
  onToggleLanguage?: () => void;
  onToggleSound?: () => void;
  onOpenSettings?: () => void;
  onStart: () => void;
  onOpenOnline: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasSavedProgress,
  savedGold,
  discoveredCount,
  treasuresFoundCount = 0,
  boatLevel = 1,
  captainName = 'Kaptan',
  inviteRoomCode,
  language = 'tr',
  soundEnabled = true,
  onToggleLanguage,
  onToggleSound,
  onOpenSettings,
  onStart,
  onOpenOnline,
}) => {
  const isEn = language === 'en';
  const { profile, isPortrait } = usePlatformProfile();
  const [selectedMode, setSelectedMode] = useState<'OFFLINE' | 'ONLINE'>(
    inviteRoomCode ? 'ONLINE' : 'OFFLINE'
  );
  const [crestError, setCrestError] = useState(false);
  const [keyartError, setKeyartError] = useState(false);

  const handlePrimaryLaunch = () => {
    if (selectedMode === 'ONLINE') {
      onOpenOnline();
    } else {
      onStart();
    }
  };

  const launchCtaLabel =
    selectedMode === 'ONLINE'
      ? inviteRoomCode
        ? isEn
          ? `Join Room (${inviteRoomCode})`
          : `Odaya Katıl (${inviteRoomCode})`
        : isEn
        ? 'Online Lobby'
        : 'Online Lobi'
      : hasSavedProgress
      ? isEn
        ? 'Set Sail'
        : 'Denize Açıl'
      : isEn
      ? 'Set Sail'
      : 'Denize Açıl';

  const goldFormatted = savedGold.toLocaleString(isEn ? 'en-US' : 'tr-TR');

  // Top Captain Medallion & Stats Strip matching menu_design_title_1797497296973.jpg
  const topCaptainBar = (compact = false) => (
    <header
      className={`relative w-full flex items-center justify-between gap-2 shrink-0 bg-[#101C25]/92 border-b border-[#8C703C]/45 ${
        compact ? 'px-3 py-2' : 'px-5 sm:px-7 py-2.5'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`${
            compact ? 'w-10 h-10' : 'w-12 h-12 sm:w-14 sm:h-14 -my-3'
          } rounded-full overflow-hidden border-2 border-[#9DA7AC]/75 bg-[#0D1A22] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(0,0,0,0.65)]`}
        >
          {!crestError ? (
            <img
              src={CREST_IMAGE_SRC}
              alt={isEn ? 'Captain compass crest' : 'Kaptan pusula arması'}
              referrerPolicy="no-referrer"
              onError={() => setCrestError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Compass className="w-5 h-5 text-[#EAB94A]" />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs sm:text-sm tracking-wide font-serif-body min-w-0">
          <span className="text-[#D4CEBE] whitespace-nowrap">
            {isEn ? 'CAPTAIN:' : 'KAPTAN:'}{' '}
            <strong className="text-[#E7C679] font-semibold uppercase">{captainName}</strong>
          </span>
          <span className="text-[#6F7C84]" aria-hidden="true">
            |
          </span>
          <span className="text-[#D4CEBE] whitespace-nowrap font-mono-num">
            {hasSavedProgress
              ? isEn
                ? `SHIP LV.${boatLevel}`
                : `SEVİYE ${boatLevel}`
              : isEn
              ? 'NEW VOYAGE'
              : 'YENİ SEFER'}
          </span>
          <span className="text-[#6F7C84]" aria-hidden="true">
            |
          </span>
          <span className="text-[#D4CEBE] whitespace-nowrap font-mono-num">
            {isEn ? 'GOLD:' : 'ALTIN:'}{' '}
            <strong className="text-[#E7C679] font-bold">{goldFormatted}</strong>
          </span>
          {hasSavedProgress && !compact && (
            <>
              <span className="hidden md:inline text-[#6F7C84]" aria-hidden="true">
                |
              </span>
              <span className="hidden md:inline text-[#B9C2C7] whitespace-nowrap font-mono-num">
                {discoveredCount} {isEn ? 'ISLANDS' : 'ADA'} · {treasuresFoundCount}{' '}
                {isEn ? 'CHESTS' : 'HAZİNE'}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {onToggleLanguage && (
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={isEn ? 'Switch language' : 'Dili değiştir'}
            className="min-h-[34px] px-2.5 rounded-md hover:bg-white/[0.08] text-[#EAE0CC] text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5 text-[#E3BA5F] shrink-0" />
            <span>{isEn ? 'EN' : 'TR'}</span>
          </button>
        )}

        {onToggleSound && (
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={
              soundEnabled
                ? isEn
                  ? 'Mute sound'
                  : 'Sesi kapat'
                : isEn
                ? 'Enable sound'
                : 'Sesi aç'
            }
            className="min-h-[34px] min-w-[34px] rounded-md hover:bg-white/[0.08] text-[#EAE0CC] flex items-center justify-center transition-colors cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#EAE0CC]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#8C8270]" />
            )}
          </button>
        )}

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={isEn ? 'Open Settings' : 'Ayarları Aç'}
            className="min-h-[34px] min-w-[34px] sm:px-2.5 rounded-md hover:bg-white/[0.08] text-[#EAE0CC] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-4 h-4 text-[#C8BEAA] shrink-0" />
            <span className="hidden lg:inline">{isEn ? 'Settings' : 'Ayarlar'}</span>
          </button>
        )}
      </div>
    </header>
  );

  // Clean Double-Brass Framed Artwork Card (no overlaid clutter)
  const framedKeyart = (heightClass: string) => (
    <div className="p-1.5 rounded-sm bg-[#1A140E] border-2 border-[#8E6F38] shadow-[0_18px_48px_rgba(0,0,0,0.68)]">
      <div className="border border-[#C9A45A]/55 overflow-hidden bg-[#0E1921]">
        {!keyartError ? (
          <img
            src={KEYART_IMAGE_SRC}
            alt={
              isEn
                ? 'Tropical treasure island cove with pirate ship'
                : 'Tropik hazine adası koyu ve korsan gemisi'
            }
            referrerPolicy="no-referrer"
            onError={() => setKeyartError(true)}
            className={`w-full ${heightClass} object-cover block`}
          />
        ) : (
          <div className={`w-full ${heightClass} bg-gradient-to-br from-[#132C3A] to-[#08131B] flex items-center justify-center`}>
            <Ship className="w-12 h-12 text-[#EAB94A]/50" />
          </div>
        )}
      </div>
    </div>
  );

  // Dark Weathered Slate Mode Selection Box matching mockup right card
  const slateModePanel = (compact = false) => (
    <div
      className={`rounded-md bg-[#23323C]/95 border border-[#6E6755]/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_14px_30px_rgba(0,0,0,0.45)] ${
        compact ? 'p-3.5' : 'px-6 py-5'
      }`}
    >
      {/* Top Anchor Ornament Line */}
      <div className="flex items-center gap-3 mb-3">
        <div className="flex-1 h-px bg-[#9C8B63]/40" />
        <Anchor className="w-4 h-4 text-[#939CA1] shrink-0" />
        <div className="flex-1 h-px bg-[#9C8B63]/40" />
      </div>

      <div className="flex flex-col">
        <button
          type="button"
          onClick={() => setSelectedMode('OFFLINE')}
          aria-pressed={selectedMode === 'OFFLINE'}
          className={`w-full ${
            compact ? 'min-h-[46px] py-2' : 'min-h-[54px] py-3'
          } px-3 rounded-sm flex items-center justify-center gap-3 transition-colors cursor-pointer ${
            selectedMode === 'OFFLINE'
              ? 'bg-[#D4A449]/14 text-[#FFF4D6]'
              : 'text-[#C2C8CC] hover:text-[#F6EFE0] hover:bg-white/[0.03]'
          }`}
        >
          <UserPlus
            className={`w-5 h-5 shrink-0 ${
              selectedMode === 'OFFLINE' ? 'text-[#F0C869]' : 'text-[#D6DCE0]'
            }`}
          />
          <span className="font-serif-body text-base sm:text-lg font-semibold tracking-wide">
            {isEn ? 'Offline Expedition' : 'Offline Sefer'}
          </span>
        </button>

        <div className="h-px bg-[#9C8B63]/35 mx-4 my-1" />

        <button
          type="button"
          onClick={() => setSelectedMode('ONLINE')}
          aria-pressed={selectedMode === 'ONLINE'}
          className={`w-full ${
            compact ? 'min-h-[46px] py-2' : 'min-h-[54px] py-3'
          } px-3 rounded-sm flex items-center justify-center gap-3 transition-colors cursor-pointer ${
            selectedMode === 'ONLINE'
              ? 'bg-[#D4A449]/14 text-[#FFF4D6]'
              : 'text-[#C2C8CC] hover:text-[#F6EFE0] hover:bg-white/[0.03]'
          }`}
        >
          <Globe
            className={`w-5 h-5 shrink-0 ${
              selectedMode === 'ONLINE' ? 'text-[#F0C869]' : 'text-[#D6DCE0]'
            }`}
          />
          <div className="flex flex-col items-start">
            <span className="font-serif-body text-base sm:text-lg font-semibold tracking-wide">
              {isEn ? 'Online Room' : 'Online Oda'}
            </span>
            {inviteRoomCode && (
              <span className="text-[11px] font-mono-num text-[#F0C869]">
                {isEn ? `Room: ${inviteRoomCode}` : `Oda: ${inviteRoomCode}`}
              </span>
            )}
          </div>
        </button>
      </div>
    </div>
  );

  // Hammered Gold CTA Button matching mockup "Denize Açıl"
  const goldLaunchButton = (compact = false) => (
    <button
      type="button"
      onClick={handlePrimaryLaunch}
      className={`w-full ${
        compact ? 'min-h-[48px] py-2.5 text-base' : 'min-h-[60px] py-3.5 text-xl'
      } px-6 rounded-md btn-brass font-serif-body font-bold tracking-wide flex items-center justify-center transition-transform active:scale-[0.985] cursor-pointer`}
    >
      {launchCtaLabel}
    </button>
  );

  // 1. MOBILE PORTRAIT
  if (profile === 'mobile-portrait') {
    return (
      <div className="fixed inset-0 z-30 tex-wood-bar p-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] select-none overflow-y-auto flex flex-col">
        <div className="relative flex-1 rounded-xl tex-linen border border-[#8C6D38]/60 shadow-[0_24px_60px_rgba(0,0,0,0.85)] flex flex-col justify-between overflow-hidden">
          {topCaptainBar(true)}

          <div className="flex-1 flex flex-col justify-center gap-4 px-4 py-4">
            <h1 className="font-display text-2xl font-extrabold text-center gold-title-gradient leading-tight text-balance">
              {isEn ? 'Tropical Island: Treasure Hunt' : 'Tropik Ada: Hazine Avı'}
            </h1>

            {framedKeyart('h-40')}

            <div className="space-y-3">
              {slateModePanel(true)}
              {goldLaunchButton(true)}
            </div>
          </div>

          <div className="pb-2 flex justify-center">
            <Anchor className="w-4 h-4 text-[#8E7B54]" />
          </div>
        </div>
      </div>
    );
  }

  // 2. MOBILE LANDSCAPE
  if (profile === 'mobile-landscape') {
    return (
      <div className="fixed inset-0 z-30 tex-wood-bar p-2 sm:p-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] select-none flex items-center justify-center">
        <div className="relative w-full h-full max-w-5xl rounded-xl tex-linen border border-[#8C6D38]/60 shadow-[0_24px_64px_rgba(0,0,0,0.85)] flex flex-col justify-between overflow-hidden">
          {topCaptainBar(true)}

          <div className="flex-1 min-h-0 px-5 py-3 flex flex-col justify-center gap-2.5">
            <h1 className="font-display text-2xl font-extrabold text-right gold-title-gradient leading-none">
              {isEn ? 'Tropical Island: Treasure Hunt' : 'Tropik Ada: Hazine Avı'}
            </h1>

            <div className="grid grid-cols-12 gap-5 items-center min-h-0">
              <div className="col-span-7">{framedKeyart('h-44 sm:h-48')}</div>
              <div className="col-span-5 flex flex-col gap-3">
                {slateModePanel(true)}
                {goldLaunchButton(true)}
              </div>
            </div>
          </div>

          <div className="pb-1.5 flex justify-center shrink-0">
            <Anchor className="w-3.5 h-3.5 text-[#8E7B54]" />
          </div>
        </div>
      </div>
    );
  }

  // 3. TABLET & DESKTOP: Faithful to menu_design_title_1797497296973.jpg
  const isTabletPortrait = profile === 'tablet' && isPortrait;

  return (
    <div className="fixed inset-0 z-30 tex-wood-bar p-4 sm:p-6 lg:p-8 select-none overflow-y-auto flex items-center justify-center">
      <div className="relative w-full max-w-6xl rounded-xl tex-linen border border-[#8E6F38]/55 shadow-[0_30px_90px_rgba(0,0,0,0.88)] flex flex-col justify-between overflow-visible">
        <div className="rounded-t-xl overflow-hidden">{topCaptainBar(false)}</div>

        <main
          className={`px-6 sm:px-8 lg:px-11 ${
            isTabletPortrait ? 'py-7 space-y-6' : 'py-6 lg:py-8 space-y-4 lg:space-y-5'
          }`}
        >
          <h1
            className={`font-display ${
              isTabletPortrait
                ? 'text-3xl text-center'
                : 'text-3xl lg:text-[42px] text-right'
            } font-extrabold gold-title-gradient leading-tight tracking-tight`}
          >
            {isEn ? 'Tropical Island: Treasure Hunt' : 'Tropik Ada: Hazine Avı'}
          </h1>

          <div
            className={
              isTabletPortrait
                ? 'flex flex-col gap-6 max-w-xl mx-auto'
                : 'grid grid-cols-12 items-center gap-7 lg:gap-9'
            }
          >
            <section className={isTabletPortrait ? '' : 'col-span-7'}>
              {framedKeyart(isTabletPortrait ? 'h-60' : 'h-64 lg:h-[310px]')}
            </section>

            <section className={`${isTabletPortrait ? '' : 'col-span-5'} flex flex-col gap-4 lg:gap-5`}>
              {slateModePanel(false)}
              {goldLaunchButton(false)}
            </section>
          </div>
        </main>

        {/* Bottom Center Embossed Brass Anchor Medallion */}
        <div className="relative h-5 flex items-center justify-center pb-2">
          <div className="w-8 h-8 rounded-full bg-[#15242F] border border-[#8E6F38]/60 flex items-center justify-center shadow-md translate-y-2">
            <Anchor className="w-4 h-4 text-[#C2A058]" />
          </div>
        </div>
      </div>
    </div>
  );
};
