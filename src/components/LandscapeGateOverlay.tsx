import React, { useState } from 'react';
import { Maximize2, RotateCw, Smartphone } from 'lucide-react';
import { enterLandscapeGameMode } from '../utils/fullscreen';

interface LandscapeGateOverlayProps {
  language: 'tr' | 'en';
  onContinuePortrait: () => void;
}

export const LandscapeGateOverlay: React.FC<LandscapeGateOverlayProps> = ({
  language,
  onContinuePortrait,
}) => {
  const isEn = language === 'en';
  const [tryingLock, setTryingLock] = useState(false);

  const handleLockLandscape = async () => {
    if (tryingLock) return;
    setTryingLock(true);
    try {
      await enterLandscapeGameMode();
    } finally {
      setTryingLock(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Landscape orientation required' : 'Yatay ekran gerekli'}
      className="fixed inset-0 z-50 ui-scrim flex items-center justify-center p-5 select-none"
    >
      <div className="w-full max-w-sm rounded-2xl tex-linen border border-[#D4A449]/32 p-6 text-center shadow-[0_24px_64px_rgba(0,0,0,0.75)] space-y-5">
        <div className="mx-auto w-14 h-14 rounded-xl tex-wood border border-[#D4A449]/35 flex items-center justify-center relative">
          <Smartphone className="w-7 h-7 text-[#EAB94A] -rotate-90" />
          <RotateCw className="w-4 h-4 text-[#F6EFE0] absolute -top-1.5 -right-1.5 bg-[#1A120C] border border-[#D4A449]/35 rounded-full p-0.5" />
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#F6EFE0] tracking-tight">
            {isEn ? 'Rotate to Landscape' : 'Yatay Ekrana Geçin'}
          </h2>
          <p className="text-xs text-[#C5BAA5] leading-relaxed">
            {isEn
              ? 'This game runs best in landscape on phones and tablets. Rotate your device sideways or lock landscape fullscreen below.'
              : 'Oyun mobil cihazlarda ve tabletlerde yatay ekran için tasarlanmıştır. Cihazınızı yan çevirin veya aşağıdan yatay tam ekrana geçin.'}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => void handleLockLandscape()}
            disabled={tryingLock}
            className="w-full min-h-[48px] px-4 rounded-xl btn-brass active:scale-[0.985] disabled:opacity-60 font-display font-bold text-sm flex items-center justify-center gap-2 transition-transform cursor-pointer"
          >
            <Maximize2 className="w-4 h-4 shrink-0" />
            <span>
              {tryingLock
                ? isEn
                  ? 'Switching...'
                  : 'Geçiliyor...'
                : isEn
                ? 'Switch to Landscape Fullscreen'
                : 'Yatay Tam Ekrana Geç'}
            </span>
          </button>

          <button
            type="button"
            onClick={onContinuePortrait}
            className="w-full min-h-[40px] px-3 rounded-lg text-xs font-medium text-[#B8AE98] hover:text-[#F6EFE0] hover:bg-white/[0.04] transition-colors cursor-pointer"
          >
            {isEn ? 'Continue in Portrait Anyway' : 'Yine de Dikey Devam Et'}
          </button>
        </div>
      </div>
    </div>
  );
};
