import { cosmeticArtUrl, HERO_ANCHORS } from './avatarArt';
import { GEAR_FITS, type PuppetSlot } from './gearFit';
import { HERO_RIGS, type HeroRig, type Pt } from './heroRig';
import { itemArtUrl } from './rewards';
import type { HeroId } from './types';

/** What a hero wears. Pets are not worn, so they stay outside the puppet. */
export type PuppetLook = Partial<Record<PuppetSlot, string>>;

/** Degrees, and fractions of the hero's height. Positive degrees turn clockwise. */
export interface Pose {
  lift: number;
  lean: number;
  stretch: number;
  head: number;
  cape: number;
  legs: [number, number];
  step: [number, number];
}

export type PoseName = 'run' | 'jump' | 'slide' | 'hit';

export const REST: Pose = { lift: 0, lean: 0, stretch: 1, head: 0, cape: 0, legs: [0, 0], step: [0, 0] };

/** `t` in seconds. `dir`: -1 sliding left, 1 sliding right (values between give a softer slide). */
export function poseAt(name: PoseName, t: number, dir = 1): Pose {
  const s = Math.sin(t * 13.5);
  switch (name) {
    case 'jump':
      return { lift: 0.17, lean: 0, stretch: 1.04, head: -4, cape: 5 * Math.sin(t * 9), legs: [15, -15], step: [0.03, 0.01] };
    case 'slide':
      return { lift: 0, lean: -9 * dir, stretch: 0.97, head: 5 * dir, cape: 13 * dir, legs: [-13 * dir, -13 * dir], step: [0, 0] };
    case 'hit':
      return { lift: 0.02, lean: -5 + 3 * Math.sin(t * 34), stretch: 0.94, head: 9, cape: -9, legs: [12, -10], step: [0, 0.02] };
    default:
      return {
        lift: Math.abs(s) * 0.07,
        lean: s * 3.5,
        stretch: 1,
        head: Math.sin(t * 13.5 - 0.7) * -3,
        cape: Math.sin(t * 13.5 - 1.2) * 6,
        legs: [s * 13, s * 13],
        step: [Math.max(0, s) * 0.045, Math.max(0, -s) * 0.045],
      };
  }
}

/** Moves `a` towards `b`, so poses melt into each other instead of popping */
export function mixPose(a: Pose, b: Pose, k: number): Pose {
  const m = (x: number, y: number) => x + (y - x) * k;
  return {
    lift: m(a.lift, b.lift),
    lean: m(a.lean, b.lean),
    stretch: m(a.stretch, b.stretch),
    head: m(a.head, b.head),
    cape: m(a.cape, b.cape),
    legs: [m(a.legs[0], b.legs[0]), m(a.legs[1], b.legs[1])],
    step: [m(a.step[0], b.step[0]), m(a.step[1], b.step[1])],
  };
}

const images = new Map<string, HTMLImageElement>();

/** Shared, cached image. `onSettled` runs once if it still has to load. */
function getImage(url: string, onSettled?: () => void): HTMLImageElement | null {
  let img = images.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    images.set(url, img);
  }
  if (img.complete) return img.naturalWidth > 0 ? img : null;
  if (onSettled) {
    img.addEventListener('load', onSettled, { once: true });
    img.addEventListener('error', onSettled, { once: true });
  }
  return null;
}

/** A bought colour. Classic is plain white and changes nothing. */
type SkinColour = { tint: number; swatch: string };

const heroUrl = (id: HeroId) => `./assets/art/hero-${id}.png`;

function tracePoly(ctx: CanvasRenderingContext2D, poly: Pt[], dy = 0): void {
  ctx.beginPath();
  poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + dy) : ctx.moveTo(x, y + dy)));
  ctx.closePath();
}

interface Parts {
  body: HTMLCanvasElement;
  head?: HTMLCanvasElement;
  legs: HTMLCanvasElement[];
  fingers: HTMLCanvasElement;
  /** No neck, so new hair or a helmet would hang over the body: the hero's own sprout and wand go back on top of it */
  overHair?: HTMLCanvasElement;
}

