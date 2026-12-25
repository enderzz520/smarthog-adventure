import { draw } from '../pets/art.ts';
import { el } from '../ui/dom';
import type { FxId, HouseId } from './data.ts';

// Placeholder drawings (own work) until Ian has picked the final style.
// Final art: add a line to TOWN_FRAMES, nothing else changes. Keys:
//   'map', 'plot', '<place>@<level>' (bakery@2), 'house:<id>', 'resident:<id>', 'decor:<id>', 'fx:<id>', 'treat:<id>'
// Buildings are square with the foot of the building at the bottom edge; the map is 4:3.
const pencil = (name: string) => `./assets/pencil/town/${name}.webp`;
export const TOWN_FRAMES: Record<string, string> = {
  map: pencil('map'), plot: pencil('plot'),
  'bakery@1': pencil('bakery-1'), 'bakery@2': pencil('bakery-2'), 'bakery@3': pencil('bakery-3'), 'bakery@4': pencil('bakery-4'),
  'house:factory': pencil('house-factory'), 'resident:bilby': pencil('resident-bilby'),
  'decor:flower_pot': pencil('decor-flower_pot'), 'decor:street_lamp': pencil('decor-street_lamp'),
};

// Colours from the pencil archipelago
const C = {
  sea: '#5cb8c6', seaLight: '#a5dbe0', sand: '#ecd5a4', grass: '#a3c476', leaf: '#7fae5f', leafDark: '#5f8f4c',
  wood: '#c69a63', woodDark: '#8d6b46', wall: '#f8ecd2', stone: '#cfc8ba', red: '#cf5f4d', blue: '#7fa9ba',
  yellow: '#eecb62', pink: '#e39a9c', purple: '#a78bb5', dark: '#6e5a48', white: '#fffaf0', orange: '#df8d4c',
};

// ---- Pencil strokes shared by the drawings ----
const box = (x: number, y: number, w: number, h: number, fill: string) => `<path d="M${x} ${y}h${w}v${h}h${-w}Z" fill="${fill}"/>`;
const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const oval = (x: number, y: number, rx: number, ry: number, fill: string) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const path = (d: string, fill = 'none', w = 2.4) => `<path d="${d}" fill="${fill}" stroke-width="${w}"/>`;
const line = (d: string, color: string, w = 3) => `<path d="${d}" stroke="${color}" stroke-width="${w}"/>`;
const roof = (x: number, y: number, w: number, h: number, fill: string) => path(`M${x - 4} ${y}L${x + w / 2} ${y - h}L${x + w + 4} ${y}Z`, fill);
const door = (x: number, y: number, fill: string = C.dark) => path(`M${x} ${y}v-13q6-8 12 0v13Z`, fill, 2);
const pane = (x: number, y: number, s = 9) => box(x, y, s, s, '#cfe6ea') + path(`M${x + s / 2} ${y}v${s}M${x} ${y + s / 2}h${s}`, 'none', 1.3);
const tree = (x: number, y: number, s = 1, fill: string = C.leaf) =>
  line(`M${x} ${y}v${-16 * s}`, C.woodDark, 5 * s) + path(`M${x - 13 * s} ${y - 14 * s}q${-6 * s} ${-14 * s} ${7 * s} ${-16 * s}q${6 * s} ${-12 * s} ${14 * s} 0q${12 * s} ${4 * s} ${5 * s} ${16 * s}q${-13 * s} ${7 * s} ${-26 * s} 0Z`, fill);
const flower = (x: number, y: number, fill: string) => line(`M${x} ${y}v-8`, C.leafDark, 2) + `<circle cx="${x}" cy="${y - 10}" r="4" fill="${fill}" stroke-width="1.5"/>`;
const awning = (x: number, y: number, w: number, a: string, b: string) =>
  [0, 1, 2, 3].map((i) => path(`M${x + (i * w) / 4} ${y}h${w / 4}l0 9q${-w / 8} 6 ${-w / 4} 0Z`, i % 2 ? b : a, 1.8)).join('');
const flag = (x: number, y: number, fill: string) => path(`M${x} ${y}v-14`) + path(`M${x} ${y - 14}l13 4-13 5Z`, fill, 1.8);
const grass = oval(50, 91, 47, 7, C.grass);

/** One part of a building. It is there from level `from` up to and including level `to`. */
interface Part {
  from: number;
  to?: number;
  svg: string;
}
const at = (from: number, svg: string, to?: number): Part => ({ from, to, svg });

