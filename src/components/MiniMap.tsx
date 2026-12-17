import React, { useEffect, useRef } from 'react';
import { Maximize2, Move } from 'lucide-react';
import {
  ActiveCaveState,
  Island,
  KingdomState,
  MapWaypoint,
  TouchButtonId,
  TouchButtonTransform,
  TouchLayoutConfig,
} from '../types/game';
import { RemotePlayerSnapshot } from '../types/online';
import { WorldManager } from '../engine/worldGen';
import { getEffectiveIslandFaction, getFactionDisplay } from '../engine/factions';
import { ResolvedMiniMapGeom } from '../utils/hudLayout';

export interface MiniMapLiveSnapshot {
  playerX: number;
  playerY: number;
  playerAngle: number;
  boatX: number;
  boatY: number;
  boatAngle: number;
  isSailing: boolean;
  activeCave: ActiveCaveState | null;
}

interface MiniMapProps {
  size: number;
  worldManager: WorldManager;
  discoveredIslandIds: string[];
  kingdom: KingdomState;
  mapPin: MapWaypoint | null;
  onlineMode?: boolean;
  onlinePlayers?: RemotePlayerSnapshot[];
  onlineIslandOwners?: Record<string, { shortName: string; color: string }>;
  colorblindMode?: boolean;
  language?: 'tr' | 'en';
  touchLayout?: TouchLayoutConfig;
  resolvedGeom?: ResolvedMiniMapGeom;
  isEditingLayout?: boolean;
  isSelected?: boolean;
  onSelectButton?: (id: TouchButtonId) => void;
  onUpdateButtonTransform?: (id: TouchButtonId, next: TouchButtonTransform) => void;
  onDragResolve?: (id: TouchButtonId, candidate: TouchButtonTransform) => TouchButtonTransform;
  getLiveSnapshot: () => MiniMapLiveSnapshot;
  onOpenMap: () => void;
}

const CAVE_FLOOR_COLORS: Record<string, string> = {
  VOLCANIC: '#451A14',
  CORAL: '#134E4A',
  ANCIENT: '#2E1065',
  SMUGGLER: '#3B2514',
};

function clampMiniMapTransform(
  raw: TouchButtonTransform | undefined,
  baseSize: number,
  pad: number
): { dx: number; dy: number; scale: number; effectiveSize: number } {
  const vw =
    typeof window !== 'undefined' ? window.visualViewport?.width ?? window.innerWidth : 800;
  const vh =
    typeof window !== 'undefined' ? window.visualViewport?.height ?? window.innerHeight : 600;
  const scale = Math.max(0.65, Math.min(1.6, raw?.scale ?? 1));
  const effectiveSize = Math.round(baseSize * scale);
  const minDx = Math.min(0, 8 - pad);
  const maxDx = Math.max(minDx, vw - pad - effectiveSize - 8);
  const minDy = Math.min(0, 8 - pad);
  const maxDy = Math.max(minDy, vh - pad - effectiveSize - 8);
  return {
    dx: Math.max(minDx, Math.min(maxDx, raw?.dx ?? 0)),
    dy: Math.max(minDy, Math.min(maxDy, raw?.dy ?? 0)),
    scale,
    effectiveSize,
  };
}