/**
 * Repaints everything on `ctx` so it averages out at `swatch`, the colour of the shop's dot.
 * Each pixel keeps how much lighter or darker it was than the rest: pencil strokes and outlines stay.
 */
function dyeTo(ctx: CanvasRenderingContext2D, swatch: string): void {
  const picture = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
  const d = picture.data;
  const light = (i: number) => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
  let sum = 0;
  let area = 0;
  for (let i = 0; i < d.length; i += 4) {
    sum += light(i) * d[i + 3];
    area += d[i + 3];
  }
  const mean = sum / area;
  const rgb = [1, 3, 5].map((at) => parseInt(swatch.slice(at, at + 2), 16));
  for (let i = 0; i < d.length; i += 4) {
    const k = light(i) / mean;
    // Darker than average goes towards black, lighter towards white
    rgb.forEach((c, j) => (d[i + j] = k < 1 ? c * k : c + ((255 - c) * (k - 1)) / Math.max(0.01, 255 / mean - 1)));
  }
  ctx.putImageData(picture, 0, 0);
}

const partsCache = new Map<string, Parts>();
/** Under the chin the body keeps a sliver of head, so a nod never opens a gap at the neck */
const NECK_OVERLAP = 5;
const NECK_HALF_W = 34;

function cutParts(heroId: HeroId, img: HTMLImageElement, look: PuppetLook, skin?: SkinColour): Parts {
  const rig = HERO_RIGS[heroId];
  const hatFit = look.hat ? GEAR_FITS[look.hat] : undefined;
  const swaps = (['hat', 'hair', 'wand', 'shield', 'cape'] as const).filter((s) => {
    if (!rig.swap[s]) return false;
    if (s === 'hat' && hatFit?.keep) return false;
    // Older hair pictures are too small to cover a head, so the drawn hair stays under them. A helmet hides hair.
    if (s === 'hair') return hatFit?.face || (look.hair && GEAR_FITS[look.hair]);
    return look[s] && look[s] !== 'wand_star';
  });
  const key = [heroId, skin?.swatch, look.shoes ? 1 : 0, ...swaps].join('|');
  const cached = partsCache.get(key);
  if (cached) return cached;

  const layer = (paint: (ctx: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = rig.w;
    c.height = rig.h;
    const ctx = c.getContext('2d')!;
    paint(ctx);
    return c;
  };
  const drawing = layer((ctx) => {
    ctx.drawImage(img, 0, 0, rig.w, rig.h);
    if (skin && skin.tint !== 0xffffff) {
      ctx.drawImage(layer((dye) => {
        tracePoly(dye, rig.clothes);
        dye.clip();
        dye.drawImage(img, 0, 0, rig.w, rig.h);
        dyeTo(dye, skin.swatch);
      }), 0, 0);
    }
    ctx.globalCompositeOperation = 'destination-out';
    for (const poly of swaps.flatMap((s) => rig.swap[s] ?? [])) {
      tracePoly(ctx, poly);
      ctx.fill();
    }
  });
  const cut = (poly: Pt[]) =>
    layer((ctx) => {
      tracePoly(ctx, poly);
      ctx.clip();
      ctx.drawImage(drawing, 0, 0);
    });

  const parts: Parts = {
    head: rig.head && cut(rig.head.poly),
    fingers: cut(rig.mounts.hand.fingers),
    overHair: rig.head
      ? undefined
      : layer((ctx) => {
          for (const poly of [...(rig.swap.hat ?? []), ...(rig.swap.wand ?? []), rig.mounts.hand.fingers]) ctx.drawImage(cut(poly), 0, 0);
        }),
    legs: rig.legs.map((leg) => {
      const c = cut(leg.poly);
      // The drawn shoe would peek out around the new one
      if (look.shoes) c.getContext('2d')!.clearRect(0, leg.foot.y - leg.foot.w * 0.5, rig.w, rig.h);
      return c;
    }),
    body: layer((ctx) => {
      ctx.drawImage(drawing, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      if (rig.head) {
        tracePoly(ctx, rig.head.poly, -NECK_OVERLAP);
        ctx.fill();
        // Away from the neck nothing may stay behind, or loose hair ends show twice
        const neck = rig.head.pivot[0];
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, neck - NECK_HALF_W, rig.h);
        ctx.rect(neck + NECK_HALF_W, 0, rig.w, rig.h);
        ctx.clip();
        tracePoly(ctx, rig.head.poly);
        ctx.fill();
        ctx.restore();
      }
      for (const leg of rig.legs) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, leg.cutY, rig.w, rig.h);
        ctx.clip();
        tracePoly(ctx, leg.poly);
        ctx.fill();
        ctx.restore();
      }
    }),
  };
  partsCache.set(key, parts);
  return parts;
}