const PLACE_PARTS: Record<string, Part[]> = {
  garden: [
    at(1, grass),
    at(4, path('M24 78V44Q50 14 76 44V78Z', '#cfe8e4') + path('M24 56H76M37 36V78M50 29V78M63 36V78', 'none', 1.6) + door(44, 78, '#e8f4f0')),
    at(2, line('M14 88V56Q26 40 38 56V88', C.leafDark, 6) + dot(14, 66, 4, C.pink) + dot(20, 52, 4, C.red) + dot(31, 51, 4, C.pink) + dot(38, 64, 4, C.red)),
    at(3, oval(68, 88, 19, 6, C.blue) + path('M64 86V72h8v14Z', C.stone) + oval(68, 72, 11, 3.5, C.seaLight) + line('M68 70q-9-12-13 1M68 70q9-12 13 1M68 70v-9', C.sea, 2.4)),
    at(1, path('M8 95q18-9 38 0Z', C.woodDark) + flower(16, 92, C.red) + flower(26, 90, C.yellow) + flower(36, 92, C.purple)),
    at(1, path('M54 95q18-9 38 0Z', C.woodDark) + flower(62, 92, C.pink) + flower(72, 90, C.orange) + flower(82, 92, C.yellow)),
  ],
  park: [
    at(1, grass + oval(48, 84, 32, 9, C.sea) + line('M30 82q5-3 10 0M54 87q5-3 10 0', C.white, 2)),
    at(4, box(33, 48, 4, 24, C.wood) + box(63, 48, 4, 24, C.wood) + path('M26 50L50 28L74 50Z', C.red) + oval(50, 73, 22, 4, C.wood) + dot(50, 27, 3, C.yellow)),
    at(2, tree(20, 80, 1.15) + tree(81, 78, 1.1, C.leafDark)),
    at(3, line('M22 88Q48 58 74 88', C.woodDark, 7) + line('M22 88Q48 58 74 88', C.wood, 3.5) + path('M32 77v-9M48 72v-9M64 77v-9M30 68Q48 56 66 68', 'none', 2)),
    at(1, path('M56 79q-2-9 6-9 5 0 4 5 8-1 9 3-3 6-12 5-6 0-7-4Z', C.white, 1.8) + path('M56 73l-5 2 5 1Z', C.orange, 1.4)),
  ],
  bakery: [
    at(1, grass),
    at(4, box(34, 14, 32, 26, C.pink) + path('M30 16q5 8 10 0q5 8 10 0q5 8 10 0q5 8 10 0V8H30Z', C.white, 2) + dot(50, 5, 4, C.red) + pane(45, 26)),
    at(2, box(68, 20, 10, 24, C.stone) + box(18, 46, 64, 44, C.wall) + roof(18, 48, 64, 20, C.orange) + pane(24, 60, 13) + door(44, 90) + pane(63, 60, 13)),
    at(1, box(20, 62, 60, 28, C.wood) + awning(16, 48, 68, C.red, C.white) + path('M22 62V50M78 62V50') + oval(36, 62, 8, 4.5, '#dcab6a') + oval(52, 62, 8, 4.5, '#c98f50') + oval(67, 62, 7, 4.5, '#dcab6a'), 1),
    at(2, awning(18, 49, 64, C.red, C.white)),
    at(3, oval(13, 80, 11, 3.5, C.white) + path('M13 82v13M7 95h12') + oval(87, 80, 11, 3.5, C.white) + path('M87 82v13M81 95h12') + path('M10 78v-5h6v5Z', C.blue, 1.6) + path('M84 78v-5h6v5Z', C.pink, 1.6)),
  ],
  post: [
    at(1, grass),
    at(1, box(32, 54, 36, 36, C.wall) + roof(32, 55, 36, 18, C.red) + door(44, 90, C.blue), 1),
    at(2, box(12, 52, 48, 38, C.wall) + roof(12, 53, 48, 20, C.red) + door(22, 90, C.blue) + pane(42, 64, 12) + box(60, 62, 30, 28, C.wood) + path('M56 62h38l-5-9H61Z', C.red) + box(66, 74, 9, 9, '#dcbd8f') + box(76, 78, 10, 12, '#e6cda8') + path('M81 78v12M66 78h9', 'none', 1.4)),
    at(1, path('M41 40h18v12h-18Z', C.white, 2) + path('M41 40l9 7 9-7', 'none', 1.8), 1),
    at(2, path('M25 38h20v13h-20Z', C.white, 2) + path('M25 38l10 8 10-8', 'none', 1.8)),
    at(3, box(70, 34, 18, 20, C.stone) + path('M66 34h26l-4-7H70Z', C.yellow) + line('M79 27V14', C.woodDark, 2.4)),
  ],
  bookshop: [
    at(1, grass),
    at(1, box(24, 56, 52, 22, C.wood) + path('M28 56h7v-13h-7ZM36 56h6v-16h-6ZM60 56h7v-15h-7Z', C.red, 1.8) + path('M43 56h8v-11h-8ZM52 56h7v-14h-7Z', C.blue, 1.8) + dot(36, 84, 7, C.stone) + dot(64, 84, 7, C.stone) + path('M76 62l12-6'), 1),
    at(4, box(58, 12, 26, 44, C.purple) + roof(58, 14, 26, 13, C.blue) + pane(66, 22) + pane(66, 38)),
    at(2, box(16, 48, 68, 42, C.purple) + roof(16, 49, 68, 17, C.blue) + pane(22, 60, 16) + pane(62, 60, 16) + door(44, 90) + path('M50 38q-9-6-15-1v9q6-5 15 1 9-6 15-1v-9q-6-5-15 1Z', C.white, 1.8)),
    at(3, path('M8 66h84l-6-8H14Z', C.wood) + line('M12 66V92M88 66V92', C.woodDark, 3.4) + path('M18 92v-9q0-5 5-5h5v14Z', C.pink, 2) + path('M82 92v-9q0-5-5-5h-5v14Z', C.yellow, 2)),
  ],
  playground: [
    at(1, oval(50, 90, 47, 8, C.sand)),
    at(4, path('M58 46L78 26L98 46Z', C.red) + path('M64 46h28v3H64Z', C.yellow, 1.6) + line('M68 49v30M78 49v34M88 49v30', C.woodDark, 2.4) + oval(78, 82, 19, 5, C.pink) + oval(70, 68, 6, 4, C.white) + oval(86, 70, 6, 4, C.blue) + dot(78, 25, 3, C.yellow)),
    at(3, path('M38 88L52 40L66 88', 'none', 3) + path('M42 76h20M45 64h14M48 53h8M52 40V88M46 60l12 28M58 60L46 88', 'none', 1.5)),
    at(2, path('M30 88V38h10', 'none', 3) + path('M22 88V38', 'none', 3) + path('M22 48h8M22 58h8M22 68h8M22 78h8', 'none', 2) + path('M20 38h14l-7-12Z', C.yellow) + line('M31 42Q46 46 48 72T66 90', C.red, 7)),
    at(1, line('M6 92L14 54L22 92M46 92L38 54L30 92M14 54H38', C.woodDark, 3.4) + path('M22 55v24M31 55v24', 'none', 1.6) + path('M20 79h13v4H20Z', C.red, 1.8)),
  ],
  treehouse: [
    at(1, grass),
    at(3, line('M80 90V44', C.woodDark, 9) + path('M60 44q-6-20 12-20 8-14 18-2 14 6 6 22-16 9-36 0Z', C.leafDark) + box(68, 44, 24, 18, C.wood) + roof(68, 45, 24, 10, C.blue) + pane(76, 49, 8)),
    at(1, line('M34 90V40', C.woodDark, 12) + path('M8 44Q-2 22 20 20Q28 2 44 14Q64 12 60 32Q66 44 54 48Q30 56 8 44Z', C.leaf) + path('M14 58h42v5H14Z', C.wood) + path('M18 58v-9M52 58v-9M16 49h38', 'none', 2) + path('M44 63V90M52 63V90M44 70h8M44 77h8M44 84h8', 'none', 2)),
    at(2, box(20, 36, 28, 22, C.wood) + roof(20, 37, 28, 13, C.red) + pane(25, 43, 8) + path('M37 58V45h7v13Z', C.dark, 1.8)),
    at(4, line('M56 60Q63 70 70 60', C.woodDark, 5) + path('M56 50Q63 60 70 50M60 54v10M66 54v10', 'none', 1.6) + flag(80, 32, C.yellow)),
  ],
  bandstand: [
    at(1, grass),
    at(3, path('M6 88V34q44-32 88 0V88Z', C.purple) + path('M14 88V42q36-26 72 0V88', 'none', 1.8) + dot(18, 40, 3.5, C.yellow) + dot(34, 29, 3.5, C.pink) + dot(50, 25, 3.5, C.yellow) + dot(66, 29, 3.5, C.pink) + dot(82, 40, 3.5, C.yellow)),
    at(2, line('M22 80V50M40 80V50M60 80V50M78 80V50', C.white, 3.4) + path('M14 52Q50 14 86 52Z', C.blue) + path('M50 33V52M32 38L28 52M68 38L72 52', 'none', 1.6) + dot(50, 31, 3.5, C.yellow)),
    at(1, path('M12 78h76l4 14H8Z', C.wood) + path('M10 85h80', 'none', 1.5) + path('M44 92v-7h12v7', C.sand, 1.8)),
    at(1, path('M30 78q-7-1-5-8 2-4 5-4-3-5 2-8 5 3 2 8 4 0 5 5 0 7-9 7Z', C.orange, 1.8) + path('M31 58V46') + dot(66, 70, 8, C.red) + oval(66, 65, 8, 3, C.white)),
  ],
  dock: [
    at(1, path('M4 78Q50 68 96 78V94Q50 100 4 94Z', C.sea) + line('M12 86q6-4 12 0M70 90q6-4 12 0', C.white, 2)),
    at(4, line('M64 72V12', C.woodDark, 3.4) + path('M61 16Q34 38 40 62H61Z', C.white) + path('M67 20Q90 42 84 62H67Z', C.pink) + path('M34 68h60q-4 16-14 16H46q-8 0-12-16Z', C.red) + flag(64, 14, C.yellow)),
    at(3, box(8, 44, 30, 28, C.blue) + roof(8, 45, 30, 14, C.woodDark) + door(17, 72) + path('M38 50q10-2 12 12', 'none', 1.8)),
    at(1, path('M2 70h52v7H2Z', C.wood) + path('M12 70v7M22 70v7M32 70v7M42 70v7', 'none', 1.5) + line('M8 77v13M26 77v13M48 77v13', C.woodDark, 4) + line('M52 70v-10', C.woodDark, 4)),
    at(2, path('M52 84h34q-3 11-10 11H61q-7 0-9-11Z', C.yellow) + path('M60 84l24-14', 'none', 2.6)),
  ],
  clock: [
    at(1, grass),
    at(1, path('M28 90V66h44v24Z', C.stone) + path('M28 74h44M28 82h44M40 66v8M56 66v8M34 74v8M50 74v8M64 74v8M42 82v8M58 82v8', 'none', 1.4)),
    at(2, box(33, 30, 34, 38, C.wall) + dot(50, 48, 12, C.white) + path('M50 48v-8M50 48l6 3', 'none', 2.4) + path('M50 38v1M50 57v1M40 48h1M59 48h1', 'none', 1.8)),
    at(2, path('M30 30h40l-5-8H35Z', C.red), 2),
    at(3, box(36, 14, 28, 16, C.wall) + path('M43 27q0-11 7-11t7 11Z', C.yellow) + dot(50, 28, 2, C.dark) + path('M32 30h36', 'none', 3)),
    at(3, path('M34 14h32l-6-6H40Z', C.red), 3),
    at(4, path('M31 15L50-2L69 15Z', C.yellow) + path('M20 90V72h8v18ZM72 90V72h8v18Z', C.stone) + flag(24, 72, C.red) + flag(76, 72, C.blue)),
  ],
  observatory: [
    at(1, grass + path('M12 90Q22 66 50 64T88 90Z', C.leaf)),
    at(1, path('M44 66L36 84M50 66V86M56 66L64 84', 'none', 3) + path('M32 62L62 42L68 51L38 71Z', C.blue) + path('M60 40l10 14 5-4-9-14Z', C.yellow), 1),
    at(2, box(30, 52, 40, 32, C.wall) + door(44, 84, C.purple) + path('M28 53a22 20 0 0 1 44 0Z', C.purple) + path('M50 33a10 20 0 0 1 8 20h-8Z', C.dark, 1.8), 2),
    at(3, box(22, 46, 56, 40, C.wall) + door(44, 86, C.purple) + pane(28, 58) + pane(63, 58) + path('M19 47a31 29 0 0 1 62 0Z', C.purple) + path('M52 18a14 29 0 0 1 14 29H54Z', C.dark, 1.8) + path('M58 36L82 12l8 8L66 44Z', C.blue) + path('M80 9l12 12', 'none', 4)),
    at(4, dot(11, 72, 7, C.orange) + path('M2 74q9 5 18-4', 'none', 2) + line('M11 80v12', C.woodDark, 2.4) + dot(89, 74, 6, C.red) + line('M89 80v12', C.woodDark, 2.4) + dot(76, 88, 4, C.blue) + dot(24, 89, 4, C.yellow)),
  ],
  lighthouse: [
    at(1, path('M8 92Q12 76 30 76Q50 66 70 76Q90 76 92 92Z', C.stone) + path('M28 84q6-4 12 0M60 86q6-4 12 0', 'none', 1.5)),
    at(1, path('M38 76l24-6M38 70l24 6', 'none', 5) + path('M50 72q-12-6-4-18 1 6 5 4-1-9 3-12 0 8 5 11 4 10-9 15Z', C.orange), 1),
    at(2, path('M38 76L41 48h18l3 28Z', C.white) + path('M39.4 66h21.4l.8 10H38Z', C.red) + path('M41 48h18l.8 8H40.2Z', C.red) + box(43, 36, 14, 12, C.yellow) + path('M38 48h24', 'none', 3) + path('M41 36h18L50 27Z', C.red), 2),
    at(4, box(62, 58, 28, 22, C.wall) + roof(62, 59, 28, 12, C.blue) + pane(67, 65, 8) + path('M78 80V68h7v12Z', C.dark, 1.8)),
    at(3, path('M35 78L41 24h18l6 54Z', C.white) + path('M36.8 62h26.4l1.8 16H35Z', C.red) + path('M39 42h22l1.2 10H37.8Z', C.red) + path('M41 24h18l1 9H40Z', C.red) + box(43, 11, 14, 13, C.yellow) + path('M36 24h28', 'none', 3.4) + path('M40 11h20L50 1Z', C.red) + pane(46, 53, 7)),
    at(5, path('M4 88h30v5H4Z', C.wood) + line('M8 93v5M30 93v5', C.woodDark, 3) + flag(10, 88, C.yellow) + flag(26, 88, C.red) + dot(34, 70, 3, C.yellow) + dot(66, 86, 3, C.yellow) + dot(78, 88, 3, C.yellow)),
  ],
};

