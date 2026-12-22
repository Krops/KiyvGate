import type { LootEntry } from './items';
import type { ClipName } from '../characters/clips';
import type { Rig } from '../characters/Rig';
import { buildBrute, buildGunner, buildImp } from '../characters/models';

export interface EnemyAttack {
  clip: ClipName;
  windup: number; active: number; recover: number;
  damage: number; poise: number; knockback: number;
  /** Дистанція, з якої ШІ обирає цю атаку. */ minRange: number; maxRange: number;
  reach: number; arc: number; lunge: number; cooldown: number; weight: number;
  slam?: boolean;
  /** Постріл чергою замість удару. */ bullets?: { count: number; interval: number; speed: number; spread: number };
}
export interface EnemyData {
  id: string; name: string; tags: string[]; build: () => Rig;
  hp: number; speed: number; radius: number; height: number; poise: number; mass: number;
  sight: number; leash: number; /** Бажана дистанція бою. */ keep: number;
  blood: number; attacks: EnemyAttack[];
  /** Що може лишитись у попелі. */ loot: LootEntry[];
}

const DEMON_LOOT: LootEntry[] = [{ item: 'demonMeat', chance: 0.5 }];

export const ENEMIES: Record<string, EnemyData> = {
  imp: {
    id: 'imp', name: 'Біс', tags: ['demon'], build: buildImp,
    hp: 62, speed: 4.6, radius: 0.42, height: 1.4, poise: 24, mass: 1, sight: 15, leash: 34, keep: 1.7, blood: 0xff7a2a, loot: DEMON_LOOT,
    attacks: [
      { clip: 'claw', windup: 0.46, active: 0.14, recover: 0.6, damage: 14, poise: 22, knockback: 3, minRange: 0, maxRange: 2.2, reach: 1.9, arc: 100, lunge: 4, cooldown: 1.1, weight: 3 },
      { clip: 'clawDouble', windup: 0.62, active: 0.2, recover: 0.8, damage: 20, poise: 34, knockback: 5, minRange: 2.4, maxRange: 4.6, reach: 2, arc: 90, lunge: 11, cooldown: 2, weight: 2 },
    ],
  },
  brute: {
    id: 'brute', name: 'Рогатий', tags: ['demon'], build: buildBrute,
    hp: 210, speed: 2.7, radius: 0.75, height: 2.3, poise: 95, mass: 4, sight: 16, leash: 34, keep: 2.4, blood: 0xc06aff, loot: DEMON_LOOT,
    attacks: [
      { clip: 'slam', windup: 0.95, active: 0.16, recover: 1.1, damage: 38, poise: 80, knockback: 9, minRange: 0, maxRange: 3.2, reach: 3.1, arc: 110, lunge: 3.5, cooldown: 1.6, weight: 2, slam: true },
      { clip: 'backhand', windup: 0.62, active: 0.2, recover: 0.8, damage: 24, poise: 50, knockback: 7, minRange: 0, maxRange: 2.9, reach: 2.8, arc: 190, lunge: 2, cooldown: 1.2, weight: 3 },
    ],
  },
  gunner: {
    id: 'gunner', name: 'Стрілець пекла', tags: ['demon'], build: buildGunner,
    hp: 52, speed: 3.2, radius: 0.4, height: 1.6, poise: 18, mass: 1, sight: 24, leash: 36, keep: 11, blood: 0x9dff4a, loot: DEMON_LOOT,
    attacks: [
      { clip: 'aim', windup: 0.95, active: 0.5, recover: 0.7, damage: 9, poise: 10, knockback: 1, minRange: 2.5, maxRange: 20, reach: 0, arc: 0, lunge: 0, cooldown: 2.1, weight: 3, bullets: { count: 3, interval: 0.17, speed: 24, spread: 0.035 } },
      { clip: 'backhand', windup: 0.5, active: 0.15, recover: 0.7, damage: 12, poise: 24, knockback: 6, minRange: 0, maxRange: 2, reach: 1.9, arc: 120, lunge: 2, cooldown: 1.2, weight: 3 },
    ],
  },
};
