import { cosmeticArtUrl, fusedPetArtUrl } from '../avatarArt';
import { itemArtUrl } from '../rewards';
import type { MaterialId, PetStage, SaveState } from '../types';
import { el } from '../ui/dom';
import { careOf, stageOf } from './care.ts';
import { NECK, NECK_DEFAULT, NECK_FUSED, PAINT_BY_ID, ROOM_ITEM_BY_ID, type FoodDef, type PaintDef } from './data.ts';
import { FACES_ASLEEP } from './facesAsleep.ts';
import { petFrame, type PetAction } from './frames.ts';
import { NECKS } from './necks.ts';

/** Small pictures for buttons, needs and games */
const PROP_ART = {
  feed: 'food/oat_bowl',
  wash: 'props/wash', play: 'props/play', sleep: 'props/sleep', train: 'props/train',
  full: 'props/full', clean: 'props/clean', energy: 'props/energy', mood: 'props/mood',
  heart: 'props/heart', heart_off: 'props/heart_off',
  sponge: 'props/sponge', shower: 'props/shower', mud: 'props/mud', foam: 'props/foam', bush: 'props/bush',
  nest: 'pets/nest', medal: 'pets/medal',
} as const;

export type PropId = keyof typeof PROP_ART;

/** Drawn by scripts/pencil-pets.py */
const pencil = (name: string) => `./assets/pencil/${name}.webp`;

const picture = (src: string, className: string, alt = '') =>
  el('img', { className, attrs: { src, alt, draggable: 'false', decoding: 'async' } });

export const propArt = (id: PropId, className = 'pet-icon') => picture(pencil(PROP_ART[id]), className);
export const foodArt = (food: FoodDef, className = 'pet-food-art') => picture(pencil(`food/${food.id}`), className);
/** Factory and Contract Hall use the pictures from the feeding shelf */
export const materialArt = (id: MaterialId, className = 'mat-art') => picture(pencil(`food/mat_${id}`), className);
export const roomArt = (id: string, className = 'pet-room-thumb') => picture(pencil(`room/${id}`), className);

/** Wallpaper or floor on the room itself or on its sample in the shelf */
export function paintArt(node: HTMLElement, paint: PaintDef): void {
  node.style.background = `url(${pencil(`room/${paint.id}`)}) center / 100% 100%`;
}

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
  const base = itemArtUrl(petId) ?? cosmeticArtUrl(petId, action === 'sleep' ? FACES_ASLEEP : undefined) ?? (fused ? fusedPetArtUrl(fused) : '');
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
    const neck = NECKS[`${petId}@${stage}`] ?? NECK[petId] ?? (petId.startsWith('pet_fuse_') ? NECK_FUSED : NECK_DEFAULT);
    const img = picture(pencil(`pets/scarf-${scarf.slice(1)}`), 'pet-scarf');
    img.style.left = `${neck.x}%`;
    img.style.top = `${neck.y}%`;
    img.style.width = `${neck.w}%`;
    body.append(img);
  }
  return el('span', {
    className: `pet-figure is-${stage}${action === 'sleep' ? ' is-lying' : look.actionDrawn ? '' : ` act-${action}`}`,
    children: [
      body,
      stage === 'baby' && action !== 'sleep' ? propArt('nest', 'pet-nest') : null,
      stage === 'grown' && action !== 'sleep' ? propArt('medal', 'pet-medal') : null,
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
