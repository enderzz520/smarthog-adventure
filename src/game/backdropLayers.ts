import Phaser from 'phaser';
import { backdropFor, type Backdrop } from '../biomes';
import type { BiomeId } from '../types';

const CLOUDS = 3;
/** Extra picture width kept off-screen so the sideways drift never shows an edge */
const DRIFT_ROOM = 1.03;

/** Width of the soft join, and of the small copy used to find the best place for it */
const JOIN = 0.03;
const PROBE_W = 160;
const PROBE_H = 90;
/** How much longer the ground may get, so a 4:3 or upright screen is filled without zooming in on the middle */
const MAX_STRETCH = 1.5;

/**
 * Narrows a picture to `keep` of its width by taking a piece out of the empty middle, so the
 * things at both sides stay in view on a 4:3 or upright screen. The join goes where the two
 * edges look most alike, judged down to just below the horizon because the road covers the rest.
 */
function narrow(src: HTMLImageElement, keep: number, horizon: number): HTMLCanvasElement {
  const probe = document.createElement('canvas');
  probe.width = PROBE_W;
  probe.height = PROBE_H;
  const pctx = probe.getContext('2d', { willReadFrequently: true })!;
  pctx.drawImage(src, 0, 0, PROBE_W, PROBE_H);
  const px = pctx.getImageData(0, 0, PROBE_W, PROBE_H).data;
  const kept = Math.round(PROBE_W * keep);
  const gap = PROBE_W - kept;
  const join = Math.min(Math.round(PROBE_W * JOIN), Math.floor(kept / 4));
  const rows = Math.round(PROBE_H * (horizon + 0.06));
  let cut = Math.round(kept / 2);
  let best = Infinity;
  for (let x = Math.ceil(kept * 0.3); x <= kept * 0.7; x++) {
    let cost = 0;
    // Twice the join, so nothing is left sliced right beside it
    for (let i = x - join; i < x + join; i++) {
      for (let y = 0; y < rows; y++) {
        const a = (y * PROBE_W + i) * 4;
        const b = a + gap * 4;
        cost += Math.abs(px[a] - px[b]) + Math.abs(px[a + 1] - px[b + 1]) + Math.abs(px[a + 2] - px[b + 2]);
      }
    }
    if (cost < best) {
      best = cost;
      cut = x;
    }
  }

  const unit = src.width / PROBE_W;
  const w = Math.round(kept * unit);
  const from = (cut - join / 2) * unit;
  const right = document.createElement('canvas');
  right.width = w;
  right.height = src.height;
  const rctx = right.getContext('2d')!;
  rctx.drawImage(src, w - src.width, 0);
  const fade = rctx.createLinearGradient(from, 0, from + join * unit, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, '#000');
  rctx.globalCompositeOperation = 'destination-in';
  rctx.fillStyle = fade;
  rctx.fillRect(0, 0, w, src.height);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = src.height;
  const octx = out.getContext('2d')!;
  octx.drawImage(src, 0, 0);
  octx.drawImage(right, 0, 0);
  return out;
}

/** Lengthens the ground by `stretch`: hardly at the horizon, most at the bottom edge, where the road covers it */
function deepen(src: HTMLCanvasElement, horizon: number, stretch: number): HTMLCanvasElement {
  const top = Math.round(src.height * horizon);
  const below = src.height - top;
  const at = (t: number) => Math.round(top + t + ((stretch - 1) * t * t) / below);
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = at(below);
  const ctx = out.getContext('2d')!;
  ctx.drawImage(src, 0, 0, src.width, top, 0, 0, src.width, top);
  for (let t = 0; t < below; t += 2) {
    const n = Math.min(2, below - t);
    ctx.drawImage(src, 0, top + t, src.width, n, 0, at(t), src.width, at(t + n) - at(t));
  }
  return out;
}

/** How a picture has to be cut, stretched and scaled to fill w × h with its level line at horizonY */
function fitOf(src: HTMLImageElement, horizon: number, w: number, h: number, horizonY: number) {
  const fill = (h - horizonY) / ((1 - horizon) * src.height);
  const scale = Math.max(w / src.width, horizonY / (horizon * src.height), fill / MAX_STRETCH);
  return { scale, stretch: Math.max(1, fill / scale), keep: Math.min(1, w / (src.width * scale)) };
}

/** The same picture as a still canvas, for games that draw without Phaser (co-op bridge) */
export function paintBackdrop(src: HTMLImageElement, horizon: number, w: number, h: number, horizonY: number): HTMLCanvasElement {
  const { scale, stretch, keep } = fitOf(src, horizon, w, h, horizonY);
  const pic = deepen(narrow(src, keep, horizon), horizon, stretch);
  const out = document.createElement('canvas');
  out.width = Math.round(w);
  out.height = Math.round(h);
  const size = Math.max(scale, w / pic.width);
  out
    .getContext('2d')!
    .drawImage(pic, (w - pic.width * size) / 2, horizonY - Math.round(src.height * horizon) * size, pic.width * size, pic.height * size);
  return out;
}

