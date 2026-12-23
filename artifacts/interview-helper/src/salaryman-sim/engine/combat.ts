import type { Entity, World } from "./types";
import { isWalkable, isWorldWalkable, solidGrid } from "./world";
import { besideFoe } from "./nav";

/**
 * Melee first, weapons next. Everything is in quarter hearts, like stamina.
 * Ticks are sim ticks (60 a second).
 */
export type WeaponId = "fists" | "notepad" | "bat" | "knife" | "pipe" | "pistol";
export type Weapon = { id: WeaponId; label: string; damage: number; reach: number; cooldown: number; /** hearts of breath one swing costs, hit or miss (user, Dec 17: "fighting is physical") */ swingCost: number; ranged?: boolean; /** Pockets item names that count as this weapon. */ items: string[] };

export const WEAPONS: Record<WeaponId, Weapon> = {
  fists: { id: "fists", label: "FISTS", damage: 1, reach: 1, cooldown: 36, swingCost: 0.1, items: [] },
  notepad: { id: "notepad", label: "NOTEPAD", damage: 1, reach: 1, cooldown: 40, swingCost: 0.08, items: ["NOTEPAD"] },
  knife: { id: "knife", label: "KNIFE", damage: 2, reach: 1, cooldown: 30, swingCost: 0.08, items: ["KNIFE"] },
  bat: { id: "bat", label: "BAT", damage: 3, reach: 2, cooldown: 60, swingCost: 0.2, items: ["BAT", "BASEBALL BAT"] },
  pipe: { id: "pipe", label: "PIPE", damage: 3, reach: 2, cooldown: 66, swingCost: 0.22, items: ["PIPE", "LEAD PIPE", "CROWBAR"] },
  // guns come after melee: the stats are here so the table is complete, the shooting is not built yet
  pistol: { id: "pistol", label: "PISTOL", damage: 4, reach: 10, cooldown: 70, swingCost: 0.03, ranged: true, items: ["PISTOL"] },
};

export const weaponFor = (item: string | null | undefined): Weapon => {
  const n = (item ?? "").toUpperCase();
  return Object.values(WEAPONS).find((w) => w.items.includes(n) && !w.ranged) ?? WEAPONS.fists;
};

/** Hit points by role, in quarter hearts. The player's hit points are their stamina. */
export const HP_BY_ROLE: Record<string, number> = { security: 30, collector: 14, builder: 16, engineer: 12, receptionist: 10, dancer: 10, visitor: 10 };
/** Who swings back when hit; everyone else backs off. */
const FIGHTS_BACK = new Set(["security", "collector", "builder"]);

export const KNOCKDOWN_TICKS = 60 * 25;
export const HURT_TICKS = 18;
/** Guarding (holding the stance) takes the sting out of most blows. */
export const GUARD_FACTOR = 0.25;

/** Armor (user, Dec 23: "security should be difficult to kill; they're armored and have guns"): half of every blow stops in
 *  the vest, a knife finds no easy way in, they are back up sooner, and finishing one on the floor takes far longer. */
export const isArmored = (e: Entity): boolean => e.npcRole === "security" || !!e.armored;
export const ARMOR_FACTOR = 0.5;
export const ARMORED_DOWN_HITS = 9;
/** Guns: taking aim takes over a second and shows (a red line), breaking the line behind anything solid spoils it, and a
 *  moving target is hard to hit. They are drawn on anyone with a weapon in hand, or when the guard is badly hurt. */
export const GUN = { range: 11, aim: 70, gap: 130, damage: 3 };
export const drawsGun = (e: Entity, foe: Entity): boolean => isArmored(e) && (!!e.gunsOut || !!foe.armed || hpOf(e) < (HP_BY_ROLE.security ?? 30) / 2);
export const shotOdds = (d: number, moving: boolean): number => Math.max(0.12, (moving ? 0.45 : 0.9) - d * 0.03);
/** Nothing solid between them: a wall, a counter or a bench is cover. */
export function clearShot(world: World, a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const n = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)), solid = solidGrid(world);
  for (let i = 1; i < n; i++) {
    const x = Math.round(a.x + ((b.x - a.x) * i) / n), y = Math.round(a.y + ((b.y - a.y) * i) / n);
    if (!isWalkable(world.floor, x, y) || solid[y * world.floor.width + x]) return false;
  }
  return true;
}

