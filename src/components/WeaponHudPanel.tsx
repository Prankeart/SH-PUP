import React, { useEffect, useRef } from 'react';
import { ArrowLeftRight, Move, RotateCw } from 'lucide-react';
import { TouchButtonId, TouchButtonTransform, TouchLayoutConfig, WeaponId } from '../types/game';
import { WEAPONS } from '../engine/weapons';
import { ResolvedWeaponPanelGeom } from '../utils/hudLayout';

interface WeaponHudPanelProps {
  weaponSlots: WeaponId[];
  equippedWeapon: WeaponId | null;
  activeAmmo: number | null;
  activeMaxAmmo: number | null;
  isReloading: boolean;
  reloadProgress: number;
  isTouchMode: boolean;
  switchKeyLabel: string;
  reloadKeyLabel: string;
  language?: 'tr' | 'en';
  touchLayout?: TouchLayoutConfig;
  resolvedGeom?: ResolvedWeaponPanelGeom;
  isEditingLayout?: boolean;
  isSelected?: boolean;
  onSelectButton?: (id: TouchButtonId) => void;
  onUpdateButtonTransform?: (id: TouchButtonId, next: TouchButtonTransform) => void;
  onDragResolve?: (id: TouchButtonId, candidate: TouchButtonTransform) => TouchButtonTransform;
  onSwitchWeapon: (dir: 1 | -1) => void;
  onSelectSlot: (index: number) => void;
  onReload: () => void;
}