function turn(ctx: CanvasRenderingContext2D, [x, y]: Pt, deg: number): void {
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.translate(-x, -y);
}

/** Draws `img` so its pivot lands on (x, y). `w` is the drawn width; `flip` mirrors it. */
function pin(ctx: CanvasRenderingContext2D, img: HTMLImageElement, pivot: Pt, x: number, y: number, w: number, deg = 0, flip = false, h = (w * img.naturalHeight) / img.naturalWidth): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((deg * Math.PI) / 180);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(img, -pivot[0] * w, -pivot[1] * h, w, h);
  ctx.restore();
}

/** Gear that has not been redrawn yet: centred in its HERO_ANCHORS box, as before */
function pinOld(ctx: CanvasRenderingContext2D, img: HTMLImageElement, heroId: HeroId, rig: HeroRig, slot: Exclude<PuppetSlot, 'shoes'>): void {
  const a = HERO_ANCHORS[heroId][slot];
  const box = Math.max(rig.w, rig.h);
  const scale = Math.min((box * a.w) / 100 / img.naturalWidth, (box * a.h) / 100 / img.naturalHeight);
  const x = (rig.w - box) / 2 + (a.x / 100) * box;
  const y = (rig.h - box) / 2 + (a.y / 100) * box;
  pin(ctx, img, [0.5, 0.5], x, y, img.naturalWidth * scale, slot === 'wand' ? -12 : 0);
}

/**
 * Draws a dressed hero with the soles at (footX, footY), `height` pixels tall.
 * Gear is drawn inside the transform of the body part it sits on, so it cannot drift off it.
 * Returns false while the hero's own picture is still loading; `onReady` fires as pictures arrive.
 */
