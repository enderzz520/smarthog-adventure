import type { Scene } from 'phaser';
import type { HeroId, ItemSlot } from './types';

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
    hat: { x: 52, y: 6, w: 48, h: 30 },
    hair: { x: 50, y: 16, w: 64, h: 40 },
    glasses: { x: 53, y: 29, w: 40, h: 16 },
    makeup: { x: 52, y: 34, w: 42, h: 18 },
    cape: { x: 50, y: 58, w: 82, h: 64 },
    wand: { x: 90, y: 62, w: 28, h: 48 },
    shield: { x: 10, y: 64, w: 34, h: 34 },
    pet: { x: 6, y: 84, w: 40, h: 40 },
  },
  marble: {
    hat: { x: 48, y: 8, w: 52, h: 28 },
    hair: { x: 48, y: 20, w: 70, h: 38 },
    glasses: { x: 50, y: 42, w: 46, h: 16 },
    makeup: { x: 50, y: 50, w: 50, h: 16 },
    cape: { x: 50, y: 58, w: 88, h: 70 },
    wand: { x: 90, y: 56, w: 28, h: 48 },
    shield: { x: 8, y: 64, w: 34, h: 34 },
    pet: { x: 4, y: 86, w: 40, h: 40 },
  },
  rosebud: {
    hat: { x: 36, y: 6, w: 44, h: 28 },
    hair: { x: 36, y: 16, w: 52, h: 36 },
    glasses: { x: 37, y: 28, w: 36, h: 16 },
    makeup: { x: 37, y: 34, w: 34, h: 16 },
    cape: { x: 40, y: 58, w: 74, h: 62 },
    wand: { x: 16, y: 62, w: 26, h: 46 },
    shield: { x: 8, y: 64, w: 32, h: 32 },
    pet: { x: 4, y: 86, w: 38, h: 38 },
  },
};

const INK = '#2b2d42';

function svg(body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">${body}</svg>`;
}

function spark(x: number, y: number, s = 5): string {
  return `<path d="M${x} ${y - s} L${x + s * 0.28} ${y - s * 0.28} L${x + s} ${y} L${x + s * 0.28} ${y + s * 0.28} L${x} ${y + s} L${x - s * 0.28} ${y + s * 0.28} L${x - s} ${y} L${x - s * 0.28} ${y - s * 0.28} Z" fill="#fde047" stroke="${INK}" stroke-width="1.6"/>`;
}