const HOUSE_ART: Record<HouseId, string> = {
  // Gear on the wall, two chimneys
  factory: grass + box(20, 22, 11, 34, C.stone) + box(36, 30, 11, 26, C.stone) + box(12, 54, 76, 36, C.orange) + path('M12 54V42l19 12V42l19 12V42l19 12V42l19 12Z', C.red) +
    dot(50, 71, 11, C.yellow) + dot(50, 71, 4, C.dark) + path('M50 57v-3M50 88v-3M36 71h-3M67 71h-3M40 61l-2-2M60 61l2-2M40 81l-2 2M60 81l2 2', 'none', 3.6) + box(16, 74, 12, 16, C.dark) + pane(72, 66, 11),
  // Paw over the door
  pets: grass + box(16, 48, 68, 42, C.wall) + path('M8 50L50 14L92 50L84 56L50 27L16 56Z', C.leafDark) + path('M38 90V74q12-14 24 0v16Z', C.dark) +
    `<g stroke-width="1.6">${oval(50, 52, 8, 6.5, C.pink)}${dot(40, 44, 3.6, C.pink)}${dot(47, 40, 3.6, C.pink)}${dot(54, 40, 3.6, C.pink)}${dot(61, 44, 3.6, C.pink)}</g>` + pane(21, 66, 11) + pane(68, 66, 11),
  // Columns and a coin
  stocks: grass + path('M8 90h84v-6H8Z', C.stone) + box(16, 48, 68, 36, C.wall) + path('M20 84V50h8v34ZM40 84V50h4v34ZM56 84V50h4v34ZM72 84V50h8v34Z', C.white, 2) + path('M44 84V62h12v22Z', C.dark) +
    path('M8 48L50 18L92 48Z', C.blue) + dot(50, 37, 8, C.yellow) + path('M50 32v10M47 35h5M48 40h5', 'none', 1.6),
  // Notice board under a small roof
  contracts: grass + line('M18 92V36M82 92V36', C.woodDark, 6) + box(18, 38, 64, 42, C.wood) + path('M8 38L50 16L92 38Z', C.yellow) +
    box(24, 44, 17, 20, C.white) + box(45, 43, 15, 15, '#cfe3c0') + box(64, 45, 14, 19, C.white) + box(44, 62, 17, 13, '#f6cfc4') + path('M27 50h11M27 55h11M27 60h7M67 51h8M67 56h8M48 48h9M48 53h6M48 68h9', 'none', 1.5),
};

