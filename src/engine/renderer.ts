import {
  AllyShip,
  AllySoldier,
  Cannonball,
  DigCrater,
  EnemyShip,
  FloatingLoot,
  FloatingText,
  HeatTier,
  Island,
  IslandEnemy,
  KingdomState,
  LandProjectile,
  Landmark,
  Particle,
  PetId,
  RadarPulseEffect,
  ResourceNode,
  SeaHazard,
  Vec2,
  WaterRipple,
  WeaponId,
  WeaponPickup,
  WorldEventType,
} from '../types/game';
import { OnlineProjectileSnapshot, RemotePlayerView } from '../types/online';
import { RenderLod } from './perfGovernor';
import { WEAPONS } from './weapons';
import { getShipClass } from './upgrades';
import { ENEMY_FACTIONS, getEffectiveIslandFaction, getFactionDisplay } from './factions';
import { clamp } from '../utils/prng';

export interface RenderState {
  timeSec: number;
  camera: Vec2;
  zoom: number;
  screenShake: number;
  islands: Island[];
  craters: DigCrater[];
  openedTreasureIds: Set<string>;
  collectedPickupIds: Set<string>;
  player: {
    x: number;
    y: number;
    angle: number;
    isSailing: boolean;
    walkPhase: number;
    digAnimProgress: number;
    attackAnimProgress: number;
    equippedWeapon: WeaponId | null;
    hitFlash: boolean;
    canDig: boolean;
    digTarget: Vec2 | null;
  };
  boat: {
    x: number;
    y: number;
    angle: number;
    speedRatio: number;
    boatLevel: number;
    cannonCountPerSide: number;
    hitFlash: boolean;
  };
  enemies: EnemyShip[];
  allyShips: AllyShip[];
  islandEnemies: IslandEnemy[];
  allySoldiers: AllySoldier[];
  landProjectiles: LandProjectile[];
  cannonballs: Cannonball[];
  floatingLoot: FloatingLoot[];
  waterRipples: WaterRipple[];
  radarPulses: RadarPulseEffect[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  kingdom: KingdomState;
  fortCapture: {
    islandId: string;
    progress: number;
    defendersLeft: number;
    wallHp?: number;
    maxWallHp?: number;
  } | null;
  showWaves: boolean;
  nearBoat: boolean;
  nearDock: boolean;
  remotePlayers?: RemotePlayerView[];
  onlineProjectiles?: OnlineProjectileSnapshot[];
  onlineIslandOwners?: Record<string, { shortName: string; color: string; isCapturable?: boolean }>;
  onlineAtWarPlayerIds?: Set<string>;
  renderLod?: RenderLod;
  homeIsland?: {
    x: number;
    y: number;
    radius: number;
    name: string;
    accentColor: string;
  } | null;
  hasTouchControls?: boolean;
  colorblindMode?: boolean;
  screenShakeIntensity?: number;
  worldCycle?: {
    darknessAlpha: number;
    tintColor: string;
  };
  activeWorldEventType?: WorldEventType | null;
  abilityAuraUntilMs?: number;
  abilityActive?: boolean;
  activeEmotes?: Array<{ x: number; y: number; emote: string; alpha: number }>;
  hazards?: SeaHazard[];
  activePet?: PetId | null;
  fishingState?: { active: boolean; x: number; y: number; bite: boolean } | null;
  fortTurretIslandIds?: Set<string>;
  harvestedNodeIds?: Set<string>;
  interactionHint?: { x: number; y: number; label: string; color?: string } | null;
  mapWaypoint?: { x: number; y: number; label: string } | null;
  hudSafeZones?: {
    tlRight: number;
    tlBottom: number;
    trLeft: number;
    trBottom: number;
    blRight: number;
    blTop: number;
    brLeft: number;
    brTop: number;
  };
}

const HEAT_COLORS: Record<HeatTier, string> = {
  HOT: '#EF4444',
  WARM: '#F59E0B',
  COOL: '#38BDF8',
  COLD: '#93C5FD',
  NONE: '#94A3B8',
};

const HEAT_COLORS_CB: Record<HeatTier, string> = {
  HOT: '#EC4899',
  WARM: '#F59E0B',
  COOL: '#22D3EE',
  COLD: '#E2E8F0',
  NONE: '#94A3B8',
};

function drawSmoothClosedPolygon(ctx: CanvasRenderingContext2D, pts: Vec2[]) {
  if (pts.length < 3) return;
  ctx.beginPath();
  const len = pts.length;
  const firstMidX = (pts[len - 1].x + pts[0].x) / 2;
  const firstMidY = (pts[len - 1].y + pts[0].y) / 2;
  ctx.moveTo(firstMidX, firstMidY);
  for (let i = 0; i < len; i++) {
    const p = pts[i];
    const next = pts[(i + 1) % len];
    const midX = (p.x + next.x) / 2;
    const midY = (p.y + next.y) / 2;
    ctx.quadraticCurveTo(p.x, p.y, midX, midY);
  }
  ctx.closePath();
}

interface CachedIslandCanvas {
  islandRef: Island;
  canvas: HTMLCanvasElement;
  halfSize: number;
}

const islandTerrainCache = new Map<string, CachedIslandCanvas>();
const MAX_CACHED_ISLANDS = 4;
const MAX_ISLAND_CACHE_DIM = 1400;

// Offscreen sprite caches for 10x faster large-army & fleet rendering
const UNIT_SPRITE_HALF = 32;
const UNIT_SPRITE_SCALE = 2; // 2x supersampled crispness inside 128x128 backing canvas
const allySoldierSpriteCache = new Map<string, HTMLCanvasElement>();
const islandEnemySpriteCache = new Map<string, HTMLCanvasElement>();
const allyShipSpriteCache = new Map<string, HTMLCanvasElement>();

function disposeCanvasMap<K>(map: Map<K, HTMLCanvasElement>) {
  for (const c of map.values()) {
    c.width = 0;
    c.height = 0;
  }
  map.clear();
}

export function clearRenderCaches(): void {
  for (const entry of islandTerrainCache.values()) {
    entry.canvas.width = 0;
    entry.canvas.height = 0;
  }
  islandTerrainCache.clear();
  disposeCanvasMap(allySoldierSpriteCache);
  disposeCanvasMap(islandEnemySpriteCache);
  disposeCanvasMap(allyShipSpriteCache);
  disposeCanvasMap(palmCanopyCache);
  disposeCanvasMap(palmShadowCache);
}

function getAllySoldierSprite(
  type: AllySoldier['type'],
  bannerColor: string,
  isFlashing: boolean
): HTMLCanvasElement {
  const key = `${type}_${bannerColor}_${isFlashing ? 1 : 0}`;
  const existing = allySoldierSpriteCache.get(key);
  if (existing && existing.width > 0 && existing.height > 0) return existing;
  if (allySoldierSpriteCache.size > 48) disposeCanvasMap(allySoldierSpriteCache);

  const size = UNIT_SPRITE_HALF * 2;
  const c = document.createElement('canvas');
  c.width = size * UNIT_SPRITE_SCALE;
  c.height = size * UNIT_SPRITE_SCALE;
  const octx = c.getContext('2d');
  if (octx) {
    octx.scale(UNIT_SPRITE_SCALE, UNIT_SPRITE_SCALE);
    octx.translate(UNIT_SPRITE_HALF, UNIT_SPRITE_HALF);

    const isHeavy = type === 'HEAVY_GUARD';
    const isGrenadier = type === 'GRENADIER';
    const isMusketeer = type === 'MUSKETEER';

    // Drop shadow
    octx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    octx.beginPath();
    octx.ellipse(2, 3, 10.5, 9.5, 0, 0, Math.PI * 2);
    octx.fill();

    // Boots
    octx.fillStyle = '#3B2314';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.ellipse(1.5, -5.5, 3.8, 2.5, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();
    octx.beginPath();
    octx.ellipse(-1.5, 5.5, 3.8, 2.5, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Class-distinct tunic/armor with dark ink outline
    const coatFill = isFlashing
      ? '#FCA5A5'
      : isHeavy
      ? '#94A3B8'
      : isMusketeer
      ? '#1B6A47'
      : isGrenadier
      ? '#855129'
      : '#EFE3C8';
    octx.fillStyle = coatFill;
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.8;
    octx.beginPath();
    octx.ellipse(0, 0, isHeavy ? 9.8 : 8.6, isHeavy ? 11.4 : 10.2, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Cross belt / banner accent
    octx.strokeStyle = bannerColor;
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(-4, -7);
    octx.lineTo(4, 7);
    octx.stroke();

    if (isGrenadier) {
      octx.fillStyle = '#6D3E1E';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 1.4;
      octx.beginPath();
      octx.roundRect(-10.5, -6.5, 5.5, 13, 2);
      octx.fill();
      octx.stroke();
    }

    if (type === 'SWORDSMAN') {
      // Buckler shield
      octx.fillStyle = '#855129';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 1.5;
      octx.beginPath();
      octx.ellipse(6.5, -8.5, 3.2, 6.2, 0.25, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();

      // Cutlass
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 4.2;
      octx.lineCap = 'round';
      octx.beginPath();
      octx.moveTo(6, 5.5);
      octx.lineTo(20, 2);
      octx.stroke();
      octx.strokeStyle = '#E2E8F0';
      octx.lineWidth = 2.4;
      octx.stroke();
    } else if (isHeavy) {
      // Steel kite shield with gold crest
      octx.fillStyle = '#CBD5E1';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 1.6;
      octx.beginPath();
      octx.ellipse(7, -8.5, 3.5, 7.8, 0.2, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();
      octx.fillStyle = '#D4A449';
      octx.beginPath();
      octx.arc(7, -8.5, 2, 0, Math.PI * 2);
      octx.fill();

      // Heavy halberd/sword
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 4.2;
      octx.beginPath();
      octx.moveTo(5, 6);
      octx.lineTo(21, 3);
      octx.stroke();
      octx.strokeStyle = '#E2E8F0';
      octx.lineWidth = 2.5;
      octx.stroke();
    } else if (isGrenadier) {
      // Lit iron grenade
      octx.fillStyle = '#1E293B';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 1.5;
      octx.beginPath();
      octx.arc(10, 7, 4.2, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();
      octx.fillStyle = '#FACC15';
      octx.beginPath();
      octx.arc(12.5, 4.5, 2, 0, Math.PI * 2);
      octx.fill();
    } else {
      // Long oak & steel musket
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 4.5;
      octx.lineCap = 'round';
      octx.beginPath();
      octx.moveTo(3, 5);
      octx.lineTo(22, 3.5);
      octx.stroke();
      octx.strokeStyle = '#94A3B8';
      octx.lineWidth = 2.4;
      octx.stroke();
    }

    // Head
    octx.fillStyle = isFlashing ? '#FECACA' : '#F3C692';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.4;
    octx.beginPath();
    octx.arc(1.2, 0, isHeavy ? 6.8 : 6.4, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Top-down hat / helmet
    if (isHeavy) {
      octx.fillStyle = '#94A3B8';
      octx.beginPath();
      octx.arc(0, 0, 7.2, Math.PI * 0.35, Math.PI * 1.65);
      octx.closePath();
      octx.fill();
      octx.stroke();
    } else if (isMusketeer) {
      octx.fillStyle = '#1B6A47';
      octx.beginPath();
      octx.arc(-0.5, 0, 7.5, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();
      octx.fillStyle = '#EFE3C8';
      octx.beginPath();
      octx.ellipse(-3, -4, 3.5, 1.5, -0.5, 0, Math.PI * 2);
      octx.fill();
    } else if (isGrenadier) {
      octx.fillStyle = '#5C3A1E';
      octx.beginPath();
      octx.arc(-0.5, 0, 6.6, Math.PI * 0.35, Math.PI * 1.65);
      octx.closePath();
      octx.fill();
      octx.stroke();
    } else {
      // Tricorn hat
      octx.fillStyle = '#5C3A1E';
      octx.beginPath();
      octx.moveTo(6.5, 0);
      octx.lineTo(-5.5, -7);
      octx.lineTo(-4.2, 0);
      octx.lineTo(-5.5, 7);
      octx.closePath();
      octx.fill();
      octx.stroke();
    }
  }

  allySoldierSpriteCache.set(key, c);
  return c;
}

function getIslandEnemySprite(
  tier: 1 | 2 | 3,
  combatStyle: 'MELEE' | 'RANGED',
  squadColor: string,
  isLeader: boolean,
  isFlashing: boolean
): HTMLCanvasElement {
  const key = `${tier}_${combatStyle}_${squadColor}_${isLeader ? 1 : 0}_${isFlashing ? 1 : 0}`;
  const existing = islandEnemySpriteCache.get(key);
  if (existing && existing.width > 0 && existing.height > 0) return existing;
  if (islandEnemySpriteCache.size > 96) disposeCanvasMap(islandEnemySpriteCache);

  const size = UNIT_SPRITE_HALF * 2;
  const c = document.createElement('canvas');
  c.width = size * UNIT_SPRITE_SCALE;
  c.height = size * UNIT_SPRITE_SCALE;
  const octx = c.getContext('2d');
  if (octx) {
    octx.scale(UNIT_SPRITE_SCALE, UNIT_SPRITE_SCALE);
    octx.translate(UNIT_SPRITE_HALF, UNIT_SPRITE_HALF);
    const tierScale = tier === 3 ? 1.16 : tier === 2 ? 1.06 : 0.96;
    octx.scale(tierScale, tierScale);

    octx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    octx.beginPath();
    octx.ellipse(2, 3, 11, 10, 0, 0, Math.PI * 2);
    octx.fill();

    octx.fillStyle = '#291206';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.ellipse(1.5, -5.5, 4, 2.6, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();
    octx.beginPath();
    octx.ellipse(-1.5, 5.5, 4, 2.6, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Pirate vest or Fort Captain navy/crimson coat
    octx.fillStyle = isFlashing
      ? '#FCA5A5'
      : tier === 3 || isLeader
      ? '#1E293B'
      : tier === 2
      ? '#5C3A21'
      : '#E7D5B8';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.8;
    octx.beginPath();
    octx.ellipse(0, 0, 8.6, 10.2, 0, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    // Gold epaulets for Tier 3 / Fort Captain
    if (tier === 3 || isLeader) {
      octx.fillStyle = '#D4A449';
      octx.beginPath();
      octx.arc(0, -8.5, 2.6, 0, Math.PI * 2);
      octx.arc(0, 8.5, 2.6, 0, Math.PI * 2);
      octx.fill();
      octx.stroke();
    }

    if (combatStyle === 'MELEE') {
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 4.2;
      octx.lineCap = 'round';
      octx.beginPath();
      octx.moveTo(6, 5);
      octx.lineTo(tier === 3 ? 21 : 19, 2);
      octx.stroke();
      octx.strokeStyle = tier === 3 ? '#FDE68A' : '#E2E8F0';
      octx.lineWidth = 2.4;
      octx.stroke();
    } else {
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 4.2;
      octx.beginPath();
      octx.moveTo(4, 5);
      octx.lineTo(tier >= 2 ? 20 : 18, 4);
      octx.stroke();
      octx.strokeStyle = '#854D27';
      octx.lineWidth = 2.4;
      octx.stroke();
    }

    octx.fillStyle = isFlashing ? '#FECACA' : '#E7A977';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.4;
    octx.beginPath();
    octx.arc(1, 0, 6.8, 0, Math.PI * 2);
    octx.fill();
    octx.stroke();

    if (isLeader || tier === 3) {
      // Gold-trimmed Captain Tricorn Hat
      octx.fillStyle = '#1E293B';
      octx.strokeStyle = '#D4A449';
      octx.lineWidth = 1.6;
      octx.beginPath();
      octx.moveTo(7.5, 0);
      octx.lineTo(-6, -8);
      octx.lineTo(-4.5, 0);
      octx.lineTo(-6, 8);
      octx.closePath();
      octx.fill();
      octx.stroke();
    } else {
      // Pirate Bandana with tails
      octx.fillStyle = squadColor;
      octx.beginPath();
      octx.arc(0, 0, 6.8, Math.PI * 0.35, Math.PI * 1.65);
      octx.closePath();
      octx.fill();
      octx.stroke();
    }
  }

  islandEnemySpriteCache.set(key, c);
  return c;
}

const SHIP_SPRITE_HALF = 44;
function getAllyShipSprite(
  bannerColor: string,
  sailColor: string,
  isFlashing: boolean
): HTMLCanvasElement {
  const key = `${bannerColor}_${sailColor}_${isFlashing ? 1 : 0}`;
  const existing = allyShipSpriteCache.get(key);
  if (existing && existing.width > 0 && existing.height > 0) return existing;
  if (allyShipSpriteCache.size > 24) disposeCanvasMap(allyShipSpriteCache);

  const size = SHIP_SPRITE_HALF * 2;
  const c = document.createElement('canvas');
  c.width = size * UNIT_SPRITE_SCALE;
  c.height = size * UNIT_SPRITE_SCALE;
  const octx = c.getContext('2d');
  if (octx) {
    octx.scale(UNIT_SPRITE_SCALE, UNIT_SPRITE_SCALE);
    octx.translate(SHIP_SPRITE_HALF, SHIP_SPRITE_HALF);
    octx.scale(1.06, 1.06);

    octx.fillStyle = 'rgba(5, 20, 32, 0.34)';
    octx.beginPath();
    octx.moveTo(30, 4);
    octx.quadraticCurveTo(8, -16, -22, -10);
    octx.lineTo(-22, 18);
    octx.quadraticCurveTo(8, 22, 30, 4);
    octx.fill();

    drawSideCannons(octx, 2, 14, '#334155', '#6E4221');

    // Outer gunwale with crisp dark ink outline + faction trim
    octx.fillStyle = isFlashing ? '#FCA5A5' : '#7C4A22';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 2.2;
    octx.beginPath();
    octx.moveTo(28, 0);
    octx.quadraticCurveTo(8, -18, -22, -13);
    octx.lineTo(-22, 13);
    octx.quadraticCurveTo(8, 18, 28, 0);
    octx.closePath();
    octx.fill();
    octx.stroke();

    // Inner oak plank deck
    octx.fillStyle = isFlashing ? '#FECACA' : '#C98F56';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.2;
    octx.beginPath();
    octx.moveTo(22, 0);
    octx.quadraticCurveTo(6, -13, -18, -9);
    octx.lineTo(-18, 9);
    octx.quadraticCurveTo(6, 13, 22, 0);
    octx.closePath();
    octx.fill();
    octx.stroke();

    // Plank seams & center cargo hatch grate
    octx.strokeStyle = 'rgba(92, 54, 24, 0.42)';
    octx.lineWidth = 0.9;
    octx.beginPath();
    octx.moveTo(-15, -4);
    octx.lineTo(14, -4);
    octx.moveTo(-15, 4);
    octx.lineTo(14, 4);
    octx.stroke();

    octx.fillStyle = '#5C3818';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1;
    octx.beginPath();
    octx.roundRect(-8, -4.2, 7.5, 8.4, 1);
    octx.fill();
    octx.stroke();

    // Emerald/faction double sails with crisp ink outline
    const billow = 9.5;
    octx.fillStyle = sailColor || '#1B6A47';
    octx.strokeStyle = '#0F172A';
    octx.lineWidth = 1.6;
    octx.beginPath();
    octx.moveTo(2, -16);
    octx.quadraticCurveTo(2 + billow, 0, 2, 16);
    octx.quadraticCurveTo(2 + billow * 0.4, 0, 2, -16);
    octx.fill();
    octx.stroke();

    octx.fillStyle = '#EFE3C8';
    octx.beginPath();
    octx.moveTo(13, -11);
    octx.quadraticCurveTo(13 + billow * 0.65, 0, 13, 11);
    octx.quadraticCurveTo(13 + billow * 0.25, 0, 13, -11);
    octx.fill();
    octx.stroke();

    octx.fillStyle = bannerColor;
    octx.beginPath();
    octx.arc(2, 0, 2.8, 0, Math.PI * 2);
    octx.fill();
  }

  allyShipSpriteCache.set(key, c);
  return c;
}

const BIOME_PALETTES = {
  TROPICAL: {
    sand: '#F2D399',
    sandStroke: '#DFBA73',
    grass: '#5CA44E',
    grassStroke: '#4B8E3F',
    highland: '#6BB45A',
  },
  JUNGLE: {
    sand: '#E8C589',
    sandStroke: '#CFA45E',
    grass: '#458B42',
    grassStroke: '#356E33',
    highland: '#529C4E',
  },
  OASIS: {
    sand: '#F7DAA0',
    sandStroke: '#E4C076',
    grass: '#68B454',
    grassStroke: '#50963E',
    highland: '#7AC466',
  },
  VOLCANIC: {
    sand: '#D4B684',
    sandStroke: '#9E8560',
    grass: '#4E7A45',
    grassStroke: '#3A5E34',
    highland: '#5C6B57',
  },
  RUINS: {
    sand: '#EAD09C',
    sandStroke: '#D0B074',
    grass: '#639C52',
    grassStroke: '#4D7E3F',
    highland: '#74AC62',
  },
  CORAL_REEF: {
    sand: '#F9D8B4',
    sandStroke: '#E8B88A',
    grass: '#2FB388',
    grassStroke: '#1D8B68',
    highland: '#44C89E',
  },
  DARK_LAGOON: {
    sand: '#CBD5E1',
    sandStroke: '#94A3B8',
    grass: '#1F6E66',
    grassStroke: '#134E4A',
    highland: '#2B857B',
  },
} as const;

function paintIslandTerrain(octx: CanvasRenderingContext2D, island: Island): void {
  const palette = BIOME_PALETTES[island.biome ?? 'TROPICAL'];
  {
    // Stepped turquoise surf rings with clean white foam arcs (matches vector_islands_sheet)
    octx.save();
    octx.translate(island.centerX, island.centerY);
    octx.scale(1.22, 1.22);
    octx.translate(-island.centerX, -island.centerY);
    octx.fillStyle = '#189FB4';
    drawSmoothClosedPolygon(octx, island.coastPoints);
    octx.fill();
    octx.strokeStyle = 'rgba(241, 250, 255, 0.58)';
    octx.lineWidth = 3.2;
    octx.stroke();
    octx.restore();

    octx.save();
    octx.translate(island.centerX, island.centerY);
    octx.scale(1.11, 1.11);
    octx.translate(-island.centerX, -island.centerY);
    octx.fillStyle = '#29CADB';
    drawSmoothClosedPolygon(octx, island.coastPoints);
    octx.fill();
    octx.strokeStyle = 'rgba(241, 250, 255, 0.82)';
    octx.lineWidth = 4.2;
    octx.stroke();
    octx.restore();

    octx.save();
    octx.translate(island.centerX, island.centerY);
    octx.scale(1.035, 1.035);
    octx.translate(-island.centerX, -island.centerY);
    octx.strokeStyle = 'rgba(241, 250, 255, 0.72)';
    octx.lineWidth = 5;
    drawSmoothClosedPolygon(octx, island.coastPoints);
    octx.stroke();
    octx.restore();

    // Sand shoreline with crisp dark-ink vector border
    octx.fillStyle = palette.sand;
    octx.strokeStyle = '#1A2E3B';
    octx.lineWidth = 3;
    drawSmoothClosedPolygon(octx, island.coastPoints);
    octx.fill();
    octx.stroke();

    // Inner sand contour
    octx.strokeStyle = palette.sandStroke;
    octx.lineWidth = 2.4;
    drawSmoothClosedPolygon(octx, island.grassPoints);
    octx.stroke();

    // Grass plateau with crisp dark ink cliff/ledge outline
    octx.fillStyle = palette.grass;
    octx.strokeStyle = '#162C22';
    octx.lineWidth = 2.4;
    drawSmoothClosedPolygon(octx, island.grassPoints);
    octx.fill();
    octx.stroke();

    // Subtle inner highland plateau on large islands
    if (island.isLarge) {
      octx.save();
      octx.translate(island.centerX, island.centerY);
      octx.scale(0.56, 0.56);
      octx.translate(-island.centerX, -island.centerY);
      octx.fillStyle = palette.highland;
      octx.globalAlpha = 0.58;
      drawSmoothClosedPolygon(octx, island.grassPoints);
      octx.fill();
      octx.strokeStyle = palette.grassStroke;
      octx.lineWidth = 2;
      octx.stroke();
      octx.restore();
    }

    // Worn sandy/cobble footpaths connecting fort, landmarks & docks
    if (island.roads && island.roads.length > 0) {
      octx.save();
      octx.lineCap = 'round';
      octx.strokeStyle = 'rgba(218, 180, 114, 0.74)';
      octx.lineWidth = 14;
      octx.beginPath();
      for (const rd of island.roads) {
        octx.moveTo(rd.from.x, rd.from.y);
        octx.quadraticCurveTo(rd.ctrl.x, rd.ctrl.y, rd.to.x, rd.to.y);
      }
      octx.stroke();

      octx.strokeStyle = 'rgba(146, 108, 62, 0.42)';
      octx.lineWidth = 6.5;
      octx.setLineDash([6, 8]);
      octx.beginPath();
      for (const rd of island.roads) {
        octx.moveTo(rd.from.x, rd.from.y);
        octx.quadraticCurveTo(rd.ctrl.x, rd.ctrl.y, rd.to.x, rd.to.y);
      }
      octx.stroke();
      octx.restore();
    }

    // Inland lakes / oasis lagoons / volcanic crater pools
    for (const lake of island.lakes ?? []) {
      octx.save();
      octx.translate(lake.x, lake.y);
      octx.scale(1.16, 1.16);
      octx.translate(-lake.x, -lake.y);
      octx.fillStyle = lake.isVolcanicCrater ? '#57534E' : '#E7C88B';
      drawSmoothClosedPolygon(octx, lake.points);
      octx.fill();
      octx.restore();

      octx.fillStyle = lake.isVolcanicCrater ? '#0E7490' : '#24B4C9';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 2;
      drawSmoothClosedPolygon(octx, lake.points);
      octx.fill();
      octx.stroke();

      octx.save();
      octx.translate(lake.x, lake.y);
      octx.scale(0.68, 0.68);
      octx.translate(-lake.x, -lake.y);
      octx.fillStyle = 'rgba(224, 247, 255, 0.42)';
      drawSmoothClosedPolygon(octx, lake.points);
      octx.fill();
      octx.restore();
    }

    // Pre-bake tropical foliage (ink-outlined ferns, hibiscus flowers, beach crate supplies)
    for (const fol of island.foliage ?? []) {
      octx.save();
      octx.translate(fol.x, fol.y);
      octx.rotate(fol.rotation);
      if (fol.kind === 'CRATE_PILE') {
        octx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        octx.fillRect(-7, -5, 16, 13);
        octx.fillStyle = '#9A602E';
        octx.strokeStyle = '#0F172A';
        octx.lineWidth = 1.5;
        octx.fillRect(-8, -7, 10, 10);
        octx.strokeRect(-8, -7, 10, 10);
        octx.fillStyle = '#B4743B';
        octx.fillRect(0, -3, 8, 8);
        octx.strokeRect(0, -3, 8, 8);
      } else if (fol.kind === 'FLOWERS') {
        octx.fillStyle = '#3F8A3A';
        octx.strokeStyle = '#0F172A';
        octx.lineWidth = 1.1;
        octx.beginPath();
        octx.arc(0, 0, fol.radius * 0.75, 0, Math.PI * 2);
        octx.fill();
        octx.stroke();
        octx.fillStyle = fol.color;
        for (let k = 0; k < 4; k++) {
          const fa = (k / 4) * Math.PI * 2;
          octx.beginPath();
          octx.arc(Math.cos(fa) * 4, Math.sin(fa) * 4, 2.5, 0, Math.PI * 2);
          octx.fill();
        }
      } else {
        octx.fillStyle = fol.color;
        octx.strokeStyle = '#0F172A';
        octx.lineWidth = 1;
        for (let f = 0; f < 5; f++) {
          const fa = (f / 5) * Math.PI * 2;
          octx.save();
          octx.rotate(fa);
          octx.beginPath();
          octx.ellipse(fol.radius * 0.48, 0, fol.radius * 0.52, 2.7, 0, 0, Math.PI * 2);
          octx.fill();
          octx.stroke();
          octx.restore();
        }
      }
      octx.restore();
    }

    // Pre-bake static faceted coastal rocks with crisp dark-ink outlines & highlight facet
    for (const rock of island.rocks) {
      octx.save();
      octx.translate(rock.x, rock.y);
      octx.rotate(rock.rotation);
      octx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      octx.beginPath();
      octx.arc(3, 4, rock.radius, 0, Math.PI * 2);
      octx.fill();

      octx.fillStyle = island.biome === 'VOLCANIC' ? '#6D655F' : '#A69D8D';
      octx.strokeStyle = '#0F172A';
      octx.lineWidth = 1.8;
      drawSmoothClosedPolygon(octx, rock.points);
      octx.fill();
      octx.stroke();

      // Lighter top facet
      octx.save();
      octx.scale(0.55, 0.55);
      octx.translate(-2, -2);
      octx.fillStyle = island.biome === 'VOLCANIC' ? '#8A817A' : '#C6BDAD';
      drawSmoothClosedPolygon(octx, rock.points);
      octx.fill();
      octx.restore();
      octx.restore();
    }
  }
}

function getIslandTerrainCanvas(island: Island): CachedIslandCanvas | null {
  if (!Number.isFinite(island.centerX) || !Number.isFinite(island.centerY) || !Number.isFinite(island.maxRadius) || island.maxRadius <= 0) {
    return null;
  }
  const existing = islandTerrainCache.get(island.id);
  if (
    existing &&
    existing.islandRef === island &&
    existing.canvas.width > 0 &&
    existing.canvas.height > 0
  ) {
    islandTerrainCache.delete(island.id);
    islandTerrainCache.set(island.id, existing);
    return existing;
  }
  if (existing) {
    existing.canvas.width = 0;
    existing.canvas.height = 0;
    islandTerrainCache.delete(island.id);
  }

  const halfSize = Math.ceil(island.maxRadius * 1.26) + 16;
  const fullDim = halfSize * 2;
  const cacheScale = fullDim > MAX_ISLAND_CACHE_DIM ? MAX_ISLAND_CACHE_DIM / fullDim : 1;
  const pixelDim = Math.max(32, Math.round(fullDim * cacheScale));

  const canvas = document.createElement('canvas');
  canvas.width = pixelDim;
  canvas.height = pixelDim;
  const octx = canvas.getContext('2d');
  if (!octx || canvas.width === 0 || canvas.height === 0) {
    canvas.width = 0;
    canvas.height = 0;
    return null;
  }

  octx.save();
  octx.scale(cacheScale, cacheScale);
  octx.translate(halfSize - island.centerX, halfSize - island.centerY);
  paintIslandTerrain(octx, island);
  octx.restore();

  const entry: CachedIslandCanvas = { islandRef: island, canvas, halfSize };
  islandTerrainCache.set(island.id, entry);
  if (islandTerrainCache.size > MAX_CACHED_ISLANDS) {
    const oldestKey = islandTerrainCache.keys().next().value;
    if (oldestKey !== undefined) {
      const evicted = islandTerrainCache.get(oldestKey);
      if (evicted) {
        evicted.canvas.width = 0;
        evicted.canvas.height = 0;
      }
      islandTerrainCache.delete(oldestKey);
    }
  }
  return entry;
}

const palmCanopyCache = new Map<string, HTMLCanvasElement>();
const palmShadowCache = new Map<number, HTMLCanvasElement>();
const PALM_SPRITE_HALF = 56;
const PALM_SPRITE_SCALE = 1.5;

function getPalmShadowSprite(frondCount: number): HTMLCanvasElement {
  const existing = palmShadowCache.get(frondCount);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = PALM_SPRITE_HALF * 2;
  canvas.height = PALM_SPRITE_HALF * 2;
  const sctx = canvas.getContext('2d');
  if (sctx) {
    sctx.translate(PALM_SPRITE_HALF, PALM_SPRITE_HALF);
    sctx.fillStyle = 'rgba(7, 36, 48, 0.24)';
    for (let i = 0; i < frondCount; i++) {
      const a = (i / frondCount) * Math.PI * 2;
      sctx.save();
      sctx.rotate(a);
      sctx.beginPath();
      sctx.ellipse(22, 0, 22, 7.5, 0, 0, Math.PI * 2);
      sctx.fill();
      sctx.restore();
    }
  }
  palmShadowCache.set(frondCount, canvas);
  return canvas;
}

function getPalmCanopySprite(frondCount: number, hasCoconuts: boolean): HTMLCanvasElement {
  const key = `${frondCount}_${hasCoconuts ? 1 : 0}`;
  const existing = palmCanopyCache.get(key);
  if (existing) return existing;

  const size = Math.round(PALM_SPRITE_HALF * 2 * PALM_SPRITE_SCALE);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const pctx = canvas.getContext('2d');
  if (pctx) {
    pctx.scale(PALM_SPRITE_SCALE, PALM_SPRITE_SCALE);
    pctx.translate(PALM_SPRITE_HALF, PALM_SPRITE_HALF);

    for (let i = 0; i < frondCount; i++) {
      const a = (i / frondCount) * Math.PI * 2;
      pctx.save();
      pctx.rotate(a);

      // Crisp geometric palm frond with dark ink outline + center midrib
      pctx.fillStyle = i % 2 === 0 ? '#3E9A43' : '#50B44E';
      pctx.strokeStyle = '#0F172A';
      pctx.lineWidth = 1.6;
      pctx.lineJoin = 'round';
      pctx.beginPath();
      pctx.moveTo(2, 0);
      pctx.quadraticCurveTo(22, -12, 44, -1.5);
      pctx.quadraticCurveTo(22, 11.5, 2, 0);
      pctx.closePath();
      pctx.fill();
      pctx.stroke();

      pctx.strokeStyle = '#1E4620';
      pctx.lineWidth = 1.2;
      pctx.beginPath();
      pctx.moveTo(4, 0);
      pctx.quadraticCurveTo(22, -1.5, 40, -1);
      pctx.stroke();
      pctx.restore();
    }

    if (hasCoconuts) {
      pctx.fillStyle = '#6E4221';
      pctx.strokeStyle = '#0F172A';
      pctx.lineWidth = 1.2;
      [
        { cx: -3.2, cy: 3.2 },
        { cx: 3.6, cy: 2.2 },
        { cx: 0, cy: -3.6 },
      ].forEach((c) => {
        pctx.beginPath();
        pctx.arc(c.cx, c.cy, 3.6, 0, Math.PI * 2);
        pctx.fill();
        pctx.stroke();
      });
    }

    pctx.fillStyle = '#63C25A';
    pctx.strokeStyle = '#0F172A';
    pctx.lineWidth = 1.4;
    pctx.beginPath();
    pctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    pctx.fill();
    pctx.stroke();
  }
  palmCanopyCache.set(key, canvas);
  return canvas;
}

function drawLandmark(ctx: CanvasRenderingContext2D, lm: Landmark, timeSec: number) {
  ctx.save();
  ctx.translate(lm.x, lm.y);

  if (lm.type === 'TEMPLE') {
    ctx.rotate(lm.rotation);
    // Ground shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(-40, -38, 86, 84);

    // Outer stepped mossy stone terrace (matches Ancient Ruin in vector_islands_sheet)
    ctx.fillStyle = '#ACA490';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-42, -42, 84, 84, 4);
    ctx.fill();
    ctx.stroke();

    // Flagstone seam lines & moss patches
    ctx.strokeStyle = '#5D5647';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-42, -14);
    ctx.lineTo(42, -14);
    ctx.moveTo(-42, 14);
    ctx.lineTo(42, 14);
    ctx.moveTo(-14, -42);
    ctx.lineTo(-14, 42);
    ctx.moveTo(14, -42);
    ctx.lineTo(14, 42);
    ctx.stroke();

    ctx.fillStyle = 'rgba(74, 152, 68, 0.72)';
    ctx.beginPath();
    ctx.arc(-28, -28, 10, 0, Math.PI * 2);
    ctx.arc(26, 24, 11, 0, Math.PI * 2);
    ctx.fill();

    // Second stepped tier
    ctx.fillStyle = '#C8BFA9';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-28, -28, 56, 56, 3);
    ctx.fill();
    ctx.stroke();

    // Inner sanctum altar
    ctx.fillStyle = '#8F8774';
    ctx.beginPath();
    ctx.roundRect(-14, -14, 28, 28, 2);
    ctx.fill();
    ctx.stroke();

    // 4 Corner stone pillars
    ctx.fillStyle = '#DDD6C3';
    [
      [-32, -32],
      [32, -32],
      [-32, 32],
      [32, 32],
    ].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Flickering altar brazier flame
    const flicker = 5.5 + Math.sin(timeSec * 8 + lm.x) * 1.4;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, flicker + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FBBF24';
    ctx.beginPath();
    ctx.arc(0, 0, flicker, 0, Math.PI * 2);
    ctx.fill();
  } else if (lm.type === 'TOWER') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.arc(6, 7, lm.radius + 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9D9584';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#C7BEAA';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + lm.rotation;
      ctx.save();
      ctx.rotate(a);
      ctx.fillRect(lm.radius - 6, -4, 7, 8);
      ctx.strokeRect(lm.radius - 6, -4, 7, 8);
      ctx.restore();
    }

    ctx.fillStyle = '#855129';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#451A03';
    ctx.fillRect(-5, -5, 10, 10);
    const glow = 0.75 + Math.sin(timeSec * 5 + lm.y) * 0.2;
    ctx.fillStyle = `rgba(251, 191, 36, ${glow})`;
    ctx.beginPath();
    ctx.arc(9, -8, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (lm.type === 'VILLAGE') {
    ctx.fillStyle = 'rgba(120, 53, 15, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    const fireR = 5 + Math.sin(timeSec * 9) * 1.2;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, fireR + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, 0, fireR, 0, Math.PI * 2);
    ctx.fill();

    for (const hut of lm.subOffsets ?? []) {
      ctx.save();
      ctx.translate(hut.dx, hut.dy);
      ctx.rotate(hut.rot);
      ctx.scale(hut.scale, hut.scale);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-15, -11, 34, 26, 4);
      ctx.fill();

      ctx.fillStyle = '#7C4722';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-16, -13, 32, 26, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#D98A36';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-15, -12, 30, 24, 3);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();

      ctx.restore();
    }
  } else if (lm.type === 'BASTION') {
    ctx.rotate(lm.rotation);
    // Stone Citadel Shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath();
    ctx.roundRect(-34, -32, 74, 72, 6);
    ctx.fill();

    // Outer Stone Battlement Walls (matches Stone Fort in vector_islands_sheet)
    ctx.fillStyle = '#ACA390';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-34, -34, 68, 68, 4);
    ctx.fill();
    ctx.stroke();

    // Inner Paved Courtyard
    ctx.fillStyle = '#CFC6B2';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-22, -22, 44, 44, 2);
    ctx.fill();
    ctx.stroke();

    // 4 Corner Turrets + Brass Cannons
    const corners: Array<[number, number, number]> = [
      [-32, -32, -Math.PI * 0.75],
      [32, -32, -Math.PI * 0.25],
      [-32, 32, Math.PI * 0.75],
      [32, 32, Math.PI * 0.25],
    ];
    for (const [cx, cy, ca] of corners) {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ca) * 14, cy + Math.sin(ca) * 14);
      ctx.stroke();
      ctx.strokeStyle = '#D4A449';
      ctx.lineWidth = 2.8;
      ctx.stroke();

      ctx.fillStyle = '#C7BEAA';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(cx - 9, cy - 9, 18, 18, 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (lm.type === 'CAMP') {
    const fireR = 5.5 + Math.sin(timeSec * 8 + lm.x) * 1.3;
    ctx.fillStyle = 'rgba(120, 53, 15, 0.42)';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, fireR + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FDBA74';
    ctx.beginPath();
    ctx.arc(0, 0, fireR, 0, Math.PI * 2);
    ctx.fill();

    const tentColors = ['#DC2626', '#D97706', '#2563EB', '#059669'];
    (lm.subOffsets ?? []).forEach((tent, idx) => {
      ctx.save();
      ctx.translate(tent.dx, tent.dy);
      ctx.rotate(tent.rot);
      ctx.scale(tent.scale, tent.scale);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.beginPath();
      ctx.roundRect(-12, -9, 28, 22, 3);
      ctx.fill();

      ctx.fillStyle = '#EFE3C8';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.roundRect(-13, -10, 26, 20, 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = tentColors[idx % tentColors.length];
      ctx.fillRect(-12, -3, 24, 6);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
      ctx.restore();
    });
  } else if (lm.type === 'OBELISK') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(4, 5, 22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ACA390';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(20, 12);
    ctx.lineTo(14, 18);
    ctx.lineTo(-4, 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -9, 18, 18, 2);
    ctx.fill();
    ctx.stroke();

    const pulse = 0.65 + Math.sin(timeSec * 3.5 + lm.x) * 0.28;
    ctx.fillStyle = `rgba(34, 211, 238, ${pulse * 0.4})`;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.arc(0, 0, 4.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (lm.type === 'RUINS') {
    ctx.rotate(lm.rotation);
    // Cracked Mossy Ancient Flagstones (matches Ancient Ruin in vector_islands_sheet)
    ctx.fillStyle = '#B7AE9B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-30, -24, 60, 48, 3);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#5B5445';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.lineTo(-10, 24);
    ctx.moveTo(10, -24);
    ctx.lineTo(10, 24);
    ctx.moveTo(-30, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();

    ctx.fillStyle = 'rgba(74, 152, 68, 0.68)';
    ctx.beginPath();
    ctx.arc(-20, -14, 6.5, 0, Math.PI * 2);
    ctx.arc(16, 12, 7.5, 0, Math.PI * 2);
    ctx.fill();

    // Mossy Broken Columns
    const cols: Array<[number, number, number]> = [
      [-20, -14, 6],
      [20, -14, 6],
      [-20, 14, 5.5],
      [18, 16, 6],
    ];
    for (const [cx, cy, cr] of cols) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.arc(cx + 3, cy + 4, cr, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#CFC7B4';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Fallen Pillar
    ctx.fillStyle = '#B7AE9B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-10, -4, 22, 8, 2);
    ctx.fill();
    ctx.stroke();
  } else if (lm.type === 'SHIPWRECK') {
    ctx.rotate(lm.rotation);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 32, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#7C4A22';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(6, -16, -24, -10);
    ctx.lineTo(-16, 10);
    ctx.quadraticCurveTo(8, 16, 30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#B57B45';
    ctx.lineWidth = 2.2;
    for (let rx = -14; rx <= 14; rx += 7) {
      ctx.beginPath();
      ctx.moveTo(rx, -9);
      ctx.lineTo(rx, 9);
      ctx.stroke();
    }

    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-2, 0);
    ctx.lineTo(18, -18);
    ctx.stroke();
    ctx.strokeStyle = '#6B3F1D';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  } else if (lm.type === 'LIGHTHOUSE') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    ctx.beginPath();
    ctx.arc(5, 6, 20, 0, Math.PI * 2);
    ctx.fill();

    const beamAngle = timeSec * 1.1 + lm.rotation;
    ctx.save();
    ctx.rotate(beamAngle);
    const beamGrad = ctx.createRadialGradient(0, 0, 8, 0, 0, 115);
    beamGrad.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    beamGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 115, -0.26, 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (lm.type === 'TRADING_POST') {
    ctx.rotate(lm.rotation);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(-24, -18, 52, 40);

    ctx.fillStyle = '#9C6635';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-24, -18, 48, 36, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#D97706';
    ctx.fillRect(-20, -14, 40, 16);
    ctx.fillStyle = '#EFE3C8';
    ctx.fillRect(-12, -14, 8, 16);
    ctx.fillRect(4, -14, 8, 16);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-20, -14, 40, 16);

    ctx.fillStyle = '#B57B45';
    ctx.fillRect(-16, 6, 10, 9);
    ctx.strokeRect(-16, 6, 10, 9);
    ctx.fillStyle = '#855129';
    ctx.beginPath();
    ctx.arc(10, 10, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (lm.type === 'SEA_ARCH') {
    ctx.rotate(lm.rotation);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.beginPath();
    ctx.ellipse(4, 6, 28, 13, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9A9180';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-18, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(18, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B8AF9C';
    ctx.beginPath();
    ctx.roundRect(-22, -7, 44, 14, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(74, 152, 68, 0.6)';
    ctx.beginPath();
    ctx.arc(-8, -2, 6, 0, Math.PI * 2);
    ctx.arc(10, 2, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (lm.type === 'CITY_PLAZA') {
    ctx.fillStyle = 'rgba(203, 213, 225, 0.52)';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 36, Math.sin(a) * 36);
      ctx.lineTo(Math.cos(a) * lm.radius, Math.sin(a) * lm.radius);
      ctx.stroke();
    }
  } else if (lm.type === 'FOUNTAIN') {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.arc(3, 4, 30, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#24B4C9';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const rippleR = 8 + ((timeSec * 12) % 12);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, rippleR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (lm.type === 'TAVERN') {
    ctx.rotate(lm.rotation);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath();
    ctx.roundRect(-30, -22, 64, 48, 6);
    ctx.fill();

    ctx.fillStyle = '#6B3F1D';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-32, -24, 64, 48, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B46C34';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-27, -19, 54, 38, 4);
    ctx.fill();
    ctx.stroke();

    const glow = 0.72 + Math.sin(timeSec * 6 + lm.x) * 0.2;
    ctx.fillStyle = `rgba(251, 191, 36, ${glow})`;
    ctx.beginPath();
    ctx.arc(0, 22, 6, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#EFE3C8';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(26, 0);
    ctx.stroke();
  } else if (lm.type === 'ARENA_RING') {
    ctx.fillStyle = 'rgba(180, 83, 9, 0.24)';
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = 'rgba(254, 215, 170, 0.7)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, lm.radius - 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.strokeStyle = 'rgba(251, 146, 60, 0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-26, -26);
    ctx.lineTo(26, 26);
    ctx.moveTo(26, -26);
    ctx.lineTo(-26, 26);
    ctx.stroke();
  } else if (lm.type === 'CAVE_ENTRANCE') {
    // Faceted Rock Cave Archway (matches Cave Entrance in vector_islands_sheet)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(4, 7, 33, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sandy threshold floor
    ctx.fillStyle = '#C9A472';
    ctx.beginPath();
    ctx.ellipse(0, 17, 19, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer faceted rock massif
    ctx.fillStyle = '#8E8473';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-30, 18);
    ctx.lineTo(-26, -4);
    ctx.lineTo(-14, -22);
    ctx.lineTo(4, -25);
    ctx.lineTo(22, -16);
    ctx.lineTo(31, 6);
    ctx.lineTo(28, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lighter rock highlight facets
    ctx.fillStyle = '#ABA18E';
    ctx.beginPath();
    ctx.moveTo(-22, -2);
    ctx.lineTo(-13, -20);
    ctx.lineTo(3, -22);
    ctx.lineTo(14, -10);
    ctx.lineTo(-8, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark cavern mouth
    ctx.fillStyle = '#090B12';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 5, 14, Math.PI, Math.PI * 2);
    ctx.lineTo(14, 18);
    ctx.lineTo(-14, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pulsing mystic entrance beacon + glowing lantern
    const pulse = 0.65 + Math.sin(timeSec * 4 + lm.x) * 0.25;
    ctx.strokeStyle = `rgba(192, 132, 252, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 5, 20, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-18, 12, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (lm.type === 'SECRET_SHRINE') {
    ctx.rotate(lm.rotation);
    ctx.fillStyle = 'rgba(88, 28, 135, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, 42, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#312E81';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const orbR = 8 + Math.sin(timeSec * 4.5) * 2;
    ctx.fillStyle = '#F0ABFC';
    ctx.beginPath();
    ctx.arc(0, 0, orbR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawWeaponPickup(ctx: CanvasRenderingContext2D, wp: WeaponPickup, timeSec: number) {
  const def = WEAPONS[wp.weaponId];
  const bob = Math.sin(timeSec * 3.4 + wp.x) * 2.5;
  const pulse = 20 + Math.sin(timeSec * 4) * 3.5;

  ctx.save();
  ctx.translate(wp.x, wp.y + bob);

  ctx.strokeStyle = def.color;
  ctx.globalAlpha = 0.65;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, -bob, pulse, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#855129';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-12, -10, 24, 20, 3);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = def.color;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-10, -8, 20, 16);

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (def.kind === 'MELEE') {
    ctx.moveTo(-6, 5);
    ctx.lineTo(7, -6);
  } else {
    ctx.moveTo(-6, 2);
    ctx.lineTo(6, -2);
    ctx.moveTo(-6, 2);
    ctx.lineTo(-4, 6);
  }
  ctx.stroke();

  ctx.restore();
}

function drawIslandEnemy(ctx: CanvasRenderingContext2D, enemy: IslandEnemy, timeSec: number) {
  const isFlashing = timeSec * 1000 - enemy.hitFlashTime < 120;
  const swingProg =
    enemy.attackSwingTime > 0 ? clamp((timeSec * 1000 - enemy.attackSwingTime) / 220, 0, 1) : 0;
  const isOfficer = enemy.tier === 3 || enemy.role === 'LEADER';

  ctx.save();
  ctx.translate(enemy.x, enemy.y);

  // Subtle squad halo under feet
  if (enemy.squadId) {
    ctx.strokeStyle = enemy.squadColor;
    ctx.globalAlpha = enemy.alerted ? 0.65 : 0.3;
    ctx.lineWidth = enemy.role === 'LEADER' ? 2.4 : 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const tierScale = enemy.tier === 3 ? 1.16 : enemy.tier === 2 ? 1.06 : 0.96;

  ctx.save();
  ctx.rotate(enemy.angle);
  ctx.scale(tierScale, tierScale);

  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 11, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ink-outlined boots
  const stride = Math.sin(enemy.walkPhase) * 4;
  ctx.fillStyle = '#291206';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(stride, -5.5, 4, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-stride, 5.5, 4, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pirate vest or Fort Captain navy/crimson coat
  ctx.fillStyle = isFlashing
    ? '#FCA5A5'
    : isOfficer
    ? '#1E293B'
    : enemy.tier === 2
    ? '#5C3A21'
    : '#E7D5B8';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 8.6, 10.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pirate sash / squad trim
  ctx.strokeStyle = enemy.squadColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -7);
  ctx.lineTo(4, 7);
  ctx.stroke();

  // Gold epaulets for Tier 3 / Fort Captain
  if (isOfficer) {
    ctx.fillStyle = '#D4A449';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -8.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 8.5, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Tier 3 shield on left arm
  if (enemy.tier === 3 && enemy.combatStyle === 'MELEE') {
    ctx.fillStyle = enemy.squadColor;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(6, -8.2, 3.2, 6.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D4A449';
    ctx.beginPath();
    ctx.arc(6, -8.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enemy weapon in hand (ink-outlined)
  if (enemy.combatStyle === 'MELEE') {
    ctx.save();
    ctx.rotate(swingProg > 0 ? Math.sin(swingProg * Math.PI) * 1.1 : -0.2);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 5);
    ctx.lineTo(enemy.tier === 3 ? 21 : 19, 2);
    ctx.stroke();
    ctx.strokeStyle = enemy.tier === 3 ? '#FDE68A' : '#E2E8F0';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  } else {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 5);
    ctx.lineTo(enemy.tier >= 2 ? 20 : 18, 4);
    ctx.stroke();
    ctx.strokeStyle = '#854D27';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // Head + Squad Bandana / Gold-trimmed Captain Tricorn
  ctx.fillStyle = isFlashing ? '#FECACA' : '#E7A977';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(1, 0, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (isOfficer) {
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6.2, -8.4);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(-6.2, 8.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#D4A449';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  } else {
    ctx.fillStyle = enemy.squadColor;
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 6.8, Math.PI * 0.35, Math.PI * 1.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Bandana tie tails
    ctx.strokeStyle = enemy.squadColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-6, -1.5);
    ctx.lineTo(-9.5, -3.5);
    ctx.moveTo(-6, 1.5);
    ctx.lineTo(-9.5, 3.2);
    ctx.stroke();
  }

  ctx.restore();

  // Overhead HP bar when alerted or damaged
  if (enemy.alerted || enemy.hp < enemy.maxHp) {
    const bw = 28;
    const bh = 4;
    ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
    ctx.fillRect(-bw / 2 - 1, -22, bw + 2, bh + 2);
    ctx.fillStyle = enemy.squadId ? enemy.squadColor : '#EF4444';
    ctx.fillRect(-bw / 2, -21, bw * clamp(enemy.hp / enemy.maxHp, 0, 1), bh);
  }

  ctx.restore();
}

function drawFortFlag(
  ctx: CanvasRenderingContext2D,
  island: Island,
  kingdom: KingdomState,
  fortCapture: RenderState['fortCapture'],
  timeSec: number,
  onlineOwner?: { shortName: string; color: string; isCapturable?: boolean },
  isOnlineMode = false
) {
  if (!island.fortPos) return;
  const effectiveFaction = getEffectiveIslandFaction(
    island.factionId,
    island.id,
    island.isStarter,
    kingdom
  );
  if (effectiveFaction === 'NEUTRAL' && !onlineOwner && (!isOnlineMode || island.isStarter)) {
    return;
  }

  const display = onlineOwner
    ? { name: onlineOwner.shortName, shortName: onlineOwner.shortName, color: onlineOwner.color, sailColor: onlineOwner.color }
    : effectiveFaction === 'NEUTRAL'
    ? { name: 'Tarafsız', shortName: 'Tarafsız', color: '#94A3B8', sailColor: '#94A3B8' }
    : getFactionDisplay(effectiveFaction, kingdom);
  const { x, y } = island.fortPos;
  const isEnemyFort = onlineOwner
    ? Boolean(onlineOwner.isCapturable)
    : effectiveFaction !== 'PLAYER';
  const captureInfo = fortCapture && fortCapture.islandId === island.id ? fortCapture : null;

  ctx.save();
  ctx.translate(x, y);

  // Capture perimeter ring on enemy forts
  if (isEnemyFort) {
    ctx.save();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = display.color;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    if (captureInfo && captureInfo.progress > 0) {
      ctx.strokeStyle = kingdom.bannerColor || '#10B981';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        68,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * clamp(captureInfo.progress, 0, 1)
      );
      ctx.stroke();
    }
  } else {
    // Subtle friendly territory aura
    ctx.strokeStyle = display.color;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const wallHp = captureInfo?.wallHp ?? 0;
  const maxWallHp = captureInfo?.maxWallHp ?? 0;
  const hasIntactWall = isEnemyFort && maxWallHp > 0 && wallHp > 0;

  if (hasIntactWall) {
    // Destructible stone perimeter wall segments
    ctx.save();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 4.5;
    ctx.setLineDash([12, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Stone bastion shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.roundRect(-21, -19, 46, 46, 4);
  ctx.fill();

  // Square Stone Fort Base with corner turrets (matches Stone Fort in vector_islands_sheet)
  ctx.fillStyle = '#ACA390';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-22, -22, 44, 44, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#CFC6B2';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-13, -13, 26, 26, 2);
  ctx.fill();
  ctx.stroke();

  const fortCorners: Array<[number, number]> = [
    [-20, -20],
    [20, -20],
    [-20, 20],
    [20, 20],
  ];
  for (const [cx, cy] of fortCorners) {
    ctx.fillStyle = '#C7BEAA';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 5.5, cy - 5.5, 11, 11, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Flagpole mast
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -34);
  ctx.stroke();
  ctx.strokeStyle = '#5C3818';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Waving Faction Pennant
  const wave = Math.sin(timeSec * 5 + x * 0.05) * 3.5;
  ctx.fillStyle = display.color;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.quadraticCurveTo(14, -36 + wave, 28, -28 + wave * 0.7);
  ctx.lineTo(22, -23 + wave * 0.5);
  ctx.lineTo(28, -18 + wave * 0.7);
  ctx.quadraticCurveTo(14, -19 + wave, 0, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold finial on top of flagpole
  ctx.fillStyle = '#EAB94A';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -35, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (hasIntactWall) {
    const bw = 46;
    const bh = 5;
    ctx.fillStyle = 'rgba(7, 25, 36, 0.9)';
    ctx.fillRect(-bw / 2 - 1, -46, bw + 2, bh + 2);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(-bw / 2, -45, bw * clamp(wallHp / maxWallHp, 0, 1), bh);
  }

  // Label under fort
  ctx.font = '700 12px "Outfit", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(7, 25, 36, 0.85)';
  const labelText =
    isEnemyFort && captureInfo && captureInfo.defendersLeft > 0
      ? hasIntactWall
        ? `${display.shortName} (${captureInfo.defendersLeft} Asker · Sur)`
        : `${display.shortName} (${captureInfo.defendersLeft} Asker)`
      : isEnemyFort && hasIntactWall
      ? `Suru Yık! (${Math.ceil(wallHp)}/${maxWallHp})`
      : isEnemyFort
      ? 'Bayrağı Çek!'
      : display.shortName;
  ctx.strokeText(labelText, 0, 38);
  ctx.fillStyle = isEnemyFort ? '#FDE68A' : '#A7F3D0';
  ctx.fillText(labelText, 0, 38);

  ctx.restore();
}

function drawAllySoldier(
  ctx: CanvasRenderingContext2D,
  soldier: AllySoldier,
  bannerColor: string,
  timeSec: number,
  abilityActive = false
) {
  const isFlashing = timeSec * 1000 - soldier.hitFlashTime < 120;
  const swingProg =
    soldier.attackSwingTime > 0
      ? clamp((timeSec * 1000 - soldier.attackSwingTime) / 220, 0, 1)
      : 0;
  const isHeavy = soldier.type === 'HEAVY_GUARD';
  const isGrenadier = soldier.type === 'GRENADIER';
  const isMusketeer = soldier.type === 'MUSKETEER';

  ctx.save();
  ctx.translate(soldier.x, soldier.y);

  if (abilityActive) {
    const auraColor =
      soldier.type === 'SWORDSMAN'
        ? '#38BDF8'
        : isHeavy
        ? '#FBBF24'
        : isGrenadier
        ? '#FB923C'
        : '#7DD3FC';
    ctx.strokeStyle = auraColor;
    ctx.globalAlpha = 0.72 + Math.sin(timeSec * 10) * 0.2;
    ctx.lineWidth = soldier.type === 'SWORDSMAN' ? 2.8 : 2.1;
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Allied subtle floor ring
  ctx.strokeStyle = bannerColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.save();
  ctx.rotate(soldier.angle);

  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 10.5, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ink-outlined boots
  const stride = Math.sin(soldier.walkPhase) * 3.8;
  ctx.fillStyle = '#3B2314';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(stride, -5.5, 3.8, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-stride, 5.5, 3.8, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Class-distinct tunic / armor matching vector_characters_sheet
  const coatFill = isFlashing
    ? '#FCA5A5'
    : isHeavy
    ? '#94A3B8'
    : isMusketeer
    ? '#1B6A47'
    : isGrenadier
    ? '#855129'
    : '#EFE3C8';
  ctx.fillStyle = coatFill;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, isHeavy ? 9.8 : 8.6, isHeavy ? 11.4 : 10.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cross-belt / Banner color accent
  ctx.strokeStyle = bannerColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -7);
  ctx.lineTo(4, 7);
  ctx.stroke();

  if (isGrenadier) {
    // Grenade satchel backpack
    ctx.fillStyle = '#6D3E1E';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-10.5, -6.5, 5.5, 13, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Class Weapons & Shields
  if (soldier.type === 'SWORDSMAN') {
    // Round wooden buckler with brass boss
    ctx.fillStyle = '#855129';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(6.5, -8.5, 3.2, 6.2, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D4A449';
    ctx.beginPath();
    ctx.arc(6.5, -8.5, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Ink-outlined cutlass
    ctx.save();
    ctx.rotate(swingProg > 0 ? Math.sin(swingProg * Math.PI) * 1.2 : -0.25);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(6, 5.5);
    ctx.lineTo(20, 2);
    ctx.stroke();
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  } else if (isHeavy) {
    // Steel kite shield with gold crest
    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(7, -8.5, 3.5, 7.8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#D4A449';
    ctx.beginPath();
    ctx.arc(7, -8.5, 2, 0, Math.PI * 2);
    ctx.fill();

    // Ink-outlined Heavy Battleaxe
    ctx.save();
    ctx.rotate(swingProg > 0 ? Math.sin(swingProg * Math.PI) * 1.35 : -0.35);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(5, 6);
    ctx.lineTo(21, 3);
    ctx.stroke();
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(19, 1, 5.2, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (isGrenadier) {
    // Brass hand-mortar + lit iron bomb
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 5);
    ctx.lineTo(18, 4);
    ctx.stroke();
    ctx.strokeStyle = '#D4A449';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(10, -7, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(12.2, -9.2, 1.9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Long oak & steel musket
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3, 5);
    ctx.lineTo(22, 3.5);
    ctx.stroke();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Head
  ctx.fillStyle = isFlashing ? '#FECACA' : '#F3C692';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(1.2, 0, isHeavy ? 6.8 : 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Top-down hat / helmet
  if (isHeavy) {
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, Math.PI * 0.35, Math.PI * 1.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (isMusketeer) {
    ctx.fillStyle = '#1B6A47';
    ctx.beginPath();
    ctx.arc(-0.5, 0, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#EFE3C8';
    ctx.beginPath();
    ctx.ellipse(-3, -4, 3.5, 1.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (isGrenadier) {
    ctx.fillStyle = '#1B6A47';
    ctx.beginPath();
    ctx.arc(-0.5, 0, 6.6, Math.PI * 0.35, Math.PI * 1.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(-2, 0, 2.4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Tricorn hat
    ctx.fillStyle = '#5C3A1E';
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-5.5, -7);
    ctx.lineTo(-4.2, 0);
    ctx.lineTo(-5.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  if (soldier.hp < soldier.maxHp) {
    const bw = 24;
    const bh = 3.5;
    ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
    ctx.fillRect(-bw / 2 - 1, -20, bw + 2, bh + 2);
    ctx.fillStyle = '#34D399';
    ctx.fillRect(-bw / 2, -19, bw * clamp(soldier.hp / soldier.maxHp, 0, 1), bh);
  }

  ctx.restore();
}

function drawPalmTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rotation: number,
  frondCount: number,
  swayOffset: number,
  hasCoconuts: boolean,
  timeSec: number
) {
  const sway = Math.sin(timeSec * 1.4 + swayOffset) * 0.06;
  const shadowSprite = getPalmShadowSprite(frondCount);
  const canopySprite = getPalmCanopySprite(frondCount, hasCoconuts);
  const drawSize = PALM_SPRITE_HALF * 2;

  ctx.save();
  ctx.translate(x + 12 * scale, y + 14 * scale);
  ctx.rotate(rotation + sway * 0.7);
  ctx.scale(scale, scale);
  ctx.drawImage(shadowSprite, -PALM_SPRITE_HALF, -PALM_SPRITE_HALF, drawSize, drawSize);
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  const leanX = Math.cos(rotation) * 10 * scale;
  const leanY = Math.sin(rotation) * 10 * scale;

  // Ink-outlined palm trunk
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 9.4 * scale;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(leanX * 0.4, leanY * 0.4 - 4 * scale, leanX, leanY);
  ctx.stroke();

  ctx.strokeStyle = '#7C4A22';
  ctx.lineWidth = 6.2 * scale;
  ctx.stroke();

  ctx.translate(leanX, leanY);
  ctx.rotate(rotation + sway);
  ctx.scale(scale, scale);
  ctx.drawImage(canopySprite, -PALM_SPRITE_HALF, -PALM_SPRITE_HALF, drawSize, drawSize);
  ctx.restore();
}

function drawDugCrater(ctx: CanvasRenderingContext2D, crater: DigCrater) {
  ctx.save();
  ctx.translate(crater.x, crater.y);
  ctx.rotate(crater.rotation);

  const depth = crater.depth || 1;
  const r = crater.radius * (1 + (depth - 1) * 0.14);

  // Outer raised sand rim (matches Sand X-crater in vector_islands_sheet)
  ctx.fillStyle = depth >= 2 ? '#DFB873' : '#EAC889';
  ctx.strokeStyle = 'rgba(130, 88, 42, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.24, r * 1.06, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dug X-shaped trench
  ctx.strokeStyle = depth >= 2 ? '#8B5E34' : '#A47546';
  ctx.lineWidth = Math.max(5.5, r * 0.36);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-r * 0.72, -r * 0.62);
  ctx.lineTo(r * 0.72, r * 0.62);
  ctx.moveTo(r * 0.72, -r * 0.62);
  ctx.lineTo(-r * 0.72, r * 0.62);
  ctx.stroke();

  // Deep central pit shadow
  ctx.fillStyle = depth >= 3 ? '#462913' : depth === 2 ? '#5D391D' : '#7C4F29';
  ctx.beginPath();
  ctx.ellipse(0, 1, r * 0.52, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Scattered sand clods & pebbles
  ctx.fillStyle = depth >= 2 ? '#6E4726' : '#8F643B';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 0.8;
  const clodCount = 4 + depth * 2;
  for (let i = 0; i < clodCount; i++) {
    const a = (i / clodCount) * Math.PI * 2 + 0.4;
    const distR = r * (1.02 + (i % 2) * 0.16);
    const sz = 2.2 + (i % 3) * 0.8;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * distR, Math.sin(a) * distR * 0.88, sz, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Ink-outlined Gold/Wood Treasure Chest if treasure was unearthed
  if (crater.foundTreasure) {
    ctx.fillStyle = '#9C622B';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-9, -7, 18, 14, 2.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#EAB94A';
    ctx.fillRect(-9, -1.5, 18, 3);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawTraderDock(
  ctx: CanvasRenderingContext2D,
  dockX: number,
  dockY: number,
  angle: number,
  nearDock: boolean,
  timeSec: number
) {
  ctx.save();
  ctx.translate(dockX, dockY);
  ctx.rotate(angle);

  ctx.fillStyle = 'rgba(7, 36, 48, 0.28)';
  ctx.fillRect(-6, -15, 62, 34);

  // Dark ink-outlined timber mooring posts
  ctx.fillStyle = '#5C3818';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.6;
  [
    [4, -14],
    [4, 14],
    [28, -14],
    [28, 14],
    [48, -14],
    [48, 14],
  ].forEach(([px, py]) => {
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  // Planked wooden pier deck (matches wooden dock in vector_islands_sheet)
  ctx.fillStyle = '#A86E39';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-8, -14, 58, 28, 3);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(42, 24, 10, 0.52)';
  ctx.lineWidth = 1.1;
  for (let px = -2; px <= 44; px += 7) {
    ctx.beginPath();
    ctx.moveTo(px, -13);
    ctx.lineTo(px, 13);
    ctx.stroke();
  }

  // Dockside wooden supply crate & barrel
  ctx.fillStyle = '#855129';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.fillRect(10, 4, 9, 8);
  ctx.strokeRect(10, 4, 9, 8);

  // Striped trader canopy
  ctx.fillStyle = '#D97706';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-24, -17, 20, 34, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#EFE3C8';
  ctx.fillRect(-20, -16, 6, 32);

  const glow = 0.65 + Math.sin(timeSec * 3.5) * 0.2;
  ctx.fillStyle = `rgba(251, 191, 36, ${nearDock ? 0.95 : glow * 0.6})`;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(46, -11, nearDock ? 5.5 : 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawSideCannons(
  ctx: CanvasRenderingContext2D,
  countPerSide: number,
  halfBeam: number,
  barrelColor: string,
  portColor: string
) {
  const offsets =
    countPerSide >= 4
      ? [-15, -5, 5, 15]
      : countPerSide === 3
      ? [-13, 0, 13]
      : countPerSide === 2
      ? [-9, 9]
      : [0];

  offsets.forEach((ox) => {
    [-1, 1].forEach((side) => {
      const yBase = side * (halfBeam - 2);
      const yTip = side * (halfBeam + 5.8);

      ctx.fillStyle = portColor;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1;
      ctx.fillRect(ox - 2.8, yBase - 2, 5.6, 4);
      ctx.strokeRect(ox - 2.8, yBase - 2, 5.6, 4);

      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, yBase);
      ctx.lineTo(ox, yTip);
      ctx.stroke();

      ctx.strokeStyle = barrelColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ox, yBase);
      ctx.lineTo(ox, yTip);
      ctx.stroke();
    });
  });
}

function drawMastAndSail(
  ctx: CanvasRenderingContext2D,
  mx: number,
  sailHalfSpan: number,
  isSailing: boolean,
  speedRatio: number,
  timeSec: number,
  hasGoldTrim: boolean
) {
  if (isSailing) {
    const billow = 7 + speedRatio * 7.5 + Math.sin(timeSec * 4 + mx * 0.2) * 1.3;
    ctx.fillStyle = hasGoldTrim ? '#F6E7C1' : '#EFE3C8';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(mx, -sailHalfSpan);
    ctx.quadraticCurveTo(mx + billow, 0, mx, sailHalfSpan);
    ctx.quadraticCurveTo(mx + billow * 0.42, 0, mx, -sailHalfSpan);
    ctx.fill();
    ctx.stroke();

    // Sail stitch seam
    ctx.strokeStyle = hasGoldTrim ? '#D4A449' : 'rgba(122, 92, 54, 0.42)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(mx + billow * 0.35, -sailHalfSpan * 0.45);
    ctx.quadraticCurveTo(mx + billow * 0.56, 0, mx + billow * 0.35, sailHalfSpan * 0.45);
    ctx.stroke();

    // Yardarm wooden spar
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(mx, -sailHalfSpan - 1);
    ctx.lineTo(mx, sailHalfSpan + 1);
    ctx.stroke();

    ctx.strokeStyle = '#6D4220';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(mx, -sailHalfSpan - 1);
    ctx.lineTo(mx, sailHalfSpan + 1);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#EFE3C8';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(mx - 2.4, -sailHalfSpan * 0.84, 4.8, sailHalfSpan * 1.68, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Mast cap / crow's nest
  ctx.fillStyle = hasGoldTrim ? '#D4A449' : '#5C3818';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(mx, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function getLocalShadowOffset(
  angle: number,
  scale: number,
  worldDx = 4.2,
  worldDy = 5.4
): { lx: number; ly: number } {
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const invScale = 1 / Math.max(0.5, scale);
  return {
    lx: (worldDx * cosA + worldDy * sinA) * invScale,
    ly: (-worldDx * sinA + worldDy * cosA) * invScale,
  };
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  isSailing: boolean,
  speedRatio: number,
  boatLevel: number,
  cannonCountPerSide: number,
  hitFlash: boolean,
  nearBoat: boolean,
  timeSec: number
) {
  const spec = getShipClass(boatLevel);

  ctx.save();
  ctx.translate(x, y);

  if (!isSailing && nearBoat) {
    const pulse = 1 + Math.sin(timeSec * 5) * 0.08;
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.78)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, (spec.hullRadius + 14) * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.rotate(angle);
  ctx.scale(spec.scale, spec.scale);

  const activeMove = isSailing ? clamp(speedRatio, 0, 1) : 0;

  // Tier 1 Raft Sloop: rectangular lashed-log hull, flat-front wake, and exact raft shadow
  if (boatLevel <= 1) {
    // Soft waterline or active raft bow/side/stern wake matching rectangular raft shape
    if (activeMove < 0.04) {
      const idleAlpha = 0.16 + Math.sin(timeSec * 2.4) * 0.04;
      ctx.strokeStyle = `rgba(241, 250, 255, ${idleAlpha})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-15.5, -13.4, 32.8, 26.8, 3.6);
      ctx.stroke();
    } else {
      const pushLen = 6 + activeMove * 11;
      // Blunt front push-wave foam right along the front log face
      ctx.strokeStyle = `rgba(241, 250, 255, ${0.42 + activeMove * 0.34})`;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16.6, -11.5);
      ctx.quadraticCurveTo(18.2 + activeMove * 2.2, 0, 16.6, 11.5);
      // Parallel side foam skimming outside log rails
      ctx.moveTo(15.5, -13.2);
      ctx.lineTo(-15.5 - pushLen * 0.45, -13.6 - activeMove * 1.4);
      ctx.moveTo(15.5, 13.2);
      ctx.lineTo(-15.5 - pushLen * 0.45, 13.6 + activeMove * 1.4);
      ctx.stroke();

      // Twin rear-corner wake ribbons streaming off the flat raft stern
      ctx.strokeStyle = `rgba(224, 247, 250, ${0.26 + activeMove * 0.28})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-14.6, -9.8);
      ctx.lineTo(-14.6 - pushLen, -12.6 - activeMove * 2.4);
      ctx.moveTo(-14.6, 9.8);
      ctx.lineTo(-14.6 - pushLen, 12.6 + activeMove * 2.4);
      ctx.stroke();
    }

    // Exact rectangular raft silhouette shadow in world light direction
    const { lx, ly } = getLocalShadowOffset(angle, spec.scale, 3.2, 4.2);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.fillStyle = 'rgba(5, 24, 36, 0.34)';
    ctx.beginPath();
    ctx.roundRect(-14.5, -12.5, 31.2, 25, 3);
    ctx.fill();
    ctx.restore();

    const logXs = [-14, -9, -4, 1, 6, 11];
    for (let i = 0; i < logXs.length; i++) {
      ctx.fillStyle = hitFlash ? '#FCA5A5' : i % 2 === 0 ? '#A8713E' : '#956133';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(logXs[i], -12.5, 4.8, 25, 2);
      ctx.fill();
      ctx.stroke();
    }
    // Cross lashed beams
    ctx.fillStyle = '#734520';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.3;
    ctx.fillRect(-15, -9, 32, 3.2);
    ctx.strokeRect(-15, -9, 32, 3.2);
    ctx.fillRect(-15, 5.8, 32, 3.2);
    ctx.strokeRect(-15, 5.8, 32, 3.2);

    drawSideCannons(ctx, cannonCountPerSide, 12.5, '#334155', '#5C3818');
    drawMastAndSail(ctx, 1, 14.5, isSailing, speedRatio, timeSec, false);
    ctx.restore();
    return;
  }

  // Class-tailored bow & hull wake for pointed ship hulls (Lv 2..8)
  if (activeMove < 0.04) {
    const idleAlpha = 0.16 + Math.sin(timeSec * 2.4) * 0.04;
    ctx.strokeStyle = `rgba(241, 250, 255, ${idleAlpha})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(29, 0);
    ctx.quadraticCurveTo(8.5, -19, -23, -13.8);
    ctx.lineTo(-23, 13.8);
    ctx.quadraticCurveTo(8.5, 19, 29, 0);
    ctx.stroke();
  } else {
    const sternLen = (boatLevel >= 6 ? 19 : boatLevel >= 4 ? 14 : 10) * activeMove;
    const sternSpread = boatLevel >= 6 ? 8.5 : boatLevel >= 4 ? 6.2 : 3.8;

    // Primary prow foam hugging exact 28 -> -22 hull contour
    ctx.strokeStyle = `rgba(241, 250, 255, ${0.38 + activeMove * 0.36})`;
    ctx.lineWidth = boatLevel >= 6 ? 2.4 : 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(29.2, 0);
    ctx.quadraticCurveTo(9, -19.2, -21.5, -14.2);
    ctx.moveTo(29.2, 0);
    ctx.quadraticCurveTo(9, 19.2, -21.5, 14.2);
    ctx.stroke();

    // Secondary outer displacement wave on Brigantine+ (Lv 4+)
    if (boatLevel >= 4) {
      ctx.strokeStyle = `rgba(224, 247, 250, ${0.22 + activeMove * 0.22})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(29.8, 0);
      ctx.quadraticCurveTo(5, -22.2 - activeMove * 2.2, -20.5, -18 - activeMove * 2.5);
      ctx.moveTo(29.8, 0);
      ctx.quadraticCurveTo(5, 22.2 + activeMove * 2.2, -20.5, 18 + activeMove * 2.5);
      ctx.stroke();
    }

    // Third wide ocean swell on Galleons & Armada (Lv 6+)
    if (boatLevel >= 6) {
      ctx.strokeStyle = `rgba(224, 247, 250, ${0.14 + activeMove * 0.16})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(25, -4);
      ctx.quadraticCurveTo(0, -25.5 - activeMove * 3, -24, -22.5 - activeMove * 3.5);
      ctx.moveTo(25, 4);
      ctx.quadraticCurveTo(0, 25.5 + activeMove * 3, -24, 22.5 + activeMove * 3.5);
      ctx.stroke();
    }

    // Twin diverging stern foam ribbons
    ctx.strokeStyle = `rgba(224, 247, 250, ${0.28 + activeMove * 0.28})`;
    ctx.lineWidth = boatLevel >= 6 ? 1.9 : 1.5;
    ctx.beginPath();
    ctx.moveTo(-22, -sternSpread);
    ctx.lineTo(-22 - sternLen, -sternSpread - 3.5 - activeMove * 4);
    ctx.moveTo(-22, sternSpread);
    ctx.lineTo(-22 - sternLen, sternSpread + 3.5 + activeMove * 4);
    ctx.stroke();
  }

  // Exact pointed hull + bowsprit shadow projected in world light direction
  {
    const { lx, ly } = getLocalShadowOffset(
      angle,
      spec.scale,
      3.8 + spec.scale * 1.2,
      4.8 + spec.scale * 1.5
    );
    ctx.save();
    ctx.translate(lx, ly);
    ctx.fillStyle = 'rgba(5, 24, 36, 0.35)';
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.quadraticCurveTo(8, -18, -22, -13);
    ctx.lineTo(-22, 13);
    ctx.quadraticCurveTo(8, 18, 28, 0);
    ctx.closePath();
    ctx.fill();
    if (spec.hasBowsprit) {
      ctx.strokeStyle = 'rgba(5, 24, 36, 0.28)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(39, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Bowsprit spar & triangular jib sail on Brigantine+ classes
  if (spec.hasBowsprit) {
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(39, 0);
    ctx.stroke();

    ctx.strokeStyle = spec.hasGoldTrim ? '#D4A449' : '#7C4A22';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(39, 0);
    ctx.stroke();

    if (isSailing) {
      const jibBillow = 3.5 + speedRatio * 3;
      ctx.fillStyle = '#EFE3C8';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(37, 0);
      ctx.quadraticCurveTo(28, jibBillow, 21, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Side cannon ports & barrels
  drawSideCannons(ctx, cannonCountPerSide, 14, '#334155', '#78350F');

  // Outer hull with dark ink outline (and brass gunwale trim on Armored Flagship)
  ctx.fillStyle = hitFlash ? '#FCA5A5' : spec.hasGoldTrim ? '#74421B' : '#855129';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.quadraticCurveTo(8, -18, -22, -13);
  ctx.lineTo(-22, 13);
  ctx.quadraticCurveTo(8, 18, 28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (spec.hasGoldTrim) {
    ctx.strokeStyle = '#EAB94A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(26.5, 0);
    ctx.quadraticCurveTo(7.5, -16.2, -20.5, -11.5);
    ctx.lineTo(-20.5, 11.5);
    ctx.quadraticCurveTo(7.5, 16.2, 26.5, 0);
    ctx.closePath();
    ctx.stroke();
  }

  // Inner deck planks
  ctx.fillStyle = hitFlash ? '#FECACA' : '#CA9056';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.quadraticCurveTo(6, -13, -18, -9);
  ctx.lineTo(-18, 9);
  ctx.quadraticCurveTo(6, 13, 22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Plank seams & deck cargo grate hatch
  ctx.strokeStyle = 'rgba(92, 54, 24, 0.42)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-16, -4.5);
  ctx.lineTo(15, -4.5);
  ctx.moveTo(-16, 4.5);
  ctx.lineTo(15, 4.5);
  ctx.stroke();

  ctx.fillStyle = '#5C3818';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-4, -3.5, 7, 7, 1);
  ctx.fill();
  ctx.stroke();

  // Raised Quarterdeck / Stern Cabin
  if (spec.hasQuarterdeck) {
    ctx.fillStyle = '#73421D';
    ctx.strokeStyle = spec.hasGoldTrim ? '#EAB94A' : '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-20, -10.5, 11, 21, 2.5);
    ctx.fill();
    ctx.stroke();

    // Stern brass lanterns
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(-20.5, -7, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-20.5, 7, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Emerald captain pennant streaming behind mast on Galleon+
  if (spec.masts >= 2) {
    const wave = Math.sin(timeSec * 6) * 2.2;
    ctx.fillStyle = '#1B6A47';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.quadraticCurveTo(-18, -3 + wave, -27, -2 + wave);
    ctx.lineTo(-24, 0.5 + wave);
    ctx.lineTo(-27, 3 + wave);
    ctx.quadraticCurveTo(-18, 2 + wave, -10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 1, 2, or 3 Masts & Sails
  if (spec.masts === 1) {
    drawMastAndSail(ctx, 2, 16, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
  } else if (spec.masts === 2) {
    drawMastAndSail(ctx, -6, 15, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
    drawMastAndSail(ctx, 11, 13.5, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
  } else {
    drawMastAndSail(ctx, -11, 14, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
    drawMastAndSail(ctx, 2, 17, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
    drawMastAndSail(ctx, 14, 12.5, isSailing, speedRatio, timeSec, spec.hasGoldTrim);
  }

  ctx.restore();
}

function drawEnemyShip(ctx: CanvasRenderingContext2D, enemy: EnemyShip, timeSec: number) {
  const isFlashing = timeSec * 1000 - enemy.hitFlashTime < 120;
  const scale = enemy.tier === 3 ? 1.44 : enemy.tier === 2 ? 1.22 : 1.04;
  const cannonCount = enemy.tier === 3 ? 4 : enemy.tier === 2 ? 3 : 2;
  const faction = ENEMY_FACTIONS[enemy.factionId] ?? ENEMY_FACTIONS.CORSAIR;

  ctx.save();
  ctx.translate(enemy.x, enemy.y);
  if (enemy.isEventBoss) {
    const pulse = 1 + Math.sin(timeSec * 4.5) * 0.08;
    ctx.strokeStyle = 'rgba(234, 185, 74, 0.82)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * scale * 0.85 * pulse, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.rotate(enemy.angle);
  ctx.scale(scale, scale);

  const enemySpeedRatio = clamp(
    Math.hypot(enemy.vx ?? Math.cos(enemy.angle) * enemy.speed * 0.7, enemy.vy ?? Math.sin(enemy.angle) * enemy.speed * 0.7) /
      Math.max(1, enemy.speed),
    0.2,
    1.05
  );

  // Tier-tailored bow & stern wake matching enemy 32 -> -25 hull
  ctx.strokeStyle = `rgba(241, 250, 255, ${0.34 + enemySpeedRatio * 0.34})`;
  ctx.lineWidth = enemy.tier === 3 ? 2.3 : 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(33.2, 0);
  ctx.quadraticCurveTo(10, -21.2, -24.5, -15.2);
  ctx.moveTo(33.2, 0);
  ctx.quadraticCurveTo(10, 21.2, -24.5, 15.2);
  ctx.stroke();

  if (enemy.tier >= 2) {
    ctx.strokeStyle = `rgba(224, 247, 250, ${0.2 + enemySpeedRatio * 0.22})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(33.5, 0);
    ctx.quadraticCurveTo(6, -24.5, -23, -19.5);
    ctx.moveTo(33.5, 0);
    ctx.quadraticCurveTo(6, 24.5, -23, 19.5);
    ctx.stroke();
  }

  const eSternLen = (enemy.tier === 3 ? 16 : enemy.tier === 2 ? 12 : 9) * enemySpeedRatio;
  const eSternSpread = enemy.tier === 3 ? 8.5 : 5.5;
  ctx.strokeStyle = `rgba(224, 247, 250, ${0.24 + enemySpeedRatio * 0.25})`;
  ctx.lineWidth = enemy.tier === 3 ? 1.8 : 1.4;
  ctx.beginPath();
  ctx.moveTo(-25, -eSternSpread);
  ctx.lineTo(-25 - eSternLen, -eSternSpread - 4.5);
  ctx.moveTo(-25, eSternSpread);
  ctx.lineTo(-25 - eSternLen, eSternSpread + 4.5);
  ctx.stroke();

  // Exact enemy hull silhouette shadow in world light direction
  {
    const { lx, ly } = getLocalShadowOffset(enemy.angle, scale, 4.4 * scale, 5.4 * scale);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.fillStyle = 'rgba(5, 20, 32, 0.35)';
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.quadraticCurveTo(9, -20, -25, -14);
    ctx.lineTo(-25, 14);
    ctx.quadraticCurveTo(9, 20, 32, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawSideCannons(ctx, cannonCount, 15, '#1E293B', '#450A0A');

  // Outer hull with dark ink outline
  ctx.fillStyle = isFlashing ? '#FCA5A5' : faction.hullColor;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(32, 0);
  ctx.quadraticCurveTo(9, -20, -25, -14);
  ctx.lineTo(-25, 14);
  ctx.quadraticCurveTo(9, 20, 32, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (enemy.tier === 3) {
    ctx.strokeStyle = '#EAB94A';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Planked deck & center grate
  ctx.fillStyle = isFlashing ? '#FECACA' : '#965F33';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(25, 0);
  ctx.quadraticCurveTo(7, -14, -20, -9.5);
  ctx.lineTo(-20, 9.5);
  ctx.quadraticCurveTo(7, 14, 25, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4A2B13';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-8, -3.5, 7, 7, 1);
  ctx.fill();
  ctx.stroke();

  const billow = 10 + Math.sin(timeSec * 4.2 + enemy.patrolAngle) * 1.8;
  ctx.fillStyle = faction.sailColor;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(3, -19);
  ctx.quadraticCurveTo(3 + billow, 0, 3, 19);
  ctx.quadraticCurveTo(3 + billow * 0.4, 0, 3, -19);
  ctx.fill();
  ctx.stroke();

  if (enemy.tier >= 2) {
    ctx.beginPath();
    ctx.moveTo(15, -13);
    ctx.quadraticCurveTo(15 + billow * 0.75, 0, 15, 13);
    ctx.quadraticCurveTo(15 + billow * 0.3, 0, 15, -13);
    ctx.fill();
    ctx.stroke();
  }

  // Mast cap
  ctx.fillStyle = '#3B2312';
  ctx.beginPath();
  ctx.arc(3, 0, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = enemy.isHealer ? '#34D399' : '#F8FAFC';
  ctx.lineWidth = enemy.isHealer ? 2.4 : 1.6;
  ctx.beginPath();
  ctx.moveTo(5 + billow * 0.35, -4);
  ctx.lineTo(5 + billow * 0.35, 4);
  ctx.moveTo(2 + billow * 0.35, 0);
  ctx.lineTo(8 + billow * 0.35, 0);
  ctx.stroke();

  if (enemy.aiState === 'RETREAT') {
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(3, 0);
    ctx.lineTo(-9, -4);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-9, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  if (enemy.isHealer && enemy.aiState === 'SUPPORT') {
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(enemy.x, enemy.y, 40 * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const barW = enemy.tier === 3 ? 60 : 48;
  const barH = 5;
  const bx = enemy.x - barW / 2;
  const by = enemy.y - (enemy.tier === 3 ? 42 : 36);
  const hpPct = clamp(enemy.hp / enemy.maxHp, 0, 1);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
  ctx.fillStyle = faction.color;
  ctx.fillRect(bx, by, barW * hpPct, barH);
}

function drawAllyShip(
  ctx: CanvasRenderingContext2D,
  ship: AllyShip,
  bannerColor: string,
  sailColor: string,
  timeSec: number
) {
  const isFlashing = timeSec * 1000 - ship.hitFlashTime < 120;

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.06, 1.06);

  // Sleek escort brigantine wake matching 28 -> -22 hull
  ctx.strokeStyle = 'rgba(241, 250, 255, 0.5)';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(29.2, 0);
  ctx.quadraticCurveTo(8.5, -19.2, -21.5, -14.2);
  ctx.moveTo(29.2, 0);
  ctx.quadraticCurveTo(8.5, 19.2, -21.5, 14.2);
  ctx.moveTo(-22, -4.5);
  ctx.lineTo(-32, -8.5);
  ctx.moveTo(-22, 4.5);
  ctx.lineTo(-32, 8.5);
  ctx.stroke();

  // Exact ally hull silhouette shadow in world light direction
  {
    const { lx, ly } = getLocalShadowOffset(ship.angle, 1.06, 4.2, 5.2);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.fillStyle = 'rgba(5, 20, 32, 0.34)';
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.quadraticCurveTo(8, -18, -22, -13);
    ctx.lineTo(-22, 13);
    ctx.quadraticCurveTo(8, 18, 28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawSideCannons(ctx, 2, 14, '#334155', '#78350F');

  ctx.fillStyle = isFlashing ? '#FCA5A5' : '#7C4A22';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.quadraticCurveTo(8, -18, -22, -13);
  ctx.lineTo(-22, 13);
  ctx.quadraticCurveTo(8, 18, 28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isFlashing ? '#FECACA' : '#CA9056';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.quadraticCurveTo(6, -13, -18, -9);
  ctx.lineTo(-18, 9);
  ctx.quadraticCurveTo(6, 13, 22, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const billow = 9 + Math.sin(timeSec * 4 + ship.slotIndex) * 1.6;
  ctx.fillStyle = sailColor || '#1B6A47';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(2, -16);
  ctx.quadraticCurveTo(2 + billow, 0, 2, 16);
  ctx.quadraticCurveTo(2 + billow * 0.4, 0, 2, -16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#EFE3C8';
  ctx.beginPath();
  ctx.moveTo(13, -11);
  ctx.quadraticCurveTo(13 + billow * 0.65, 0, 13, 11);
  ctx.quadraticCurveTo(13 + billow * 0.25, 0, 13, -11);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bannerColor;
  ctx.beginPath();
  ctx.arc(2, 0, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (ship.hp < ship.maxHp) {
    const barW = 40;
    const barH = 4;
    const bx = ship.x - barW / 2;
    const by = ship.y - 32;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = bannerColor;
    ctx.fillRect(bx, by, barW * clamp(ship.hp / ship.maxHp, 0, 1), barH);
  }
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  walkPhase: number,
  digAnimProgress: number,
  attackAnimProgress: number,
  equippedWeapon: WeaponId | null,
  hitFlash: boolean,
  coatColor = '#1E3A5F'
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (digAnimProgress > 0) {
    const lunge = Math.sin(digAnimProgress * Math.PI) * 5.5;
    ctx.translate(lunge, 0);
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 12.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const stride = Math.sin(walkPhase) * 4.5;
  ctx.fillStyle = '#3B2314';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.ellipse(stride, -6, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-stride, 6, 4.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Leather pack
  ctx.fillStyle = '#7C4722';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-12, -7, 7, 14, 3);
  ctx.fill();
  ctx.stroke();

  // Captain coat (deep navy-oak or remote banner color) matching vector_characters_sheet
  ctx.fillStyle = hitFlash ? '#FCA5A5' : coatColor;
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.5, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Brass shoulder epaulets
  ctx.fillStyle = '#D4A449';
  ctx.beginPath();
  ctx.arc(0, -9, 2.5, 0, Math.PI * 2);
  ctx.arc(0, 9, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Equipped weapon rendering
  if (equippedWeapon && digAnimProgress === 0) {
    const def = WEAPONS[equippedWeapon];
    if (def.kind === 'MELEE') {
      const swingAngle =
        attackAnimProgress > 0 ? -1.1 + attackAnimProgress * 2.2 : -0.35;
      ctx.save();
      ctx.rotate(swingAngle);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(6, 7);
      ctx.lineTo(equippedWeapon === 'SHADOW_SCYTHE' ? 29 : 24, 3);
      ctx.stroke();

      ctx.strokeStyle =
        equippedWeapon === 'SHADOW_SCYTHE'
          ? '#C084FC'
          : equippedWeapon === 'OBSIDIAN_BLADE'
          ? '#A855F7'
          : '#E2E8F0';
      ctx.lineWidth = equippedWeapon === 'SHADOW_SCYTHE' ? 3.4 : 2.8;
      ctx.stroke();

      if (equippedWeapon === 'SHADOW_SCYTHE') {
        ctx.strokeStyle = '#E879F9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(26, 2, 8, -0.6, 1.3);
        ctx.stroke();
      } else {
        ctx.strokeStyle = equippedWeapon === 'OBSIDIAN_BLADE' ? '#F472B6' : '#D4A449';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(8, 4);
        ctx.lineTo(10, 9);
        ctx.stroke();
      }
      ctx.restore();

      if (attackAnimProgress > 0 && attackAnimProgress < 0.85) {
        ctx.strokeStyle =
          equippedWeapon === 'SHADOW_SCYTHE'
            ? 'rgba(192, 132, 252, 0.78)'
            : 'rgba(248, 250, 252, 0.72)';
        ctx.lineWidth = 5 * (1 - attackAnimProgress);
        ctx.beginPath();
        ctx.arc(4, 0, equippedWeapon === 'SHADOW_SCYTHE' ? 44 : 36, -0.95, 0.95);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = equippedWeapon === 'MAGMA_CANNON' ? 6.5 : 4.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(6, 6);
      ctx.lineTo(
        equippedWeapon === 'MUSKET' ||
          equippedWeapon === 'STORM_TRIDENT' ||
          equippedWeapon === 'PHANTOM_REPEATER' ||
          equippedWeapon === 'ANCIENT_HARPOON'
          ? 25
          : 19,
        5
      );
      ctx.stroke();

      ctx.strokeStyle =
        equippedWeapon === 'DUAL_PISTOL'
          ? '#FDE047'
          : equippedWeapon === 'MAGMA_CANNON'
          ? '#F97316'
          : equippedWeapon === 'STORM_TRIDENT'
          ? '#38BDF8'
          : equippedWeapon === 'PHANTOM_REPEATER'
          ? '#10B981'
          : equippedWeapon === 'CRYSTAL_BLUNDERBUSS'
          ? '#C084FC'
          : equippedWeapon === 'ANCIENT_HARPOON'
          ? '#94A3B8'
          : '#854D27';
      ctx.lineWidth = equippedWeapon === 'MAGMA_CANNON' ? 4.4 : 2.8;
      ctx.stroke();

      if (equippedWeapon === 'DUAL_PISTOL') {
        ctx.beginPath();
        ctx.moveTo(6, -6);
        ctx.lineTo(18, -5);
        ctx.stroke();
      }
    }
  }

  // Shovel animation during dig
  if (digAnimProgress > 0) {
    const thrust = Math.sin(digAnimProgress * Math.PI);
    const angleSwing = -0.5 + digAnimProgress * 1.1;
    ctx.save();
    ctx.rotate(angleSwing);
    ctx.translate(thrust * 7, 0);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(2, 6);
    ctx.lineTo(22, 1);
    ctx.stroke();
    ctx.strokeStyle = '#854D27';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.fillStyle = '#CBD5E1';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(21, -3.5);
    ctx.lineTo(30, 1);
    ctx.lineTo(21, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Captain face
  ctx.fillStyle = hitFlash ? '#FEE2E2' : '#F3C692';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(2.5, 0, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Captain Tricorn Hat (crisp dark ink outline + antique brass trim + cream plume)
  ctx.fillStyle = '#4B2E19';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(9.5, 0);
  ctx.quadraticCurveTo(3, -8.5, -7.5, -9.5);
  ctx.quadraticCurveTo(-5, 0, -7.5, 9.5);
  ctx.quadraticCurveTo(3, 8.5, 9.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#D4A449';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Cream feather plume
  ctx.fillStyle = '#EFE3C8';
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(-4, -5.5, 4.5, 1.8, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
) {
  const { timeSec, camera, zoom, screenShake, islands, craters, player, boat, showWaves } = state;
  if (width <= 0 || height <= 0 || !Number.isFinite(camera.x) || !Number.isFinite(camera.y) || !Number.isFinite(zoom) || zoom <= 0) {
    ctx.fillStyle = '#0B4F6C';
    ctx.fillRect(0, 0, Math.max(1, width), Math.max(1, height));
    return;
  }

  ctx.fillStyle = '#0B4F6C';
  ctx.fillRect(0, 0, width, height);

  const shakeScale = clamp((state.screenShakeIntensity ?? 100) / 100, 0, 1);
  const effShake = screenShake * shakeScale;
  const shakeX = effShake > 0 ? (Math.random() - 0.5) * effShake * 2 : 0;
  const shakeY = effShake > 0 ? (Math.random() - 0.5) * effShake * 2 : 0;

  ctx.save();
  ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-camera.x, -camera.y);

  const halfViewW = (width / zoom) * 0.5 + 90;
  const halfViewH = (height / zoom) * 0.5 + 90;
  const viewLeft = camera.x - halfViewW;
  const viewRight = camera.x + halfViewW;
  const viewTop = camera.y - halfViewH;
  const viewBottom = camera.y + halfViewH;

  if (showWaves) {
    const step = 130;
    const startX = Math.floor((viewLeft - step) / step) * step;
    const endX = viewRight + step;
    const startY = Math.floor((viewTop - step) / step) * step;
    const endY = viewBottom + step;

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.16)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let gx = startX; gx <= endX; gx += step) {
      for (let gy = startY; gy <= endY; gy += step) {
        const offset = Math.sin((gx + gy) * 0.01 + timeSec * 1.3) * 10;
        const wx = gx + ((gy / step) % 2 === 0 ? 25 : -25);
        const wy = gy + offset;
        ctx.moveTo(wx - 17, wy);
        ctx.quadraticCurveTo(wx, wy - 5.5, wx + 17, wy);
      }
    }
    ctx.stroke();
  }

  for (const r of state.waterRipples) {
    if (r.x < viewLeft || r.x > viewRight || r.y < viewTop || r.y > viewBottom) continue;
    const a = clamp(r.alpha, 0, 1);
    ctx.strokeStyle = `rgba(241, 250, 255, ${a})`;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.radius, Math.PI + 0.2, Math.PI * 2 - 0.2);
    ctx.stroke();
  }

  // Filter strictly to islands intersecting the camera viewport
  const onScreenIslands: Island[] = [];
  const visibleIslandIds = new Set<string>();
  for (const island of islands) {
    const rPad = island.maxRadius * 1.28;
    if (
      island.centerX + rPad < viewLeft ||
      island.centerX - rPad > viewRight ||
      island.centerY + rPad < viewTop ||
      island.centerY - rPad > viewBottom
    ) {
      continue;
    }
    onScreenIslands.push(island);
    visibleIslandIds.add(island.id);

    const cached = getIslandTerrainCanvas(island);
    if (cached && cached.canvas.width > 0 && cached.canvas.height > 0) {
      try {
        ctx.drawImage(
          cached.canvas,
          island.centerX - cached.halfSize,
          island.centerY - cached.halfSize,
          cached.halfSize * 2,
          cached.halfSize * 2
        );
      } catch {
        islandTerrainCache.delete(island.id);
        paintIslandTerrain(ctx, island);
      }
    } else {
      paintIslandTerrain(ctx, island);
    }

    if (island.traderDock) {
      drawTraderDock(
        ctx,
        island.traderDock.x,
        island.traderDock.y,
        island.traderDock.angle,
        state.nearDock,
        timeSec
      );
    }
  }

  for (const crater of craters) {
    if (
      visibleIslandIds.has(crater.islandId) &&
      crater.x >= viewLeft &&
      crater.x <= viewRight &&
      crater.y >= viewTop &&
      crater.y <= viewBottom
    ) {
      drawDugCrater(ctx, crater);
    }
  }

  if (!player.isSailing && player.canDig && player.digTarget) {
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(124, 84, 48, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(player.digTarget.x, player.digTarget.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of state.particles) {
    if (p.type !== 'WAKE') continue;
    if (p.x < viewLeft || p.x > viewRight || p.y < viewTop || p.y > viewBottom) continue;
    ctx.globalAlpha = clamp(p.alpha, 0, 1);
    if (p.angle !== undefined && p.wakeKind) {
      const ageRatio = 1 - clamp(p.life / Math.max(0.01, p.maxLife), 0, 1);
      const span = p.size * (1.15 + ageRatio * 0.65);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.strokeStyle = p.color;
      ctx.lineCap = 'round';
      if (p.wakeKind === 'RAFT') {
        ctx.lineWidth = Math.max(1.4, p.size * 0.32);
        ctx.beginPath();
        ctx.moveTo(0, -span * 1.15);
        ctx.quadraticCurveTo(-p.size * 0.45, 0, 0, span * 1.15);
        ctx.stroke();
      } else if (p.wakeKind === 'SLOOP') {
        ctx.lineWidth = Math.max(1.4, p.size * 0.3);
        ctx.beginPath();
        ctx.moveTo(p.size * 0.4, 0);
        ctx.lineTo(-p.size * 0.75, -span * 0.92);
        ctx.moveTo(p.size * 0.4, 0);
        ctx.lineTo(-p.size * 0.75, span * 0.92);
        ctx.stroke();
      } else {
        ctx.lineWidth = Math.max(1.7, p.size * 0.32);
        ctx.beginPath();
        ctx.moveTo(p.size * 0.5, 0);
        ctx.quadraticCurveTo(-p.size * 0.25, -span * 0.72, -p.size * 0.95, -span * 1.1);
        ctx.moveTo(p.size * 0.5, 0);
        ctx.quadraticCurveTo(-p.size * 0.25, span * 0.72, -p.size * 0.95, span * 1.1);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Landmarks: Temples, Watchtowers, Small Villages & Command Forts
  for (const island of onScreenIslands) {
    for (const lm of island.landmarks) {
      if (
        lm.x + 80 < viewLeft ||
        lm.x - 80 > viewRight ||
        lm.y + 80 < viewTop ||
        lm.y - 80 > viewBottom
      ) {
        continue;
      }
      drawLandmark(ctx, lm, timeSec);
    }
    drawFortFlag(
      ctx,
      island,
      state.kingdom,
      state.fortCapture,
      timeSec,
      state.onlineIslandOwners?.[island.id],
      Boolean(state.onlineIslandOwners)
    );
    if (island.fortPos && state.fortTurretIslandIds?.has(island.id)) {
      ctx.save();
      ctx.translate(island.fortPos.x, island.fortPos.y);
      ctx.strokeStyle = '#38BDF8';
      ctx.fillStyle = '#0F172A';
      ctx.lineWidth = 2;
      for (let t = 0; t < 3; t++) {
        const ta = timeSec * 0.6 + (t * Math.PI * 2) / 3;
        const tx = Math.cos(ta) * 34;
        const ty = Math.sin(ta) * 34;
        ctx.beginPath();
        ctx.arc(tx, ty, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#FBBF24';
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + Math.cos(ta) * 10, ty + Math.sin(ta) * 10);
        ctx.stroke();
        ctx.strokeStyle = '#38BDF8';
      }
      ctx.restore();
    }
  }

  // Unharvested Resource Nodes (Wood & Iron)
  for (const island of onScreenIslands) {
    for (const rn of island.resourceNodes ?? []) {
      if (
        state.harvestedNodeIds?.has(rn.id) ||
        rn.x < viewLeft ||
        rn.x > viewRight ||
        rn.y < viewTop ||
        rn.y > viewBottom
      ) {
        continue;
      }
      ctx.save();
      ctx.translate(rn.x, rn.y);
      if (rn.kind === 'WOOD') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.ellipse(2, 4, 13, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#78350F';
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-11, -6, 22, 6, 2);
        ctx.roundRect(-9, 1, 20, 6, 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(-9, -3, 2.2, 0, Math.PI * 2);
        ctx.arc(9, 4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.beginPath();
        ctx.ellipse(2, 4, 13, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-11, 5);
        ctx.lineTo(-7, -8);
        ctx.lineTo(4, -10);
        ctx.lineTo(12, 2);
        ctx.lineTo(5, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(-2, -3, 2.6, 0, Math.PI * 2);
        ctx.arc(5, 1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Uncollected Weapon Pickups
  for (const island of onScreenIslands) {
    for (const wp of island.weaponPickups) {
      if (
        !state.collectedPickupIds.has(wp.id) &&
        wp.x >= viewLeft &&
        wp.x <= viewRight &&
        wp.y >= viewTop &&
        wp.y <= viewBottom
      ) {
        drawWeaponPickup(ctx, wp, timeSec);
      }
    }
  }

  // Sea Hazards (Naval Mines & Floating Supply Barrels)
  if (state.hazards && state.hazards.length > 0) {
    for (const hz of state.hazards) {
      if (hz.x < viewLeft || hz.x > viewRight || hz.y < viewTop || hz.y > viewBottom) continue;
      const bob = Math.sin(timeSec * 3.1 + hz.bobOffset) * 2.2;
      ctx.save();
      ctx.translate(hz.x, hz.y + bob);
      if (hz.kind === 'MINE') {
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.38)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, hz.radius + 4 + Math.sin(timeSec * 5) * 2, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const sa = (k / 6) * Math.PI * 2 + timeSec * 0.4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(sa) * 9, Math.sin(sa) * 9);
          ctx.lineTo(Math.cos(sa) * 14, Math.sin(sa) * 14);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = '#92400E';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 10, 7, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Floating ocean loot & land drops
  for (const loot of state.floatingLoot) {
    if (loot.x < viewLeft || loot.x > viewRight || loot.y < viewTop || loot.y > viewBottom) {
      continue;
    }
    const bob = Math.sin(timeSec * 3.5 + loot.bobOffset) * 2.5;
    ctx.save();
    ctx.translate(loot.x, loot.y + bob);

    if (loot.kind === 'CASTAWAY_MAP') {
      const shimmer = 19 + Math.sin(timeSec * 5) * 3;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, shimmer, 0, Math.PI * 2);
      ctx.stroke();

      // Small drifting wooden raft + parchment map bottle
      ctx.fillStyle = '#78350F';
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-12, -9, 24, 18, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FEF3C7';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-6, -5, 12, 10, 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(5, -4, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (loot.healHp) {
      const shimmer = 16 + Math.sin(timeSec * 4) * 2.5;
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, shimmer, 0, Math.PI * 2);
      ctx.stroke();

      // Supply crate with diagonal plank brace
      ctx.fillStyle = '#855129';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-9, -9, 18, 18, 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#5C3818';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-7, -7);
      ctx.lineTo(7, 7);
      ctx.stroke();

      ctx.fillStyle = '#34D399';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const shimmer = 16 + Math.sin(timeSec * 4) * 2.5;
      ctx.strokeStyle = 'rgba(234, 185, 74, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, shimmer, 0, Math.PI * 2);
      ctx.stroke();

      // Wooden loot barrel with iron bands (matches vector_ships_sheet)
      ctx.fillStyle = '#9A602E';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.5, 10.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7.2, -4.5);
      ctx.lineTo(7.2, -4.5);
      ctx.moveTo(-7.2, 4.5);
      ctx.lineTo(7.2, 4.5);
      ctx.stroke();

      ctx.fillStyle = '#EAB94A';
      ctx.beginPath();
      ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Count visible land units first so we can auto-switch to fast sprite-swarm rendering
  const visibleIslandEnemies: IslandEnemy[] = [];
  for (let i = 0; i < state.islandEnemies.length; i++) {
    const ie = state.islandEnemies[i];
    if (ie.x < viewLeft || ie.x > viewRight || ie.y < viewTop || ie.y > viewBottom) continue;
    visibleIslandEnemies.push(ie);
  }

  const visibleAllySoldiers: AllySoldier[] = [];
  if (!player.isSailing) {
    for (let i = 0; i < state.allySoldiers.length; i++) {
      const sol = state.allySoldiers[i];
      if (sol.x < viewLeft || sol.x > viewRight || sol.y < viewTop || sol.y > viewBottom) continue;
      visibleAllySoldiers.push(sol);
    }
  }

  let remoteVisibleSoldiersCount = 0;
  if (state.remotePlayers && state.remotePlayers.length > 0) {
    for (let rpi = 0; rpi < state.remotePlayers.length; rpi++) {
      const rp = state.remotePlayers[rpi];
      if (!rp.connected || rp.isSailing || !rp.soldiers) continue;
      remoteVisibleSoldiersCount += rp.soldiers.length;
    }
  }

  const totalVisibleSoldiers =
    visibleIslandEnemies.length + visibleAllySoldiers.length + remoteVisibleSoldiersCount;
  const effectiveLod: RenderLod =
    state.renderLod === 'ULTRA_SWARM' || totalVisibleSoldiers > 180
      ? 'ULTRA_SWARM'
      : state.renderLod === 'SPRITE_SWARM' || totalVisibleSoldiers > 50
      ? 'SPRITE_SWARM'
      : 'FULL';

  const nowMsCached = timeSec * 1000;
  const drawSize = UNIT_SPRITE_HALF * 2;

  // Island Enemies & Coordinated Squads (viewport culled + Sprite-Atlas Swarm LOD)
  if (effectiveLod === 'FULL') {
    for (let i = 0; i < visibleIslandEnemies.length; i++) {
      drawIslandEnemy(ctx, visibleIslandEnemies[i], timeSec);
    }
  } else {
    const showHalos = effectiveLod === 'SPRITE_SWARM';
    for (let i = 0; i < visibleIslandEnemies.length; i++) {
      const ie = visibleIslandEnemies[i];
      const isFlashing = nowMsCached - ie.hitFlashTime < 120;
      const sprite = getIslandEnemySprite(
        ie.tier,
        ie.combatStyle,
        ie.squadColor,
        ie.role === 'LEADER',
        isFlashing
      );

      ctx.save();
      ctx.translate(ie.x, ie.y);
      if (showHalos && ie.squadId) {
        ctx.strokeStyle = ie.squadColor;
        ctx.globalAlpha = ie.alerted ? 0.55 : 0.25;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.rotate(ie.angle);
      ctx.drawImage(sprite, -UNIT_SPRITE_HALF, -UNIT_SPRITE_HALF, drawSize, drawSize);
      ctx.restore();

      const showHp = effectiveLod === 'ULTRA_SWARM' ? ie.hp < ie.maxHp : ie.alerted || ie.hp < ie.maxHp;
      if (showHp) {
        const bw = 28;
        const bh = 4;
        const bx = ie.x - 14;
        const by = ie.y - 21;
        ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
        ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
        ctx.fillStyle = ie.squadId ? ie.squadColor : '#EF4444';
        ctx.fillRect(bx, by, bw * clamp(ie.hp / ie.maxHp, 0, 1), bh);
      }
    }
  }

  // Allied Recruited Soldiers (when on land, viewport culled + Sprite-Atlas Swarm LOD)
  const playerFactionDisplay = getFactionDisplay('PLAYER', state.kingdom);
  const soldierAbilityActive = Boolean(state.abilityActive);
  if (!player.isSailing && visibleAllySoldiers.length > 0) {
    if (effectiveLod === 'FULL') {
      for (let i = 0; i < visibleAllySoldiers.length; i++) {
        drawAllySoldier(
          ctx,
          visibleAllySoldiers[i],
          playerFactionDisplay.color,
          timeSec,
          soldierAbilityActive
        );
      }
    } else {
      const showHalos = effectiveLod === 'SPRITE_SWARM';
      for (let i = 0; i < visibleAllySoldiers.length; i++) {
        const sol = visibleAllySoldiers[i];
        const isFlashing = nowMsCached - sol.hitFlashTime < 120;
        const sprite = getAllySoldierSprite(sol.type, playerFactionDisplay.color, isFlashing);

        ctx.save();
        ctx.translate(sol.x, sol.y);
        if (soldierAbilityActive) {
          ctx.strokeStyle =
            sol.type === 'SWORDSMAN'
              ? '#38BDF8'
              : sol.type === 'HEAVY_GUARD'
              ? '#FBBF24'
              : '#FB923C';
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 15, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else if (showHalos) {
          ctx.strokeStyle = playerFactionDisplay.color;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.rotate(sol.angle);
        ctx.drawImage(sprite, -UNIT_SPRITE_HALF, -UNIT_SPRITE_HALF, drawSize, drawSize);
        ctx.restore();

        if (sol.hp < sol.maxHp) {
          const bw = 24;
          const bh = 3.5;
          const bx = sol.x - 12;
          const by = sol.y - 19;
          ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
          ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
          ctx.fillStyle = playerFactionDisplay.color;
          ctx.fillRect(bx, by, bw * clamp(sol.hp / sol.maxHp, 0, 1), bh);
        }
      }
    }
  }

  // Enemy Pirate/Nation Ships
  for (const enemy of state.enemies) {
    if (enemy.x < viewLeft || enemy.x > viewRight || enemy.y < viewTop || enemy.y > viewBottom) {
      continue;
    }
    drawEnemyShip(ctx, enemy, timeSec);
  }

  // Allied Escort Warships (use sprite atlas when fleet >= 14 or Swarm LOD)
  const useShipSprites = effectiveLod !== 'FULL' || state.allyShips.length >= 14;
  const shipDrawSize = SHIP_SPRITE_HALF * 2;
  for (const allyShip of state.allyShips) {
    if (
      allyShip.x < viewLeft ||
      allyShip.x > viewRight ||
      allyShip.y < viewTop ||
      allyShip.y > viewBottom
    ) {
      continue;
    }
    if (!useShipSprites) {
      drawAllyShip(
        ctx,
        allyShip,
        playerFactionDisplay.color,
        playerFactionDisplay.sailColor,
        timeSec
      );
    } else {
      const isFlashing = nowMsCached - allyShip.hitFlashTime < 120;
      const sprite = getAllyShipSprite(
        playerFactionDisplay.color,
        playerFactionDisplay.sailColor,
        isFlashing
      );
      ctx.save();
      ctx.translate(allyShip.x, allyShip.y);
      ctx.rotate(allyShip.angle);
      ctx.drawImage(sprite, -SHIP_SPRITE_HALF, -SHIP_SPRITE_HALF, shipDrawSize, shipDrawSize);
      ctx.restore();

      if (allyShip.hp < allyShip.maxHp) {
        const barW = 40;
        const barH = 4;
        const bx = allyShip.x - 20;
        const by = allyShip.y - 32;
        ctx.fillStyle = 'rgba(7, 25, 36, 0.8)';
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        ctx.fillStyle = playerFactionDisplay.color;
        ctx.fillRect(bx, by, barW * clamp(allyShip.hp / allyShip.maxHp, 0, 1), barH);
      }
    }
  }

  // Remote Online Players (Escort Warships + Land Armies + Boats + On-Foot Characters + Nameplates)
  if (state.remotePlayers && state.remotePlayers.length > 0) {
    for (const rp of state.remotePlayers) {
      if (!rp.connected) continue;
      const rpColor = rp.bannerColor || '#38BDF8';
      const isAtWarWithRp = Boolean(state.onlineAtWarPlayerIds?.has(rp.id));

      // Draw remote player's escort warships
      if (rp.ships && rp.ships.length > 0) {
        const useRemoteShipSprites = effectiveLod !== 'FULL' || rp.ships.length >= 10;
        for (let shi = 0; shi < rp.ships.length; shi++) {
          const sh = rp.ships[shi];
          if (sh.x < viewLeft || sh.x > viewRight || sh.y < viewTop || sh.y > viewBottom) continue;
          if (!useRemoteShipSprites) {
            drawAllyShip(
              ctx,
              {
                id: sh.id,
                name: rp.name,
                x: sh.x,
                y: sh.y,
                angle: sh.angle,
                hp: sh.hp,
                maxHp: sh.maxHp,
                lastFireTime: 0,
                hitFlashTime: -1000,
                slotIndex: shi,
              },
              rpColor,
              rpColor,
              timeSec
            );
          } else {
            const shipSprite = getAllyShipSprite(rpColor, rpColor, false);
            ctx.save();
            ctx.translate(sh.x, sh.y);
            ctx.rotate(sh.angle);
            ctx.drawImage(shipSprite, -SHIP_SPRITE_HALF, -SHIP_SPRITE_HALF, shipDrawSize, shipDrawSize);
            ctx.restore();
            if (sh.hp < sh.maxHp) {
              const barW = 40;
              const barH = 4;
              const bx = sh.x - 20;
              const by = sh.y - 32;
              ctx.fillStyle = 'rgba(7, 25, 36, 0.8)';
              ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
              ctx.fillStyle = rpColor;
              ctx.fillRect(bx, by, barW * clamp(sh.hp / Math.max(1, sh.maxHp), 0, 1), barH);
            }
          }
        }
      }

      // Draw remote player's land army when disembarked
      if (!rp.isSailing && rp.soldiers && rp.soldiers.length > 0) {
        const showHalos = effectiveLod !== 'ULTRA_SWARM';
        for (let si = 0; si < rp.soldiers.length; si++) {
          const rsol = rp.soldiers[si];
          if (rsol.x < viewLeft || rsol.x > viewRight || rsol.y < viewTop || rsol.y > viewBottom) {
            continue;
          }
          if (effectiveLod === 'FULL') {
            drawAllySoldier(
              ctx,
              {
                id: rsol.id,
                type: rsol.type,
                x: rsol.x,
                y: rsol.y,
                angle: rsol.angle,
                hp: rsol.hp,
                maxHp: rsol.maxHp,
                lastAttackTime: 0,
                hitFlashTime: -1000,
                walkPhase: timeSec * 4 + si * 0.5,
                attackSwingTime: rsol.swinging ? nowMsCached - 60 : 0,
              },
              rpColor,
              timeSec
            );
          } else {
            const solSprite = getAllySoldierSprite(rsol.type, rpColor, false);
            ctx.save();
            ctx.translate(rsol.x, rsol.y);
            if (showHalos) {
              ctx.strokeStyle = rpColor;
              ctx.globalAlpha = 0.45;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
            ctx.rotate(rsol.angle);
            ctx.drawImage(solSprite, -UNIT_SPRITE_HALF, -UNIT_SPRITE_HALF, drawSize, drawSize);
            ctx.restore();

            if (rsol.hp < rsol.maxHp) {
              const bw = 24;
              const bh = 3.5;
              const bx = rsol.x - 12;
              const by = rsol.y - 19;
              ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
              ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
              ctx.fillStyle = rpColor;
              ctx.fillRect(bx, by, bw * clamp(rsol.hp / Math.max(1, rsol.maxHp), 0, 1), bh);
            }
          }
        }
      }

      const rx = rp.isSailing ? rp.boatX : rp.x;
      const ry = rp.isSailing ? rp.boatY : rp.y;
      if (rx < viewLeft - 120 || rx > viewRight + 120 || ry < viewTop - 120 || ry > viewBottom + 120) {
        continue;
      }

      // Draw remote player's boat
      drawBoat(
        ctx,
        rp.boatX,
        rp.boatY,
        rp.boatAngle,
        rp.isSailing,
        rp.speedRatio,
        rp.boatLevel,
        Math.min(4, 1 + Math.floor((rp.boatLevel - 1) / 2)),
        rp.hitFlash,
        false,
        timeSec
      );

      // Draw remote player on land or helmsman tricorn cap
      if (!rp.isSailing) {
        drawPlayer(
          ctx,
          rp.x,
          rp.y,
          rp.angle,
          rp.walkPhase,
          rp.digAnimProgress,
          rp.attackAnimProgress,
          rp.equippedWeapon,
          rp.hitFlash,
          rpColor
        );
      } else {
        ctx.save();
        ctx.translate(rp.boatX - Math.cos(rp.boatAngle) * 8, rp.boatY - Math.sin(rp.boatAngle) * 8);
        ctx.rotate(rp.boatAngle);
        ctx.fillStyle = rpColor;
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#4B2E19';
        ctx.beginPath();
        ctx.moveTo(6.5, 0);
        ctx.lineTo(-5.5, -6.5);
        ctx.lineTo(-4, 0);
        ctx.lineTo(-5.5, 6.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Nameplate & Banner Dot
      const labelY = rp.isSailing ? rp.boatY - 38 : rp.y - 28;
      const labelX = rp.isSailing ? rp.boatX : rp.x;
      ctx.save();
      ctx.font = '700 12px "Outfit", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = isAtWarWithRp ? 'rgba(127, 29, 29, 0.95)' : 'rgba(7, 25, 36, 0.9)';
      const baseTag = rp.kingdomFounded ? `${rp.name} · ${rp.kingdomName}` : rp.name;
      const tag = isAtWarWithRp ? `⚔ ${baseTag}` : baseTag;
      ctx.strokeText(tag, labelX, labelY);
      ctx.fillStyle = isAtWarWithRp ? '#FCA5A5' : rpColor || '#FDE68A';
      ctx.fillText(tag, labelX, labelY);

      // Remote HP bar if damaged
      const curHp = rp.isSailing ? rp.boatHp : rp.playerHp;
      const maxHp = rp.isSailing ? rp.maxBoatHp : 100;
      if (curHp < maxHp) {
        const bw = 36;
        const bh = 4;
        ctx.fillStyle = 'rgba(7, 25, 36, 0.85)';
        ctx.fillRect(labelX - bw / 2 - 1, labelY + 5, bw + 2, bh + 2);
        ctx.fillStyle = isAtWarWithRp ? '#EF4444' : rpColor || '#34D399';
        ctx.fillRect(labelX - bw / 2, labelY + 6, bw * clamp(curHp / Math.max(1, maxHp), 0, 1), bh);
      }
      ctx.restore();
    }
  }

  // Player Boat
  drawBoat(
    ctx,
    boat.x,
    boat.y,
    boat.angle,
    player.isSailing,
    boat.speedRatio,
    boat.boatLevel,
    boat.cannonCountPerSide,
    boat.hitFlash,
    state.nearBoat,
    timeSec
  );

  // Player
  if (!player.isSailing) {
    drawPlayer(
      ctx,
      player.x,
      player.y,
      player.angle,
      player.walkPhase,
      player.digAnimProgress,
      player.attackAnimProgress,
      player.equippedWeapon,
      player.hitFlash
    );
  } else {
    ctx.save();
    ctx.translate(boat.x - Math.cos(boat.angle) * 8, boat.y - Math.sin(boat.angle) * 8);
    ctx.rotate(boat.angle);
    ctx.fillStyle = '#1E3A5F';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4B2E19';
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-5.5, -6.8);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-5.5, 6.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#D4A449';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Active Pet Companion (ink-outlined vector style matching vector_characters_sheet)
  if (state.activePet) {
    const baseX = player.isSailing ? boat.x : player.x;
    const baseY = player.isSailing ? boat.y : player.y;
    const baseAngle = player.isSailing ? boat.angle : player.angle;
    ctx.save();
    if (state.activePet === 'PARROT') {
      const orbitA = timeSec * 2.4;
      const px = baseX + Math.cos(orbitA) * 26;
      const py = baseY + Math.sin(orbitA) * 22 - 14;
      ctx.translate(px, py);
      ctx.rotate(orbitA + Math.PI * 0.5);
      const wing = Math.sin(timeSec * 14) * 5;
      ctx.fillStyle = '#22C55E';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-1, -3);
      ctx.lineTo(-6, -10 - wing);
      ctx.lineTo(3, -3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-1, 3);
      ctx.lineTo(-6, 10 + wing);
      ctx.lineTo(3, 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(6, -1.5);
      ctx.lineTo(9.5, 0);
      ctx.lineTo(6, 1.5);
      ctx.closePath();
      ctx.fill();
    } else if (state.activePet === 'MONKEY') {
      const px = baseX - Math.cos(baseAngle) * 22 + Math.cos(timeSec * 3) * 3;
      const py = baseY - Math.sin(baseAngle) * 22 + Math.sin(timeSec * 3) * 3;
      ctx.translate(px, py);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.fillStyle = '#9A602E';
      ctx.beginPath();
      ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F3C692';
      ctx.beginPath();
      ctx.arc(2, 0, 3.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (state.activePet === 'TURTLE') {
      const px = baseX + Math.cos(baseAngle + 2.2) * 26;
      const py = baseY + Math.sin(baseAngle + 2.2) * 26;
      ctx.translate(px, py);
      ctx.fillStyle = '#1B6A47';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.2, 6.4, baseAngle, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D4A449';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Fishing Line & Bobber
  if (state.fishingState?.active) {
    const fx = state.fishingState.x;
    const fy = state.fishingState.y;
    const rodX = player.isSailing ? boat.x : player.x;
    const rodY = player.isSailing ? boat.y : player.y;
    ctx.save();
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(rodX, rodY);
    ctx.lineTo(fx, fy);
    ctx.stroke();

    const rippleR = state.fishingState.bite
      ? 12 + Math.sin(timeSec * 16) * 5
      : 7 + Math.sin(timeSec * 4) * 2;
    ctx.strokeStyle = state.fishingState.bite ? '#FDE047' : 'rgba(125, 211, 252, 0.7)';
    ctx.lineWidth = state.fishingState.bite ? 2.6 : 1.5;
    ctx.beginPath();
    ctx.arc(fx, fy, rippleR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = state.fishingState.bite ? '#F59E0B' : '#EF4444';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(fx, fy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Palm trees (cached sprites + viewport culled)
  for (const island of onScreenIslands) {
    for (const palm of island.palms) {
      if (palm.x < viewLeft || palm.x > viewRight || palm.y < viewTop || palm.y > viewBottom) {
        continue;
      }
      drawPalmTree(
        ctx,
        palm.x,
        palm.y,
        palm.scale,
        palm.rotation,
        palm.frondCount,
        palm.swayOffset,
        palm.hasCoconuts,
        timeSec
      );
    }
  }

  // 2.5D Particles (fast rect batching in Swarm LOD)
  const skipParticleShadow = effectiveLod !== 'FULL';
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    if (p.type === 'WAKE') continue;
    if (p.x < viewLeft || p.x > viewRight || p.y < viewTop || p.y > viewBottom) continue;
    const z = p.z ?? 0;
    if (!skipParticleShadow && z > 1) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
      ctx.globalAlpha = clamp(p.alpha * 0.6, 0, 1);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.8, p.size * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = p.color;
    ctx.globalAlpha = clamp(p.alpha, 0, 1);
    if (effectiveLod !== 'FULL' && p.size <= 4.2) {
      const s = p.size * 1.7;
      ctx.fillRect(p.x - p.size * 0.85, p.y - z - p.size * 0.85, s, s);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y - z, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Land Projectiles (Player & Enemy bullets/darts & Grenadier shells)
  for (const lp of state.landProjectiles) {
    if (lp.x < viewLeft || lp.x > viewRight || lp.y < viewTop || lp.y > viewBottom) continue;
    if (lp.splashRadius) {
      ctx.fillStyle = '#1E293B';
      ctx.strokeStyle = '#FB923C';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 5.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(lp.x - 1.5, lp.y - 1.5, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = lp.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(lp.x, lp.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Cannonballs
  for (const cb of state.cannonballs) {
    if (cb.x < viewLeft || cb.x > viewRight || cb.y < viewTop || cb.y > viewBottom) continue;
    ctx.fillStyle = 'rgba(7, 25, 36, 0.36)';
    ctx.beginPath();
    ctx.ellipse(cb.x, cb.y, 4.6, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const cy = cb.y - Math.max(0, cb.z);
    ctx.fillStyle = cb.owner === 'PLAYER' ? '#2B3544' : '#4C1D1D';
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cb.x, cy, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = cb.owner === 'PLAYER' ? '#94A3B8' : '#F87171';
    ctx.beginPath();
    ctx.arc(cb.x - 1.5, cy - 1.5, 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Online Authoritative Projectiles
  if (state.onlineProjectiles && state.onlineProjectiles.length > 0) {
    for (const op of state.onlineProjectiles) {
      if (op.x < viewLeft || op.x > viewRight || op.y < viewTop || op.y > viewBottom) continue;
      if (op.kind === 'CANNON') {
        ctx.fillStyle = 'rgba(7, 25, 36, 0.32)';
        ctx.beginPath();
        ctx.ellipse(op.x, op.y, 4.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = op.color || '#F59E0B';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(op.x, op.y - Math.max(0, op.z), 4.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = op.color || '#FDE047';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(op.x, op.y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // Tactical War Cry / Shield Wall Aura
  const nowMs = performance.now();
  if (state.abilityAuraUntilMs && nowMs < state.abilityAuraUntilMs) {
    const remRatio = clamp((state.abilityAuraUntilMs - nowMs) / 6000, 0, 1);
    const ax = player.isSailing ? boat.x : player.x;
    const ay = player.isSailing ? boat.y : player.y;
    const auraR = (player.isSailing ? 75 : 58) + Math.sin(timeSec * 8) * 5;
    ctx.save();
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.35 + remRatio * 0.45})`;
    ctx.fillStyle = `rgba(16, 185, 129, ${0.08 + remRatio * 0.08})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Radar Pulses
  const activeHeatPalette = state.colorblindMode ? HEAT_COLORS_CB : HEAT_COLORS;
  for (const pulse of state.radarPulses) {
    const progress = (nowMs - pulse.startTime) / 900;
    if (progress < 0 || progress > 1) continue;
    const radius = 24 + progress * pulse.maxRadius;
    const alpha = (1 - progress) * 0.85;
    const color = activeHeatPalette[pulse.heat];

    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4 - progress * 2;
    if (state.colorblindMode) {
      if (pulse.heat === 'COOL') ctx.setLineDash([10, 6]);
      else if (pulse.heat === 'COLD' || pulse.heat === 'NONE') ctx.setLineDash([4, 8]);
    }
    ctx.beginPath();
    ctx.arc(pulse.x, pulse.y, radius, 0, Math.PI * 2);
    ctx.stroke();

    if (state.colorblindMode && pulse.heat === 'HOT') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, Math.max(8, radius * 0.72), 0, Math.PI * 2);
      ctx.stroke();
    }

    if (pulse.showDirection && pulse.targetAngle !== null) {
      ctx.setLineDash([]);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, Math.min(radius, 95), pulse.targetAngle - 0.32, pulse.targetAngle + 0.32);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Floating Texts (skip heavy strokeText pass under Swarm LOD)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 15px "Outfit", system-ui, sans-serif';
  if (effectiveLod === 'FULL') {
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(7, 30, 42, 0.85)';
    for (const ft of state.floatingTexts) {
      if (ft.x < viewLeft || ft.x > viewRight || ft.y < viewTop || ft.y > viewBottom) continue;
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
  } else {
    for (const ft of state.floatingTexts) {
      if (ft.x < viewLeft || ft.x > viewRight || ft.y < viewTop || ft.y > viewBottom) continue;
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillStyle = 'rgba(7, 25, 36, 0.88)';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1.2);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
  }
  ctx.globalAlpha = 1;

  // Floating Online Emote Speech Bubbles
  if (state.activeEmotes && state.activeEmotes.length > 0) {
    for (const em of state.activeEmotes) {
      if (em.x < viewLeft || em.x > viewRight || em.y < viewTop || em.y > viewBottom) continue;
      ctx.save();
      ctx.globalAlpha = clamp(em.alpha, 0, 1);
      ctx.fillStyle = 'rgba(15, 41, 54, 0.94)';
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(em.x - 18, em.y - 68, 36, 30, 10);
      ctx.fill();
      ctx.stroke();

      ctx.font = '18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(em.emote, em.x, em.y - 52);
      ctx.restore();
    }
  }

  if (state.mapWaypoint) {
    const wp = state.mapWaypoint;
    const pulse = 18 + Math.sin(timeSec * 4.5) * 4;
    ctx.save();
    ctx.translate(wp.x, wp.y);
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, pulse, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, pulse * 1.45, 0, Math.PI * 2);
    ctx.stroke();

    // Flag / Pin post
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -24);
    ctx.stroke();

    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(16, -18 + Math.sin(timeSec * 5) * 1.5);
    ctx.lineTo(0, -11);
    ctx.closePath();
    ctx.fill();

    ctx.font = '700 11px "Outfit", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
    ctx.strokeText(wp.label, 0, -31);
    ctx.fillStyle = '#FDA4AF';
    ctx.fillText(wp.label, 0, -31);
    ctx.restore();
  }

  if (state.interactionHint) {
    const hint = state.interactionHint;
    ctx.save();
    ctx.font = '700 12px "Outfit", system-ui, sans-serif';
    const w = ctx.measureText(hint.label).width + 20;
    ctx.fillStyle = 'rgba(15, 41, 54, 0.94)';
    ctx.strokeStyle = hint.color || '#FBBF24';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(hint.x - w / 2, hint.y - 44, w, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hint.label, hint.x, hint.y - 32);
    ctx.restore();
  }

  ctx.restore();

  // Day/Night & Seasonal Atmospheric Lighting + Lantern Glows (screen space)
  const darkness = state.worldCycle?.darknessAlpha ?? 0;
  if (darkness > 0.02) {
    ctx.save();
    ctx.fillStyle = state.worldCycle?.tintColor || `rgba(7, 20, 44, ${darkness})`;
    ctx.fillRect(0, 0, width, height);

    ctx.globalCompositeOperation = 'lighter';
    const drawLanternGlow = (worldX: number, worldY: number, worldR: number, strength = 1) => {
      const lx = width / 2 + (worldX - camera.x) * zoom;
      const ly = height / 2 + (worldY - camera.y) * zoom;
      const lr = worldR * zoom;
      if (lx + lr < 0 || lx - lr > width || ly + lr < 0 || ly - lr > height) return;
      const g = ctx.createRadialGradient(lx, ly, Math.max(4, lr * 0.06), lx, ly, lr);
      g.addColorStop(0, `rgba(253, 224, 71, ${(darkness * 0.44 * strength).toFixed(3)})`);
      g.addColorStop(0.45, `rgba(251, 146, 60, ${(darkness * 0.16 * strength).toFixed(3)})`);
      g.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lx, ly, lr, 0, Math.PI * 2);
      ctx.fill();
    };

    // Warm lantern glow centered around player/boat
    const focusX = player.isSailing ? boat.x : player.x;
    const focusY = player.isSailing ? boat.y : player.y;
    drawLanternGlow(focusX, focusY, 240, 1);

    // Glows around visible Trader Docks, Lighthouses, and Trading Posts
    for (const isl of onScreenIslands) {
      if (isl.traderDock) {
        drawLanternGlow(isl.traderDock.x, isl.traderDock.y, 175, 0.85);
      }
      if (isl.landmarks) {
        for (const lm of isl.landmarks) {
          if (lm.type === 'LIGHTHOUSE' || lm.type === 'TRADING_POST') {
            drawLanternGlow(lm.x, lm.y, lm.type === 'LIGHTHOUSE' ? 230 : 140, 0.9);
          }
        }
      }
    }
    ctx.restore();
  }

  // Dynamic World Event Weather Overlays (Storm rain streaks or Tropical Fog)
  if (state.activeWorldEventType === 'STORM') {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const dropCount = 75;
    for (let i = 0; i < dropCount; i++) {
      const rx = ((i * 173 + timeSec * 520) % (width + 120)) - 60;
      const ry = ((i * 257 + timeSec * 820) % (height + 120)) - 60;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 26);
    }
    ctx.stroke();
    ctx.restore();
  } else if (state.activeWorldEventType === 'FOG') {
    ctx.save();
    const fogGrad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.18,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    fogGrad.addColorStop(0, 'rgba(226, 232, 240, 0.04)');
    fogGrad.addColorStop(1, 'rgba(203, 213, 225, 0.34)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (state.homeIsland) {
    drawHomeIslandCompass(ctx, width, height, state);
  }
  if (state.mapWaypoint) {
    drawMapWaypointCompass(ctx, width, height, state);
  }
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  r: number
) {
  const x = cx - w / 2;
  const y = cy - h / 2;
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawHomeIslandCompass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
) {
  const home = state.homeIsland;
  if (!home || width <= 0 || height <= 0) return;

  const { camera, zoom, timeSec } = state;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const sx = cx + (home.x - camera.x) * zoom;
  const sy = cy + (home.y - camera.y) * zoom;

  // Hide while the home island is still visibly on-screen; fade in smoothly as it exits view
  const onScreenMargin = home.radius * zoom * 0.35;
  const overLeft = Math.max(0, -onScreenMargin - sx);
  const overRight = Math.max(0, sx - (width + onScreenMargin));
  const overTop = Math.max(0, -onScreenMargin - sy);
  const overBottom = Math.max(0, sy - (height + onScreenMargin));
  const maxOver = Math.max(overLeft, overRight, overTop, overBottom);
  if (maxOver <= 0) return;

  const fadeAlpha = clamp(maxOver / 80, 0.25, 1);

  const dx = sx - cx;
  const dy = sy - cy;
  const screenDist = Math.hypot(dx, dy);
  if (screenDist < 1) return;
  const ux = dx / screenDist;
  const uy = dy / screenDist;

  const isCompact = width < 640 || height < 500;
  const padX = isCompact ? 38 : 54;
  const padY = isCompact ? 42 : 56;
  const rx = Math.max(48, cx - padX);
  const ry = Math.max(40, cy - padY);

  // Project onto a rounded squircle perimeter (p = 3.2) so corners curve naturally
  const denom = Math.pow(
    Math.pow(Math.abs(ux) / rx, 3.2) + Math.pow(Math.abs(uy) / ry, 3.2),
    1 / 3.2
  );
  const t = denom > 0 ? 1 / denom : 0;
  let px = cx + ux * t;
  let py = cy + uy * t;

  // Keep clear of the 4 corner HUD zones (prefer live solved HUD bounds when provided)
  const sz = state.hudSafeZones;
  const tlRight = sz ? sz.tlRight : isCompact ? 185 : 230;
  const tlBottom = sz ? sz.tlBottom : isCompact ? 115 : 140;
  if (px < tlRight && py < tlBottom) {
    if (Math.abs(uy) > Math.abs(ux)) px = tlRight;
    else py = tlBottom;
  }

  const trLeft = sz ? sz.trLeft : width - (isCompact ? 205 : 370);
  const trBottom = sz ? sz.trBottom : isCompact ? 68 : 82;
  if (px > trLeft && py < trBottom) {
    if (Math.abs(uy) > Math.abs(ux)) px = trLeft;
    else py = trBottom;
  }

  if (sz) {
    if (px < sz.blRight && py > sz.blTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = sz.blRight;
      else py = sz.blTop;
    }
    if (px > sz.brLeft && py > sz.brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = sz.brLeft;
      else py = sz.brTop;
    }
  } else if (state.hasTouchControls || isCompact) {
    const blRight = isCompact ? 148 : 165;
    const blTop = height - (isCompact ? 148 : 165);
    if (px < blRight && py > blTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = blRight;
      else py = blTop;
    }
    const brLeft = width - (isCompact ? 185 : 210);
    const brTop = height - (isCompact ? 155 : 175);
    if (px > brLeft && py > brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = brLeft;
      else py = brTop;
    }
  } else {
    const brLeft = width - 255;
    const brTop = height - 92;
    if (px > brLeft && py > brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = brLeft;
      else py = brTop;
    }
  }

  px = clamp(px, 32, width - 32);
  py = clamp(py, 32, height - 32);

  const pointerAngle = Math.atan2(sy - py, sx - px);
  const r = isCompact ? 17 : 20;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2);

  // World distance in meters (matching radar scale: 10px = 1m)
  const worldDistPx = Math.hypot(home.x - camera.x, home.y - camera.y);
  const meters = Math.max(0, Math.round((worldDistPx - home.radius * 0.72) / 10));
  const distText =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
  const labelText = `Ana Ada · ${distText}`;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;

  // Soft shadow behind medallion
  ctx.fillStyle = 'rgba(4, 15, 22, 0.45)';
  ctx.beginPath();
  ctx.arc(px, py + 2.5, r + 3, 0, Math.PI * 2);
  ctx.fill();

  // Orbiting directional compass arrow pointing straight at the home island
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(pointerAngle);

  const tipDist = r + (isCompact ? 11.5 : 13.5) + pulse * 1.5;
  const baseDist = r + 1.5;
  const halfSpread = isCompact ? 7 : 8;

  ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
  ctx.beginPath();
  ctx.moveTo(tipDist + 3, 0);
  ctx.lineTo(baseDist - 1, -halfSpread - 2);
  ctx.lineTo(baseDist + 2, 0);
  ctx.lineTo(baseDist - 1, halfSpread + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FBBF24';
  ctx.strokeStyle = '#071E2A';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tipDist, 0);
  ctx.lineTo(baseDist, -halfSpread);
  ctx.lineTo(baseDist + 3, 0);
  ctx.lineTo(baseDist, halfSpread);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Compass medallion body
  ctx.fillStyle = 'rgba(11, 32, 44, 0.94)';
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#FBBF24';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.strokeStyle = home.accentColor || '#34D399';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(px, py, r - 3.2, 0, Math.PI * 2);
  ctx.stroke();

  // Inside medallion: Mini Home Island + Banner Flag silhouette
  ctx.save();
  ctx.translate(px, py + 2);
  const iconScale = isCompact ? 0.86 : 1;
  ctx.scale(iconScale, iconScale);

  // Island shore base
  ctx.fillStyle = '#F3D295';
  ctx.beginPath();
  ctx.ellipse(0, 5.5, 9.5, 3.6, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  // Green island hill
  ctx.fillStyle = '#2E8B57';
  ctx.beginPath();
  ctx.arc(0, 5, 6.2, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Flagpole & fluttering banner
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 2);
  ctx.lineTo(0, -10.5);
  ctx.stroke();

  const wave = Math.sin(timeSec * 5) * 1.1;
  ctx.fillStyle = home.accentColor || '#FBBF24';
  ctx.beginPath();
  ctx.moveTo(0.5, -10.5);
  ctx.lineTo(8.5, -8 + wave);
  ctx.lineTo(0.5, -5.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Distance pill (placed below medallion, or above if near bottom edge)
  ctx.font = isCompact
    ? '600 10px "Outfit", system-ui, sans-serif'
    : '600 11px "Outfit", system-ui, sans-serif';
  const textW = ctx.measureText(labelText).width;
  const pillW = textW + 14;
  const pillH = isCompact ? 18 : 20;
  const placeAbove = py > height - (isCompact ? 76 : 88);
  const pillY = placeAbove ? py - r - 17 : py + r + 17;
  const pillX = clamp(px, pillW * 0.5 + 8, width - pillW * 0.5 - 8);

  drawRoundedPill(ctx, pillX, pillY, pillW, pillH, 9);
  ctx.fillStyle = 'rgba(11, 32, 44, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FEF3C7';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, pillX, pillY + 0.5);

  ctx.restore();
}

function drawMapWaypointCompass(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: RenderState
) {
  const wp = state.mapWaypoint;
  if (!wp || width <= 0 || height <= 0) return;

  const { camera, zoom, timeSec } = state;
  const cx = width * 0.5;
  const cy = height * 0.5;
  const sx = cx + (wp.x - camera.x) * zoom;
  const sy = cy + (wp.y - camera.y) * zoom;

  // Hide while waypoint beacon is clearly visible inside viewport
  const margin = 24;
  const overLeft = Math.max(0, -margin - sx);
  const overRight = Math.max(0, sx - (width + margin));
  const overTop = Math.max(0, -margin - sy);
  const overBottom = Math.max(0, sy - (height + margin));
  const maxOver = Math.max(overLeft, overRight, overTop, overBottom);
  if (maxOver <= 0) return;

  const fadeAlpha = clamp(maxOver / 70, 0.3, 1);

  const dx = sx - cx;
  const dy = sy - cy;
  const screenDist = Math.hypot(dx, dy);
  if (screenDist < 1) return;
  const ux = dx / screenDist;
  const uy = dy / screenDist;

  const isCompact = width < 640 || height < 500;
  const padX = isCompact ? 38 : 54;
  const padY = isCompact ? 42 : 56;
  const rx = Math.max(48, cx - padX);
  const ry = Math.max(40, cy - padY);

  const denom = Math.pow(
    Math.pow(Math.abs(ux) / rx, 3.2) + Math.pow(Math.abs(uy) / ry, 3.2),
    1 / 3.2
  );
  const t = denom > 0 ? 1 / denom : 0;
  let px = cx + ux * t;
  let py = cy + uy * t;

  const sz = state.hudSafeZones;
  const tlRight = sz ? sz.tlRight : isCompact ? 235 : 300;
  const tlBottom = sz ? sz.tlBottom : isCompact ? 118 : 155;
  if (px < tlRight && py < tlBottom) {
    if (Math.abs(uy) > Math.abs(ux)) px = tlRight;
    else py = tlBottom;
  }
  const trLeft = sz ? sz.trLeft : width - (isCompact ? 205 : 370);
  const trBottom = sz ? sz.trBottom : isCompact ? 68 : 82;
  if (px > trLeft && py < trBottom) {
    if (Math.abs(uy) > Math.abs(ux)) px = trLeft;
    else py = trBottom;
  }
  if (sz) {
    if (px < sz.blRight && py > sz.blTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = sz.blRight;
      else py = sz.blTop;
    }
    if (px > sz.brLeft && py > sz.brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = sz.brLeft;
      else py = sz.brTop;
    }
  } else if (state.hasTouchControls || isCompact) {
    const blRight = isCompact ? 148 : 165;
    const blTop = height - (isCompact ? 148 : 165);
    if (px < blRight && py > blTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = blRight;
      else py = blTop;
    }
    const brLeft = width - (isCompact ? 185 : 210);
    const brTop = height - (isCompact ? 155 : 175);
    if (px > brLeft && py > brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = brLeft;
      else py = brTop;
    }
  } else {
    const brLeft = width - 255;
    const brTop = height - 92;
    if (px > brLeft && py > brTop) {
      if (Math.abs(uy) > Math.abs(ux)) px = brLeft;
      else py = brTop;
    }
  }

  px = clamp(px, 34, width - 34);
  py = clamp(py, 34, height - 34);

  const pointerAngle = Math.atan2(sy - py, sx - px);
  const r = isCompact ? 16 : 19;
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.8);

  const worldDistPx = Math.hypot(wp.x - camera.x, wp.y - camera.y);
  const meters = Math.max(0, Math.round(worldDistPx / 10));
  const distText =
    meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
  const shortName = wp.label.length > 14 ? `${wp.label.slice(0, 12)}…` : wp.label;
  const labelText = `${shortName} · ${distText}`;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;

  ctx.fillStyle = 'rgba(4, 15, 22, 0.48)';
  ctx.beginPath();
  ctx.arc(px, py + 2.5, r + 3, 0, Math.PI * 2);
  ctx.fill();

  // Directional arrow pointing to waypoint
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(pointerAngle);
  const tipDist = r + (isCompact ? 11.5 : 13.5) + pulse * 1.5;
  const baseDist = r + 1.5;
  const halfSpread = isCompact ? 7 : 8;

  ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
  ctx.beginPath();
  ctx.moveTo(tipDist + 3, 0);
  ctx.lineTo(baseDist - 1, -halfSpread - 2);
  ctx.lineTo(baseDist + 2, 0);
  ctx.lineTo(baseDist - 1, halfSpread + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#F43F5E';
  ctx.strokeStyle = '#071E2A';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(tipDist, 0);
  ctx.lineTo(baseDist, -halfSpread);
  ctx.lineTo(baseDist + 3, 0);
  ctx.lineTo(baseDist, halfSpread);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Medallion body
  ctx.fillStyle = 'rgba(11, 32, 44, 0.94)';
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#F43F5E';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Pin icon inside medallion
  ctx.save();
  ctx.translate(px, py);
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(0, -3, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4.5, -1);
  ctx.lineTo(4.5, -1);
  ctx.lineTo(0, 8.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFF1F2';
  ctx.beginPath();
  ctx.arc(0, -3, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Distance pill
  ctx.font = isCompact
    ? '600 10px "Outfit", system-ui, sans-serif'
    : '600 11px "Outfit", system-ui, sans-serif';
  const textW = ctx.measureText(labelText).width;
  const pillW = textW + 14;
  const pillH = isCompact ? 18 : 20;
  const placeAbove = py > height - (isCompact ? 76 : 88);
  const pillY = placeAbove ? py - r - 17 : py + r + 17;
  const pillX = clamp(px, pillW * 0.5 + 8, width - pillW * 0.5 - 8);

  drawRoundedPill(ctx, pillX, pillY, pillW, pillH, 9);
  ctx.fillStyle = 'rgba(11, 32, 44, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = '#FFE4E6';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(labelText, pillX, pillY + 0.5);

  ctx.restore();
}
