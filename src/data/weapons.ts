import type { ClipName } from '../characters/clips';

export interface AttackData {
  clip: ClipName;
  /** Тривалість фаз у секундах: замах, активний удар, відновлення. */
  windup: number; active: number; recover: number;
  damage: number; poise: number; stamina: number;
  reach: number; /** Повний кут конуса, градуси. */ arc: number;
  /** Швидкість підкроку під час удару, м/с. */ lunge: number;
  knockback: number;
  shake?: number; slam?: boolean;
}
/** absorb - частка заблокованої шкоди, cost - витрата витривалості на одиницю шкоди. */
export interface BlockData { absorb: number; cost: number }
export interface WeaponData {
  id: string; name: string; trail: number;
  /** Швидка чи повільна. Будь-яка зброя лежить в одній руці, тож щит можна носити з кожною. */ pace: 'fast' | 'slow';
  light: AttackData[]; heavy: AttackData; dashAttack: AttackData;
  /** Блок без щита. */ block: BlockData;
}

export const WEAPONS: Record<string, WeaponData> = {
  /** Порожні руки: слабко, зате швидко й дешево. */
  fists: {
    id: 'fists', name: 'Кулаки', pace: 'fast', trail: 0xfff0d0,
    light: [
      { clip: 'punchL', windup: 0.12, active: 0.1, recover: 0.2, damage: 8, poise: 9, stamina: 7, reach: 1.5, arc: 90, lunge: 4, knockback: 1.6 },
      { clip: 'punchR', windup: 0.12, active: 0.1, recover: 0.22, damage: 8, poise: 9, stamina: 7, reach: 1.5, arc: 90, lunge: 4, knockback: 1.6 },
      { clip: 'uppercut', windup: 0.2, active: 0.12, recover: 0.32, damage: 14, poise: 20, stamina: 10, reach: 1.5, arc: 80, lunge: 5, knockback: 3.5 },
    ],
    heavy: { clip: 'hammer', windup: 0.42, active: 0.13, recover: 0.42, damage: 26, poise: 45, stamina: 20, reach: 1.7, arc: 90, lunge: 6, knockback: 6, shake: 0.25 },
    dashAttack: { clip: 'punchR', windup: 0.06, active: 0.14, recover: 0.32, damage: 16, poise: 30, stamina: 10, reach: 1.7, arc: 100, lunge: 11, knockback: 6 },
    block: { absorb: 0.3, cost: 0.6 },
  },
  sword: {
    id: 'sword', name: 'Меч', pace: 'fast', trail: 0x66ddff,
    light: [
      { clip: 'slashR', windup: 0.2, active: 0.15, recover: 0.3, damage: 22, poise: 20, stamina: 13, reach: 2.2, arc: 130, lunge: 4.5, knockback: 2.5 },
      { clip: 'slashL', windup: 0.17, active: 0.15, recover: 0.3, damage: 22, poise: 20, stamina: 13, reach: 2.2, arc: 130, lunge: 4.5, knockback: 2.5 },
      { clip: 'chop', windup: 0.25, active: 0.14, recover: 0.4, damage: 30, poise: 32, stamina: 16, reach: 2.4, arc: 80, lunge: 6, knockback: 4 },
    ],
    heavy: { clip: 'heavyChop', windup: 0.55, active: 0.15, recover: 0.55, damage: 58, poise: 70, stamina: 30, reach: 2.5, arc: 90, lunge: 7, knockback: 7, shake: 0.35 },
    dashAttack: { clip: 'slashR', windup: 0.07, active: 0.18, recover: 0.4, damage: 34, poise: 45, stamina: 15, reach: 2.5, arc: 140, lunge: 11, knockback: 6 },
    block: { absorb: 0.5, cost: 1.2 },
  },
  greatsword: {
    id: 'greatsword', name: 'Великий меч', pace: 'slow', trail: 0xff9a3c,
    light: [
      { clip: 'bigSweepR', windup: 0.36, active: 0.2, recover: 0.4, damage: 38, poise: 40, stamina: 19, reach: 2.9, arc: 170, lunge: 4.5, knockback: 5, shake: 0.12 },
      { clip: 'bigSweepL', windup: 0.32, active: 0.2, recover: 0.45, damage: 38, poise: 40, stamina: 19, reach: 2.9, arc: 170, lunge: 4.5, knockback: 5, shake: 0.12 },
    ],
    heavy: { clip: 'bigSlam', windup: 0.82, active: 0.14, recover: 0.75, damage: 96, poise: 120, stamina: 40, reach: 3.1, arc: 90, lunge: 6, knockback: 10, shake: 0.6, slam: true },
    dashAttack: { clip: 'bigSweepR', windup: 0.14, active: 0.22, recover: 0.55, damage: 50, poise: 70, stamina: 22, reach: 3, arc: 170, lunge: 11, knockback: 8, shake: 0.25 },
    block: { absorb: 0.65, cost: 1.5 },
  },
};
