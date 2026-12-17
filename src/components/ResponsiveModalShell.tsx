import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { PlatformProfile, usePlatformProfile } from '../utils/platform';

export interface ModalTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
  alert?: boolean;
}

export type ModalShellVariant = 'default' | 'shop' | 'kingdom' | 'settings';

interface ResponsiveModalShellProps {
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerRight?: React.ReactNode;
  tabs?: ModalTabItem[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  railFooter?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  maxWidthClass?: string;
  zIndexClass?: string;
  profileOverride?: PlatformProfile;
  bodyRef?: React.RefObject<HTMLDivElement | null>;
  variant?: ModalShellVariant;
  hideHeaderInTabsMode?: boolean;
}

export const ResponsiveModalShell: React.FC<ResponsiveModalShellProps> = ({
  onClose,
  title,
  subtitle,
  icon,
  headerRight,
  tabs,
  activeTab,
  onTabChange,
  railFooter,
  footer,
  children,
  maxWidthClass = 'max-w-5xl',
  zIndexClass = 'z-50',
  profileOverride,
  bodyRef,
  variant = 'default',
  hideHeaderInTabsMode = false,
}) => {
  const detected = usePlatformProfile();
  const profile = profileOverride ?? detected.profile;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const hasTabs = Boolean(tabs && tabs.length > 0 && onTabChange);

  // VARIANT: SETTINGS (Walnut wood outer frame + top horizontal folder tabs + matte dark charcoal body)
  if (variant === 'settings') {
    const isMobilePortrait = profile === 'mobile-portrait';
    return (
      <div
        className={`fixed inset-0 ${zIndexClass} flex ${
          isMobilePortrait ? 'items-end' : 'items-center p-3 lg:p-6'
        } justify-center ui-scrim`}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`w-full ${maxWidthClass} ${
            isMobilePortrait
              ? 'h-[92dvh] max-h-[92dvh] rounded-t-2xl p-2 pb-[env(safe-area-inset-bottom)]'
              : 'h-[86dvh] max-h-[760px] rounded-xl p-2.5 sm:p-3.5'
          } tex-wood border-2 border-[#5D4329] shadow-[0_28px_72px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden`}
        >
          {/* Top Folder Tabs Row embedded inside wood frame */}
          <div className="flex items-end justify-between gap-2 px-1 pt-0.5 shrink-0">
            <div className="flex items-end gap-1.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
              {hasTabs &&
                tabs?.map((tab) => {
                  const active = tab.id === activeTab;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onTabChange?.(tab.id)}
                      className={`font-serif-body min-h-[42px] px-4 sm:px-6 py-2 rounded-t-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                        active
                          ? 'bg-[#3C3934] text-[#F5EFE0] border-t-2 border-x border-[#7B7263] relative z-10 -mb-px shadow-[0_-4px_12px_rgba(0,0,0,0.3)]'
                          : 'tex-wood-bar text-[#CBBBA0] hover:text-[#F5EFE0] border border-[#5B4229]/75 mb-0.5'
                      }`}
                    >
                      <span className="hidden sm:inline-flex opacity-85">{tab.icon}</span>
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
            </div>

            <div className="flex items-center gap-2 pb-1.5 shrink-0">
              {headerRight}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-9 h-9 rounded-lg bg-[#221811]/80 hover:bg-[#3A291C] border border-[#7D6038]/50 text-[#DFD2B8] hover:text-[#FFF8E7] flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Dark Matte Charcoal Interior */}
          <div className="flex-1 min-h-0 bg-[#272522] border border-[#5E574C] rounded-b-lg rounded-tr-lg flex flex-col overflow-hidden shadow-[inset_0_2px_10px_rgba(0,0,0,0.45)]">
            <div
              ref={bodyRef}
              className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4 overscroll-contain"
            >
              {children}
            </div>

            {footer && (
              <div className="px-4 sm:px-6 py-3 border-t border-[#423D35] bg-[#211F1C] shrink-0">
                {footer}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Determine styling surfaces per variant
  const isShop = variant === 'shop';
  const isKingdom = variant === 'kingdom';
  const outerBorderClass = isShop
    ? 'border-2 border-[#A88543]'
    : isKingdom
    ? 'border-2 border-[#9B7E45]/80'
    : 'border border-[#D4A449]/35';

  const railSurfaceClass = isKingdom ? 'tex-ash-wood' : 'tex-wood';
  const bodySurfaceClass = isKingdom ? 'tex-kingdom-canvas' : 'tex-linen';

  const renderSidebarTab = (tab: ModalTabItem, compact = false) => {
    const active = tab.id === activeTab;

    if (isShop) {
      return (
        <button
          key={tab.id}
          type="button"
          onClick={() => onTabChange?.(tab.id)}
          className={`w-full ${
            compact ? 'min-h-[40px] px-3 py-2' : 'min-h-[48px] px-4 py-3'
          } flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors border-b border-[#8B6A37]/28 ${
            active
              ? 'text-[#FAF2DF] bg-[#FFFFFF]/[0.04]'
              : 'text-[#C8BCA5] hover:text-[#F6EFE0] hover:bg-white/[0.03]'
          }`}
        >
          <div className="flex items-center justify-center gap-2 w-full">
            <span className="font-serif-body text-sm sm:text-[15px] font-semibold truncate">
              {tab.label}
            </span>
            {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
              <span
                className={`font-mono-num text-[11px] shrink-0 ${
                  tab.alert ? 'text-[#F4CB68] font-bold' : 'text-[#9F9582]'
                }`}
              >
                ({tab.badge})
              </span>
            )}
          </div>
          {active && (
            <span className="w-4/5 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#EAB94A] to-transparent shadow-[0_0_8px_rgba(234,185,74,0.7)]" />
          )}
        </button>
      );
    }

    if (isKingdom) {
      return (
        <button
          key={tab.id}
          type="button"
          onClick={() => onTabChange?.(tab.id)}
          className={`w-full ${
            compact ? 'min-h-[40px] px-3 py-2' : 'min-h-[48px] px-4 py-3'
          } flex items-center justify-center gap-2 cursor-pointer transition-colors ${
            active
              ? 'bg-[#1D543B] text-[#F6EFE0] border-y border-[#B8954A]/65 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
              : 'text-[#C5BBAE] hover:text-[#F6EFE0] hover:bg-white/[0.04] border-b border-[#8B7A62]/25'
          }`}
        >
          <span className="font-serif-body text-sm font-semibold truncate">{tab.label}</span>
          {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
            <span
              className={`font-mono-num text-[11px] shrink-0 ${
                active ? 'text-[#E7F4EC] font-bold' : 'text-[#968D7D]'
              }`}
            >
              {tab.badge}
            </span>
          )}
        </button>
      );
    }

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => onTabChange?.(tab.id)}
        className={`w-full ${
          compact ? 'min-h-[40px]' : 'min-h-[42px]'
        } px-3 py-2 rounded-lg text-[13px] font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
          active
            ? 'bg-[#D4A449]/16 text-[#F5D480] border border-[#D4A449]/38 shadow-[inset_0_1px_0_rgba(255,240,200,0.08)]'
            : 'text-[#B8AE98] hover:text-[#F6EFE0] hover:bg-white/[0.04] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <span className={active ? 'text-[#EAB94A] shrink-0' : 'text-[#9F9582] shrink-0'}>
            {tab.icon}
          </span>
          <span className="truncate">{tab.label}</span>
        </span>
        {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
          <span
            className={`font-mono-num text-[11px] shrink-0 ${
              tab.alert ? 'text-[#F5D480] font-bold' : 'text-[#8C8270]'
            }`}
          >
            {tab.badge}
          </span>
        )}
      </button>
    );
  };

  // 1. MOBILE PORTRAIT: Textured Bottom Sheet
  if (profile === 'mobile-portrait') {
    return (
      <div
        className={`fixed inset-0 ${zIndexClass} flex items-end justify-center ui-scrim`}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`w-full h-[90dvh] max-h-[90dvh] rounded-t-2xl ${bodySurfaceClass} border-t border-x border-[#B08A44]/60 shadow-[0_-18px_50px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden`}
        >
          <div className="tex-wood-bar shrink-0 border-b border-[#B08A44]/35">
            <div className="pt-2 pb-1 flex justify-center">
              <div className="w-9 h-1 rounded-full bg-[#D4A449]/35" />
            </div>

            <div className="px-4 pb-2.5 pt-1 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {icon && <div className="text-[#EAB94A] shrink-0">{icon}</div>}
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-[#F6EFE0] truncate">
                    {title}
                  </h2>
                  {subtitle && (
                    <p className="text-[11px] text-[#B8AE98] truncate">{subtitle}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-10 h-10 rounded-lg hover:bg-white/[0.07] active:bg-white/10 text-[#C8BEAA] hover:text-[#F6EFE0] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {hasTabs && tabs && (
            <div
              className={`flex items-center border-b border-[#B08A44]/30 px-2 overflow-x-auto no-scrollbar shrink-0 ${railSurfaceClass}`}
            >
              {tabs.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onTabChange?.(tab.id)}
                    className={`relative min-h-[44px] px-3.5 py-2 text-xs font-serif-body font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? isKingdom
                          ? 'bg-[#1D543B] text-[#F6EFE0]'
                          : 'text-[#F3CE75]'
                        : 'text-[#B5A992] hover:text-[#F5EFE2]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
                      <span
                        className={`font-mono-num text-[11px] ${
                          tab.alert ? 'text-[#F3CE75] font-bold' : 'text-[#8C8270]'
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                    {active && !isKingdom && (
                      <span className="absolute bottom-0 left-2 right-2 h-0.5 bg-[#EAB94A] rounded-full" />
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <div
            ref={bodyRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-4 overscroll-contain"
          >
            {children}
          </div>

          {footer && (
            <div
              className={`px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[#B08A44]/30 ${
                isKingdom ? 'tex-ash-wood' : 'tex-wood-bar'
              } shrink-0`}
            >
              {footer}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. MOBILE LANDSCAPE: Split Wood Rail & Textured Canvas
  if (profile === 'mobile-landscape') {
    return (
      <div
        className={`fixed inset-0 ${zIndexClass} flex items-center justify-center ui-scrim p-2`}
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={(e) => e.stopPropagation()}
          className={`w-full h-full max-w-5xl rounded-lg ${bodySurfaceClass} ${outerBorderClass} shadow-[0_24px_60px_rgba(0,0,0,0.78)] flex overflow-hidden`}
        >
          {hasTabs && tabs && (
            <aside
              className={`w-44 shrink-0 border-r border-[#A88543]/50 ${railSurfaceClass} flex flex-col justify-between`}
            >
              {!hideHeaderInTabsMode && (
                <div className="p-3 border-b border-[#A88543]/25 flex items-center gap-2 min-w-0">
                  {icon && <div className="text-[#EAB94A] shrink-0">{icon}</div>}
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-[#F6EFE0] truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-[10px] text-[#B8AE98] truncate">{subtitle}</p>
                    )}
                  </div>
                </div>
              )}

              <nav
                className={`flex-1 overflow-y-auto no-scrollbar ${
                  isShop || isKingdom ? 'pt-3 space-y-0' : 'p-1.5 space-y-1'
                }`}
              >
                {tabs.map((tab) => renderSidebarTab(tab, true))}
              </nav>

              {railFooter && (
                <div className="p-2.5 border-t border-[#A88543]/25 text-[11px] text-[#B8AE98]">
                  {railFooter}
                </div>
              )}
            </aside>
          )}

          <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
            {/* Compact Top Control Bar */}
            {hideHeaderInTabsMode && hasTabs ? (
              <div className="px-4 pt-2.5 pb-1 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">{headerRight}</div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-8 h-8 rounded-lg bg-black/25 hover:bg-black/45 border border-[#D4A449]/30 text-[#EAE0CC] hover:text-[#FFF8E7] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="px-4 py-2 border-b border-[#D4A449]/20 tex-wood-bar flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  {icon && <div className="text-[#EAB94A] shrink-0">{icon}</div>}
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-[#F6EFE0] truncate">
                      {hasTabs ? tabs?.find((t) => t.id === activeTab)?.label ?? title : title}
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {headerRight}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="w-8 h-8 rounded-lg hover:bg-white/[0.08] text-[#C8BEAA] hover:text-[#F6EFE0] flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div
              ref={bodyRef}
              className="flex-1 overflow-y-auto px-4 py-3 space-y-3 overscroll-contain"
            >
              {children}
            </div>

            {footer && (
              <div
                className={`px-4 py-2 border-t border-[#A88543]/35 ${
                  isKingdom ? 'tex-ash-wood' : 'tex-wood-bar'
                } shrink-0`}
              >
                {footer}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. TABLET & DESKTOP: Wood Left Rail + Mockup-Matched Body Canvas
  const isTablet = profile === 'tablet';

  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center ui-scrim p-4 lg:p-6`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} ${
          isTablet ? 'h-[86dvh] max-h-[820px]' : 'h-[85vh] max-h-[760px]'
        } rounded-lg ${bodySurfaceClass} ${outerBorderClass} shadow-[0_28px_72px_rgba(0,0,0,0.82)] flex overflow-hidden`}
      >
        {hasTabs && tabs && (
          <aside
            className={`${
              isTablet ? 'w-44' : 'w-52'
            } shrink-0 border-r border-[#A88543]/55 ${railSurfaceClass} flex flex-col justify-between`}
          >
            <div className="flex-1 flex flex-col min-h-0">
              {!hideHeaderInTabsMode && (
                <div className="px-4 py-4 border-b border-[#A88543]/25 flex items-center gap-2.5">
                  {icon && <div className="text-[#EAB94A] shrink-0">{icon}</div>}
                  <div className="min-w-0">
                    <h2 className="font-display text-sm font-bold text-[#F6EFE0] truncate leading-tight">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-[11px] text-[#B8AE98] truncate mt-0.5">{subtitle}</p>
                    )}
                  </div>
                </div>
              )}

              <nav
                className={`overflow-y-auto no-scrollbar ${
                  isShop || isKingdom ? 'pt-6 space-y-0' : 'p-2.5 space-y-1'
                }`}
              >
                {tabs.map((tab) => renderSidebarTab(tab, false))}
              </nav>
            </div>

            {railFooter && (
              <div className="p-3.5 border-t border-[#A88543]/25 text-xs text-[#C5B9A0]">
                {railFooter}
              </div>
            )}
          </aside>
        )}

        <div className="flex-1 min-w-0 flex flex-col relative">
          {hideHeaderInTabsMode && hasTabs ? (
            <div className="px-6 pt-4 pb-1 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">{headerRight}</div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-9 h-9 rounded-lg bg-black/25 hover:bg-black/45 border border-[#D4A449]/35 text-[#EAE0CC] hover:text-[#FFF8E7] flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="px-6 py-3.5 border-b border-[#D4A449]/22 tex-wood-bar flex items-center justify-between gap-4 shrink-0">
              {hasTabs ? (
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-display text-sm font-bold tracking-wider text-[#F6EFE0]">
                    {tabs?.find((t) => t.id === activeTab)?.label ?? title}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 min-w-0">
                  {icon && <div className="text-[#EAB94A] shrink-0">{icon}</div>}
                  <div className="min-w-0">
                    <h2 className="font-display text-lg font-bold text-[#F6EFE0] truncate">
                      {title}
                    </h2>
                    {subtitle && (
                      <p className="text-xs text-[#B8AE98] truncate">{subtitle}</p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center gap-3 shrink-0">
                {headerRight}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="w-9 h-9 rounded-lg hover:bg-white/[0.08] text-[#C8BEAA] hover:text-[#F6EFE0] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <div
            ref={bodyRef}
            className={`flex-1 overflow-y-auto ${
              hideHeaderInTabsMode ? 'px-6 py-4' : 'px-6 py-5'
            } space-y-5 overscroll-contain`}
          >
            {children}
          </div>

          {footer && (
            <div
              className={`px-6 py-3 border-t border-[#A88543]/40 ${
                isKingdom ? 'tex-ash-wood' : 'tex-wood-bar'
              } shrink-0`}
            >
              {footer}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