/**
 * The painted scene behind the road: one picture whose level line sits exactly on the
 * road's horizon, plus paper clouds drifting over the sky. Roadside things are a separate layer.
 */
export class BackdropLayers {
  private img?: Phaser.GameObjects.Image;
  private clouds: Phaser.GameObjects.Image[] = [];
  private current?: Backdrop;
  private w = 1;
  private h = 1;
  private horizonY = 0;
  private failed = false;
  private loading = new Set<string>();

  constructor(private scene: Phaser.Scene) {}

  static preload(scene: Phaser.Scene): void {
    for (let i = 1; i <= CLOUDS; i++) scene.load.image(`bg-cloud-${i}`, `./assets/art/bg/cloud-${i}.webp`);
  }

  /** False until this place's picture has loaded; the caller then draws its plain sky */
  get ready(): boolean {
    return Boolean(this.img);
  }

  /** Nothing left to wait for: the picture is up, or it could not be loaded */
  get settled(): boolean {
    return this.ready || this.failed;
  }

  /** Loads the picture for this place if needed; only the stage being played is ever held */
  layout(biome: BiomeId, w: number, h: number, horizonY: number): void {
    this.w = w;
    this.h = h;
    this.horizonY = horizonY;
    const want = backdropFor(biome);
    const { textures, load } = this.scene;
    if (this.current && this.current.file !== want.file) this.clear(this.current.file);
    this.current = want;
    this.failed = false;
    if (textures.exists(want.file)) {
      this.show();
      return;
    }
    if (this.loading.has(want.file)) return;
    this.loading.add(want.file);
    const done = () => {
      this.loading.delete(want.file);
      load.off('loaderror', onError);
      load.off(`filecomplete-image-${want.file}`, onLoad);
    };
    const onLoad = () => {
      done();
      if (this.current?.file === want.file) this.show();
      else textures.remove(want.file); // she is somewhere else by now
    };
    const onError = (file: Phaser.Loader.File) => {
      if (file.key !== want.file) return;
      done();
      if (this.current?.file === want.file) this.failed = true;
    };
    load.on(`filecomplete-image-${want.file}`, onLoad);
    load.on('loaderror', onError);
    load.image(want.file, `./assets/art/${want.file}.webp`);
    load.start();
  }

  /** Takes the last place's picture down at once, so it never shows behind the next stage */
  private clear(file: string): void {
    const { textures } = this.scene;
    const shown = this.img?.texture.key;
    this.img?.destroy();
    this.img = undefined;
    for (const c of this.clouds) c.setVisible(false);
    for (const key of [file, shown]) if (key && textures.exists(key)) textures.remove(key);
  }

  private show(): void {
    const { file, horizon } = this.current!;
    const { textures } = this.scene;
    const src = textures.get(file).getSourceImage() as HTMLImageElement;
    // Big enough to reach the top, the bottom and both sides with the level line on the road's horizon
    const wide = this.w * DRIFT_ROOM;
    const { scale, stretch, keep } = fitOf(src, horizon, wide, this.h, this.horizonY);
    const key = `${file}@${Math.round(keep * 100)}-${Math.round(stretch * 100)}`;
    if (!textures.exists(key)) textures.addCanvas(key, deepen(narrow(src, keep, horizon), horizon, stretch));
    const old = this.img?.texture.key;
    this.img ??= this.scene.add.image(0, 0, key).setDepth(0);
    this.img
      .setTexture(key)
      .setOrigin(0.5, Math.round(src.height * horizon) / this.img.height)
      .setScale(Math.max(scale, wide / this.img.width));
    // Only the picture in use stays in memory
    if (old && old !== key) textures.remove(old);
    if (!this.clouds.length) {
      for (let i = 0; i < CLOUDS; i++) {
        if (this.scene.textures.exists(`bg-cloud-${i + 1}`)) {
          this.clouds.push(this.scene.add.image(0, 0, `bg-cloud-${i + 1}`).setDepth(0.2).setFlipX(true));
        }
      }
    }
    for (const c of this.clouds) c.setVisible(!this.current!.indoor);
  }

  /** lookX: hero position -1..1 */
  render(lookX: number, time: number, calm: boolean): void {
    if (!this.img) return;
    const slack = (this.w * (DRIFT_ROOM - 1)) / 2;
    this.img.setPosition(this.w / 2 - (calm ? 0 : lookX * slack), this.horizonY);
    this.clouds.forEach((c, i) => {
      const s = (this.horizonY * (0.13 + i * 0.03)) / c.height;
      const span = this.w + c.width * s * 2;
      const x = (i * 0.37 * span + (calm ? 0 : time * (5 + i * 2.5))) % span;
      c.setScale(s).setPosition(x - c.width * s, this.horizonY * (0.16 + ((i * 0.37) % 0.5)));
    });
  }
}