const plot = oval(50, 88, 42, 9, C.sand) + path('M18 84l4-9M82 84l-4-9M30 95l2-6M70 95l-2-6', 'none', 2) + line('M50 88V62', C.woodDark, 5) + path('M28 46h40l8 9-8 9H28Z', C.wood) +
  path('M44 60l12-11M42 51l5-4 5 6-4 4Z', C.stone, 2);

/** Simple animals with one shape and different ears, beaks and colours. */
const critter = (body: string, belly: string, extra: string, front = '') =>
  extra + path('M28 92Q20 62 34 54Q28 26 50 26T66 54Q80 62 72 92Z', body) + oval(50, 76, 13, 15, belly) + dot(42, 44, 2.6, '#4a3f35') + dot(58, 44, 2.6, '#4a3f35') +
  (front || dot(50, 51, 3, '#4a3f35') + path('M45 56q5 4 10 0', 'none', 1.8)) + oval(38, 93, 8, 4, body) + oval(62, 93, 8, 4, body);
const beak = (fill: string, d = 'M43 48q7-5 14 0l-7 10Z') => path(d, fill, 2);
const ears = (fill: string, h: number, w = 8) => path(`M36 34Q${34 - w} ${34 - h} ${40 - w / 4} ${28 - h}Q${46} ${30 - h / 2} 44 30Z`, fill) + path(`M64 34Q${66 + w} ${34 - h} ${60 + w / 4} ${28 - h}Q54 ${30 - h / 2} 56 30Z`, fill);

