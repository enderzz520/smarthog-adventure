import type { Scene } from 'phaser';
import { GUEST_IDS, GUESTS, type GuestId } from './guests';
import { BADGE, FACES } from './pets/faces.ts';
import { PET_FRAMES, petFrame } from './pets/frames.ts';
import type { FusedPetDef, HeroId, ItemSlot } from './types';

export type CosmeticSlot = Extract<ItemSlot, 'hat' | 'hair' | 'glasses' | 'makeup' | 'cape' | 'wand' | 'shield' | 'pet'>;

/** Percentage box on the square avatar frame. x/y are the centre of the piece. */
export interface SlotAnchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const HERO_ANCHORS: Record<HeroId, Record<CosmeticSlot, SlotAnchor>> = {
  smarthog: {
    hat: { x: 54, y: 7, w: 38, h: 24 },
    hair: { x: 54, y: 15, w: 48, h: 36 },
    glasses: { x: 55.5, y: 18.5, w: 35, h: 16 },
    makeup: { x: 55.5, y: 25.5, w: 38, h: 17 },
    cape: { x: 52, y: 58, w: 72, h: 60 },
    wand: { x: 20, y: 63, w: 26, h: 42 },
    shield: { x: 79, y: 60, w: 26, h: 26 },
    pet: { x: 89, y: 86, w: 34, h: 34 },
  },
  marble: {
    hat: { x: 49, y: 20, w: 44, h: 26 },
    hair: { x: 49, y: 29, w: 62, h: 42 },
    glasses: { x: 51.5, y: 47.5, w: 50, h: 22 },
    makeup: { x: 51.5, y: 55, w: 50, h: 22 },
    cape: { x: 50, y: 60, w: 84, h: 66 },
    wand: { x: 89, y: 52, w: 28, h: 44 },
    shield: { x: 18, y: 66, w: 26, h: 26 },
    pet: { x: 89, y: 86, w: 34, h: 34 },
  },
  ...(Object.fromEntries(GUEST_IDS.map((id) => [id, GUESTS[id].anchors])) as Record<GuestId, Record<CosmeticSlot, SlotAnchor>>),
};

function safeCssColor(raw: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(raw) ? raw : fallback;
}

type Layer = { src: string; x: number; y: number; w: number };

/** Where up to four faces sit in the badge: x, y, width */
const FACE_SPOTS: Record<number, [number, number, number][]> = {
  1: [[30, 30, 68]],
  2: [[9, 34, 58], [61, 34, 58]],
  3: [[18, 20, 48], [62, 20, 48], [40, 62, 48]],
  4: [[20, 19, 45], [63, 19, 45], [20, 63, 45], [63, 63, 45]],
};

/** The paper badge, then a face for every pet in the fusion; the id spells them all out */
function badgeLayers(id: string, faces = FACES): Layer[] {
  const pets = [...new Set(id.match(/pet_(?!fuse_pet_)(?:(?!__|_pet_).)+/g))].filter((p) => faces[p]).slice(0, 4);
  return [{ src: BADGE, x: 0, y: 0, w: 128 }, ...pets.map((p, i) => {
    const [x, y, w] = FACE_SPOTS[pets.length][i];
    return { src: faces[p], x, y, w };
  })];
}

/** Both pets inside a round coloured-pencil badge, on the two colours the child's own fusion got */
function badgeUrl(id: string, colorA: string, colorB: string, faces = FACES): string {
  const pictures = badgeLayers(id, faces).map((l) => `<image href="${l.src}" x="${l.x}" y="${l.y}" width="${l.w}" height="${l.w}"/>`);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 128 128">` +
      `<circle cx="64" cy="64" r="58" fill="${safeCssColor(colorA, '#7dd3fc')}"/><path d="M64 6 A58 58 0 0 1 64 122 Z" fill="${safeCssColor(colorB, '#fde047')}"/>` +
      `${pictures.join('')}</svg>`
  )}`;
}

const HYBRID_COLORS = ['#7dd3fc', '#fde047', '#f9a8d4', '#86efac', '#c4b5fd', '#fdba74'] as const;

export function hybridColors(id: string): [string, string] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 33 + id.charCodeAt(i)) >>> 0;
  return [HYBRID_COLORS[h % HYBRID_COLORS.length], HYBRID_COLORS[(h + 3) % HYBRID_COLORS.length]];
}

const isHybrid = (id: string) => id.startsWith('pet_fuse_') && id.includes('__');

/** Pets only; `<petId>@<stage>` or just the pet. Places that only know the id can still show a pet the child fused. `faces`: the sleeping ones, for its badge */
export function cosmeticArtUrl(id: string, faces = FACES): string | null {
  return PET_FRAMES[id]?.idle ?? petFrame(id, 'young', 'idle') ?? (isHybrid(id) ? badgeUrl(id, ...hybridColors(id), faces) : null);
}

/** Named fusions have their own drawing; the others are a badge. */
export function fusedPetArtUrl(fused: Pick<FusedPetDef, 'id' | 'colorA' | 'colorB'>): string {
  return petFrame(fused.id, 'young', 'idle') ?? badgeUrl(fused.id, fused.colorA, fused.colorB);
}

const pending = new Map<string, Promise<boolean>>();
const readyWaiters = new Map<string, Array<() => void>>();

function textureKey(id: string): string {
  return `item-${id}`;
}

function hasTexture(scene: Scene, key: string): boolean {
  return scene.textures.exists(key) && scene.textures.get(key).key !== '__MISSING';
}

const loadPicture = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('picture'));
    img.src = src;
  });

async function rasterize(id: string, url: string): Promise<HTMLCanvasElement> {
  // Safari may leave out pictures inside an SVG the first time it is drawn, so a badge gets them once more
  const layers = isHybrid(id) ? badgeLayers(id) : [];
  const [img, ...pictures] = await Promise.all([url, ...layers.map((l) => l.src)].map(loadPicture));
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || 128;
  canvas.height = img.naturalHeight || 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const k = canvas.width / 128;
  pictures.forEach((p, i) => ctx.drawImage(p, layers[i].x * k, layers[i].y * k, layers[i].w * k, layers[i].w * k));
  return canvas;
}

/**
 * Phaser.CANVAS cannot draw SVG images reliably. Rasterize to an offscreen canvas
 * and register a Canvas texture. Returns true when the texture is already usable.
 */
export function ensurePhaserCosmeticTexture(scene: Scene, id: string, onReady?: () => void): boolean {
  const url = cosmeticArtUrl(id);
  if (!url) return false;
  const key = textureKey(id);
  if (hasTexture(scene, key)) return true;
  if (onReady) {
    const list = readyWaiters.get(key) ?? [];
    list.push(onReady);
    readyWaiters.set(key, list);
  }
  if (!pending.has(key)) {
    const job = rasterize(id, url)
      .then((canvas) => {
        if (!scene.sys) return false;
        if (!hasTexture(scene, key)) scene.textures.addCanvas(key, canvas);
        const ok = hasTexture(scene, key);
        if (ok) {
          const waiters = readyWaiters.get(key) ?? [];
          readyWaiters.delete(key);
          for (const cb of waiters) cb();
        }
        return ok;
      })
      .catch(() => false)
      .finally(() => pending.delete(key));
    pending.set(key, job);
  }
  return false;
}