export const WeaponSilhouette: React.FC<{
  weaponId: WeaponId;
  className?: string;
  style?: React.CSSProperties;
}> = ({ weaponId, className = 'w-12 h-5', style }) => {
  switch (weaponId) {
    case 'CUTLASS':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M21 11C34 10.5 47 7 58 2.8C55.5 8.5 48.5 13.5 38 15L22.5 15.8Z" fill="#DCE4EC" stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M24 12.2C36 11.4 47 8.4 55.5 4.8" stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round" opacity="0.7" />
          <path d="M16.5 10.5h5l1.5 6.5-4.5 1-2-7.5z" fill="#D4A449" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M8 14h8v3.2c-3-.2-5.5-1.2-8-3.2z" fill="#7C4A22" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="6" y="12.2" width="4" height="3.2" rx="1" fill="#EAB94A" stroke="#0F172A" strokeWidth="1.3" />
        </svg>
      );
    case 'OBSIDIAN_BLADE':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M17 8.5l33-2.2 9 5.7-9 5.7-33-2.2v-7z" fill="#1E293B" stroke="#0F172A" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M21 10.5l27-1.2 6 2.7-6 2.7-27-1.2z" fill="#475569" opacity="0.7" />
          <path d="M14 5.5h3.2v13H14z" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.4" />
          <rect x="5" y="10.2" width="9" height="3.6" rx="1" fill="#4C1D95" stroke="#0F172A" strokeWidth="1.4" />
          <circle cx="15.6" cy="12" r="1.4" fill="#A855F7" />
        </svg>
      );
    case 'SHADOW_SCYTHE':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M5 17.5L47 6l1 2.8L6 20.2z" fill="#6D4424" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M44 5.5c8.5-3 15.5.2 17 8.5-4.5-4-9.5-4.8-16.5-2.5L44 5.5z" fill="#334155" stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M49 5.5c3.2-.5 6.4.3 8.5 2.4" stroke="#C084FC" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M41 4.5l4.5-1.5 2 5.2-4.5 1.5z" fill="#A855F7" stroke="#0F172A" strokeWidth="1.3" />
        </svg>
      );
    case 'PISTOL':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M13 13l5 9h6.2l-3.4-9H48v-3.8H24l-2.2-2.6-5.2 1.6V13z" fill="#854D27" stroke="#0F172A" strokeWidth="1.5" strokeLinejoin="round" />
          <rect x="27" y="6.2" width="24" height="3.6" rx="1" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.4" />
          <circle cx="17.5" cy="18.8" r="2.2" fill="#D4A449" stroke="#0F172A" strokeWidth="1.2" />
          <path d="M22 13.2c0 2.4 1.8 3.8 4 3.8h2v-1.8h-2c-1 0-1.8-.6-1.8-2H22z" fill="#D4A449" stroke="#0F172A" strokeWidth="1.1" />
        </svg>
      );
    case 'DUAL_PISTOL':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <g transform="translate(6,-3)">
            <path d="M15 11.5l3.5 6.5h4.5l-2.5-6.5H46v-3.2H22l-1.5-2-4 1.2v4z" fill="#6D3E1E" stroke="#0F172A" strokeWidth="1.3" strokeLinejoin="round" />
            <rect x="24" y="6" width="23" height="2.8" rx="0.8" fill="#64748B" stroke="#0F172A" strokeWidth="1.2" />
          </g>
          <path d="M11 14l4.5 7.5h5.5l-3-7.5H47v-3.6H21l-1.8-2.2-4.5 1.4v4.4z" fill="#8B5129" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="23" y="7.5" width="25" height="3.2" rx="1" fill="#CBD5E1" stroke="#0F172A" strokeWidth="1.3" />
          <circle cx="15.5" cy="19.5" r="1.8" fill="#D4A449" stroke="#0F172A" strokeWidth="1.1" />
        </svg>
      );
    case 'MUSKET':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M3 13l9-1.5 6-2.5h24v4H21l-4 3-11 3.5-3-6.5z" fill="#854D27" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="22" y="6" width="38" height="3.2" rx="0.9" fill="#CBD5E1" stroke="#0F172A" strokeWidth="1.3" />
          <rect x="33" y="6" width="3" height="6.8" fill="#D4A449" stroke="#0F172A" strokeWidth="1" />
          <path d="M22 12.8c0 2 1.6 3.2 3.6 3.2h1.6v-1.5h-1.6c-1 0-1.8-.6-1.8-1.7H22z" fill="#D4A449" stroke="#0F172A" strokeWidth="1" />
        </svg>
      );
    case 'CRYSTAL_BLUNDERBUSS':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M4 14l9-1.8 6-3h20v4.4H22l-4 3-11 3.4L4 14z" fill="#7C4724" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M22 6.5h28l8-2.2v7.6l-8-2.2H22V6.5z" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <polygon points="48,3.2 54,1.2 53,6.8" fill="#C084FC" stroke="#0F172A" strokeWidth="1.1" />
          <polygon points="27,7 32,4.5 37,7 32,9.5" fill="#A855F7" stroke="#0F172A" strokeWidth="1" />
        </svg>
      );
    case 'ANCIENT_HARPOON':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M4 13.5l8-1.5 6-2.5h23v3.5H22l-4 2.5-11 3.2-3-5.2z" fill="#7B4B27" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="20" y="6.8" width="28" height="2.8" rx="0.8" fill="#94A3B8" stroke="#0F172A" strokeWidth="1.3" />
          <path d="M48 8.2h8l-4-3.8 10 3.8-10 3.8 4-3.8z" fill="#CBD5E1" stroke="#0F172A" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="29" y="4.2" width="10" height="2.2" rx="0.8" fill="#D4A449" stroke="#0F172A" strokeWidth="1" />
        </svg>
      );
    case 'MAGMA_CANNON':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M9 14l4.5 7.5h5.8l-3-7.5h15v-3.5H14l-5 3.5z" fill="#5C2D18" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="17" y="4.5" width="37" height="7.5" rx="2" fill="#334155" stroke="#0F172A" strokeWidth="1.5" />
          <rect x="52" y="3.5" width="5" height="9.5" rx="1" fill="#F97316" stroke="#0F172A" strokeWidth="1.3" />
          <path d="M24 8.2h16" stroke="#FB923C" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'STORM_TRIDENT':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <rect x="3" y="10.6" width="42" height="2.8" rx="1" fill="#8B5A2B" stroke="#0F172A" strokeWidth="1.3" />
          <path d="M43 5.5h12l-3-2.4 9 2.4-9 2.4 3-2.4H45.5v13H55l-3-2.4 9 2.4-9 2.4 3-2.4H43V5.5z" fill="#38BDF8" stroke="#0F172A" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M45 10.6h12l-3-2.2 8 3.6-8 3.6 3-2.2H45v-2.8z" fill="#E0F2FE" stroke="#0F172A" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'PHANTOM_REPEATER':
      return (
        <svg viewBox="0 0 64 24" className={className} style={style} aria-hidden="true">
          <path d="M5 13.5l9-1.5 6-2.5h28v3H22l-4 2.5-10 3-3-4.5z" fill="#475569" stroke="#0F172A" strokeWidth="1.4" strokeLinejoin="round" />
          <rect x="22" y="6.8" width="34" height="2.6" rx="0.8" fill="#67E8F9" stroke="#0F172A" strokeWidth="1.2" />
          <path d="M46 2c-5 2.5-7 5.5-7 8.5s2 6 7 8.5l2-1.5c-4-2-5.5-4.5-5.5-7s1.5-5 5.5-7L46 2z" fill="#2DD4BF" stroke="#0F172A" strokeWidth="1.2" />
          <rect x="28" y="4.2" width="11" height="2" rx="0.8" fill="#D4A449" stroke="#0F172A" strokeWidth="1" />
        </svg>
      );
    default:
      return null;
  }
};