const RESIDENT_ART: Record<string, string> = {
  bilby: critter('#b9b2b8', C.white, ears('#e5b8b2', 24, 12), dot(50, 57, 3, C.pink) + path('M46 50l4 7 4-7', C.white, 1.8)),
  wallaby: critter('#b98a5c', '#ead2ac', line('M72 88q18 2 22-10', '#b98a5c', 7) + ears('#b98a5c', 18, 6)),
  possum: critter('#a39a90', C.white, line('M72 86q22-4 14-26', '#6d645c', 7) + ears('#a39a90', 8, 10), dot(50, 51, 3, C.pink)) + path('M34 30q-4-12 8-12 8-8 16 0 12 0 8 12Z', C.white, 2),
  pelican: critter(C.white, C.white, '', path('M42 48h16l-3 24q-5 6-10 0Z', C.orange, 2) + path('M50 48v24', 'none', 1.5)) + path('M34 32q16-12 32 0l-2-8q-14-8-28 0Z', C.blue, 2),
  echidna: critter('#8a6f56', '#d9bd97', path('M26 90L14 82l8-6-12-8 11-5-9-10 13 0-5-12 13 4 0-13 11 8 6-11 6 11 11-8 0 13 13-4-5 12 13 0-9 10 11 5-12 8 8 6-12 8Z', '#5c4a3c', 2), path('M48 48l2 14 2-14Z', '#5c4a3c', 2)),
  numbat: critter('#c9784a', C.white, line('M72 86q20 0 20-22', '#a9684a', 7) + ears('#c9784a', 10, 5)) + path('M32 66h8M31 74h8M60 66h8M61 74h8', 'none', 3),
  cockatoo: critter(C.white, C.white, path('M42 28Q30 14 34 4 44 10 46 22 46 8 54 2 58 12 54 24 62 12 70 12 68 24 58 30Z', C.yellow, 2), beak('#6d645c')),
  lyrebird: critter('#8d6b4e', '#c9a883', line('M64 84Q98 70 84 24Q80 14 90 12M62 80Q80 60 72 26', '#a5805d', 4), beak('#5c4a3c')),
  penguin: critter('#5f82a8', C.white, path('M28 62l-12 18 12 0ZM72 62l12 18-12 0Z', '#5f82a8'), beak('#4a3f35', 'M45 49h10l-5 8Z')),
  gecko: critter('#8fae5f', '#d9e2b0', line('M70 90q24 2 18-18', '#8fae5f', 6), path('M42 54q8 6 16 0', 'none', 2)) + dot(40, 32, 6, '#8fae5f') + dot(60, 32, 6, '#8fae5f') + dot(40, 32, 2.5, '#4a3f35') + dot(60, 32, 2.5, '#4a3f35'),
  glider: critter('#a9b0ba', C.white, path('M30 58L6 78q12 12 24 6ZM70 58l24 20q-12 12-24 6Z', '#c5cad2') + ears('#d9b0aa', 10, 8), path('M50 28v14', 'none', 4) + dot(50, 52, 3, C.pink)),
  turtle: critter('#8db28a', '#e6d9a4', oval(50, 72, 34, 24, '#7a9a5c') + path('M22 64l14 8M78 64l-14 8M20 80l14-2M80 80l-14-2', 'none', 2), path('M43 54q7 5 14 0', 'none', 2)),
};

