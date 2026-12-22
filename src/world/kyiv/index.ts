import type { Pose } from '../../characters/Rig';
import type { ZoneDef, Ambience } from '../Zone';
import { buildStation, buildVestibule } from './station';
import { buildTunnel } from './tunnel';
import { buildSurface } from './surface';
import { DOOR_Z, GROUND as Y, RAIL_Y, tunnelX } from './layout';

const station: Ambience = { fog: 0x1a1712, near: 22, far: 95, hemiSky: 0xd8d4e8, hemiGround: 0x3c3a5c, hemi: 0.95, sun: 0, ash: 0.35, ashColor: 0xffdca0, open: 0, danger: 0 };
const tunnel: Ambience = { fog: 0x0f1414, near: 8, far: 62, hemiSky: 0xa8c4b8, hemiGround: 0x3a3848, hemi: 1.5, sun: 0, ash: 0.3, ashColor: 0x9fe0c0, open: 0, danger: 0.5, hide: 'surface' };
const street: Ambience = { fog: 0x3b2c30, near: 22, far: 170, hemiSky: 0xe0b8a8, hemiGround: 0x5c4a68, hemi: 1.5, sun: 3.4, ash: 0.9, ashColor: 0xd9a888, open: 1, danger: 0.7, storm: 1 };
const tz = (z: number, dx = 0): [number, number, number] => [tunnelX(z) + dx, RAIL_Y, z];

// Постави мешканців
const HANDS_ON_BELT: Pose = { torso: [-3, 0, 0], shR: [14, 34, -34], elR: [-78, 0, 0], shL: [14, -34, 34], elL: [-78, 0, 0], hipR: [0, 0, -9], hipL: [0, 0, 9] };
const HAND_ON_HIP: Pose = { hips: [0, 0, 4], torso: [0, 0, -5], head: [0, 0, 4], shR: [0, 0, -14], elR: [-30, 0, 0], shL: [16, -36, 38], elL: [-84, 0, 0], hipR: [0, 0, -10], hipL: [-8, 0, 2], knL: [10, 0, 0] };
const ARMS_CROSSED: Pose = { torso: [-4, 0, 0], head: [4, 0, 0], shR: [-42, 44, -8], elR: [-82, 0, 0], shL: [-50, -40, 8], elL: [-88, 0, 0], hipR: [0, 0, -12], hipL: [0, 0, 12] };
const CURIOUS: Pose = { torso: [10, 0, 0], head: [-12, 0, 6], shR: [24, 0, -20], elR: [-20, 0, 0], shL: [24, 0, 20], elL: [-20, 0, 0], hipR: [0, 10, -4], hipL: [0, -10, 4] };

