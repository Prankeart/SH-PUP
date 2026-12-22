import {
  AllyShip,
  Cannonball,
  EnemyFactionId,
  EnemyShip,
  EnemyShipAiState,
  Island,
  SeaHazard,
  Vec2,
} from '../types/game';
import { getEffectiveIslandFaction, getEnemyShipSpec } from './factions';
import { SpatialGrid } from './spatialGrid';
import { getIslandRadiusAtAngle, isPointOnIsland } from './worldGen';
import { clamp, dist, lerpAngle } from '../utils/prng';
import type { KingdomState } from '../types/game';

export interface NavalTargetCandidate {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  tierWeight: number;
  isFriendlyShip?: boolean;
}

export interface NavalAiContext {
  now: number;
  dt: number;
  isSailing: boolean;
  boatX: number;
  boatY: number;
  boatVx: number;
  boatVy: number;
  boatHp: number;
  boatMaxHp: number;
  visibleIslands: Island[];
  kingdom: KingdomState;
  hazards: SeaHazard[];
  cannonballs: Cannonball[];
  enemyShipGrid: SpatialGrid<EnemyShip>;
  allyShipGrid: SpatialGrid<AllyShip>;
  enemyShipQueryBuf: EnemyShip[];
  allyShipQueryBuf: AllyShip[];
}

export interface NavalAiStepOutput {
  shouldFire: boolean;
  firingSide: 1 | -1;
  targetX: number;
  targetY: number;
  targetDist: number;
  isHealingAlly: boolean;
}

function isPointBlockedByIslands(
  islands: Island[],
  x: number,
  y: number,
  padding: number
): boolean {
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const dx = x - isl.centerX;
    const dy = y - isl.centerY;
    const bound = isl.maxRadius + padding;
    if (dx * dx + dy * dy <= bound * bound && isPointOnIsland(isl, x, y, padding)) {
      return true;
    }
  }
  return false;
}

function getIslandClearance(islands: Island[], x: number, y: number, padding: number): number {
  let minClearance = 9999;
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const dx = x - isl.centerX;
    const dy = y - isl.centerY;
    const bound = isl.maxRadius + padding + 140;
    if (dx * dx + dy * dy > bound * bound) continue;
    const d = Math.hypot(dx, dy);
    const r = getIslandRadiusAtAngle(isl, Math.atan2(dy, dx)) + padding;
    const clearance = d - r;
    if (clearance < minClearance) minClearance = clearance;
  }
  return minClearance;
}

function pickNavalPatrolWaypoint(
  enemy: EnemyShip,
  islands: Island[],
  kingdom: KingdomState
): Vec2 {
  // Prefer cruising between friendly faction islands when nearby
  let bestFactionIsland: Island | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < islands.length; i++) {
    const isl = islands[i];
    const eff = getEffectiveIslandFaction(isl.factionId, isl.id, isl.isStarter, kingdom);
    if (eff !== enemy.factionId) continue;
    const d = dist(enemy.x, enemy.y, isl.centerX, isl.centerY);
    if (d > 380 && d < 1750) {
      const score = 1800 - Math.abs(d - 850) + Math.random() * 240;
      if (score > bestScore) {
        bestScore = score;
        bestFactionIsland = isl;
      }
    }
  }

  if (bestFactionIsland) {
    const baseAngle = Math.atan2(enemy.y - bestFactionIsland.centerY, enemy.x - bestFactionIsland.centerX);
    for (let attempt = 0; attempt < 5; attempt++) {
      const orbitA = baseAngle + enemy.broadsideSign * (0.65 + attempt * 0.45);
      const orbitR = bestFactionIsland.maxRadius + 150 + Math.random() * 140;
      const wx = bestFactionIsland.centerX + Math.cos(orbitA) * orbitR;
      const wy = bestFactionIsland.centerY + Math.sin(orbitA) * orbitR;
      if (!isPointBlockedByIslands(islands, wx, wy, 70)) {
        return { x: wx, y: wy };
      }
    }
  }

  // Otherwise pick an open sea lane smoothly biased forward from current heading
  for (let attempt = 0; attempt < 8; attempt++) {
    const spread = attempt < 4 ? (Math.random() - 0.5) * 1.65 : (Math.random() - 0.5) * Math.PI * 2;
    const a = enemy.angle + spread;
    const r = 380 + Math.random() * 440;
    const wx = enemy.x + Math.cos(a) * r;
    const wy = enemy.y + Math.sin(a) * r;
    if (!isPointBlockedByIslands(islands, wx, wy, 72)) {
      return { x: wx, y: wy };
    }
  }

  const fallbackA = enemy.angle + enemy.broadsideSign * 1.1;
  return {
    x: enemy.x + Math.cos(fallbackA) * 320,
    y: enemy.y + Math.sin(fallbackA) * 320,
  };
}