const DECOR_ART: Record<string, [string, number, number]> = {
  flower_pot: [path('M22 58h56l-8 36H30Z', C.orange) + line('M50 58V34M36 58V42M64 58V42', C.leafDark, 4) + dot(50, 24, 12, C.red) + dot(34, 34, 10, C.yellow) + dot(66, 34, 10, C.pink), 100, 100],
  bird_bath: [path('M42 92l4-44h8l4 44Z', C.stone) + oval(50, 94, 20, 5, C.stone) + oval(50, 44, 38, 12, C.stone) + oval(50, 41, 30, 7, C.seaLight) + path('M54 32q-2-10 8-11 6 0 6 6l6 2-6 2q-4 8-14 1Z', C.blue, 2), 100, 100],
  park_bench: [path('M8 20h84v10H8ZM8 36h84v10H8Z', C.wood) + path('M4 52h92v8H4Z', C.wood) + line('M16 60v18M84 60v18M16 20v32M84 20v32', C.woodDark, 5), 100, 82],
  tea_table: [oval(50, 40, 30, 9, C.white) + path('M50 49v34M38 84h24') + path('M42 38v-12h14v12Z', C.pink, 2) + path('M56 30q8 0 0 7', 'none', 2) + path('M4 84V48h16v36M4 66h16M80 84V48h16v36M80 66h16', 'none', 3.4), 100, 90],
  party_flags: [line('M8 70V8M152 70V8', C.woodDark, 5) + path('M8 12Q80 44 152 12') + path('M24 18l16 5-6 14ZM52 27l16 2-7 14Z', C.red) + path('M84 29l16-2-6 16Z', C.yellow) + path('M114 23l16-5-3 16Z', C.blue), 160, 74],
  letter_box: [path('M24 94V34q26-30 52 0v60Z', C.red) + box(34, 42, 32, 8, C.dark) + box(38, 58, 24, 16, C.white), 100, 100],
  book_box: [line('M50 96V60', C.woodDark, 8) + box(18, 28, 64, 36, C.wood) + roof(18, 29, 64, 20, C.blue) + path('M26 62V38h8v24ZM36 62V42h7v20Z', C.red, 2) + path('M48 62V36h8v26ZM60 62V40h9v22Z', C.yellow, 2), 100, 100],
  picnic_rug: [path('M20 10h92l22 52H2Z', C.white) + path('M34 10L22 62M66 10V62M98 10l14 52M13 28h108M7 46h122', 'none', 5) + path('M54 40V22h26v18Z', C.wood) + path('M56 22q11-18 22 0', 'none', 3), 136, 68],
  street_lamp: [line('M30 124V34', C.dark, 6) + path('M18 124h24') + path('M16 34l5-22h18l5 22Z', C.yellow) + path('M18 12h24l-12-9Z', C.dark), 60, 128],
  sandcastle: [path('M10 76V40h8v-8h8v8h8v-8h8v8h26v-8h8v8h8v-8h8v8h8v36Z', C.sand) + path('M36 40V20h28v20Z', C.sand) + door(44, 76) + flag(50, 20, C.red), 110, 80],
  pinwheel: [line('M50 116V44', C.wood, 6) + path('M50 44Q20 40 28 10Q50 14 50 44Z', C.red) + path('M50 44Q54 14 84 22Q80 44 50 44Z', C.yellow) + path('M50 44Q80 48 72 78Q50 74 50 44Z', C.blue) + path('M50 44Q46 74 16 66Q20 44 50 44Z', C.pink) + dot(50, 44, 5, C.white), 100, 120],
  bird_house: [line('M50 118V72', C.woodDark, 7) + box(26, 34, 48, 40, C.yellow) + roof(26, 36, 48, 26, C.red) + dot(50, 52, 9, C.dark), 100, 120],
  toadstool: [path('M36 88q4-26 0-38h28q-4 12 0 38Z', C.white) + path('M8 54Q12 12 50 12T92 54Q50 66 8 54Z', C.red) + dot(34, 34, 7, C.white) + dot(60, 28, 7, C.white) + dot(74, 46, 6, C.white), 100, 92],
  lanterns: [line('M8 76V8M152 76V8', C.woodDark, 5) + path('M8 12Q80 34 152 12') + oval(38, 36, 11, 14, C.orange) + oval(80, 42, 11, 14, C.pink) + oval(122, 36, 11, 14, C.yellow), 160, 80],
  anchor: [line('M50 24V88M30 38H70', '#8d9298', 8) + dot(50, 14, 9, 'none') + line('M12 60Q18 90 50 90T88 60', '#8d9298', 8), 100, 100],
  beach_chair: [line('M10 78L58 20M30 78L92 62M14 62L70 78', C.woodDark, 5) + path('M54 14L22 56L82 66L88 56L42 50L66 20Z', C.blue) + path('M46 24l12 8M34 40l12 8', 'none', 2), 100, 84],
  sundial: [path('M36 92l5-40h18l5 40Z', C.stone) + oval(50, 48, 36, 12, C.wall) + path('M50 48V22L74 48Z', C.yellow) + path('M20 48h5M75 48h5M50 38v-2M50 58v2', 'none', 2), 100, 96],
  weather_vane: [line('M50 112V20', C.dark, 5) + path('M14 34h50v-8l22 13-22 13v-8H14Z', C.yellow) + path('M30 66h40', 'none', 4) + dot(30, 66, 5, C.red) + dot(70, 66, 5, C.blue) + dot(50, 16, 6, C.red), 100, 116],
  star_globe: [path('M32 96h36l-8-16H40Z', C.wood) + dot(50, 46, 34, '#5c6f9a') + `<g stroke-width="1.4">${[[36, 34], [60, 28], [68, 52], [42, 60], [54, 44]].map(([x, y]) => dot(x, y, 3, C.yellow)).join('')}</g>`, 100, 100],
  moon_lamp: [line('M50 98V72', C.woodDark, 6) + path('M34 98h32') + path('M58 8A34 34 0 1 0 82 58A28 28 0 0 1 58 8Z', C.yellow) + dot(38, 40, 4, '#dcb84e') + dot(48, 58, 5, '#dcb84e'), 100, 102],
  buoy: [path('M36 26h28l12 46H24Z', C.red) + path('M31 46h38l5 14H27Z', C.white) + path('M14 72h72q-4 18-18 18H32q-14 0-18-18Z', C.blue) + dot(50, 18, 9, C.yellow), 100, 94],
  crab_pot: [path('M10 74Q8 22 55 20T100 74Z', C.wood) + path('M24 74Q24 36 55 20M86 74Q86 36 55 20M12 56h86M22 38h66', 'none', 2) + path('M42 74q0-18 13-18t13 18Z', C.dark) + path('M20 88q-8-8 2-10h22q10 2 2 10Z', C.red, 2) + path('M18 82l-8-8M48 82l8-8', 'none', 3), 110, 92],
};