/** Перша зона світу: станція, тунель і квартал над ними. */
export const GOLDEN_GATE: ZoneDef = {
  id: 'golden-gate', name: 'Золоті Ворота',
  // Гравець з'являється перед Миколою, біля стіни поруч зі сходами.
  start: { pos: [-1.3, 0, 24.6], yaw: -0.9 },
  respawn: { pos: [1.1, 0, 21], yaw: 0 },
  storm: { ground: Y, wind: [0.85, -0.5], color: 0x4c3f40 },
  regions: [
    { id: 'shaft', name: 'Вентиляційна шахта', min: [2, -3, DOOR_Z - 3], max: [9.2, Y - 0.6, DOOR_Z + 3], ambience: { ...station, fog: 0x15110e, danger: 0.3 } },
    { id: 'tunnel', name: 'Північний тунель', min: [5, -5, 31.5], max: [40, 8, 400], ambience: tunnel },
    { id: 'stairs', name: 'Вестибюль станції', min: [-4.5, 1, 30], max: [4.5, Y - 0.5, 60], ambience: { ...station, fog: 0x4a3026, hemi: 1.6, ash: 0.6, open: 0.5, storm: 0.45 } },
    { id: 'station', name: 'Станція «Золоті Ворота»', min: [-20, -8, -45], max: [20, 12, 45], ambience: station },
    { id: 'plaza', name: 'Барикади', min: [-18, Y - 2, 40], max: [18, 60, 77], ambience: { ...street, danger: 0.2 } },
    { id: 'vent', name: 'Володимирська вулиця', min: [1, Y - 1, DOOR_Z - 9], max: [15, Y + 8, DOOR_Z + 9], ambience: street },
    { id: 'gate', name: 'Руїни Золотих Воріт', min: [-40, Y - 2, 152], max: [40, 60, 186], ambience: { ...street, danger: 0.9, hide: 'under' } },
    { id: 'street', name: 'Володимирська вулиця', min: [-80, Y - 2, 0], max: [80, 90, 400], ambience: { ...street, hide: 'under' } },
  ],
  npcs: [
    {
      id: 'mykola', name: 'Микола, черговий станції', pos: [-3.1, 0, 25.9], yaw: 2.2,
      look: { iris: 0x6f8790, skin: 0xe0b290, hair: 0xcfcbc2, style: 'cropped', steel: 0x7f8c80, trim: 0xb9a56a, hat: 'cap', cloth: 0x35402f, scarf: 0x8a7a3c, armor: 'heavy', brow: 8, moustache: true, idle: HANDS_ON_BELT },
    },
    {
      id: 'halyna', name: 'Галина, грибниця', pos: [-5, 0, -1.5], yaw: 1.4,
      look: { iris: 0x5f9a3c, skin: 0xecc09c, hair: 0xb5562c, style: 'braids', steel: 0x9a949c, trim: 0xc99b6a, hat: 'kerchief', cloth: 0x6a2f3c, scarf: 0xd9a43a, apron: 0xc9b48a, armor: 'light', brow: -6, lashes: true, scale: 0.95, idle: HAND_ON_HIP },
    },
    {
      id: 'taras', name: 'Тарас, механік', pos: [-2.7, 0, 10.87], yaw: 2.9,
      look: { iris: 0x9a5a26, skin: 0xbf8a62, hair: 0x3a2a22, style: 'bald', steel: 0x74828f, trim: 0xb0764a, hat: 'mask', cloth: 0x2f3f52, apron: 0x6b4630, armor: 'heavy', brow: 16, beard: true, scale: 1.06, idle: ARMS_CROSSED },
    },
    {
      id: 'olia', name: 'Оля', pos: [1.2, 0, 16.4], yaw: 0.5,
      look: { iris: 0x3f86c4, skin: 0xf2c6a4, hair: 0xe0b04a, style: 'pigtails', steel: 0xa0a8ac, trim: 0xc9b07a, hat: 'pot', cloth: 0x3f5a7a, scarf: 0xc9432e, armor: 'light', brow: -10, lashes: true, freckles: true, scale: 0.72, idle: CURIOUS },
    },
  ],
  spawns: [
    // Одразу за барикадами
    { enemy: 'imp', pos: [-4, Y, 84] }, { enemy: 'imp', pos: [3.5, Y, 87] }, { enemy: 'imp', pos: [0, Y, 93] },
    { enemy: 'imp', pos: [19, Y, 86], yaw: -2.4 }, { enemy: 'imp', pos: [-20, Y, 89], yaw: 2.4 },
    { enemy: 'gunner', pos: [9, Y, 99] }, { enemy: 'brute', pos: [-3, Y, 112] },
    // Вулиця
    { enemy: 'imp', pos: [-3, Y, 128] }, { enemy: 'imp', pos: [-6, Y, 130] }, { enemy: 'gunner', pos: [2, Y, 142] },
    { enemy: 'brute', pos: [0, Y, 170] }, { enemy: 'imp', pos: [2, Y, 184] }, { enemy: 'imp', pos: [-2, Y, 186] },
    { enemy: 'gunner', pos: [-1, Y, 222] }, { enemy: 'imp', pos: [3, Y, 226] }, { enemy: 'imp', pos: [-4, Y, 244] },
    { enemy: 'brute', pos: [1, Y, 284] }, { enemy: 'gunner', pos: [-3, Y, 300] }, { enemy: 'imp', pos: [4, Y, 308] },
    // Тунель
    { enemy: 'imp', pos: tz(170, -0.6) }, { enemy: 'imp', pos: tz(214, 0.7) }, { enemy: 'imp', pos: tz(217, -0.8) }, { enemy: 'gunner', pos: tz(272) },
  ],
  build(c) {
    buildStation(c);
    buildVestibule(c);
    buildTunnel(c);
    buildSurface(c);
  },
};
