import Phaser from 'phaser';
import type { BiomeId } from '../types';

/**
 * Coloured-pencil scenery for the runner, back to front:
 * sky, drifting clouds, far islands, hedge line, ground + boardwalk, roadside things.
 * Look and asset sizes: docs/ART-STYLE.md. Assets come from scripts/pencil-draw.py.
 */
const DIR = './assets/pencil/scene/';
const CLOUDS = 4;
const PROPS_PER_SHEET = 4;
const PROP_COUNT = 18;

type Ground = 'grass' | 'sand' | 'lilac' | 'ember';

/** Roadside pictures are named prop-<biome>-1..4; a biome only needs a ground colour here. */
const GROUND: Record<BiomeId, Ground> = {
  meadow: 'grass',
  grove: 'grass',
  market: 'grass',
  circuit: 'lilac',
  crystal: 'lilac',
  reef: 'sand',
  lighthouse: 'sand',
  ruins: 'sand',
  volcano: 'ember',
};

/** Boards along the whole road; higher = shorter boards */
const PATH_TILES = 5;

interface Prop {
  img: Phaser.GameObjects.Image;
  side: -1 | 1;
  /** Distance from the road centre in road half-widths */
  off: number;
  z: number;
  size: number;
}

export interface WorldView {
  w: number;
  h: number;
  horizonY: number;
  /** Hero position -1..1, moves the far layers a little for depth */
  lookX: number;
  project(normX: number, z: number): { x: number; y: number; scale: number; roadHalfW: number };
}

export class PencilWorld {
  private sky: Phaser.GameObjects.Image;
  private clouds: Phaser.GameObjects.Image[] = [];
  private far: Phaser.GameObjects.Image;
  private mid: Phaser.GameObjects.Image;
  private ground: Phaser.Textures.CanvasTexture;
  private groundImg: Phaser.GameObjects.Image;
  private grass: HTMLCanvasElement | null = null;
  private path: CanvasImageSource & { width: number; height: number };
  private props: Prop[] = [];
  private biome: BiomeId = 'meadow';
  private scroll = 0;

  static preload(scene: Phaser.Scene): void {
    const load = (name: string, ext = 'webp') => scene.load.image(`pw-${name}`, `${DIR}${name}.${ext}`);
    for (const name of ['sky', 'far', 'mid', 'path', ...new Set(Object.values(GROUND))]) load(name);
    for (let i = 1; i <= CLOUDS; i++) load(`cloud-${i}`);
    for (const biome of Object.keys(GROUND)) {
      for (let i = 1; i <= PROPS_PER_SHEET; i++) load(`prop-${biome}-${i}`);
    }
  }

  static ready(scene: Phaser.Scene): boolean {
    return ['sky', 'far', 'mid', 'path', 'grass'].every((n) => scene.textures.exists(`pw-${n}`));
  }

  constructor(private scene: Phaser.Scene) {
    this.sky = scene.add.image(0, 0, 'pw-sky').setOrigin(0.5, 1).setDepth(0.1);
    for (let i = 0; i < CLOUDS; i++) {
      this.clouds.push(scene.add.image(0, 0, `pw-cloud-${i + 1}`).setDepth(0.2));
    }
    this.far = scene.add.image(0, 0, 'pw-far').setOrigin(0.5, 1).setDepth(0.3);
    this.mid = scene.add.image(0, 0, 'pw-mid').setOrigin(0.5, 1).setDepth(0.6);
    this.ground = scene.textures.createCanvas('pw-ground', 16, 16)!;
    this.groundImg = scene.add.image(0, 0, 'pw-ground').setOrigin(0, 0).setDepth(0.5);
    this.path = scene.textures.get('pw-path').getSourceImage() as HTMLImageElement;
    for (let i = 0; i < PROP_COUNT; i++) {
      const img = scene.add.image(0, 0, 'pw-prop-meadow-1').setOrigin(0.5, 0.97);
      this.props.push({ img, side: i % 2 ? 1 : -1, off: 0, z: ((i + 0.5) / PROP_COUNT) * 1.15, size: 1 });
    }
    this.setBiome('meadow');
  }

  setBiome(biome: BiomeId): void {
    this.biome = biome;
    // Four tiles side by side, every second one mirrored: one draw call per strip and no seams
    const tile = this.scene.textures.get(`pw-${GROUND[biome]}`).getSourceImage() as HTMLImageElement;
    const wide = document.createElement('canvas');
    wide.width = tile.width * 4;
    wide.height = tile.height;
    const ctx = wide.getContext('2d')!;
    for (let i = 0; i < 4; i++) {
      ctx.setTransform(i % 2 ? -1 : 1, 0, 0, 1, (i % 2 ? i + 1 : i) * tile.width, 0);
      ctx.drawImage(tile, 0, 0);
    }
    this.grass = wide;
    for (const p of this.props) this.dressProp(p);
  }