function hasClearBroadsideLine(
  enemy: EnemyShip,
  targetX: number,
  targetY: number,
  islands: Island[],
  sameFactionNeighbors: EnemyShip[]
): boolean {
  const dx = targetX - enemy.x;
  const dy = targetY - enemy.y;
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 1) return true;

  // Check if an island blocks the middle of the shot
  const checks = [0.28, 0.52, 0.76];
  for (let c = 0; c < checks.length; c++) {
    const t = checks[c];
    const px = enemy.x + dx * t;
    const py = enemy.y + dy * t;
    if (isPointBlockedByIslands(islands, px, py, 6)) {
      return false;
    }
  }

  // Avoid shooting straight into an allied ship of the same faction
  const dirX = dx / totalDist;
  const dirY = dy / totalDist;
  for (let i = 0; i < sameFactionNeighbors.length; i++) {
    const ally = sameFactionNeighbors[i];
    if (ally === enemy || ally.hp <= 0 || ally.factionId !== enemy.factionId) continue;
    const ax = ally.x - enemy.x;
    const ay = ally.y - enemy.y;
    const along = ax * dirX + ay * dirY;
    if (along > 18 && along < totalDist - 12 && along < 250) {
      const perp = Math.abs(ax * -dirY + ay * dirX);
      const allyR = ally.tier === 3 ? 34 : ally.tier === 2 ? 28 : 23;
      if (perp < allyR + 8) {
        return false;
      }
    }
  }

  return true;
}

