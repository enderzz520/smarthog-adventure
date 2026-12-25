import { cosmeticArtUrl, fusedPetArtUrl } from '../avatarArt';
import { itemArtUrl } from '../rewards';
import type { PetStage, SaveState } from '../types';
import { el } from '../ui/dom';
import { careOf, stageOf } from './care.ts';
import { NECK, NECK_DEFAULT, NECK_FUSED, PAINT_BY_ID, ROOM_ITEM_BY_ID, type FoodDef, type PaintDef } from './data.ts';
import { petFrame, type PetAction } from './frames.ts';

// Placeholder drawings (own work) until the colored-pencil set is ready. Final pet art goes into frames.ts;
// to replace a prop, point its entry here at an image file.

const INK = '#4a3f35';

/** A slightly wobbly edge and paper grain keep the placeholders close to the pencil artwork. */
export function draw(body: string, w = 100, h = 100): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 2}" height="${h * 2}" viewBox="0 0 ${w} ${h}">` +
    `<filter id="p" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="3" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="2.2"/></filter>` +
    `<g filter="url(#p)" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" fill="none">${body}</g></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const bowl = (inside: string) =>
  `${inside}<path d="M14 52 H86 Q82 86 50 86 Q18 86 14 52Z" fill="#a9c0c9"/><path d="M22 62 Q50 70 78 62" stroke-width="1.6"/>`;

const FOOD_ART: Record<string, string> = {
  oat_bowl: draw(bowl('<path d="M16 53 Q28 34 50 36 Q74 34 84 53Z" fill="#ead9b0"/><path d="M34 46l6-3M48 44l6 3M62 45l5-3" stroke-width="1.8"/>')),
  gum_leaves: draw('<path d="M50 90 Q48 50 52 12" stroke-width="3"/><path d="M50 74 Q18 72 14 44 Q42 42 50 74Z" fill="#8fae7e"/><path d="M51 56 Q84 54 88 26 Q58 26 51 56Z" fill="#a4bf8c"/><path d="M51 34 Q28 30 26 10 Q46 10 51 34Z" fill="#9ab685"/>'),
  crunchy_roots: draw('<path d="M36 30 Q20 58 34 92 Q54 62 52 32Z" fill="#d98e52"/><path d="M58 30 Q48 58 64 90 Q82 60 74 32Z" fill="#c97c45"/><path d="M42 30 Q36 14 28 8M46 30 V8M66 30 Q64 16 58 8M68 30 Q76 16 82 10" stroke="#6f8f55" stroke-width="4"/><path d="M32 52h9M34 64h8M60 50h8M63 64h8" stroke-width="1.6"/>'),
  seed_mix: draw(bowl('<path d="M16 53 Q30 38 50 40 Q72 38 84 53Z" fill="#c9a877"/><ellipse cx="34" cy="46" rx="5" ry="3" fill="#6d5a44"/><ellipse cx="50" cy="43" rx="5" ry="3" fill="#efe3c4"/><ellipse cx="65" cy="47" rx="5" ry="3" fill="#6d5a44"/>')),
  river_shrimp: draw('<path d="M24 40 Q44 14 70 28 Q92 44 78 70 Q66 88 50 82 Q66 74 64 58 Q58 44 40 52 Q26 56 24 40Z" fill="#e8a48a"/><path d="M46 28 Q50 38 46 48M60 27 Q62 40 58 48M74 40 Q66 46 64 54M80 58 Q72 58 65 62M50 82 L36 92 L38 80Z" fill="#e8a48a"/><circle cx="34" cy="38" r="2.4" fill="#4a3f35"/><path d="M26 34 Q12 26 10 14M28 32 Q20 20 22 10" stroke-width="1.8"/>'),
  spark_pepper: draw('<path d="M34 28 Q20 60 46 84 Q58 94 74 90 Q58 80 62 56 Q66 34 54 26 Q42 20 34 28Z" fill="#cf6b4e"/><path d="M46 26 Q46 12 60 8" stroke="#6f8f55" stroke-width="5"/><path d="M40 44 Q38 60 48 70" stroke="#f0b7a0" stroke-width="3"/>'),
  berry_biscuit: draw('<circle cx="50" cy="52" r="36" fill="#dcb27c"/><circle cx="38" cy="42" r="7" fill="#b04a5a"/><circle cx="62" cy="40" r="6" fill="#7b4a7a"/><circle cx="52" cy="62" r="7" fill="#b04a5a"/><circle cx="30" cy="60" r="4" fill="#7b4a7a"/><circle cx="70" cy="60" r="5" fill="#7b4a7a"/>'),
  honey_crunch: draw('<path d="M22 34 H78 V80 Q78 90 66 90 H34 Q22 90 22 80Z" fill="#e3ae4c"/><path d="M18 22 H82 V36 H18Z" fill="#f0e2bf"/><path d="M22 48 Q34 60 44 48 T64 48 T78 50" stroke="#f6d78e" stroke-width="5"/><path d="M42 68l8-5 8 5v9l-8 5-8-5Z" fill="#f0c56e" stroke-width="1.8"/>'),
  star_feast: draw('<ellipse cx="50" cy="78" rx="42" ry="10" fill="#e9e2d4"/><path d="M50 12 L60 36 L86 38 L66 55 L73 80 L50 66 L27 80 L34 55 L14 38 L40 36Z" fill="#eecb62"/><path d="M50 26 L56 42" stroke="#fbeeb8" stroke-width="3"/>'),
};

const ROOM_ART: Record<string, string> = {
  round_rug: draw('<ellipse cx="100" cy="26" rx="97" ry="23" fill="#c98f76"/><ellipse cx="100" cy="26" rx="74" ry="16" fill="#e6cda8"/><ellipse cx="100" cy="26" rx="44" ry="9" fill="#a9b98d"/>', 200, 52),
  basket_bed: draw('<ellipse cx="60" cy="26" rx="52" ry="17" fill="#8d6b46"/><ellipse cx="60" cy="27" rx="42" ry="12" fill="#dfe3d3"/><path d="M8 28 Q10 62 34 64 H86 Q110 62 112 28 Q98 46 60 46 Q22 46 8 28Z" fill="#c69a63"/><path d="M20 46l10 14M36 50l8 13M54 51l6 13M72 51l-2 13M90 46l-8 15" stroke-width="1.6"/>', 120, 70),
  leafy_plant: draw('<path d="M40 92 Q38 50 40 30" stroke="#6f8f55" stroke-width="4"/><path d="M40 60 Q8 58 6 28 Q36 28 40 60Z" fill="#8fae7e"/><path d="M40 54 Q72 48 74 18 Q44 22 40 54Z" fill="#a4bf8c"/><path d="M40 36 Q26 20 38 4 Q52 18 40 36Z" fill="#99b683"/><path d="M16 84 H64 L58 124 H22Z" fill="#c77f5d"/><path d="M13 78 H67 V90 H13Z" fill="#d89270"/>', 80, 128),
  floor_cushion: draw('<path d="M10 34 Q6 12 24 14 Q50 6 78 14 Q96 12 92 34 Q96 56 76 54 Q50 60 24 54 Q6 56 10 34Z" fill="#8fa9b8"/><path d="M24 26 Q50 20 78 26" stroke="#c4d4dc" stroke-width="4"/><circle cx="51" cy="35" r="3.4" fill="#e6cda8"/>', 102, 64),
  warm_lamp: draw('<path d="M40 56 V128" stroke-width="5"/><ellipse cx="40" cy="132" rx="24" ry="6" fill="#a37b52"/><path d="M22 8 H58 L74 56 H6Z" fill="#eccb80"/><path d="M28 16 L20 48" stroke="#fbf0cd" stroke-width="4"/>', 80, 142),
  climbing_log: draw('<path d="M20 90 Q30 40 118 30 L134 52 Q70 62 54 98Z" fill="#a37b52"/><ellipse cx="127" cy="41" rx="10" ry="14" fill="#dcbd8f"/><ellipse cx="127" cy="41" rx="4" ry="7"/><path d="M62 50 Q50 28 58 10" stroke="#8a6642" stroke-width="7"/><path d="M58 14 Q36 16 32 2 Q54 -2 58 14Z" fill="#8fae7e"/><path d="M40 74 Q62 54 96 48" stroke-width="1.6"/>', 142, 102),
  bookshelf: draw('<path d="M6 6 H114 V146 H6Z" fill="#a37b52"/><path d="M14 14 H106 V50 H14ZM14 58 H106 V94 H14ZM14 102 H106 V138 H14Z" fill="#e8d6b5"/><path d="M18 22h9v28h-9ZM42 20h8v30h-8ZM64 66h9v28h-9ZM20 110h9v28h-9Z" fill="#8fa9b8"/><path d="M29 18h11v32H29ZM75 62h10v32H75ZM32 106h10v32H32Z" fill="#c98f76"/><path d="M52 24h10v26H52ZM88 68h9v26h-9ZM45 112h8v26h-8Z" fill="#a9b98d"/><circle cx="84" cy="40" r="10" fill="#d9b867"/><path d="M20 94 q8-24 24 0Z" fill="#d89270"/><path d="M70 138 V116 H98 V138Z" fill="#eccb80"/>', 120, 152),
  den_tent: draw('<path d="M80 8 L152 124 H8Z" fill="#dcc9a2"/><path d="M80 8 L110 124 H50Z" fill="#6e5a48"/><path d="M80 8 Q66 70 34 124 H54 Q74 74 80 8ZM80 8 Q94 70 126 124 H106 Q86 74 80 8Z" fill="#c98f76"/><path d="M80 8 L74 0 M80 8 L87 0" stroke-width="4"/>', 160, 130),
  telescope: draw('<path d="M46 62 L22 132M50 62 L52 134M54 62 L80 132" stroke="#8a6642" stroke-width="6"/><path d="M14 58 L82 14 L92 32 L24 72Z" fill="#8fa9b8"/><path d="M80 10 L98 36 L88 42 L71 17Z" fill="#d9b867"/><path d="M14 58 L6 64 L15 77 L24 72Z" fill="#d9b867"/>', 102, 138),
  fish_tank: draw('<path d="M10 14 H130 V84 H10Z" fill="#b9d6df"/><path d="M10 74 Q40 64 70 74 T130 72 V84 H10Z" fill="#dcc79a"/><path d="M34 74 Q26 54 36 40M44 74 Q52 60 46 48" stroke="#6f8f55" stroke-width="5"/><path d="M72 42 Q86 30 100 42 L110 34 V52 L100 44 Q86 56 72 42Z" fill="#dc9560"/><circle cx="79" cy="41" r="1.8" fill="#4a3f35"/><path d="M4 84 H136 V96 H4ZM6 6 H134 V16 H6Z" fill="#a37b52"/>', 140, 100),
  island_map: draw('<path d="M8 10 L44 4 L82 12 L120 5 V84 L82 91 L44 82 L8 90Z" fill="#ecdcb6"/><path d="M44 4 V82M82 12 V91" stroke-width="1.4"/><path d="M22 40 Q34 24 52 34 Q64 50 48 62 Q26 66 22 40Z" fill="#a9b98d"/><path d="M84 30 Q104 24 106 42 Q98 56 86 48Z" fill="#c9d3a8"/><path d="M50 58 Q70 74 90 50" stroke-dasharray="4 5"/><path d="M94 60l8 8m0-8l-8 8" stroke="#b5533c" stroke-width="3.4"/>', 128, 96),
  fairy_lights: draw('<path d="M4 8 Q50 46 100 20 T196 10" stroke-width="2"/><g stroke-width="1.8"><circle cx="26" cy="27" r="7" fill="#eecb62"/><circle cx="58" cy="37" r="7" fill="#c98f76"/><circle cx="92" cy="30" r="7" fill="#a9b98d"/><circle cx="126" cy="21" r="7" fill="#8fa9b8"/><circle cx="160" cy="24" r="7" fill="#eecb62"/></g>', 200, 50),
  sea_window: draw('<path d="M6 6 H114 V104 H6Z" fill="#c69a63"/><path d="M15 15 H105 V95 H15Z" fill="#c8e0e8"/><path d="M15 62 H105 V95 H15Z" fill="#7fa9ba"/><path d="M22 74 q8-6 16 0 t16 0M62 84 q8-6 16 0 t16 0" stroke="#d6e8ee" stroke-width="2.4"/><circle cx="84" cy="34" r="9" fill="#f1d88f"/><path d="M60 15 V95M15 54 H105" stroke="#c69a63" stroke-width="6"/><path d="M2 104 H118 V112 H2Z" fill="#a37b52"/>', 120, 116),
  pet_house: draw('<path d="M16 62 H124 V126 H16Z" fill="#dcbd8f"/><path d="M4 66 L70 8 L136 66 L124 76 L70 28 L16 76Z" fill="#b5533c"/><path d="M46 126 V92 Q70 62 94 92 V126Z" fill="#6e5a48"/><path d="M22 82h18M100 82h18M20 104h20M100 104h20" stroke-width="1.6"/><path d="M70 58 C58 50 62 42 70 47 C78 42 82 50 70 58Z" fill="#cf7a6b"/>', 140, 130),
  friend_photo: draw('<path d="M4 4 H76 V88 H4Z" fill="#d9b867"/><path d="M12 12 H68 V80 H12Z" fill="#f3ead6"/><path d="M40 62 C10 42 26 22 40 36 C54 22 70 42 40 62Z" fill="#cf7a6b"/>', 80, 92),
};

/** Small drawings for buttons, needs and games. */
const PROP_ART = {
  feed: FOOD_ART.oat_bowl,
  wash: draw('<path d="M14 46 H86 Q88 84 66 84 H34 Q12 84 14 46Z" fill="#a9c0c9"/><circle cx="34" cy="38" r="11" fill="#eef4f5"/><circle cx="54" cy="32" r="14" fill="#eef4f5"/><circle cx="72" cy="40" r="9" fill="#eef4f5"/><path d="M28 84v7M72 84v7" stroke-width="4"/>'),
  play: draw('<circle cx="50" cy="50" r="36" fill="#d98e6a"/><path d="M18 34 Q50 52 82 34M18 66 Q50 48 82 66" stroke="#f3e2c4" stroke-width="6"/>'),
  sleep: draw('<path d="M62 12 A40 40 0 1 0 88 66 A34 34 0 0 1 62 12Z" fill="#eecb62"/><path d="M70 22h14l-14 16h14" stroke-width="4"/>'),
  train: draw('<path d="M50 10 L61 36 L90 38 L68 57 L75 85 L50 70 L25 85 L32 57 L10 38 L39 36Z" fill="#eecb62"/>'),
  full: draw('<path d="M20 48 H80 Q78 82 50 82 Q22 82 20 48Z" fill="#c98f76"/><path d="M36 36 q-6-8 0-16M50 36 q-6-8 0-16M64 36 q-6-8 0-16" stroke-width="4"/>'),
  clean: draw('<path d="M50 10 Q80 48 78 64 A28 28 0 0 1 22 64 Q20 48 50 10Z" fill="#8fb9c8"/><path d="M36 62 Q36 76 50 78" stroke="#e4f0f4" stroke-width="5"/>'),
  energy: draw('<path d="M58 6 L22 56 H46 L38 94 L78 40 H54Z" fill="#eecb62"/>'),
  mood: draw('<circle cx="50" cy="50" r="38" fill="#f0c98a"/><circle cx="37" cy="42" r="4" fill="#4a3f35"/><circle cx="63" cy="42" r="4" fill="#4a3f35"/><path d="M30 58 Q50 80 70 58" stroke-width="4"/>'),
  heart: draw('<path d="M50 86 C-4 46 24 4 50 32 C76 4 104 46 50 86Z" fill="#cf7a6b"/>'),
  heart_off: draw('<path d="M50 86 C-4 46 24 4 50 32 C76 4 104 46 50 86Z" fill="#eee4d2"/>'),
  sponge: draw('<path d="M14 34 Q50 20 88 34 V68 Q50 80 14 68Z" fill="#eecb62"/><g stroke-width="1.6"><circle cx="32" cy="46" r="4"/><circle cx="52" cy="58" r="5"/><circle cx="70" cy="44" r="4"/></g>'),
  shower: draw('<path d="M50 4 V26" stroke-width="7"/><path d="M22 46 Q26 26 50 26 Q74 26 78 46Z" fill="#a9c0c9"/><path d="M30 56 l-4 14M44 56 l-2 18M58 56 l2 18M71 56 l4 14" stroke="#6fa3b8" stroke-width="4"/>'),
  mud: draw('<path d="M14 54 Q8 30 34 30 Q46 10 64 28 Q92 26 86 52 Q94 76 66 74 Q48 90 34 74 Q12 76 14 54Z" fill="#7a5a3c"/><circle cx="40" cy="46" r="4" fill="#94724f" stroke="none"/><circle cx="62" cy="56" r="5" fill="#94724f" stroke="none"/>'),
  foam: draw('<g stroke-width="1.8" stroke="#8fb0bd"><circle cx="36" cy="54" r="22" fill="#f4fafb"/><circle cx="64" cy="48" r="20" fill="#f4fafb"/><circle cx="52" cy="70" r="16" fill="#f4fafb"/><circle cx="50" cy="34" r="12" fill="#f4fafb"/></g>'),
  bush: draw('<path d="M8 84 Q-2 58 20 50 Q18 22 48 26 Q62 6 84 24 Q112 22 112 48 Q134 62 118 84Z" fill="#8fae7e"/><path d="M34 60 q8-10 16 0M66 48 q8-10 16 0M80 70 q8-10 16 0" stroke-width="2"/>', 126, 90),
  nest: './assets/pencil/pets/nest.webp',
  medal: './assets/pencil/pets/medal.webp',
  blanket: draw('<path d="M6 22 Q30 6 60 14 Q92 4 114 22 L118 112 Q60 126 2 112Z" fill="#a9b98d"/><path d="M6 22 Q30 6 60 14 Q92 4 114 22 L115 40 Q60 26 5 40Z" fill="#e6cda8"/><path d="M30 60h12M70 54h12M48 82h12M88 84h12M18 92h10" stroke="#dfe3c8" stroke-width="5"/>', 120, 122),
} as const;

export type PropId = keyof typeof PROP_ART;

const scarfArt = (color: string) =>
  draw(`<path d="M4 8 Q50 26 96 8 L92 24 Q50 40 8 24Z" fill="${color}"/><path d="M60 26 L82 60 L62 56 L50 30Z" fill="${color}"/><path d="M20 18l6 8M38 23l4 8M72 20l-4 9" stroke="#fffdf6" stroke-width="3"/>`, 100, 64);

const picture = (src: string, className: string, alt = '') =>
  el('img', { className, attrs: { src, alt, draggable: 'false', decoding: 'async' } });

export const propArt = (id: PropId, className = 'pet-icon') => picture(PROP_ART[id], className);
export const foodArt = (food: FoodDef, className = 'pet-food-art') =>
  FOOD_ART[food.id]
    ? picture(FOOD_ART[food.id], className)
    : el('span', { className: `${className} is-text`, text: MATERIAL_MARK[food.id] ?? '', attrs: { 'aria-hidden': 'true' } });
const ROOM_DRAWN = new Set(['round_rug', 'basket_bed', 'leafy_plant', 'bookshelf', 'wall_cream', 'floor_wood']);
const roomSrc = (id: string) => (ROOM_DRAWN.has(id) ? `./assets/pencil/room/${id}.webp` : ROOM_ART[id]);
export const roomArt = (id: string, className = 'pet-room-thumb') => picture(roomSrc(id), className);

/** Wallpaper or floor on the room itself or on its sample in the shelf */
export function paintArt(node: HTMLElement, paint: PaintDef): void {
  node.style.setProperty('--paint', paint.color);
  node.style.setProperty('--line', paint.line);
  if (ROOM_DRAWN.has(paint.id)) node.style.background = `url(${roomSrc(paint.id)}) center / 100% 100%`;
}

/** Factory materials keep the signs they have in the Factory. */
const MATERIAL_MARK: Record<string, string> = {
  mat_wood: '🪵', mat_silk: '🧵', mat_shell: '🐚', mat_honey: '🍯', mat_spark: '⚡', mat_crystal: '💎', mat_starlight: '🌟', mat_platinum: '💠',
};

export interface PetLook {
  src: string;
  /** Final drawing for this exact stage */
  stageDrawn: boolean;
  /** Final drawing for this exact action */
  actionDrawn: boolean;
}

export function petLook(save: Pick<SaveState, 'pets'>, petId: string, stage: PetStage, action: PetAction): PetLook {
  const exact = petFrame(petId, stage, action);
  const idle = petFrame(petId, stage, 'idle');
  const fused = save.pets.fused.find((f) => f.id === petId);
  const base = itemArtUrl(petId) ?? cosmeticArtUrl(petId) ?? (fused ? fusedPetArtUrl(fused) : '');
  return { src: exact ?? idle ?? base, stageDrawn: Boolean(exact ?? idle), actionDrawn: action === 'idle' || Boolean(exact) };
}

/** A pet as it looks at its stage, doing something. Used everywhere pets are shown. */
export function petFigure(
  save: Pick<SaveState, 'pets'>,
  petId: string,
  opts: { action?: PetAction; stage?: PetStage; name?: string } = {}
): HTMLElement {
  const { action = 'idle', stage = stageOf(careOf(save, petId)), name = '' } = opts;
  const look = petLook(save, petId, stage, action);
  const { scarf } = careOf(save, petId);
  const body = el('span', { className: 'pet-body', children: [picture(look.src, 'pet-body-img', name)] });
  if (scarf && action !== 'sleep') {
    const neck = NECK[petId] ?? (petId.startsWith('pet_fuse_') ? NECK_FUSED : NECK_DEFAULT);
    const img = picture(scarfArt(scarf), 'pet-scarf');
    img.style.left = `${neck.x}%`;
    img.style.top = `${neck.y}%`;
    img.style.width = `${neck.w}%`;
    body.append(img);
  }
  return el('span', {
    className: `pet-figure is-${stage}${look.actionDrawn ? '' : ` act-${action}`}${action === 'sleep' && look.actionDrawn ? ' is-lying' : ''}`,
    children: [
      body,
      stage === 'baby' && action !== 'sleep' ? propArt('nest', 'pet-nest') : null,
      stage === 'grown' && action !== 'sleep' ? propArt('medal', 'pet-medal') : null,
      action === 'sleep' && !look.actionDrawn ? propArt('blanket', 'pet-blanket') : null,
      action === 'sleep' ? el('span', { className: 'pet-zzz', text: 'z z', attrs: { 'aria-hidden': 'true' } }) : null,
    ],
  });
}

/** The room with everything in it; callers add the pet on top. */
export function roomScene(save: Pick<SaveState, 'pets'>, make?: (id: string, img: HTMLElement) => HTMLElement): HTMLElement {
  const { home } = save.pets;
  const room = el('div', { className: 'pet-room' });
  for (const part of ['wall', 'floor'] as const) {
    const paint = PAINT_BY_ID.get(home[part])!;
    const node = el('div', { className: `pet-room-${part}` });
    paintArt(node, paint);
    room.append(node);
  }
  for (const spot of home.placed) {
    const def = ROOM_ITEM_BY_ID.get(spot.id)!;
    const img = roomArt(spot.id, 'pet-room-img');
    const node = make ? make(spot.id, img) : el('div', { children: [img] });
    node.classList.add('pet-room-item');
    node.style.left = `${spot.x}%`;
    node.style.top = `${spot.y}%`;
    node.style.width = `${def.w}%`;
    node.style.zIndex = String(def.kind === 'wall' ? 1 : spot.id === 'round_rug' ? 2 : 10 + spot.y);
    room.append(node);
  }
  return room;
}
