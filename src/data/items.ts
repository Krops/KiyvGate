import type { Slot, Stats } from './equipment';
import type { BlockData } from './weapons';

/** Предмет, що лежить у сумці. Без stack займає цілий слот. */
export interface ItemData {
  id: string; name: string; desc: string;
  /** Скільки штук вміщує один слот (типово 1). */ stack?: number;
  /** Куди одягається; без slot предмет не одягнути. */ slot?: Slot;
  mods?: Partial<Stats>;
  /** Для слота main: ключ із data/weapons.ts. */ weapon?: string;
  /** Для слота off: як блокує щит. */ block?: BlockData;
  /** SVG-розмітка іконки у полі 48×48. */ icon: string;
}
/** Рядок таблиці здобичі: шанс 0..1 і кількість. */
export interface LootEntry { item: string; chance: number; min?: number; max?: number }

const svg = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
/** Спільний контур і кольори лат: сталь, тінь, латунь. */
const plate = (body: string) => svg(`<g stroke="#1d1318" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${body}</g>`);
const ST = '#93a3b3', LT = '#c6d2dc', DK = '#5b6976', BR = '#d9a94f', BL = '#3f7fe0', GL = '#54e06a';

export const GOODS: Record<string, ItemData> = {
  metroHelm: {
    id: 'metroHelm', name: 'Шолом метробудівця', slot: 'head', mods: { hp: 4, defense: 0.03, stamina: -1, staminaRegen: -0.5, mobilityCost: 0.01 },
    desc: 'Глухий шолом із синім плюмажем. У щілині світяться прилади.',
    icon: plate(`<path d="M22 10C22 3 34 2 41 9c-4 0-5 3-4 7z" fill="${BL}"/><path d="M9 24C9 13 16 8 24 8s15 5 15 16v11l-7 7H16l-7-7z" fill="${ST}"/>
      <path d="M13 20c1-6 5-9 10-9" fill="none" stroke="${LT}"/><path d="M8 22h32v7H8z" fill="#141014"/><path d="M8 22h32M8 29h32" stroke="${BR}"/>
      <path d="M16 25.5h4M28 25.5h4" stroke="${GL}" stroke-width="3.4"/><path d="M24 31v10M18 34v4M30 34v4" stroke-width="2"/>`),
  },
  metroPlate: {
    id: 'metroPlate', name: 'Кираса метробудівця', slot: 'chest', mods: { hp: 8, defense: 0.07, stamina: -4, staminaRegen: -2, mobilityCost: 0.04 },
    desc: 'Нагрудник, наплічники й шарф. На спині гуде блок живлення.',
    icon: plate(`<path d="M5 20c0-8 6-12 12-11v13L7 25z" fill="${DK}"/><path d="M43 20c0-8-6-12-12-11v13l10 3z" fill="${DK}"/>
      <path d="M14 11l10 4 10-4 2 14-3 15H15l-3-15z" fill="${ST}"/><path d="M15 9c5 5 13 5 18 0l1 5c-6 5-14 5-20 0z" fill="${BL}"/>
      <path d="M13 29l11 4 11-4M15 36l9 3 9-3" fill="none" stroke="${BR}"/><path d="M24 18v11M20 20v5c0 2 8 2 8 0v-5" fill="none" stroke="${BR}" stroke-width="2"/>`),
  },
  metroGloves: {
    id: 'metroGloves', name: 'Рукавиці метробудівця', slot: 'hands', mods: { hp: 2, defense: 0.02, stamina: -1, mobilityCost: 0.01 },
    desc: 'Латні пальці й наручі з трьома сигнальними вогниками.',
    icon: plate(`<path d="M12 25l-4-18 20-3 1 20z" fill="${ST}"/><path d="M8 7l20-3" stroke="${BR}"/><path d="M12 24l17-2 7 6c3 3 5 7 4 11l-4 4H19c-5-4-7-12-7-19z" fill="${DK}"/>
      <path d="M22 43v-9M28 43v-9M34 42v-8" /><path d="M12 25l17-2" stroke="${BR}"/><path d="M16 11l1 0M17 15h.1M18 19h.1" stroke="${GL}" stroke-width="3.4"/>`),
  },
  metroLegs: {
    id: 'metroLegs', name: 'Набедреники метробудівця', slot: 'legs', mods: { hp: 4, defense: 0.04, stamina: -3, staminaRegen: -1, mobilityCost: 0.03 },
    desc: 'Пояс із підсумками, латна спідниця й наколінники.',
    icon: plate(`<path d="M11 8h26l3 35H28l-4-22-4 22H8z" fill="${ST}"/><path d="M10 7h28v7H10z" fill="#6b4630"/><path d="M20 6h8v9h-8z" fill="${BR}"/>
      <path d="M20 15h8l1 15-5 4-5-4z" fill="${BL}"/><path d="M9 32h11M28 32h11" stroke="${BR}"/>`),
  },
  metroBoots: {
    id: 'metroBoots', name: 'Чоботи метробудівця', slot: 'feet', mods: { hp: 2, defense: 0.02, stamina: -1, staminaRegen: -0.5, mobilityCost: 0.01 },
    desc: 'Сталеві носки й гумова підошва. Чути за два перегони.',
    icon: plate(`<path d="M16 5h15v22l10 6c3 2 4 5 3 8H14z" fill="${ST}"/><path d="M15 5h17M15 12h16" stroke="${BR}"/><path d="M13 39h31v5H13z" fill="#25282d"/>
      <path d="M31 27l-5 6M36 30l-4 5M20 16v18" fill="none" stroke="${LT}"/>`),
  },
  metroSword: {
    id: 'metroSword', name: 'Клинок станції', slot: 'main', weapon: 'sword',
    desc: 'Легкий одноручний меч із розпеченою жилою.',
    icon: plate(`<path d="M43 5l-2 9-22 21-6-6L34 7z" fill="${LT}"/><path d="M38 10L18 30" stroke="#57d7ff" stroke-width="2.6"/><path d="M9 24l15 15" stroke="#1d1318" stroke-width="8"/><path d="M9 24l15 15" stroke="${BR}" stroke-width="4"/>
      <path d="M14 34l-7 7" stroke="#1d1318" stroke-width="7"/><path d="M14 34l-7 7" stroke="#6b4630" stroke-width="3.4"/>`),
  },
  railSword: {
    id: 'railSword', name: 'Рейковий дворучник', slot: 'main', weapon: 'greatsword',
    desc: 'Викуваний із рейки метро. Займає обидві руки: щит із ним не одягнути.',
    icon: plate(`<path d="M45 3l-1 13-24 23-11-11L32 4z" fill="${ST}"/><path d="M41 7L16 32" stroke="#ff9a3c" stroke-width="3"/><path d="M34 6L12 27" stroke="#8a5a40" stroke-width="3"/>
      <path d="M6 25l17 17" stroke="#1d1318" stroke-width="9"/><path d="M6 25l17 17" stroke="${BR}" stroke-width="4.6"/><path d="M12 36l-7 7" stroke="#1d1318" stroke-width="8"/><path d="M12 36l-7 7" stroke="#6b4630" stroke-width="4"/>`),
  },
  metroShield: {
    id: 'metroShield', name: 'Щит метробудівця', slot: 'off', block: { absorb: 1, cost: 1 },
    desc: 'Колишня вивіска станції. Тримає будь-який удар, доки вистачає витривалості.',
    icon: plate(`<circle cx="24" cy="24" r="19" fill="${DK}"/><circle cx="24" cy="24" r="14" fill="#23784a" stroke="${BR}"/>
      <path d="M16 31l3.5-14 4.5 8 4.5-8L32 31" fill="none" stroke="#fff" stroke-width="3.6"/><path d="M24 6h.1M42 24h.1M24 42h.1M6 24h.1" stroke="${BR}" stroke-width="4"/>`),
  },
  demonMeat: {
    id: 'demonMeat', name: "М'ясо демонів", stack: 20,
    desc: 'Жорстке, гаряче і тхне сіркою. На станції знайдуть, що з ним робити.',
    icon: svg(`
      <path d="M31 31l7 7" stroke="#1d1318" stroke-width="10" stroke-linecap="round"/>
      <circle cx="41" cy="37" r="5" fill="#1d1318"/><circle cx="37" cy="41" r="5" fill="#1d1318"/>
      <path d="M31 31l7 7" stroke="#f3e2c4" stroke-width="5" stroke-linecap="round"/>
      <circle cx="41" cy="37" r="2.8" fill="#f3e2c4"/><circle cx="37" cy="41" r="2.8" fill="#f3e2c4"/>
      <path d="M8 12C13 4 25 4 32 11c7 7 8 17 2 22-6 5-13 1-18-3C9 25 3 20 8 12z" fill="#b3202c" stroke="#1d1318" stroke-width="3" stroke-linejoin="round"/>
      <path d="M12 14c4-5 12-5 17 0 4 4 6 9 4 12-3-7-12-14-21-12z" fill="#e8505a"/>
      <ellipse cx="20" cy="20" rx="5" ry="3.6" transform="rotate(38 20 20)" fill="#f7c9a8" stroke="#7a1420" stroke-width="1.6"/>
      <path d="M26 28l3-2M15 25l2-3M29 20l2 1" stroke="#ff9a2e" stroke-width="2.2" stroke-linecap="round"/>`),
  },
};