export function drawHero(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  look: PuppetLook,
  pose: Pose,
  at: { footX: number; footY: number; height: number; skin?: SkinColour },
  onReady?: () => void
): boolean {
  const rig = HERO_RIGS[heroId];
  const m = rig.mounts;
  const img = getImage(heroUrl(heroId), onReady);
  if (!img) return false;
  const parts = cutParts(heroId, img, look, at.skin);

  const wear = (slot: PuppetSlot, place: (img: HTMLImageElement, fit: (typeof GEAR_FITS)[string]) => void) => {
    const id = look[slot];
    if (!id || id === 'wand_star') return;
    const fit = GEAR_FITS[id];
    const url = itemArtUrl(id) ?? cosmeticArtUrl(id);
    const art = url && getImage(url, onReady);
    if (!art) return;
    if (fit) place(art, fit);
    else if (slot !== 'shoes') pinOld(ctx, art, heroId, rig, slot);
  };

  const [eyeL, eyeR] = m.eyes;
  const eyeGap = Math.hypot(eyeR[0] - eyeL[0], eyeR[1] - eyeL[1]);
  const eyeTilt = (Math.atan2(eyeR[1] - eyeL[1], eyeR[0] - eyeL[0]) * 180) / Math.PI;
  const scale = at.height / rig.h;

  ctx.save();
  ctx.translate(at.footX, at.footY - pose.lift * at.height);
  ctx.rotate((pose.lean * Math.PI) / 180);
  ctx.scale(scale / Math.sqrt(pose.stretch), scale * pose.stretch);
  ctx.translate(-rig.w / 2, -rig.h);

  // 1. Behind everything: cape or wings, swinging from the collar
  ctx.save();
  turn(ctx, [m.back.x, m.back.y], pose.cape);
  wear('cape', (art, fit) => pin(ctx, art, fit.pivot, m.back.x, m.back.y, m.back.w * fit.size, 0, false, fit.tall && m.back.len * fit.tall));
  ctx.restore();

  // 2. Legs with their shoes, tucked behind the body
  rig.legs.forEach((leg, i) => {
    ctx.save();
    ctx.translate(0, -pose.step[i] * rig.h);
    turn(ctx, leg.pivot, pose.legs[i]);
    ctx.drawImage(parts.legs[i], 0, 0);
    wear('shoes', (art, fit) => pin(ctx, art, fit.pivot, leg.foot.x, leg.foot.y, leg.foot.w * fit.size, 0, leg.foot.flip));
    ctx.restore();
  });

  // Ears stand up from behind the head
  const hatBehind = look.hat && GEAR_FITS[look.hat]?.behind;
  const hat = () =>
    wear('hat', (art, fit) => {
      const seat = fit.face ? m.hair : m.hat;
      pin(ctx, art, fit.pivot, seat.x, seat.y, m.hat.w * fit.size, m.hat.rot);
      if (parts.overHair && fit.face) ctx.drawImage(parts.overHair, 0, 0);
    });
  if (hatBehind) {
    ctx.save();
    if (rig.head) turn(ctx, rig.head.pivot, pose.head);
    hat();
    ctx.restore();
  }

  // 3. Body, then the cape's bow under the chin
  ctx.drawImage(parts.body, 0, 0);
  const front = look.cape && GEAR_FITS[look.cape]?.front;
  const bow = front && getImage(`./assets/pencil/gear/${look.cape}_front.webp`, onReady);
  if (front && bow) pin(ctx, bow, front.pivot, ...(m.back.bow ?? ([m.back.x, m.back.y] as Pt)), eyeGap * front.size);

  // 4. Head and everything on it
  ctx.save();
  if (rig.head) {
    turn(ctx, rig.head.pivot, pose.head);
    if (parts.head) ctx.drawImage(parts.head, 0, 0);
  }
  wear('makeup', (art, fit) => {
    const [l, r] = m.cheeks;
    pin(ctx, art, fit.pivot, l[0], l[1], eyeGap * fit.size, eyeTilt - 8);
    pin(ctx, art, fit.pivot, r[0], r[1], eyeGap * fit.size, eyeTilt + 8, true);
  });
  wear('hair', (art, fit) => {
    pin(ctx, art, fit.pivot, m.hair.x, m.hair.y, m.hair.w * fit.size);
    if (parts.overHair) ctx.drawImage(parts.overHair, 0, 0);
  });
  wear('glasses', (art, fit) =>
    pin(ctx, art, fit.pivot, (eyeL[0] + eyeR[0]) / 2, (eyeL[1] + eyeR[1]) / 2, eyeGap * fit.size, eyeTilt)
  );
  if (!hatBehind) hat();
  ctx.restore();

  // 5. Hands: stick first, then the drawn fingers close over it
  wear('wand', (art, fit) => {
    const h = rig.h * fit.size;
    pin(ctx, art, fit.pivot, m.hand.x, m.hand.y, (h * art.naturalWidth) / art.naturalHeight, m.hand.rot);
    ctx.drawImage(parts.fingers, 0, 0);
  });
  wear('shield', (art, fit) => pin(ctx, art, fit.pivot, m.shield.x, m.shield.y, m.shield.w * fit.size));
  ctx.restore();
  return true;
}