export const MiniMap: React.FC<MiniMapProps> = ({
  size,
  worldManager,
  discoveredIslandIds,
  kingdom,
  mapPin,
  onlineMode = false,
  onlinePlayers = [],
  onlineIslandOwners = {},
  colorblindMode = false,
  language = 'tr',
  touchLayout,
  resolvedGeom,
  isEditingLayout = false,
  isSelected = false,
  onSelectButton,
  onUpdateButtonTransform,
  onDragResolve,
  getLiveSnapshot,
  onOpenMap,
}) => {
  const isEn = language === 'en';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startDx: number;
    startDy: number;
    scale: number;
  } | null>(null);
  const baseSize = resolvedGeom?.baseSize ?? size;
  const pad = resolvedGeom?.pad ?? (baseSize < 100 ? 8 : 20);
  const fallback = clampMiniMapTransform(touchLayout?.minimap, baseSize, pad);
  const dx = resolvedGeom?.dx ?? fallback.dx;
  const dy = resolvedGeom?.dy ?? fallback.dy;
  const scale = resolvedGeom?.scale ?? fallback.scale;
  const effectiveSize = resolvedGeom?.effectiveSize ?? fallback.effectiveSize;
  const opacity = resolvedGeom?.opacity ?? touchLayout?.minimap?.opacity ?? 1;
  const displayOpacity = isEditingLayout ? Math.max(0.35, opacity) : opacity;
  const latestPropsRef = useRef({
    worldManager,
    discoveredIslandIds,
    kingdom,
    mapPin,
    onlineMode,
    onlinePlayers,
    onlineIslandOwners,
    colorblindMode,
    getLiveSnapshot,
  });

  latestPropsRef.current = {
    worldManager,
    discoveredIslandIds,
    kingdom,
    mapPin,
    onlineMode,
    onlinePlayers,
    onlineIslandOwners,
    colorblindMode,
    getLiveSnapshot,
  };

  useEffect(() => {
    const clearDrag = () => {
      dragRef.current = null;
    };
    window.addEventListener('blur', clearDrag);
    return () => window.removeEventListener('blur', clearDrag);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderMiniMap = () => {
      const {
        worldManager: wm,
        discoveredIslandIds: discoveredIds,
        kingdom: kd,
        mapPin: pin,
        onlineMode: isOnline,
        onlinePlayers: remotes,
        onlineIslandOwners: onlineOwners,
        colorblindMode: cbMode,
        getLiveSnapshot: readLive,
      } = latestPropsRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetPx = Math.max(1, Math.round(effectiveSize * dpr));
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const live = readLive();
      const half = effectiveSize * 0.5;

      ctx.clearRect(0, 0, effectiveSize, effectiveSize);
      if (live.activeCave) {
        ctx.fillStyle = '#0F1824';
      } else {
        const bgGrad = ctx.createRadialGradient(half, half, half * 0.15, half, half, half);
        bgGrad.addColorStop(0, '#EFE0B9');
        bgGrad.addColorStop(0.75, '#DFCA9B');
        bgGrad.addColorStop(1, '#CBB17D');
        ctx.fillStyle = bgGrad;
      }
      ctx.fillRect(0, 0, effectiveSize, effectiveSize);

      if (live.activeCave) {
        const cave = live.activeCave.cave;
        const cavePad = 10;
        const avail = Math.max(20, effectiveSize - cavePad * 2);
        const cScale = Math.min(avail / cave.width, avail / cave.height);
        const offsetX = (effectiveSize - cave.width * cScale) * 0.5;
        const offsetY = (effectiveSize - cave.height * cScale) * 0.5;
        const floorColor = CAVE_FLOOR_COLORS[cave.theme] ?? '#1E293B';

        ctx.save();
        ctx.translate(offsetX, offsetY);

        ctx.strokeStyle = floorColor;
        ctx.lineCap = 'round';
        for (const cor of cave.corridors) {
          ctx.lineWidth = Math.max(2.5, cor.width * cScale);
          ctx.beginPath();
          ctx.moveTo(cor.x1 * cScale, cor.y1 * cScale);
          ctx.lineTo(cor.x2 * cScale, cor.y2 * cScale);
          ctx.stroke();
        }

        ctx.fillStyle = floorColor;
        for (const ch of cave.chambers) {
          ctx.beginPath();
          ctx.ellipse(
            ch.cx * cScale,
            ch.cy * cScale,
            Math.max(2, ch.rx * cScale),
            Math.max(2, ch.ry * cScale),
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(cave.exitPos.x * cScale, cave.exitPos.y * cScale, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FBBF24';
        for (const chest of cave.chests) {
          if (chest.opened) continue;
          ctx.beginPath();
          ctx.arc(chest.x * cScale, chest.y * cScale, chest.tier === 'BOSS' ? 2.8 : 2, 0, Math.PI * 2);
          ctx.fill();
        }

        for (const rp of remotes) {
          if (!rp.connected || rp.inCaveId !== cave.caveId) continue;
          if (rp.caveX === undefined || rp.caveY === undefined) continue;
          ctx.fillStyle = rp.bannerColor || '#38BDF8';
          ctx.beginPath();
          ctx.arc(rp.caveX * cScale, rp.caveY * cScale, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        const px = live.activeCave.playerX * cScale;
        const py = live.activeCave.playerY * cScale;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(live.playerAngle);
        ctx.fillStyle = cbMode ? '#22D3EE' : '#10B981';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(4.2, 0);
        ctx.lineTo(-3, -2.8);
        ctx.lineTo(-1.8, 0);
        ctx.lineTo(-3, 2.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.restore();
        return;
      }

      const rawCx = live.isSailing ? live.boatX : live.playerX;
      const rawCy = live.isSailing ? live.boatY : live.playerY;
      const cx = Number.isFinite(rawCx) ? rawCx : 0;
      const cy = Number.isFinite(rawCy) ? rawCy : 0;
      const worldRadius = 2650;
      const zoom = half / worldRadius;

      // Cartographer compass dial rings and hairline crosshairs
      ctx.strokeStyle = 'rgba(116, 86, 45, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(half, half, half * 0.48, 0, Math.PI * 2);
      ctx.arc(half, half, half * 0.86, 0, Math.PI * 2);
      ctx.moveTo(half, 6);
      ctx.lineTo(half, effectiveSize - 6);
      ctx.moveTo(6, half);
      ctx.lineTo(effectiveSize - 6, half);
      ctx.stroke();

      // Compass dial tick marks around inner rim
      ctx.strokeStyle = 'rgba(104, 76, 38, 0.38)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI) / 8;
        const rIn = i % 4 === 0 ? half - 9 : half - 6;
        const rOut = half - 2;
        ctx.beginPath();
        ctx.moveTo(half + Math.cos(a) * rIn, half + Math.sin(a) * rIn);
        ctx.lineTo(half + Math.cos(a) * rOut, half + Math.sin(a) * rOut);
        ctx.stroke();
      }

      const discoveredSet = new Set(discoveredIds);
      const nearbyIslands: Array<{ island: Island; discovered: boolean }> = [];
      const seenIds = new Set<string>();

      for (const isl of wm.getVisibleIslands(cx, cy, 2)) {
        seenIds.add(isl.id);
        nearbyIslands.push({ island: isl, discovered: discoveredSet.has(isl.id) });
      }
      if (isOnline) {
        for (const isl of wm.getStarterIslands()) {
          if (!seenIds.has(isl.id)) {
            seenIds.add(isl.id);
            nearbyIslands.push({ island: isl, discovered: true });
          } else {
            const match = nearbyIslands.find((it) => it.island.id === isl.id);
            if (match) match.discovered = true;
          }
        }
      }

      ctx.save();
      ctx.translate(half, half);
      ctx.scale(zoom, zoom);
      ctx.translate(-cx, -cy);

      const maxCheckDist = worldRadius + 900;
      for (const { island, discovered } of nearbyIslands) {
        if (!discovered && island.isSecret) continue;
        if (Math.hypot(island.centerX - cx, island.centerY - cy) > maxCheckDist) continue;

        const effFaction = getEffectiveIslandFaction(
          island.factionId,
          island.id,
          island.isStarter,
          kd
        );
        const onlineOwner = isOnline ? onlineOwners[island.id] : undefined;
        const factionInfo = onlineOwner
          ? { color: onlineOwner.color }
          : getFactionDisplay(effFaction, kd);
        const isOwned = Boolean(onlineOwner) || effFaction !== 'NEUTRAL';

        if (discovered) {
          ctx.fillStyle =
            island.specialZone === 'CITY'
              ? 'rgba(14, 116, 144, 0.22)'
              : island.specialZone === 'ARENA'
              ? 'rgba(194, 65, 12, 0.22)'
              : island.specialZone === 'SECRET'
              ? 'rgba(126, 34, 206, 0.22)'
              : isOwned
              ? `${factionInfo.color}36`
              : 'rgba(116, 94, 58, 0.18)';
          ctx.beginPath();
          island.coastPoints.forEach((p, idx) => {
            const sx = island.centerX + (p.x - island.centerX) * 1.18;
            const sy = island.centerY + (p.y - island.centerY) * 1.18;
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#C9A86A';
          ctx.strokeStyle = '#5D4424';
          ctx.lineWidth = 1.2 / zoom;
          ctx.beginPath();
          island.coastPoints.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle =
            island.specialZone === 'ARENA'
              ? '#8C7A65'
              : island.specialZone === 'SECRET'
              ? '#6B3FA0'
              : '#598D47';
          ctx.beginPath();
          island.grassPoints.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fill();

          if (isOwned || island.specialZone) {
            ctx.strokeStyle =
              island.specialZone === 'CITY'
                ? '#0284C7'
                : island.specialZone === 'ARENA'
                ? '#EA580C'
                : island.specialZone === 'SECRET'
                ? '#9333EA'
                : factionInfo.color;
            ctx.lineWidth = 1.8 / zoom;
            ctx.stroke();
          }

          if (island.traderDock) {
            ctx.fillStyle = '#B45309';
            ctx.beginPath();
            ctx.arc(island.traderDock.x, island.traderDock.y, 2.5 / zoom, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.fillStyle = 'rgba(138, 111, 69, 0.34)';
          ctx.strokeStyle = 'rgba(93, 68, 36, 0.38)';
          ctx.lineWidth = 1 / zoom;
          ctx.beginPath();
          ctx.arc(island.centerX, island.centerY, island.baseRadius * 0.85, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      if (!live.isSailing) {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2 / zoom;
        ctx.beginPath();
        ctx.arc(live.boatX, live.boatY, 3 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (isOnline && remotes.length > 0) {
        for (const rp of remotes) {
          if (!rp.connected || rp.inCaveId) continue;
          const rx = rp.isSailing ? rp.boatX : rp.x;
          const ry = rp.isSailing ? rp.boatY : rp.y;
          ctx.fillStyle = rp.bannerColor || '#F59E0B';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.1 / zoom;
          ctx.beginPath();
          ctx.arc(rx, ry, 2.9 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      if (pin) {
        const dx = pin.x - cx;
        const dy = pin.y - cy;
        const d = Math.hypot(dx, dy);

        ctx.save();
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
        ctx.lineWidth = 1.5 / zoom;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(pin.x, pin.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (d <= worldRadius * 0.92) {
          ctx.fillStyle = '#F43F5E';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.4 / zoom;
          ctx.beginPath();
          ctx.arc(pin.x, pin.y, 3.6 / zoom, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.restore();

      if (pin) {
        const dx = pin.x - cx;
        const dy = pin.y - cy;
        const d = Math.hypot(dx, dy);
        if (d > worldRadius * 0.92 && d > 1) {
          const angle = Math.atan2(dy, dx);
          const edgeR = half - 8;
          const ex = half + Math.cos(angle) * edgeR;
          const ey = half + Math.sin(angle) * edgeR;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(angle);
          ctx.fillStyle = '#F43F5E';
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(5, 0);
          ctx.lineTo(-3.5, -3.5);
          ctx.lineTo(-3.5, 3.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      const heading = live.isSailing ? live.boatAngle : live.playerAngle;
      ctx.save();
      ctx.translate(half, half);
      ctx.rotate(heading);
      ctx.fillStyle = live.isSailing ? '#38BDF8' : cbMode ? '#22D3EE' : '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(5.5, 0);
      ctx.lineTo(-4, -3.6);
      ctx.lineTo(-2.2, 0);
      ctx.lineTo(-4, 3.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    renderMiniMap();
    const timer = window.setInterval(renderMiniMap, 80);
    return () => window.clearInterval(timer);
  }, [effectiveSize]);

  const liveNow = getLiveSnapshot();
  const activePosX = liveNow.isSailing ? liveNow.boatX : liveNow.playerX;
  const activePosY = liveNow.isSailing ? liveNow.boatY : liveNow.playerY;
  const pinDistM = mapPin
    ? Math.round(Math.hypot(mapPin.x - activePosX, mapPin.y - activePosY) / 10)
    : null;

  return (
    <div
      style={{
        width: effectiveSize,
        height: effectiveSize,
        transform: `translate(${dx}px, ${dy}px)`,
        opacity: displayOpacity,
      }}
      className="relative shrink-0"
    >
      <button
        type="button"
        onClick={() => {
          if (isEditingLayout) {
            onSelectButton?.('minimap');
            return;
          }
          onOpenMap();
        }}
        onPointerDown={(e) => {
          if (!isEditingLayout) return;
          e.preventDefault();
          e.stopPropagation();
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture failure
          }
          onSelectButton?.('minimap');
          dragRef.current = {
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            startDx: dx,
            startDy: dy,
            scale,
          };
        }}
        onPointerMove={(e) => {
          if (!isEditingLayout || !dragRef.current || dragRef.current.pointerId !== e.pointerId) {
            return;
          }
          const nextDx = dragRef.current.startDx + (e.clientX - dragRef.current.startX);
          const nextDy = dragRef.current.startDy + (e.clientY - dragRef.current.startY);
          const candidate: TouchButtonTransform = {
            dx: nextDx,
            dy: nextDy,
            scale: dragRef.current.scale,
            opacity,
          };
          const resolved = onDragResolve
            ? onDragResolve('minimap', candidate)
            : { ...clampMiniMapTransform(candidate, baseSize, pad), opacity };
          onUpdateButtonTransform?.('minimap', resolved);
        }}
        onPointerUp={(e) => {
          if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
            dragRef.current = null;
          }
        }}
        onPointerCancel={(e) => {
          if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
            dragRef.current = null;
          }
        }}
        onLostPointerCapture={(e) => {
          if (dragRef.current && dragRef.current.pointerId === e.pointerId) {
            dragRef.current = null;
          }
        }}
        aria-label={isEn ? 'Open Fullscreen Map (M)' : 'Tam Ekran Haritayı Aç (M)'}
        title={isEn ? 'Open Fullscreen Map (M)' : 'Tam Ekran Haritayı Aç (M)'}
        className={`group relative w-full h-full rounded-full overflow-hidden bg-[#DFCA9B] shadow-[0_12px_28px_rgba(0,0,0,0.58),inset_0_0_0_3px_#7A5820,inset_0_0_10px_rgba(62,40,12,0.35)] transition-transform duration-100 touch-none focus-visible:outline-2 focus-visible:outline-[#EAB94A] ${
          isEditingLayout
            ? `cursor-move border-[3px] border-dashed ${
                isSelected ? 'border-[#EAB94A]' : 'border-sky-300/80 hover:border-[#F5D480]'
              }`
            : 'border-[3px] border-[#D4A449] hover:border-[#F5D480] active:scale-95 cursor-pointer'
        }`}
      >
        <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />

        <span className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 font-display text-[9px] font-bold tracking-wider text-[#3B260F] leading-none">
          {isEn ? 'N' : 'K'}
        </span>
        <span className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 font-display text-[8px] font-bold text-[#5E411F]/80 leading-none">
          S
        </span>
        <span className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 font-display text-[8px] font-bold text-[#5E411F]/80 leading-none">
          {isEn ? 'W' : 'B'}
        </span>
        <span className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 font-display text-[8px] font-bold text-[#5E411F]/80 leading-none">
          {isEn ? 'E' : 'D'}
        </span>

        {pinDistM !== null && (
          <span className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#2B1D0F]/80 font-mono-num text-[8px] font-bold text-[#F5D480] leading-none flex items-center gap-1 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
            {pinDistM >= 1000 ? `${(pinDistM / 1000).toFixed(1)}km` : `${pinDistM}m`}
          </span>
        )}

        <span className="pointer-events-none absolute bottom-1.5 right-2 w-4 h-4 rounded-full tex-wood-bar border border-[#D4A449]/60 text-[#F5D480] flex items-center justify-center shadow">
          {isEditingLayout ? <Move className="w-2.5 h-2.5 text-[#F5D480]" /> : <Maximize2 className="w-2.5 h-2.5" />}
        </span>
      </button>

      {isEditingLayout && (
        <span className="pointer-events-none absolute -bottom-2.5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded tex-wood-bar border border-[#D4A449]/35 text-[9px] font-bold text-[#F5D480] whitespace-nowrap">
          {isEn ? 'Mini Map' : 'Mini Harita'} · %{Math.round(scale * 100)}
        </span>
      )}
    </div>
  );
};
