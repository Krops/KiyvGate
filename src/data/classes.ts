import type { Equipment, Stats } from './equipment';

export type ClassId = 'warrior' | 'mage' | 'shooter';
export type AbilitySlot = 'light' | 'heavy' | 'jump' | 'roll' | 'dash' | 'heal';
export interface ClassData {
  id: ClassId; name: string; playable: boolean;
  base: Stats;
  /** Що одягнено і що лежить у сумці на початку гри. */ equipment: Equipment; bag: string[];
  /** Ключі з реєстру ABILITIES (combat/abilities.ts): яка здібність висить на якій дії. */
  abilities: Partial<Record<AbilitySlot, string>>;
}

const base: Stats = { hp: 100, stamina: 100, staminaRegen: 34, defense: 0, mobilityCost: 1, moveSpeed: 5 };

export const CLASSES: Record<ClassId, ClassData> = {
  warrior: {
    id: 'warrior', name: 'Воїн', playable: true, base: { ...base, hp: 120, stamina: 120 },
    equipment: { head: 'metroHelm', chest: 'metroPlate', hands: 'metroGloves', legs: 'metroLegs', feet: 'metroBoots', main: 'metroSword', off: 'metroShield' }, bag: ['railSword'],
    abilities: { light: 'meleeLight', heavy: 'meleeHeavy', jump: 'jump', roll: 'roll', dash: 'dash', heal: 'drink' },
  },
  // Заготовки: додайте здібності в реєстр, модель і playable: true.
  mage: { id: 'mage', name: 'Маг', playable: false, base: { ...base, hp: 80, stamina: 140 }, equipment: {}, bag: [], abilities: { jump: 'jump', roll: 'roll', heal: 'drink' } },
  shooter: { id: 'shooter', name: 'Стрілець', playable: false, base: { ...base, hp: 95, stamina: 115 }, equipment: {}, bag: [], abilities: { jump: 'jump', roll: 'roll', heal: 'drink' } },
};