const FACING: Record<Entity["facing"], [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function hpOf(e: Entity): number {
  if (e.hp === undefined) e.hp = HP_BY_ROLE[e.npcRole ?? "visitor"] ?? 10;
  return e.hp;
}

/** Who a swing from `a` would land on: the nearest standing person in reach, the one in front preferred. */
export function targetInReach(world: World, a: Entity, reach: number, only?: (e: Entity) => boolean): Entity | null {
  const [fx, fy] = FACING[a.facing];
  let best: Entity | null = null;
  let bestScore = Infinity;
  for (const e of world.entities.values()) {
    if (e.id === a.id || (e.downTicks ?? 0) > 0 || (only && !only(e))) continue;
    const dx = e.x - a.x, dy = e.y - a.y;
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    if (d === 0 || d > reach) continue;
    const front = dx * fx + dy * fy > 0 ? 0 : 0.5;
    const score = d + front;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

export type StrikeResult = { targetId: string; damage: number; blocked: boolean; knockedDown: boolean; dodged?: boolean; combo?: number; staggered?: boolean; killed?: boolean } | null;
/** Chains: hits within this many ticks of each other build a combo (jab, cross, hook). */
export const COMBO_WINDOW = 50;
export const COMBO_MULT = [1, 1, 1.25, 1.7];
export const STAGGER_TICKS = 40;
export const DODGE_TICKS = 20;
export const WINDUP_TICKS = 24;
/** Realistic (user, Dec 16): beating someone who is already down kills them after a few hits. */
export const DOWN_HITS_TO_KILL = 3;

/**
 * One swing. `power` is the attacker's attack stat, `toughness` the target's defense stat.
 * Damage = weapon + power/3 − toughness/4, at least 1 (a quarter heart); a guard cuts it to a quarter.
 * The victim turns hostile toward the attacker (or backs off if they are not the fighting kind).
 */
export function strike(world: World, a: Entity, weapon: Weapon, power = 0, toughness = 0, only?: (e: Entity) => boolean): StrikeResult {
  if ((a.attackCooldown ?? 0) > 0 || (a.downTicks ?? 0) > 0 || (a.staggerTicks ?? 0) > 0 || a.dead) return null;
  // a chain: quick follow-ups build a combo, the third lands hardest and staggers
  const chained = a.lastStrikeTick !== undefined && world.tick - a.lastStrikeTick <= COMBO_WINDOW + weapon.cooldown;
  a.comboStep = chained ? Math.min(3, (a.comboStep ?? 1) + 1) : 1;
  a.lastStrikeTick = world.tick;
  a.attackCooldown = weapon.cooldown;
  a.fightTicks = Math.max(a.fightTicks ?? 0, 240);
  a.punchTicks = 36;
  const t = targetInReach(world, a, weapon.reach, only);
  if (!t) { a.comboStep = 0; return null; }
  a.facing = Math.abs(t.x - a.x) >= Math.abs(t.y - a.y) ? (t.x > a.x ? "e" : "w") : t.y > a.y ? "s" : "n";
  // a sidestep in progress: the blow cuts air
  if ((t.dodgeTicks ?? 0) > 0) { a.comboStep = 0; return { targetId: t.id, damage: 0, blocked: false, knockedDown: false, dodged: true }; }
  const step = a.comboStep ?? 1;
  let damage = Math.max(1, Math.round((weapon.damage + power / 3 - toughness / 4) * COMBO_MULT[step]));
  const blocked = (t.guardTicks ?? 0) > 0;
  if (blocked) damage = Math.max(0, Math.floor(damage * GUARD_FACTOR));
  const armored = isArmored(t);
  if (armored && !blocked) damage = Math.max(0.5, damage * ARMOR_FACTOR);
  t.hurtTicks = HURT_TICKS;
  // the finisher staggers (no swing back for a moment) and shoves them back a tile
  let staggered = false;
  if (step === 3 && !blocked) {
    t.staggerTicks = STAGGER_TICKS; t.windupTicks = 0; staggered = true;
    const nx = t.x + Math.sign(t.x - a.x), ny = t.y + Math.sign(t.y - a.y);
    if (isWorldWalkable(world, nx, ny, t.id)) { t.x = nx; t.y = ny; }
  }
  let knockedDown = false, killed = false;
  if (t.kind === "npc") {
    if ((t.downTicks ?? 0) > 0) {
      // hitting someone on the floor: realistic, it can kill
      t.downHits = (t.downHits ?? 0) + 1;
      if (t.downHits >= (armored ? ARMORED_DOWN_HITS : DOWN_HITS_TO_KILL) || (weapon.id === "knife" && !armored)) { t.dead = true; t.downTicks = Number.MAX_SAFE_INTEGER; killed = true; }
      return { targetId: t.id, damage, blocked: false, knockedDown: false, combo: step, killed };
    }
    t.hp = hpOf(t) - damage;
    if (t.hp <= 0) {
      t.hp = 0; t.downTicks = armored ? KNOCKDOWN_TICKS / 2 : KNOCKDOWN_TICKS; t.aimTicks = 0; t.hostileTo = undefined; knockedDown = true;
      // a knife or a crushing finisher can kill outright
      if (weapon.id === "knife" && !armored && Math.random() < 0.35) { t.dead = true; t.downTicks = Number.MAX_SAFE_INTEGER; killed = true; }
    }
    else if (FIGHTS_BACK.has(t.npcRole ?? "")) { t.hostileTo = a.id; t.standoffDone = true; }
    else fleeFrom(world, t, a);
  }
  return { targetId: t.id, damage, blocked, knockedDown, combo: step, staggered, killed };
}

/** Sidestep: one tile to the side of where you face (or back if the side is blocked), a moment where blows miss. */
export function dodge(world: World, e: Entity): boolean {
  if ((e.dodgeTicks ?? 0) > 0 || (e.downTicks ?? 0) > 0) return false;
  const side: Array<[number, number]> = e.facing === "n" || e.facing === "s" ? [[1, 0], [-1, 0]] : [[0, 1], [0, -1]];
  const back: [number, number] = e.facing === "n" ? [0, 1] : e.facing === "s" ? [0, -1] : e.facing === "e" ? [-1, 0] : [1, 0];
  for (const [dx, dy] of [...side.sort(() => Math.random() - 0.5), back]) {
    if (isWorldWalkable(world, e.x + dx, e.y + dy, e.id)) { e.x += dx; e.y += dy; e.dodgeTicks = DODGE_TICKS; return true; }
  }
  e.dodgeTicks = DODGE_TICKS; // nowhere to go: a duck in place still slips one blow
  return true;
}

function fleeFrom(world: World, t: Entity, a: Entity) {
  const dx = Math.sign(t.x - a.x) || 1, dy = Math.sign(t.y - a.y);
  const goal = { x: t.x + dx * 12, y: t.y + dy * 12 };
  if (isWorldWalkable(world, goal.x, goal.y, t.id)) { t.npcWaypoints = [goal]; t.npcWaypointIndex = 0; t.npcPath = []; t.pauseTicks = 0; }
}

/**
 * Per tick: timers run down, knocked-down people get back up (sore, half health, no longer angry),
 * and hostile NPCs close in and swing at whoever they are angry with. Returns the blows that landed on the player.
 */
/** [SIMPLE] Turn-based fights: while on, people fighting the player wait for their turn instead of swinging live. */
export const TURN_BASED = { on: false };
/** The breath between one attacker's swing and the next one's, so a crowd can be answered. */
const CROWD_BEAT = 50;

export function combatTick(world: World, playerId: string, playerGuard: boolean): Array<{ from: string; damage: number; blocked: boolean; dodged?: boolean; gun?: boolean }> {
  // a crowd takes turns: one swing at a time on the same person, so each can be read, blocked or dodged
  const swinging = new Set<string>();
  for (const e of world.entities.values()) if (((e.windupTicks ?? 0) > 0 || (e.aimTicks ?? 0) > 0) && e.hostileTo && !(e.downTicks ?? 0)) swinging.add(e.hostileTo);
  const blows: Array<{ from: string; damage: number; blocked: boolean; dodged?: boolean; gun?: boolean }> = [];
  const player = world.entities.get(playerId);
  if (player) player.guardTicks = playerGuard ? 2 : 0;
  for (const e of world.entities.values()) {
    if ((e.crowdTicks ?? 0) > 0) e.crowdTicks! -= 1;
    if ((e.attackCooldown ?? 0) > 0) e.attackCooldown! -= 1;
    if ((e.hurtTicks ?? 0) > 0) e.hurtTicks! -= 1;
    if ((e.dodgeTicks ?? 0) > 0) e.dodgeTicks! -= 1;
    if ((e.staggerTicks ?? 0) > 0) e.staggerTicks! -= 1;
    if (e.dead) continue;
    if ((e.downTicks ?? 0) > 0) {
      e.downTicks! -= 1;
      if (e.downTicks === 0) { e.hp = Math.ceil((HP_BY_ROLE[e.npcRole ?? "visitor"] ?? 10) / 2); e.downHits = 0; }
      continue;
    }
    if (e.wind) e.wind = Math.max(0, e.wind - ((e.breatherTicks ?? 0) > 0 ? 0.004 : 0.0012));
    if ((e.breatherTicks ?? 0) > 0) e.breatherTicks! -= 1;
    if (e.kind !== "npc" || !e.hostileTo) continue;
    if (TURN_BASED.on && e.hostileTo === playerId) { e.pauseTicks = Math.max(e.pauseTicks ?? 0, 30); continue; }
    const foe = world.entities.get(e.hostileTo);
    if (!foe || (foe.downTicks ?? 0) > 0) { e.hostileTo = undefined; continue; }
    const d = Math.max(Math.abs(foe.x - e.x), Math.abs(foe.y - e.y));
    if (d > 30) { e.hostileTo = undefined; continue; }
    const guns = drawsGun(e, foe);
    if (!guns || d <= 1 || d > GUN.range || (e.staggerTicks ?? 0) > 0) e.aimTicks = 0;
    else if (clearShot(world, e, foe)) {
      e.fightTicks = Math.max(e.fightTicks ?? 0, 240);
      e.facing = Math.abs(foe.x - e.x) >= Math.abs(foe.y - e.y) ? (foe.x > e.x ? "e" : "w") : foe.y > e.y ? "s" : "n";
      if ((e.aimTicks ?? 0) > 0) {
        e.pauseTicks = 30; e.aimTicks! -= 1;
        if (e.aimTicks === 0) {
          e.attackCooldown = GUN.gap; foe.crowdTicks = CROWD_BEAT; e.shot = { tick: world.tick, x: foe.x, y: foe.y };
          const slipped = (foe.dodgeTicks ?? 0) > 0 || (foe.rollTicks ?? 0) > 0;
          const hit = !slipped && Math.random() < shotOdds(d, foe.activity === "walking");
          if (hit) foe.hurtTicks = HURT_TICKS;
          if (foe.id === playerId) blows.push({ from: e.id, damage: hit ? GUN.damage : 0, blocked: false, dodged: slipped, gun: true });
          else if (hit) { foe.hp = hpOf(foe) - GUN.damage * (isArmored(foe) ? ARMOR_FACTOR : 1); if (foe.hp <= 0) { foe.hp = 0; foe.downTicks = KNOCKDOWN_TICKS; foe.hostileTo = undefined; } }
        }
        continue;
      }
      if ((e.attackCooldown ?? 0) === 0 && !swinging.has(e.hostileTo) && !(foe.crowdTicks ?? 0)) { swinging.add(e.hostileTo); e.aimTicks = GUN.aim; e.pauseTicks = 30; continue; }
      if (d <= 5) { e.pauseTicks = 30; continue; } // close enough: hold the ground between shots
    } else e.aimTicks = 0; // lost the line: move up and try again
    if (d <= 1) {
      e.pauseTicks = 30;
      const weapon = e.npcRole === "collector" ? WEAPONS.notepad : WEAPONS.fists;
      // NPCs telegraph: a wind-up you can see (they pull back) before the blow lands, so you can guard or sidestep
      if ((e.windupTicks ?? 0) > 0) {
        e.windupTicks! -= 1;
        e.punchTicks = 36;
        if (e.windupTicks === 0 && (e.staggerTicks ?? 0) === 0) {
          // every swing spends their breath too; a spent fighter hits softer and slower
          foe.crowdTicks = CROWD_BEAT;
          const spent = e.wind ?? 0;
          const r = strike(world, e, weapon, Math.max(0, (e.npcRole === "security" || e.id === "yakuza-bodyguard" ? 6 : 3) * (1 - spent * 0.6)), 0, (t) => t.id === e.hostileTo);
          e.wind = Math.min(1, spent + (e.npcRole === "security" ? 0.09 : 0.13));
          if (spent > 0.6 && e.attackCooldown) e.attackCooldown = Math.round(e.attackCooldown * 1.6);
          if (r && r.targetId === playerId) blows.push({ from: e.id, damage: r.damage, blocked: r.blocked, dodged: r.dodged });
        }
      } else if ((e.wind ?? 0) >= 1) {
        // out of breath: they back off a step and pant before they can go again
        e.pauseTicks = 150; e.wind = 0.75; e.breatherTicks = 150;
      } else if ((e.attackCooldown ?? 0) === 0 && (e.staggerTicks ?? 0) === 0 && !swinging.has(e.hostileTo) && !(foe.crowdTicks ?? 0) && Math.random() < 0.04 * (1 - (e.wind ?? 0) * 0.6)) {
        swinging.add(e.hostileTo);
        e.windupTicks = WINDUP_TICKS + Math.round((e.wind ?? 0) * 14);
      }
    } else if ((world.tick % 30) === 0) {
      const by = besideFoe(world, e, foe);
      if (by) { e.npcWaypoints = [by.at]; e.npcWaypointIndex = 0; e.npcPath = by.path; e.pauseTicks = 0; }
    }
  }
  return blows;
}