export const WeaponHudPanel: React.FC<WeaponHudPanelProps> = ({
  weaponSlots,
  equippedWeapon,
  activeAmmo,
  activeMaxAmmo,
  isReloading,
  reloadProgress,
  isTouchMode,
  switchKeyLabel,
  reloadKeyLabel,
  language = 'tr',
  touchLayout,
  resolvedGeom,
  isEditingLayout = false,
  isSelected = false,
  onSelectButton,
  onUpdateButtonTransform,
  onDragResolve,
  onSwitchWeapon,
  onSelectSlot,
  onReload,
}) => {
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startedOnSwapBar: boolean;
  } | null>(null);
  const editDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startDx: number;
    startDy: number;
    scale: number;
    opacity: number;
  } | null>(null);

  useEffect(() => {
    const clearGestures = () => {
      gestureRef.current = null;
      editDragRef.current = null;
    };
    window.addEventListener('blur', clearGestures);
    return () => window.removeEventListener('blur', clearGestures);
  }, []);

  if (!equippedWeapon || !WEAPONS[equippedWeapon] || weaponSlots.length === 0) {
    return null;
  }

  const isEn = language === 'en';
  const def = WEAPONS[equippedWeapon];
  const isRanged = def.kind === 'RANGED' && Boolean(activeMaxAmmo && activeMaxAmmo > 0);
  const currentAmmo = activeAmmo ?? activeMaxAmmo ?? 0;
  const maxAmmo = activeMaxAmmo ?? def.magSize ?? 0;
  const isEmpty = isRanged && currentAmmo <= 0 && !isReloading;
  const needsReload = isRanged && currentAmmo < maxAmmo && !isReloading;
  const hasMultiple = weaponSlots.length > 1;
  const activeIdx = Math.max(0, weaponSlots.indexOf(equippedWeapon));
  const otherIdx = hasMultiple ? (activeIdx + 1) % weaponSlots.length : -1;
  const otherWeaponId = otherIdx >= 0 ? weaponSlots[otherIdx] : null;
  const otherDef = otherWeaponId ? WEAPONS[otherWeaponId] : null;
  const ammoRatio = isRanged && maxAmmo > 0 ? Math.max(0, Math.min(1, currentAmmo / maxAmmo)) : 1;

  const fallbackTransform = touchLayout?.weaponPanel;
  const dx = resolvedGeom?.dx ?? fallbackTransform?.dx ?? 0;
  const dy = resolvedGeom?.dy ?? fallbackTransform?.dy ?? 0;
  const scale = resolvedGeom?.scale ?? fallbackTransform?.scale ?? 1;
  const opacity = resolvedGeom?.opacity ?? fallbackTransform?.opacity ?? 1;
  const displayOpacity = isEditingLayout ? Math.max(0.35, opacity) : opacity;
  const baseW = resolvedGeom?.baseW ?? (isTouchMode ? 220 : 248);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEditingLayout) {
      e.preventDefault();
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
      onSelectButton?.('weaponPanel');
      editDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startDx: dx,
        startDy: dy,
        scale,
        opacity,
      };
      return;
    }
    const target = e.target as HTMLElement | null;
    const startedOnSwapBar = Boolean(target?.closest('[data-slot-control="true"]'));
    if (!startedOnSwapBar) {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure
      }
    }
    gestureRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startedOnSwapBar,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isEditingLayout || !editDragRef.current || editDragRef.current.pointerId !== e.pointerId) {
      return;
    }
    const nextDx = editDragRef.current.startDx + (e.clientX - editDragRef.current.startX);
    const nextDy = editDragRef.current.startDy + (e.clientY - editDragRef.current.startY);
    const candidate: TouchButtonTransform = {
      dx: nextDx,
      dy: nextDy,
      scale: editDragRef.current.scale,
      opacity: editDragRef.current.opacity,
    };
    const resolved = onDragResolve
      ? onDragResolve('weaponPanel', candidate)
      : candidate;
    onUpdateButtonTransform?.('weaponPanel', resolved);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isEditingLayout) {
      if (editDragRef.current && editDragRef.current.pointerId === e.pointerId) {
        editDragRef.current = null;
      }
      return;
    }
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g || g.pointerId !== e.pointerId) return;

    const moveDx = e.clientX - g.startX;
    const moveDy = e.clientY - g.startY;
    if (Math.abs(moveDx) >= 20 && Math.abs(moveDx) > Math.abs(moveDy) * 1.1) {
      if (hasMultiple) {
        onSwitchWeapon(moveDx > 0 ? 1 : -1);
      }
      return;
    }

    if (isTouchMode && isRanged && !g.startedOnSwapBar && Math.hypot(moveDx, moveDy) < 14) {
      onReload();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gestureRef.current && gestureRef.current.pointerId === e.pointerId) {
      gestureRef.current = null;
    }
    if (editDragRef.current && editDragRef.current.pointerId === e.pointerId) {
      editDragRef.current = null;
    }
  };

  const editFrameClass = isEditingLayout
    ? isSelected
      ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-slate-950/60 cursor-move'
      : 'outline-dashed outline-2 outline-sky-300/75 cursor-move'
    : '';

  const wrapperStyle: React.CSSProperties = {
    width: `${baseW}px`,
    transform: `translate(${dx}px, ${dy}px) scale(${scale})`,
    transformOrigin: 'center center',
    opacity: displayOpacity,
  };

  // =========================================================================
  // MOBILE / TOUCH LAYOUT — Clean thumb-swipe & tap weapon strip
  // =========================================================================
  if (isTouchMode) {
    return (
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
        role="region"
        aria-label={isEn ? 'Equipped Weapon & Ammo' : 'Aktif Silah ve Mermi'}
        style={wrapperStyle}
        className={`relative pointer-events-auto touch-none select-none max-w-full rounded-xl border-2 transition-colors duration-100 shadow-[0_10px_28px_rgba(0,0,0,0.52)] ${
          isEmpty
            ? 'bg-[#241013]/95 border-red-400/65'
            : isReloading
            ? 'bg-[#221B0D]/95 border-[#D4A449]/75'
            : 'tex-card border-[#C8963E]/65'
        } ${editFrameClass}`}
      >
        <div className="rounded-xl overflow-hidden">
          {hasMultiple && (
            <div className="flex items-center gap-1 px-2 pt-1.5">
              {weaponSlots.map((slotId, idx) => {
                const isAct = idx === activeIdx;
                return (
                  <span
                    key={slotId}
                    className="h-[2px] flex-1 rounded-full transition-opacity duration-150"
                    style={{
                      backgroundColor: isAct ? def.color : 'rgba(255,255,255,0.16)',
                      opacity: isAct ? 1 : 0.6,
                    }}
                  />
                );
              })}
            </div>
          )}

          <div
            className={`px-2.5 flex items-center justify-between gap-2 cursor-pointer active:opacity-80 ${
              hasMultiple ? 'pt-1 pb-1.5' : 'py-1.5'
            }`}
          >
            <div className="min-w-0 flex-1 flex flex-col justify-center">
              <div className="flex items-center gap-1.5">
                <WeaponSilhouette
                  weaponId={equippedWeapon}
                  className="w-11 h-[18px] shrink-0"
                  style={{ color: def.color }}
                />
                {isRanged && needsReload && (
                  <RotateCw
                    className={`w-3 h-3 shrink-0 ${
                      isEmpty ? 'text-red-400' : 'text-[#F5D480]'
                    }`}
                  />
                )}
              </div>
              <span className="text-[11px] font-semibold text-[#F6EFE0] truncate leading-tight mt-0.5">
                {isEn ? def.nameEn : def.name}
              </span>
            </div>

            <div className="h-7 w-px bg-[#D4A449]/20 shrink-0" />

            <div className="shrink-0 flex flex-col items-end justify-center min-w-[48px]">
              {isRanged ? (
                isReloading ? (
                  <div className="flex items-center gap-1 text-[#F5D480]">
                    <RotateCw className="w-3 h-3 animate-spin" />
                    <span className="font-mono-num text-[11px] font-bold">
                      {Math.min(99, Math.max(1, Math.round(reloadProgress * 100)))}%
                    </span>
                  </div>
                ) : (
                  <div className="flex items-baseline gap-0.5 font-mono-num leading-none">
                    <span
                      className={`text-lg font-extrabold tracking-tight ${
                        isEmpty
                          ? 'text-red-400'
                          : currentAmmo <= Math.ceil(maxAmmo * 0.3)
                          ? 'text-[#F5D480]'
                          : 'text-[#F6EFE0]'
                      }`}
                    >
                      {currentAmmo}
                    </span>
                    <span className="text-[10px] font-semibold text-[#B8AE98]">
                      /{maxAmmo}
                    </span>
                  </div>
                )
              ) : (
                <span className="font-mono-num text-lg font-extrabold text-[#F6EFE0] leading-none">
                  ∞
                </span>
              )}
            </div>
          </div>

          <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
            {isReloading ? (
              <div
                className="h-full bg-[#EAB94A] transition-[width] duration-75"
                style={{ width: `${Math.max(8, Math.min(100, Math.round(reloadProgress * 100)))}%` }}
              />
            ) : (
              <div
                className="h-full transition-[width] duration-150"
                style={{
                  width: `${Math.round(ammoRatio * 100)}%`,
                  backgroundColor: isEmpty ? '#F87171' : def.color,
                }}
              />
            )}
          </div>

          {hasMultiple && otherDef && (
            <button
              type="button"
              data-slot-control="true"
              onClick={(e) => {
                if (isEditingLayout) return;
                e.stopPropagation();
                onSelectSlot(otherIdx);
              }}
              className="w-full h-6 px-2.5 tex-wood hover:brightness-110 border-t border-[#D4A449]/18 flex items-center justify-between gap-2 text-[10px] text-[#D8CEBA] cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <ArrowLeftRight className="w-3 h-3 text-[#C5BAA5] shrink-0" />
                <span className="truncate font-medium text-[#EAE0CC]">
                  {isEn ? otherDef.nameEn : otherDef.name}
                </span>
              </span>
              <span className="font-mono-num text-[10px] text-[#B8AE98] shrink-0">
                {activeIdx + 1}/2
              </span>
            </button>
          )}
        </div>

        {isEditingLayout && (
          <span className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded tex-wood-bar border border-[#D4A449]/35 text-[9px] font-bold text-[#F5D480] whitespace-nowrap flex items-center gap-1">
            <Move className="w-2.5 h-2.5 text-[#F5D480]" />
            {isEn ? 'Weapon Panel' : 'Silah Paneli'} · %{Math.round(scale * 100)}
          </span>
        )}
      </div>
    );
  }

  // =========================================================================
  // DESKTOP / TABLET WIDE LAYOUT — Minimalist Tactical Readout
  // =========================================================================
  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      role="region"
      aria-label={isEn ? 'Equipped Weapon & Ammo' : 'Aktif Silah ve Mermi'}
      style={wrapperStyle}
      className={`relative pointer-events-auto touch-none select-none rounded-xl border-2 transition-colors shadow-[0_12px_30px_rgba(0,0,0,0.54)] ${
        isEmpty
          ? 'bg-[#241013]/95 border-red-400/65'
          : isReloading
          ? 'bg-[#221B0D]/95 border-[#D4A449]/75'
          : 'tex-card border-[#C8963E]/65'
      } ${editFrameClass}`}
    >
      <div className="rounded-xl overflow-hidden">
        <div
          onClick={(e) => {
            if (isEditingLayout || !isRanged) return;
            e.stopPropagation();
            onReload();
          }}
          title={
            isRanged && !isEditingLayout
              ? `${isEn ? 'Click or press' : 'Yenilemek için tıkla veya bas:'} [${reloadKeyLabel}]`
              : undefined
          }
          className="px-3 py-2 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex flex-col items-start justify-center min-w-[70px]">
            {isRanged ? (
              isReloading ? (
                <div className="flex items-center gap-1.5 text-[#F5D480]">
                  <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="font-mono-num text-xs font-bold leading-none">
                    {Math.min(99, Math.max(1, Math.round(reloadProgress * 100)))}%
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex items-baseline gap-1 font-mono-num leading-none">
                    <span
                      className={`text-xl font-extrabold tracking-tight ${
                        isEmpty
                          ? 'text-red-400'
                          : currentAmmo <= Math.ceil(maxAmmo * 0.3)
                          ? 'text-[#F5D480]'
                          : 'text-[#F6EFE0]'
                      }`}
                    >
                      {currentAmmo}
                    </span>
                    <span className="text-[11px] font-semibold text-[#B8AE98]">
                      /{maxAmmo}
                    </span>
                  </div>
                  <span
                    className={`mt-1 text-[10px] font-medium leading-none flex items-center gap-1 ${
                      isEmpty
                        ? 'text-red-300'
                        : needsReload
                        ? 'text-[#F5D480]'
                        : 'text-[#B8AE98]'
                    }`}
                  >
                    {needsReload ? `[${reloadKeyLabel}] ${isEn ? 'Reload' : 'Yenile'}` : `[${reloadKeyLabel}]`}
                  </span>
                </>
              )
            ) : (
              <>
                <span className="font-mono-num text-xl font-extrabold text-[#F6EFE0] leading-none">
                  ∞
                </span>
                <span className="mt-1 text-[10px] font-medium text-[#B8AE98] leading-none">
                  {isEn ? 'Melee' : 'Yakın'}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col items-end justify-center min-w-0 flex-1">
            <WeaponSilhouette
              weaponId={equippedWeapon}
              className="w-14 h-[20px] shrink-0"
              style={{ color: def.color }}
            />
            <span className="text-[11px] font-semibold text-[#F6EFE0] truncate max-w-full mt-0.5 leading-tight">
              {isEn ? def.nameEn : def.name}
            </span>
          </div>
        </div>

        <div className="h-[2px] w-full bg-white/[0.06] overflow-hidden">
          {isReloading ? (
            <div
              className="h-full bg-[#EAB94A] transition-[width] duration-75"
              style={{ width: `${Math.max(8, Math.min(100, Math.round(reloadProgress * 100)))}%` }}
            />
          ) : (
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${Math.round(ammoRatio * 100)}%`,
                backgroundColor: isEmpty ? '#F87171' : def.color,
              }}
            />
          )}
        </div>

        {hasMultiple && (
          <div className="tex-wood border-t border-[#D4A449]/18 divide-y divide-[#D4A449]/12">
            {weaponSlots.map((slotId, idx) => {
              const slotDef = WEAPONS[slotId];
              if (!slotDef) return null;
              const isActive = idx === activeIdx;
              return (
                <button
                  key={slotId}
                  type="button"
                  data-slot-control="true"
                  onClick={(e) => {
                    if (isEditingLayout) return;
                    e.stopPropagation();
                    onSelectSlot(idx);
                  }}
                  className={`w-full px-2.5 py-1 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#D4A449]/12 text-[#F6EFE0]'
                      : 'text-[#B8AE98] hover:bg-white/[0.04] hover:text-[#EAE0CC]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`font-mono-num text-[10px] font-bold w-3 text-center shrink-0 ${
                        isActive ? 'text-[#EAB94A]' : 'text-[#8C8270]'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <span className="text-[11px] font-medium truncate">
                      {isEn ? slotDef.nameEn : slotDef.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <WeaponSilhouette
                      weaponId={slotId}
                      className="w-7 h-[12px]"
                      style={{
                        color: isActive ? slotDef.color : 'currentColor',
                        opacity: isActive ? 0.95 : 0.4,
                      }}
                    />
                    {!isActive && (
                      <span className="font-mono-num text-[9px] text-[#8C8270]">
                        [{switchKeyLabel}]
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {isEditingLayout && (
        <span className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded tex-wood-bar border border-[#D4A449]/35 text-[9px] font-bold text-[#F5D480] whitespace-nowrap flex items-center gap-1">
          <Move className="w-2.5 h-2.5 text-[#F5D480]" />
          {isEn ? 'Weapon Panel' : 'Silah Paneli'} · %{Math.round(scale * 100)}
        </span>
      )}
    </div>
  );
};

