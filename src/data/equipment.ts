import { GOODS } from './items';

/** Рівнів немає: персонаж сильнішає лише через спорядження. */
export interface Stats {
  hp: number; stamina: number; staminaRegen: number;
  /** Частка шкоди, яку поглинає броня. */ defense: number;
  /** Множник вартості перекату та ривка. */ mobilityCost: number;
  moveSpeed: number;
}
/** Комірки вікна персонажа. */
export const GEAR_SLOTS = ['head', 'chest', 'hands', 'legs', 'feet', 'main', 'off'] as const;
export type Slot = (typeof GEAR_SLOTS)[number];
export const SLOT_NAMES: Record<Slot, string> = {
  head: 'Голова', chest: 'Нагрудник', hands: 'Рукавиці', legs: 'Ноги', feet: 'Чоботи', main: 'Права рука', off: 'Ліва рука',
};
/** Слот -> id предмета з data/items.ts. */
export type Equipment = Partial<Record<Slot, string>>;

/** Будь-який клас може носити будь-що; ціна - витривалість. */
export function computeStats(base: Stats, eq: Equipment, boons: Partial<Stats>[] = []): Stats {
  const s = { ...base };
  for (const mods of [...boons, ...Object.values(eq).map((id) => (id && GOODS[id].mods) || {})]) {
    for (const k of Object.keys(mods) as (keyof Stats)[]) s[k] += mods[k]!;
  }
  return s;
}