const FX_ART: Record<FxId, [string, number, number]> = {
  butterflies: [`<g stroke-width="1.6">${[[18, 24, C.orange], [54, 12, C.pink], [84, 30, C.blue]].map(([x, y, c]) => path(`M${x} ${y}q-12-12-10 0t10 4q12-12 10 0t-10-4Z`, String(c), 1.6)).join('')}</g>`, 100, 44],
  smoke: [`<g stroke="#a9a59c" stroke-width="2">${dot(22, 46, 9, C.white)}${dot(32, 28, 11, C.white)}${dot(24, 12, 8, C.white)}</g>`, 50, 60],
  balloon: [path('M50 92L38 74M50 92l12-18') + box(40, 90, 20, 14, C.wood) + path('M50 6Q88 10 80 44Q74 66 60 76H40Q26 66 20 44Q12 10 50 6Z', C.red) + path('M50 6Q34 30 44 76M50 6Q66 30 56 76', 'none', 2) + box(40, 34, 20, 14, C.white) + path('M40 34l10 8 10-8', 'none', 1.8), 100, 106],
  twinkle: [`<g stroke-width="1.5">${[[14, 28], [50, 12], [84, 30], [32, 44], [68, 46]].map(([x, y]) => path(`M${x} ${y - 8}l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z`, C.yellow, 1.5)).join('')}</g>`, 100, 58],
  notes: [path('M22 40V14l22-5v26', 'none', 3) + oval(17, 41, 6, 4.5, C.purple) + oval(39, 36, 6, 4.5, C.purple) + path('M76 44V20q8 2 9 9', 'none', 3) + oval(71, 45, 6, 4.5, C.red), 96, 54],
  ripple: [line('M6 8q9-7 18 0t18 0M58 8q9-7 18 0t18 0', C.white, 3), 100, 16],
  beam: ['<g stroke="none" fill="#fff0a8" opacity=".75"><path d="M46 20L0 4V38Z"/><path d="M54 20L100 4V38Z"/></g>', 100, 42],
};

