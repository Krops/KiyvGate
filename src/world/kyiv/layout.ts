/** Спільні розміри зони. Z росте від станції вздовж тунелю і вулиці. */
export const GROUND = 14;                       // рівень вулиці
export const HALL = 4;                          // півширина центрального залу
export const PLAT_OUT = 9.3;                    // край платформи
export const WALL_X = 13.4;                     // зовнішня стіна колійного залу
export const RAIL_Y = -1.1;
export const ST_Z0 = -30, ST_Z1 = 30;           // станція
export const STAIR_END = 57;                    // верх сходів
export const TRACK_X = 11.35;

/** Тунель: 102 кільця по 3 м ≈ 300 метрів, плавно вигинається і повертається до осі. */
export const RING = 3, RINGS = 102, DOOR_RING = 96;
export const tunnelZ = (i: number) => ST_Z1 + i * RING;
export const tunnelX = (z: number) => TRACK_X + 8 * (1 - Math.cos(((z - ST_Z1) / (RINGS * RING)) * Math.PI * 2));
export const DOOR_Z = tunnelZ(DOOR_RING) + RING / 2;
/** Кругла вентшахта: x - місце героя на драбині, cx і r - вісь та радіус стовбура. */
export const SHAFT = { x: 3.6, z: DOOR_Z, cx: 3.95, r: 1 };