const COSMETIC_SVG: Record<string, string> = {
  hair_pigtails: svg(`
    <ellipse cx="28" cy="78" rx="16" ry="28" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <ellipse cx="100" cy="78" rx="16" ry="28" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <path d="M34 42 C40 18 88 18 94 42 C86 34 42 34 34 42 Z" fill="#fb7185" stroke="${INK}" stroke-width="4"/>
    <circle cx="28" cy="52" r="7" fill="#fde047" stroke="${INK}" stroke-width="3"/>
    <circle cx="100" cy="52" r="7" fill="#fde047" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 22, 6)}
  `),
  hair_braids: svg(`
    <path d="M30 40 C34 18 94 18 98 40" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M32 38 C40 22 88 22 96 38 C90 34 38 34 32 38 Z" fill="#d97706" stroke="${INK}" stroke-width="4"/>
    <path d="M28 44 C22 62 26 86 34 104" fill="none" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
    <path d="M100 44 C106 62 102 86 94 104" fill="none" stroke="#b45309" stroke-width="10" stroke-linecap="round"/>
    <path d="M28 44 C22 62 26 86 34 104" fill="none" stroke="${INK}" stroke-width="3"/>
    <path d="M100 44 C106 62 102 86 94 104" fill="none" stroke="${INK}" stroke-width="3"/>
    <circle cx="34" cy="108" r="6" fill="#f472b6" stroke="${INK}" stroke-width="3"/>
    <circle cx="94" cy="108" r="6" fill="#f472b6" stroke="${INK}" stroke-width="3"/>
  `),
  hair_spacebuns: svg(`
    <circle cx="30" cy="36" r="18" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <circle cx="98" cy="36" r="18" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <path d="M36 48 C42 28 86 28 92 48 C84 40 44 40 36 48 Z" fill="#a78bfa" stroke="${INK}" stroke-width="4"/>
    ${spark(30, 36, 5)}${spark(98, 36, 5)}
  `),
  hair_rainbow_bob: svg(`
    <path d="M24 70 C24 28 104 28 104 70 C96 52 32 52 24 70 Z" fill="#38bdf8" stroke="${INK}" stroke-width="4"/>
    <path d="M30 62 C34 40 94 40 98 62" fill="none" stroke="#f472b6" stroke-width="6"/>
    <path d="M34 54 C40 40 88 40 94 54" fill="none" stroke="#facc15" stroke-width="5"/>
    <path d="M40 48 C46 38 82 38 88 48" fill="none" stroke="#4ade80" stroke-width="4"/>
    ${spark(64, 30, 6)}
  `),
  hair_curly_puff: svg(`
    <circle cx="40" cy="40" r="16" fill="#fb923c" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="64" cy="30" r="18" fill="#fdba74" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="88" cy="40" r="16" fill="#fb923c" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="50" cy="52" r="14" fill="#f97316" stroke="${INK}" stroke-width="3.5"/>
    <circle cx="78" cy="52" r="14" fill="#f97316" stroke="${INK}" stroke-width="3.5"/>
    ${spark(64, 18, 5)}
  `),
  hair_mermaid_wave: svg(`
    <path d="M22 48 C28 18 100 18 106 50 C110 78 96 108 84 112 C90 86 86 62 78 50 C70 70 58 78 50 70 C44 86 36 104 28 108 C34 78 20 62 22 48 Z" fill="#2dd4bf" stroke="${INK}" stroke-width="4"/>
    <path d="M40 44 C52 36 76 38 88 50" fill="none" stroke="#99f6e4" stroke-width="4"/>
    ${spark(96, 28, 6)}
  `),
  glasses_round: svg(`
    <circle cx="42" cy="64" r="20" fill="#e0f2fe" fill-opacity="0.55" stroke="${INK}" stroke-width="5"/>
    <circle cx="86" cy="64" r="20" fill="#e0f2fe" fill-opacity="0.55" stroke="${INK}" stroke-width="5"/>
    <path d="M62 64 H66" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <path d="M22 60 H14" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <path d="M106 60 H114" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
  `),
  glasses_star: svg(`
    <path d="M42 42 L48 56 L64 56 L52 66 L56 82 L42 72 L28 82 L32 66 L20 56 L36 56 Z" fill="#fde047" fill-opacity="0.7" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M86 42 L92 56 L108 56 L96 66 L100 82 L86 72 L72 82 L76 66 L64 56 L80 56 Z" fill="#fde047" fill-opacity="0.7" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M60 62 H68" stroke="${INK}" stroke-width="4"/>
  `),
  glasses_heart: svg(`
    <path d="M42 78 C18 60 26 40 42 50 C58 40 66 60 42 78 Z" fill="#fb7185" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <path d="M86 78 C62 60 70 40 86 50 C102 40 110 60 86 78 Z" fill="#fb7185" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <path d="M60 58 H68" stroke="${INK}" stroke-width="4"/>
  `),
  glasses_cat: svg(`
    <path d="M18 70 L28 46 L58 52 L62 70 C50 82 30 82 18 70 Z" fill="#c4b5fd" fill-opacity="0.65" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M110 70 L100 46 L70 52 L66 70 C78 82 98 82 110 70 Z" fill="#c4b5fd" fill-opacity="0.65" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M62 62 H66" stroke="${INK}" stroke-width="4"/>
  `),
  glasses_aviator: svg(`
    <path d="M20 52 H60 C62 78 28 86 20 64 Z" fill="#7dd3fc" fill-opacity="0.55" stroke="${INK}" stroke-width="4"/>
    <path d="M108 52 H68 C66 78 100 86 108 64 Z" fill="#7dd3fc" fill-opacity="0.55" stroke="${INK}" stroke-width="4"/>
    <path d="M20 52 H108" stroke="${INK}" stroke-width="5"/>
    <path d="M60 58 H68" stroke="${INK}" stroke-width="4"/>
  `),
  glasses_pixel: svg(`
    <rect x="20" y="50" width="36" height="28" fill="#86efac" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <rect x="72" y="50" width="36" height="28" fill="#86efac" fill-opacity="0.7" stroke="${INK}" stroke-width="4"/>
    <rect x="56" y="60" width="16" height="8" fill="${INK}"/>
    <rect x="28" y="56" width="8" height="8" fill="#fff"/>
    <rect x="80" y="56" width="8" height="8" fill="#fff"/>
  `),
  makeup_blush: svg(`
    <ellipse cx="36" cy="70" rx="16" ry="10" fill="#fb7185" opacity="0.75"/>
    <ellipse cx="92" cy="70" rx="16" ry="10" fill="#fb7185" opacity="0.75"/>
    ${spark(64, 48, 5)}
  `),
  makeup_stars: svg(`
    ${spark(34, 58, 8)}${spark(94, 58, 8)}${spark(64, 42, 6)}
    <circle cx="48" cy="78" r="3" fill="#fde047" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="80" cy="78" r="3" fill="#fde047" stroke="${INK}" stroke-width="1.5"/>
  `),
  makeup_rainbow: svg(`
    <path d="M28 78 Q64 28 100 78" fill="none" stroke="#f43f5e" stroke-width="5"/>
    <path d="M34 78 Q64 38 94 78" fill="none" stroke="#facc15" stroke-width="5"/>
    <path d="M40 78 Q64 48 88 78" fill="none" stroke="#4ade80" stroke-width="5"/>
    <path d="M46 78 Q64 58 82 78" fill="none" stroke="#38bdf8" stroke-width="5"/>
  `),
  makeup_butterfly: svg(`
    <ellipse cx="40" cy="58" rx="14" ry="10" fill="#c084fc" stroke="${INK}" stroke-width="3" transform="rotate(-20 40 58)"/>
    <ellipse cx="56" cy="62" rx="12" ry="9" fill="#f0abfc" stroke="${INK}" stroke-width="3" transform="rotate(18 56 62)"/>
    <ellipse cx="88" cy="58" rx="14" ry="10" fill="#c084fc" stroke="${INK}" stroke-width="3" transform="rotate(20 88 58)"/>
    <ellipse cx="72" cy="62" rx="12" ry="9" fill="#f0abfc" stroke="${INK}" stroke-width="3" transform="rotate(-18 72 62)"/>
    <circle cx="64" cy="60" r="3.5" fill="#fde047" stroke="${INK}" stroke-width="2"/>
  `),
  makeup_whiskers: svg(`
    <path d="M18 64 H46 M16 74 H46 M20 84 H44" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M110 64 H82 M112 74 H82 M108 84 H84" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <ellipse cx="64" cy="78" rx="7" ry="5" fill="#fb7185" stroke="${INK}" stroke-width="2.5"/>
  `),
  makeup_glitter: svg(`
    ${spark(32, 52, 5)}${spark(50, 70, 4)}${spark(78, 48, 6)}${spark(96, 68, 5)}${spark(64, 60, 4)}
    <circle cx="42" cy="80" r="2.4" fill="#f9a8d4"/>
    <circle cx="86" cy="78" r="2.4" fill="#7dd3fc"/>
    <circle cx="70" cy="84" r="2.2" fill="#fde047"/>
  `),
  cape_hero: svg(`
    <path d="M40 22 H88 L112 112 H16 Z" fill="#ef4444" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
    <path d="M48 30 H80 L96 100 H32 Z" fill="#fca5a5"/>
    <path d="M64 40 L70 54 L86 54 L74 64 L78 80 L64 70 L50 80 L54 64 L42 54 L58 54 Z" fill="#fde047" stroke="${INK}" stroke-width="3"/>
  `),
  cape_fairy: svg(`
    <path d="M64 28 C28 36 18 78 30 112 C48 92 56 70 64 58 C72 70 80 92 98 112 C110 78 100 36 64 28 Z" fill="#a5f3fc" fill-opacity="0.9" stroke="${INK}" stroke-width="4"/>
    <path d="M64 40 C42 50 38 78 46 100" fill="none" stroke="#67e8f9" stroke-width="3"/>
    <path d="M64 40 C86 50 90 78 82 100" fill="none" stroke="#67e8f9" stroke-width="3"/>
    ${spark(64, 48, 6)}
  `),
  cape_butterfly: svg(`
    <path d="M64 36 C30 20 10 58 28 96 C46 78 56 58 64 52 Z" fill="#f9a8d4" stroke="${INK}" stroke-width="4"/>
    <path d="M64 36 C98 20 118 58 100 96 C82 78 72 58 64 52 Z" fill="#c084fc" stroke="${INK}" stroke-width="4"/>
    <circle cx="40" cy="58" r="7" fill="#fde047" stroke="${INK}" stroke-width="2.5"/>
    <circle cx="88" cy="58" r="7" fill="#fde047" stroke="${INK}" stroke-width="2.5"/>
  `),
  cape_jetpack: svg(`
    <rect x="40" y="28" width="48" height="62" rx="12" fill="#94a3b8" stroke="${INK}" stroke-width="4"/>
    <rect x="48" y="38" width="32" height="18" rx="6" fill="#38bdf8" stroke="${INK}" stroke-width="3"/>
    <path d="M50 90 L42 118 L58 104 Z" fill="#fb923c" stroke="${INK}" stroke-width="3"/>
    <path d="M78 90 L86 118 L70 104 Z" fill="#f97316" stroke="${INK}" stroke-width="3"/>
    ${spark(64, 24, 5)}
  `),
};

export const COSMETIC_IDS = Object.keys(COSMETIC_SVG);

export function cosmeticArtUrl(id: string): string | null {
  const raw = COSMETIC_SVG[id];
  return raw ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}` : null;
}

const pending = new Map<string, Promise<boolean>>();
const readyWaiters = new Map<string, Array<() => void>>();

function textureKey(id: string): string {
  return `item-${id}`;
}

function hasTexture(scene: Scene, key: string): boolean {
  return scene.textures.exists(key) && scene.textures.get(key).key !== '__MISSING';
}

function rasterizeSvg(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || 128;
      canvas.height = img.naturalHeight || 128;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('canvas'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = url;
  });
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
    const job = rasterizeSvg(url)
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