  private dressProp(p: Prop): void {
    p.off = 1.5 + Math.random() * 2.1;
    p.size = 0.8 + Math.random() * 0.45;
    p.img
      .setTexture(`pw-prop-${this.biome}-${1 + Math.floor(Math.random() * PROPS_PER_SHEET)}`)
      .setFlipX(Math.random() < 0.5);
  }

  setVisible(on: boolean): void {
    for (const o of [this.sky, ...this.clouds, this.far, this.mid, this.groundImg, ...this.props.map((p) => p.img)]) {
      o.setVisible(on);
    }
  }

  advance(dz: number): void {
    this.scroll += dz;
    for (const p of this.props) {
      p.z += dz;
      if (p.z > 1.2) {
        p.z -= 1.2;
        this.dressProp(p);
      }
    }
  }

  render(view: WorldView, time: number, calm: boolean): void {
    const { w, horizonY, lookX } = view;
    const cover = (img: Phaser.GameObjects.Image, y: number, width: number, minH: number, shift: number) => {
      img.setPosition(w / 2 - lookX * shift, y).setScale(Math.max(width / img.width, minH / img.height));
    };
    cover(this.sky, horizonY + 6, w + 20, horizonY + 8, 4);
    cover(this.far, horizonY + 5, w * 1.12, 0, w * 0.012);
    cover(this.mid, horizonY + 32, w * 1.2, 0, w * 0.035);
    this.clouds.forEach((c, i) => {
      const s = (horizonY * (0.2 + (i % 3) * 0.05)) / c.height;
      const span = w + c.width * s * 2;
      c.setScale(s).setPosition(((i * 0.31 * span + (calm ? 0 : time * (5 + i * 2.5))) % span) - c.width * s, horizonY * (0.2 + ((i * 0.37) % 0.4)));
    });

    this.drawGround(view);

    for (const p of this.props) {
      const at = view.project(p.side * p.off, p.z);
      const sway = calm ? 0 : Math.sin(time * 1.6 + p.off * 9) * 0.018;
      p.img
        .setPosition(at.x, at.y)
        .setScale(((190 * p.size) / p.img.height) * at.scale)
        .setRotation(sway)
        .setDepth(1.1 + p.z * 0.5)
        .setAlpha(Math.min(1, p.z * 9));
    }
  }

  /** Lays the ground and boardwalk pictures into perspective, one thin strip at a time */
  private drawGround({ w, h, horizonY, project }: WorldView): void {
    const gh = Math.ceil(h - horizonY);
    if (this.ground.width !== w || this.ground.height !== gh) {
      this.ground.setSize(w, gh);
      this.groundImg.setTexture('pw-ground').setOrigin(0, 0);
    }
    this.groundImg.setPosition(0, horizonY);
    const ctx = this.ground.getContext();
    const grass = this.grass!;
    const { path } = this;
    const src = (img: { height: number }, v0: number, v1: number): [number, number] => {
      const wrapped = ((v0 % 1) + 1) % 1;
      const sy = wrapped * img.height;
      return [Math.min(sy, img.height - 1), Math.max(1, Math.min(img.height - sy, (v1 - v0) * img.height))];
    };
    for (let y = 0; y < gh; ) {
      const band = y < gh * 0.12 ? 1 : y < gh * 0.4 ? 2 : 3;
      const z0 = Math.pow(y / gh, 1 / 1.75);
      const z1 = Math.pow((y + band) / gh, 1 / 1.75);
      const half = project(0, z0).roadHalfW;
      const [gy, gsh] = src(grass, z0 * 2.5 - this.scroll * 2.5, z1 * 2.5 - this.scroll * 2.5);
      const gw = Math.max(w, half * 9);
      ctx.drawImage(grass, 0, gy, grass.width, gsh, w / 2 - gw / 2, y, gw, band);
      ctx.fillStyle = 'rgba(43,45,66,0.2)';
      ctx.fillRect(w / 2 - half * 1.17, y, half * 2.4, band);
      const [py, psh] = src(path, z0 * PATH_TILES - this.scroll * PATH_TILES, z1 * PATH_TILES - this.scroll * PATH_TILES);
      ctx.drawImage(path, 0, py, path.width, psh, w / 2 - half * 1.13, y, half * 2.26, band);
      y += band;
    }
  }
}