const TREAT_ART: Record<string, [string, number, number]> = {
  rainbow: [[[C.red, 88], [C.orange, 79], [C.yellow, 70], [C.leaf, 61], [C.blue, 52], [C.purple, 43]].map(([c, r]) => `<path d="M${100 - +r} 96A${r} ${r} 0 0 1 ${100 + +r} 96" stroke="${c}" stroke-width="9"/>`).join(''), 200, 98],
  whale: [path('M6 46Q8 18 48 18Q84 18 90 40L104 26L112 40L98 48Q92 62 60 62Q8 64 6 46Z', C.blue) + path('M12 52q24 10 52 6', 'none', 2) + dot(26, 38, 3, '#4a3f35') + line('M40 14Q34 2 26 6M40 14Q46 2 54 6', C.sea, 3), 116, 68],
  sunflower: [line('M50 146V50', C.leafDark, 7) + path('M50 110Q20 106 18 84Q46 84 50 110ZM50 96Q80 92 82 70Q54 70 50 96Z', C.leaf) + Array.from({ length: 10 }, (_, i) => `<ellipse cx="50" cy="14" rx="9" ry="14" fill="${C.yellow}" transform="rotate(${i * 36} 50 42)"/>`).join('') + dot(50, 42, 16, C.woodDark), 100, 150],
  kite: [path('M50 4L82 40L50 84L18 40Z', C.red) + path('M50 4V84M18 40H82') + path('M50 84q-14 14 2 24t-4 28', 'none', 2) + path('M44 100l-8-4v10ZM52 116l9-4v10Z', C.yellow, 2), 100, 140],
  traveller: [critter('#a8886a', '#dcc3a0', box(66, 52, 20, 30, C.red) + ears('#a8886a', 6, 8)) + path('M34 60L40 84M66 60L60 84', 'none', 3) + path('M30 30q20-14 40 0l-4-10q-16-10-32 0Z', C.yellow, 2), 100, 100],
  cloud: [path('M8 40Q10 16 44 18Q62 4 80 22L104 10Q98 34 106 56L80 48Q58 64 36 56Q8 60 8 40Z', C.white) + dot(28, 36, 3, '#4a3f35') + path('M46 28q8 8 0 18', 'none', 2), 112, 66],
};

/** The island: sky, sea, beach, grass and paths. No signs of buildings, so houses can move. */
const MAP_ART = (() => {
  const tuft = (x: number, y: number) => `<path d="M${x} ${y}l-3-6M${x} ${y}v-8M${x} ${y}l3-6" stroke="${C.leafDark}" stroke-width="1.5"/>`;
  const wave = (x: number, y: number) => `<path d="M${x} ${y}q6-4 12 0t12 0" stroke="#e8f6f6" stroke-width="2"/>`;
  return draw(
    `<g stroke="none"><path d="M-9-9H409V309H-9Z" fill="${C.sea}"/><path d="M-9-9H409V30H-9Z" fill="#a9d6e6"/>` +
      `<path d="M-9 30H409V40H-9Z" fill="${C.seaLight}"/></g>` +
      `<path d="M-9 31H409" stroke="#4b98a8" stroke-width="1.6"/>` +
      path('M20 18q0-9 11-8 5-9 15-2 13-2 11 10ZM330 16q0-9 11-8 6-8 14-1 11 0 9 9Z', C.white, 1.6) +
      [wave(40, 46), wave(130, 42), wave(215, 40), wave(300, 47), wave(2, 120), wave(376, 170), wave(1, 240)].join('') +
      path('M22 86Q24 58 80 56Q200 46 320 54Q382 58 384 100Q394 180 386 250Q384 298 330 298H64Q14 298 14 246Q8 160 22 86Z', C.sand, 2) +
      path('M34 92Q36 70 84 67Q200 58 316 65Q370 70 372 104Q382 180 374 246Q372 287 326 288H70Q26 286 26 242Q20 160 34 92Z', C.grass, 1.6) +
      `<g stroke="#e6d3a0" stroke-width="13"><path d="M50 109Q200 101 350 107M50 167Q200 159 350 167M50 230Q200 222 350 230M100 109Q108 170 100 288M200 104Q192 170 200 288M300 107Q308 170 300 288"/></g>` +
      [tuft(70, 122), tuft(150, 120), tuft(262, 124), tuft(340, 124), tuft(66, 186), tuft(160, 190), tuft(238, 184), tuft(344, 190), tuft(130, 246), tuft(270, 250)].join(''),
    400, 300
  );
})();

const cache = new Map<string, string>();
function placeSrc(id: string, level: number): string {
  const key = `${id}@${level}`;
  const final = TOWN_FRAMES[level ? key : 'plot'];
  if (final) return final;
  let src = cache.get(key);
  if (!src) {
    const parts = level ? PLACE_PARTS[id].filter((p) => p.from <= level && level <= (p.to ?? 9)) : [{ svg: plot }];
    src = draw(parts.map((p) => p.svg).join(''));
    cache.set(key, src);
  }
  return src;
}

const simple = (prefix: string, set: Record<string, [string, number, number]>, id: string) => {
  const key = `${prefix}:${id}`;
  if (TOWN_FRAMES[key]) return TOWN_FRAMES[key];
  if (!cache.has(key)) cache.set(key, draw(...set[id]));
  return cache.get(key)!;
};

/** Every picture of the town, by key. The check uses this to see that none is missing. */
export const townSrc = {
  map: () => TOWN_FRAMES.map ?? MAP_ART,
  place: placeSrc,
  house: (id: HouseId) => TOWN_FRAMES[`house:${id}`] ?? draw(HOUSE_ART[id]),
  resident: (id: string) => TOWN_FRAMES[`resident:${id}`] ?? draw(RESIDENT_ART[id]),
  decor: (id: string) => simple('decor', DECOR_ART, id),
  fx: (id: FxId) => simple('fx', FX_ART, id),
  treat: (id: string) => simple('treat', TREAT_ART, id),
};

export const picture = (src: string, className = '', alt = '') =>
  el('img', { className, attrs: { src, alt, draggable: 'false', decoding: 'async' } });
