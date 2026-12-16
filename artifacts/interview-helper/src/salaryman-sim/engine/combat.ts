import type { Entity, World } from "./types";
import { isWorldWalkable } from "./world";

/**
 * Melee first, weapons next. Everything is in quarter hearts, like stamina.
 * Ticks are sim ticks (60 a second).
 */
export type WeaponId = "fists" | "notepad" | "bat" | "knife" | "pipe" | "pistol";
export type Weapon = { id: WeaponId; label: string; damage: number; reach: number; cooldown: number; ranged?: boolean; /** Pockets item names that count as this weapon. */ items: string[] };

export const WEAPONS: Record<WeaponId, Weapon> = {
  fists: { id: "fists", label: "FISTS", damage: 1, reach: 1, cooldown: 36, items: [] },
  notepad: { id: "notepad", label: "NOTEPAD", damage: 1, reach: 1, cooldown: 40, items: ["NOTEPAD"] },
  knife: { id: "knife", label: "KNIFE", damage: 2, reach: 1, cooldown: 30, items: ["KNIFE"] },
  bat: { id: "bat", label: "BAT", damage: 3, reach: 2, cooldown: 60, items: ["BAT", "BASEBALL BAT"] },
  pipe: { id: "pipe", label: "PIPE", damage: 3, reach: 2, cooldown: 66, items: ["PIPE", "LEAD PIPE"] },
  // guns come after melee: the stats are here so the table is complete, the shooting is not built yet
  pistol: { id: "pistol", label: "PISTOL", damage: 4, reach: 10, cooldown: 70, ranged: true, items: ["PISTOL"] },
};

export const weaponFor = (item: string | null | undefined): Weapon => {
  const n = (item ?? "").toUpperCase();
  return Object.values(WEAPONS).find((w) => w.items.includes(n) && !w.ranged) ?? WEAPONS.fists;
};

/** Hit points by role, in quarter hearts. The player's hit points are their stamina. */
export const HP_BY_ROLE: Record<string, number> = { security: 20, collector: 14, builder: 16, engineer: 12, receptionist: 10, dancer: 10, visitor: 10 };
/** Who swings back when hit; everyone else backs off. */
const FIGHTS_BACK = new Set(["security", "collector", "builder"]);

export const KNOCKDOWN_TICKS = 60 * 25;
export const HURT_TICKS = 18;
/** Guarding (holding the stance) takes the sting out of most blows. */
export const GUARD_FACTOR = 0.25;

const FACING: Record<Entity["facing"], [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export function hpOf(e: Entity): number {
  if (e.hp === undefined) e.hp = HP_BY_ROLE[e.npcRole ?? "visitor"] ?? 10;
  return e.hp;
}

/** Who a swing from `a` would land on: the nearest standing person in reach, the one in front preferred. */
export function targetInReach(world: World, a: Entity, reach: number): Entity | null {
  const [fx, fy] = FACING[a.facing];
  let best: Entity | null = null;
  let bestScore = Infinity;
  for (const e of world.entities.values()) {
    if (e.id === a.id || (e.downTicks ?? 0) > 0) continue;
    const dx = e.x - a.x, dy = e.y - a.y;
    const d = Math.max(Math.abs(dx), Math.abs(dy));
    if (d === 0 || d > reach) continue;
    const front = dx * fx + dy * fy > 0 ? 0 : 0.5;
    const score = d + front;
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

export type StrikeResult = { targetId: string; damage: number; blocked: boolean; knockedDown: boolean } | null;

/**
 * One swing. `power` is the attacker's attack stat, `toughness` the target's defense stat.
 * Damage = weapon + power/3 − toughness/4, at least 1 (a quarter heart); a guard cuts it to a quarter.
 * The victim turns hostile toward the attacker (or backs off if they are not the fighting kind).
 */
export function strike(world: World, a: Entity, weapon: Weapon, power = 0, toughness = 0): StrikeResult {
  if ((a.attackCooldown ?? 0) > 0 || (a.downTicks ?? 0) > 0) return null;
  a.attackCooldown = weapon.cooldown;
  a.fightTicks = Math.max(a.fightTicks ?? 0, 240);
  a.punchTicks = 36;
  const t = targetInReach(world, a, weapon.reach);
  if (!t) return null;
  a.facing = Math.abs(t.x - a.x) >= Math.abs(t.y - a.y) ? (t.x > a.x ? "e" : "w") : t.y > a.y ? "s" : "n";
  let damage = Math.max(1, Math.round(weapon.damage + power / 3 - toughness / 4));
  const blocked = (t.guardTicks ?? 0) > 0;
  if (blocked) damage = Math.max(0, Math.floor(damage * GUARD_FACTOR));
  t.hurtTicks = HURT_TICKS;
  let knockedDown = false;
  if (t.kind === "npc") {
    t.hp = hpOf(t) - damage;
    if (t.hp <= 0) { t.hp = 0; t.downTicks = KNOCKDOWN_TICKS; t.hostileTo = undefined; knockedDown = true; }
    else if (FIGHTS_BACK.has(t.npcRole ?? "")) t.hostileTo = a.id;
    else fleeFrom(world, t, a);
  }
  return { targetId: t.id, damage, blocked, knockedDown };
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
export function combatTick(world: World, playerId: string, playerGuard: boolean): Array<{ from: string; damage: number; blocked: boolean }> {
  const blows: Array<{ from: string; damage: number; blocked: boolean }> = [];
  const player = world.entities.get(playerId);
  if (player) player.guardTicks = playerGuard ? 2 : 0;
  for (const e of world.entities.values()) {
    if ((e.attackCooldown ?? 0) > 0) e.attackCooldown! -= 1;
    if ((e.hurtTicks ?? 0) > 0) e.hurtTicks! -= 1;
    if ((e.downTicks ?? 0) > 0) {
      e.downTicks! -= 1;
      if (e.downTicks === 0) e.hp = Math.ceil((HP_BY_ROLE[e.npcRole ?? "visitor"] ?? 10) / 2);
      continue;
    }
    if (e.kind !== "npc" || !e.hostileTo) continue;
    const foe = world.entities.get(e.hostileTo);
    if (!foe || (foe.downTicks ?? 0) > 0) { e.hostileTo = undefined; continue; }
    const d = Math.max(Math.abs(foe.x - e.x), Math.abs(foe.y - e.y));
    if (d > 30) { e.hostileTo = undefined; continue; }
    if (d <= 1) {
      e.pauseTicks = 30;
      const weapon = e.npcRole === "collector" ? WEAPONS.notepad : WEAPONS.fists;
      // NPCs swing slower than their cooldown alone, so a fight can be read and answered
      if ((e.attackCooldown ?? 0) === 0 && Math.random() < 0.04) {
        const r = strike(world, e, weapon, e.npcRole === "security" ? 6 : 3, 0);
        if (r && r.targetId === playerId) blows.push({ from: e.id, damage: r.damage, blocked: r.blocked });
      }
    } else if ((world.tick % 30) === 0) {
      e.npcWaypoints = [{ x: foe.x, y: foe.y }]; e.npcWaypointIndex = 0; e.npcPath = []; e.pauseTicks = 0;
    }
  }
  return blows;
}