export function stepEnemyShipAi(enemy: EnemyShip, ctx: NavalAiContext): NavalAiStepOutput {
  const { now, dt, visibleIslands, kingdom, enemyShipGrid, allyShipGrid, enemyShipQueryBuf, allyShipQueryBuf } = ctx;
  const shipSpec = getEnemyShipSpec(enemy.tier);

  if (enemy.vx === undefined) {
    enemy.vx = Math.cos(enemy.angle) * enemy.speed * 0.6;
    enemy.vy = Math.sin(enemy.angle) * enemy.speed * 0.6;
  }
  if (!enemy.aiState) enemy.aiState = 'PATROL';
  if (!enemy.dodgeSign) enemy.dodgeSign = enemy.broadsideSign;

  // 1) Passive & Healer support repair
  if (
    enemy.tier === 3 &&
    enemy.hp < enemy.maxHp * 0.85 &&
    now - enemy.hitFlashTime > 6500
  ) {
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + 7 * dt);
  }
  if (enemy.aiState === 'RETREAT' && now - enemy.hitFlashTime > 4800 && enemy.hp < enemy.maxHp * 0.72) {
    enemy.hp = Math.min(enemy.maxHp, enemy.hp + 5.5 * dt);
  }

  let isHealingAlly = false;
  let mostDamagedAlly: EnemyShip | null = null;
  let lowestAllyRatio = 0.94;
  let nearbyFriendlyCount = 0;
  let flankingBuddy: EnemyShip | null = null;

  // 2) Hostility & Candidate Target Evaluation (single 800px enemyShipGrid scan)
  const atWarWithPlayer =
    kingdom.atWarWith.includes(enemy.factionId) ||
    enemy.factionId === 'CORSAIR' ||
    now < (enemy.aggroUntil ?? 0);

  let bestTarget: NavalTargetCandidate | null = null;
  let bestTargetDist = Infinity;
  let bestTargetScore = -Infinity;
  let nearbyHostileCount = 0;

  const localFactionAllies: EnemyShip[] = [];
  enemyShipGrid.queryRadius(enemy.x, enemy.y, 800, enemyShipQueryBuf);
  for (let i = 0; i < enemyShipQueryBuf.length; i++) {
    const other = enemyShipQueryBuf[i];
    if (other === enemy || other.hp <= 0) continue;
    const dOther = dist(enemy.x, enemy.y, other.x, other.y);

    if (other.factionId === enemy.factionId) {
      if (dOther <= 480) {
        nearbyFriendlyCount++;
        localFactionAllies.push(other);

        if (enemy.isHealer && dOther <= 260 && other.hp < other.maxHp) {
          other.hp = Math.min(other.maxHp, other.hp + 11 * dt);
          isHealingAlly = true;
        }

        const ratio = other.hp / other.maxHp;
        const leaderBias = enemy.squadLeaderId && other.id === enemy.squadLeaderId ? -0.18 : 0;
        if (ratio + leaderBias < lowestAllyRatio) {
          lowestAllyRatio = ratio + leaderBias;
          mostDamagedAlly = other;
        }

        if (
          enemy.aiTargetId &&
          other.aiTargetId === enemy.aiTargetId &&
          (other.aiState === 'BROADSIDE' || other.aiState === 'INTERCEPT' || other.aiState === 'FLANK')
        ) {
          flankingBuddy = other;
        }
      }
      continue;
    }

    // Rival faction warship
    if (dOther < 540) nearbyHostileCount++;
    const rivalHpRatio = clamp(other.hp / Math.max(1, other.maxHp), 0, 1);
    const stickiness = enemy.aiTargetId === other.id ? 135 : 0;
    const tierAvoidPenalty = enemy.tier === 1 && other.tier === 3 && nearbyFriendlyCount === 0 ? -95 : 0;
    const score = (860 - dOther) * 0.45 + (1 - rivalHpRatio) * 185 + stickiness + tierAvoidPenalty;
    if (score > bestTargetScore) {
      bestTargetScore = score;
      bestTargetDist = dOther;
      bestTarget = {
        id: other.id,
        x: other.x,
        y: other.y,
        vx: other.vx ?? Math.cos(other.angle) * other.speed,
        vy: other.vy ?? Math.sin(other.angle) * other.speed,
        hp: other.hp,
        maxHp: other.maxHp,
        tierWeight: other.tier,
      };
    }
  }

  if (ctx.isSailing && atWarWithPlayer) {
    const dBoat = dist(enemy.x, enemy.y, ctx.boatX, ctx.boatY);
    if (dBoat < 860) {
      if (dBoat < 540) nearbyHostileCount++;
      const hpRatio = clamp(ctx.boatHp / Math.max(1, ctx.boatMaxHp), 0, 1);
      const stickiness = enemy.aiTargetId === 'PLAYER_BOAT' ? 140 : 0;
      const focusBonus = enemy.tier >= 2 ? 75 : 25;
      const score = (900 - dBoat) * 0.48 + (1 - hpRatio) * 165 + stickiness + focusBonus;
      if (score > bestTargetScore) {
        bestTargetScore = score;
        bestTargetDist = dBoat;
        bestTarget = {
          id: 'PLAYER_BOAT',
          x: ctx.boatX,
          y: ctx.boatY,
          vx: ctx.boatVx,
          vy: ctx.boatVy,
          hp: ctx.boatHp,
          maxHp: ctx.boatMaxHp,
          tierWeight: 2,
        };
      }
    }

    allyShipGrid.queryRadius(enemy.x, enemy.y, 820, allyShipQueryBuf);
    for (let i = 0; i < allyShipQueryBuf.length; i++) {
      const ally = allyShipQueryBuf[i];
      if (ally.hp <= 0) continue;
      const dAlly = dist(enemy.x, enemy.y, ally.x, ally.y);
      if (dAlly < 540) nearbyHostileCount++;
      const hpRatio = clamp(ally.hp / Math.max(1, ally.maxHp), 0, 1);
      const stickiness = enemy.aiTargetId === ally.id ? 130 : 0;
      const score = (880 - dAlly) * 0.48 + (1 - hpRatio) * 195 + stickiness;
      if (score > bestTargetScore) {
        bestTargetScore = score;
        bestTargetDist = dAlly;
        bestTarget = {
          id: ally.id,
          x: ally.x,
          y: ally.y,
          vx: Math.cos(ally.angle) * 235,
          vy: Math.sin(ally.angle) * 235,
          hp: ally.hp,
          maxHp: ally.maxHp,
          tierWeight: 1,
        };
      }
    }
  }

  // 3) Tactical Brain Decision Update (Periodic + Event-driven)
  const hpRatio = clamp(enemy.hp / Math.max(1, enemy.maxHp), 0, 1);
  const retreatHpThreshold = enemy.isEventBoss
    ? 0
    : enemy.tier === 1
    ? 0.34
    : enemy.tier === 2
    ? 0.27
    : 0.16;

  const isOutnumberedScout =
    !enemy.isEventBoss &&
    enemy.tier === 1 &&
    nearbyFriendlyCount === 0 &&
    nearbyHostileCount >= 3 &&
    hpRatio < 0.75;

  const shouldEnterRetreat =
    !enemy.isEventBoss && (hpRatio < retreatHpThreshold || isOutnumberedScout);
  const canExitRetreat =
    enemy.aiState === 'RETREAT' &&
    hpRatio >= retreatHpThreshold + 0.18 &&
    !isOutnumberedScout;

  const tookRecentHit = now - enemy.hitFlashTime < 220;
  const needDecision =
    now >= (enemy.aiNextDecisionTime ?? 0) ||
    tookRecentHit ||
    (shouldEnterRetreat && enemy.aiState !== 'RETREAT') ||
    (bestTarget && enemy.aiState === 'PATROL');

  if (needDecision) {
    enemy.aiNextDecisionTime = now + 380 + Math.random() * 240;
    enemy.aiTargetId = bestTarget ? bestTarget.id : null;

    if (shouldEnterRetreat || (enemy.aiState === 'RETREAT' && !canExitRetreat)) {
      enemy.aiState = 'RETREAT';
      enemy.desiredSpeedMult = 1.12;
    } else if (enemy.isHealer && (mostDamagedAlly || localFactionAllies.length > 0)) {
      enemy.aiState = 'SUPPORT';
      enemy.desiredSpeedMult = 1.0;
    } else if (bestTarget) {
      const engageMax = enemy.tier === 3 ? 320 : enemy.tier === 2 ? 275 : 230;
      if (bestTargetDist > engageMax + 55) {
        enemy.aiState = 'INTERCEPT';
        enemy.desiredSpeedMult = 1.08;
      } else if (flankingBuddy && !enemy.isEventBoss) {
        enemy.aiState = 'FLANK';
        enemy.broadsideSign = flankingBuddy.broadsideSign === 1 ? -1 : 1;
        enemy.desiredSpeedMult = 1.02;
      } else {
        enemy.aiState = 'BROADSIDE';
        enemy.desiredSpeedMult = 0.96;
      }
    } else {
      enemy.aiState = 'PATROL';
      enemy.desiredSpeedMult = 0.72;
    }

    if (
      enemy.aiState === 'PATROL' &&
      (!enemy.aiWaypoint || dist(enemy.x, enemy.y, enemy.aiWaypoint.x, enemy.aiWaypoint.y) < 110)
    ) {
      enemy.aiWaypoint = pickNavalPatrolWaypoint(enemy, visibleIslands, kingdom);
    }
  }

  // 4) Incoming Cannonball Evasion Reflex
  if (now >= (enemy.dodgeUntil ?? 0)) {
    for (let ci = 0; ci < ctx.cannonballs.length; ci++) {
      const cb = ctx.cannonballs[ci];
      if (cb.owner === enemy.factionId) continue;
      const toShipX = enemy.x - cb.x;
      const toShipY = enemy.y - cb.y;
      const dSq = toShipX * toShipX + toShipY * toShipY;
      if (dSq > 195 * 195 || dSq < 16) continue;
      const cbSpd = Math.hypot(cb.vx, cb.vy);
      if (cbSpd < 10) continue;
      const cbDirX = cb.vx / cbSpd;
      const cbDirY = cb.vy / cbSpd;
      const proj = toShipX * cbDirX + toShipY * cbDirY;
      if (proj > 0 && proj < 190) {
        const closestX = cb.x + cbDirX * proj;
        const closestY = cb.y + cbDirY * proj;
        const missDist = Math.hypot(enemy.x - closestX, enemy.y - closestY);
        const hullDangerR = enemy.tier === 3 ? 42 : enemy.tier === 2 ? 36 : 30;
        if (missDist < hullDangerR) {
          const sideSign = cbDirX * toShipY - cbDirY * toShipX >= 0 ? 1 : -1;
          enemy.dodgeSign = sideSign;
          enemy.dodgeUntil = now + (enemy.tier === 1 ? 520 : 380);
          break;
        }
      }
    }
  }

  // 5) Compute Tactical Steering Heading
  let desiredAngle = enemy.angle;
  let targetSpeed = enemy.speed * (enemy.desiredSpeedMult ?? 0.9);
  const state: EnemyShipAiState = enemy.aiState ?? 'PATROL';

  // Predictive target coordinates
  let predX = bestTarget ? bestTarget.x : enemy.x;
  let predY = bestTarget ? bestTarget.y : enemy.y;
  if (bestTarget) {
    const tLead = clamp(bestTargetDist / 355, 0.08, 0.9) * 0.72;
    predX = bestTarget.x + bestTarget.vx * tLead;
    predY = bestTarget.y + bestTarget.vy * tLead;
  }

  if (state === 'RETREAT') {
    // Look for friendly healer or friendly island fort to shelter near
    let safeRefuge: Vec2 | null = null;
    for (let i = 0; i < localFactionAllies.length; i++) {
      if (localFactionAllies[i].isHealer) {
        safeRefuge = { x: localFactionAllies[i].x, y: localFactionAllies[i].y };
        break;
      }
    }
    if (!safeRefuge) {
      let nearestFortDist = 1400;
      for (let i = 0; i < visibleIslands.length; i++) {
        const isl = visibleIslands[i];
        const eff = getEffectiveIslandFaction(isl.factionId, isl.id, isl.isStarter, kingdom);
        if (eff === enemy.factionId && isl.fortPos) {
          const dIsl = dist(enemy.x, enemy.y, isl.fortPos.x, isl.fortPos.y);
          if (dIsl < nearestFortDist) {
            nearestFortDist = dIsl;
            const awayCoast = Math.atan2(enemy.y - isl.centerY, enemy.x - isl.centerX);
            safeRefuge = {
              x: isl.centerX + Math.cos(awayCoast) * (isl.maxRadius + 135),
              y: isl.centerY + Math.sin(awayCoast) * (isl.maxRadius + 135),
            };
          }
        }
      }
    }

    if (safeRefuge && dist(enemy.x, enemy.y, safeRefuge.x, safeRefuge.y) > 95) {
      desiredAngle = Math.atan2(safeRefuge.y - enemy.y, safeRefuge.x - enemy.x);
    } else if (bestTarget) {
      const fleeBase = Math.atan2(enemy.y - bestTarget.y, enemy.x - bestTarget.x);
      const weave = Math.sin(now * 0.0026 + enemy.patrolAngle) * 0.42;
      desiredAngle = fleeBase + weave;
    } else {
      desiredAngle = enemy.patrolAngle;
    }
  } else if (state === 'SUPPORT') {
    const escortTarget = mostDamagedAlly ?? localFactionAllies[0] ?? null;
    if (escortTarget) {
      const dAlly = dist(enemy.x, enemy.y, escortTarget.x, escortTarget.y);
      let safeOffsetX = 0;
      let safeOffsetY = 0;
      if (bestTarget) {
        const awayA = Math.atan2(escortTarget.y - bestTarget.y, escortTarget.x - bestTarget.x);
        safeOffsetX = Math.cos(awayA) * 145;
        safeOffsetY = Math.sin(awayA) * 145;
      } else {
        const behindA = escortTarget.angle + Math.PI;
        safeOffsetX = Math.cos(behindA) * 135;
        safeOffsetY = Math.sin(behindA) * 135;
      }
      const anchorX = escortTarget.x + safeOffsetX;
      const anchorY = escortTarget.y + safeOffsetY;
      const dAnchor = dist(enemy.x, enemy.y, anchorX, anchorY);
      if (dAnchor > 75) {
        desiredAngle = Math.atan2(anchorY - enemy.y, anchorX - enemy.x);
        targetSpeed = enemy.speed * (dAlly > 280 ? 1.12 : 0.94);
      } else {
        desiredAngle = escortTarget.angle;
        targetSpeed = Math.min(enemy.speed, escortTarget.speed * 0.95);
      }
    } else {
      enemy.aiState = 'PATROL';
      if (!enemy.aiWaypoint || dist(enemy.x, enemy.y, enemy.aiWaypoint.x, enemy.aiWaypoint.y) < 110) {
        enemy.aiWaypoint = pickNavalPatrolWaypoint(enemy, visibleIslands, kingdom);
      }
      desiredAngle = Math.atan2(enemy.aiWaypoint.y - enemy.y, enemy.aiWaypoint.x - enemy.x);
    }
  } else if (bestTarget && state === 'INTERCEPT') {
    desiredAngle = Math.atan2(predY - enemy.y, predX - enemy.x);
  } else if (bestTarget && (state === 'BROADSIDE' || state === 'FLANK')) {
    const angleToPred = Math.atan2(predY - enemy.y, predX - enemy.x);
    const idealMin = enemy.tier === 3 ? 235 : enemy.tier === 2 ? 195 : 160;
    const idealMax = enemy.tier === 3 ? 305 : enemy.tier === 2 ? 265 : 220;
    const radialPush =
      bestTargetDist > idealMax
        ? -0.44
        : bestTargetDist < idealMin
        ? 0.48
        : 0;
    const dodgeBias = now < (enemy.dodgeUntil ?? 0) ? (enemy.dodgeSign ?? 1) * 0.35 : 0;
    desiredAngle = angleToPred + enemy.broadsideSign * (Math.PI / 2 + radialPush) + dodgeBias;
  } else {
    const wp = enemy.aiWaypoint;
    if (wp) {
      desiredAngle = Math.atan2(wp.y - enemy.y, wp.x - enemy.x);
    } else {
      enemy.patrolAngle += dt * 0.16 * enemy.broadsideSign;
      desiredAngle = enemy.patrolAngle;
    }
  }

  // Apply reactive dodge impulse if cannonball is incoming
  if (now < (enemy.dodgeUntil ?? 0) && state !== 'RETREAT') {
    desiredAngle += (enemy.dodgeSign ?? 1) * 0.42;
    targetSpeed = Math.max(targetSpeed, enemy.speed * 1.08);
  }

  // 6) Proactive 3-Ray Island Whisker Lookahead + Naval Mine & Ship Separation
  const extraR = 36 * shipSpec.scale;
  const lookDist = 110 + enemy.speed * 0.42;
  const fwdX = enemy.x + Math.cos(desiredAngle) * lookDist;
  const fwdY = enemy.y + Math.sin(desiredAngle) * lookDist;
  const fwdClear = getIslandClearance(visibleIslands, fwdX, fwdY, extraR);

  let steerVecX = Math.cos(desiredAngle);
  let steerVecY = Math.sin(desiredAngle);

  if (fwdClear < 32) {
    const leftAngle = desiredAngle - 0.62;
    const rightAngle = desiredAngle + 0.62;
    const leftClear = getIslandClearance(
      visibleIslands,
      enemy.x + Math.cos(leftAngle) * lookDist,
      enemy.y + Math.sin(leftAngle) * lookDist,
      extraR
    );
    const rightClear = getIslandClearance(
      visibleIslands,
      enemy.x + Math.cos(rightAngle) * lookDist,
      enemy.y + Math.sin(rightAngle) * lookDist,
      extraR
    );
    const turnSign = leftClear >= rightClear ? -1 : 1;
    const urgency = clamp((32 - fwdClear) / 70, 0.35, 1.45);
    const escapeAngle = desiredAngle + turnSign * (0.85 + urgency * 0.65);
    steerVecX = Math.cos(escapeAngle);
    steerVecY = Math.sin(escapeAngle);
    if (state === 'PATROL') {
      enemy.aiWaypoint = null;
    }
  }

  // Naval mine avoidance
  for (let hi = 0; hi < ctx.hazards.length; hi++) {
    const hz = ctx.hazards[hi];
    if (hz.kind !== 'MINE') continue;
    const dx = enemy.x - hz.x;
    const dy = enemy.y - hz.y;
    const avoidR = hz.radius + 115;
    const dSq = dx * dx + dy * dy;
    if (dSq > 1 && dSq < avoidR * avoidR) {
      const dMine = Math.sqrt(dSq);
      const w = ((avoidR - dMine) / avoidR) * 2.6;
      steerVecX += (dx / dMine) * w;
      steerVecY += (dy / dMine) * w;
    }
  }

  // Ship-to-ship separation (friendly & rival ships + player boat)
  if (ctx.isSailing) {
    const pDx = enemy.x - ctx.boatX;
    const pDy = enemy.y - ctx.boatY;
    const pDist = Math.hypot(pDx, pDy);
    if (pDist > 1 && pDist < 105) {
      const w = ((105 - pDist) / 105) * 1.9;
      steerVecX += (pDx / pDist) * w;
      steerVecY += (pDy / pDist) * w;
    }
  }

  enemyShipGrid.queryRadiusCapped(enemy.x, enemy.y, 108, enemyShipQueryBuf, 6);
  for (let si = 0; si < enemyShipQueryBuf.length; si++) {
    const other = enemyShipQueryBuf[si];
    if (other === enemy || other.hp <= 0) continue;
    const sDx = enemy.x - other.x;
    const sDy = enemy.y - other.y;
    const dSq = sDx * sDx + sDy * sDy;
    const minSep = 86 + (enemy.tier + other.tier) * 6;
    if (dSq > 1 && dSq < minSep * minSep) {
      const dSep = Math.sqrt(dSq);
      const w = ((minSep - dSep) / minSep) * 1.75;
      steerVecX += (sDx / dSep) * w;
      steerVecY += (sDy / dSep) * w;
    }
  }

  allyShipGrid.queryRadiusCapped(enemy.x, enemy.y, 96, allyShipQueryBuf, 4);
  for (let ai = 0; ai < allyShipQueryBuf.length; ai++) {
    const ally = allyShipQueryBuf[ai];
    if (ally.hp <= 0) continue;
    const aDx = enemy.x - ally.x;
    const aDy = enemy.y - ally.y;
    const dSq = aDx * aDx + aDy * aDy;
    if (dSq > 1 && dSq < 96 * 96) {
      const dSep = Math.sqrt(dSq);
      const w = ((96 - dSep) / 96) * 1.5;
      steerVecX += (aDx / dSep) * w;
      steerVecY += (aDy / dSep) * w;
    }
  }

  const finalDesiredAngle = Math.atan2(steerVecY, steerVecX);
  const turnRate = enemy.tier === 1 ? 3.1 : enemy.tier === 2 ? 2.55 : 2.1;
  enemy.angle = lerpAngle(enemy.angle, finalDesiredAngle, Math.min(1, dt * turnRate));

  const moveVx = Math.cos(enemy.angle) * targetSpeed;
  const moveVy = Math.sin(enemy.angle) * targetSpeed;
  enemy.vx = moveVx;
  enemy.vy = moveVy;

  let nx = enemy.x + moveVx * dt;
  let ny = enemy.y + moveVy * dt;

  // Hard coastline collision resolution
  let hitCoast = false;
  for (let ii = 0; ii < visibleIslands.length; ii++) {
    const isl = visibleIslands[ii];
    const dx = nx - isl.centerX;
    const dy = ny - isl.centerY;
    const boundR = isl.maxRadius + extraR + 4;
    if (dx * dx + dy * dy >= boundR * boundR) continue;
    const d = Math.hypot(dx, dy);
    const pushA = Math.atan2(dy, dx);
    const minR = getIslandRadiusAtAngle(isl, pushA) + extraR;
    if (d < minR) {
      hitCoast = true;
      nx = isl.centerX + Math.cos(pushA) * minR;
      ny = isl.centerY + Math.sin(pushA) * minR;
      const tangentAngle = pushA + enemy.broadsideSign * (Math.PI / 2);
      enemy.angle = lerpAngle(enemy.angle, tangentAngle, 0.35);
      if (state === 'PATROL') {
        enemy.aiWaypoint = null;
      }
      enemy.aiStuckTimer = (enemy.aiStuckTimer ?? 0) + dt;
      if ((enemy.aiStuckTimer ?? 0) > 0.65) {
        enemy.broadsideSign = enemy.broadsideSign === 1 ? -1 : 1;
        enemy.aiStuckTimer = 0;
      }
    }
  }
  if (!hitCoast && (enemy.aiStuckTimer ?? 0) > 0) {
    enemy.aiStuckTimer = Math.max(0, (enemy.aiStuckTimer ?? 0) - dt * 0.5);
  }

  enemy.x = nx;
  enemy.y = ny;

  // 7) Smart Predictive Broadside Check (with Line-of-Sight & Friendly Fire safety)
  let shouldFire = false;
  let firingSide: 1 | -1 = enemy.broadsideSign;

  const fireRange = enemy.tier === 3 ? 445 : enemy.tier === 2 ? 425 : 400;
  if (
    bestTarget &&
    bestTargetDist < fireRange &&
    now - enemy.lastFireTime > shipSpec.fireCd &&
    (state !== 'SUPPORT' || bestTargetDist < 310)
  ) {
    const aimDx = predX - enemy.x;
    const aimDy = predY - enemy.y;
    const aimDist = Math.hypot(aimDx, aimDy);
    if (aimDist > 1) {
      const forwardX = Math.cos(enemy.angle);
      const forwardY = Math.sin(enemy.angle);
      const toPredX = aimDx / aimDist;
      const toPredY = aimDy / aimDist;
      const forwardDot = forwardX * toPredX + forwardY * toPredY;

      if (Math.abs(forwardDot) < 0.48) {
        if (hasClearBroadsideLine(enemy, predX, predY, visibleIslands, localFactionAllies)) {
          const rightCross = forwardX * toPredY - forwardY * toPredX;
          firingSide = rightCross >= 0 ? 1 : -1;
          shouldFire = true;
        }
      }
    }
  }

  return {
    shouldFire,
    firingSide,
    targetX: bestTarget ? bestTarget.x : enemy.x,
    targetY: bestTarget ? bestTarget.y : enemy.y,
    targetDist: bestTargetDist,
    isHealingAlly,
  };
}
