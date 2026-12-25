import Phaser from 'phaser';
import { BIOMES } from '../biomes';
import type { BiomeId } from '../types';

/**
 * The boardwalk and the roadside things of the pencil runner. The painted scene behind them
 * is backdropLayers.ts. Look and asset sizes: docs/ART-STYLE.md.
 */
const DIR = './assets/pencil/scene/';
const PROPS_PER_SHEET = 4;
const PROP_COUNT = 10;

/** Nothing at the roadside comes closer than this to the road's centre, in road half-widths: just past the boards */
const CLEAR = 1.16;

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
  project(normX: number, z: number): { x: number; y: number; scale: number; roadHalfW: number };
}

/**
 * Lays the boardwalk into perspective from y0 down, one thin strip at a time; its far end melts into the horizon.
 * top and bottom: half the road's width at the horizon and at the lower edge.
 */
export function layBoards(
  ctx: CanvasRenderingContext2D,
  path: CanvasImageSource & { width: number; height: number },
  cx: number,
  y0: number,
  gh: number,
  top: number,
  bottom: number,
  scroll: number
): void {
  ctx.fillStyle = 'rgba(43,45,66,0.2)';
  ctx.beginPath();
  ctx.moveTo(cx - top * 1.17, y0);
  ctx.lineTo(cx + top * 1.23, y0);
  ctx.lineTo(cx + bottom * 1.23, y0 + gh);
  ctx.lineTo(cx - bottom * 1.17, y0 + gh);
  ctx.fill();
  for (let y = 0; y < gh; ) {
    const band = y < gh * 0.12 ? 2 : y < gh * 0.4 ? 3 : 4;
    const z0 = Math.pow(y / gh, 1 / 1.75);
    const z1 = Math.pow((y + band) / gh, 1 / 1.75);
    const half = top + (bottom - top) * (y / gh);
    const v = (((z0 - scroll) * PATH_TILES) % 1 + 1) % 1;
    const sy = Math.min(v * path.height, path.height - 1);
    const sh = Math.max(1, Math.min(path.height - sy, (z1 - z0) * PATH_TILES * path.height));
    ctx.globalAlpha = Math.min(1, (y + 1) / (gh * 0.05));
    ctx.drawImage(path, 0, sy, path.width, sh, cx - half * 1.13, y0 + y, half * 2.26, band);
    y += band;
  }
  ctx.globalAlpha = 1;
}

export class PencilWorld {
  private ground: Phaser.Textures.CanvasTexture;
  private groundImg: Phaser.GameObjects.Image;
  private path: CanvasImageSource & { width: number; height: number };
  private props: Prop[] = [];
  private biome: BiomeId = 'meadow';
  private scroll = 0;

  static preload(scene: Phaser.Scene): void {
    scene.load.image('pw-path', `${DIR}path.webp`);
    for (const biome of Object.keys(BIOMES)) {
      for (let i = 1; i <= PROPS_PER_SHEET; i++) scene.load.image(`pw-prop-${biome}-${i}`, `${DIR}prop-${biome}-${i}.webp`);
    }
  }

  static ready(scene: Phaser.Scene): boolean {
    return scene.textures.exists('pw-path');
  }

  constructor(scene: Phaser.Scene) {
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
    for (const p of this.props) this.dressProp(p);
  }

  private dressProp(p: Prop): void {
    p.off = 1.4 + Math.random() * 0.9;
    p.size = 0.8 + Math.random() * 0.45;
    p.img
      .setTexture(`pw-prop-${this.biome}-${1 + Math.floor(Math.random() * PROPS_PER_SHEET)}`)
      .setFlipX(Math.random() < 0.5);
  }

  setVisible(on: boolean): void {
    for (const o of [this.groundImg, ...this.props.map((p) => p.img)]) {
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
    this.drawGround(view);

    for (const p of this.props) {
      const at = view.project(0, p.z);
      const scale = ((190 * p.size) / p.img.height) * at.scale;
      const x = at.x + p.side * Math.max(p.off * at.roadHalfW, CLEAR * at.roadHalfW + (p.img.width * scale) / 2);
      const sway = calm ? 0 : Math.sin(time * 1.6 + p.off * 9) * 0.018;
      p.img
        .setPosition(x, at.y)
        .setScale(scale)
        .setRotation(sway)
        .setDepth(1.1 + p.z * 0.5)
        .setAlpha(Math.min(1, p.z * 9));
    }
  }

  private drawGround({ w, h, horizonY, project }: WorldView): void {
    const gh = Math.ceil(h - horizonY);
    // Only as wide as the road at the bottom edge: a full-screen canvas costs more to clear and copy every frame
    const bottom = project(0, 1).roadHalfW;
    const top = project(0, 0).roadHalfW;
    const gw = Math.ceil(bottom * 2.46);
    if (this.ground.width !== gw || this.ground.height !== gh) {
      this.ground.setSize(gw, gh);
      this.groundImg.setTexture('pw-ground').setOrigin(0, 0);
    }
    const cx = Math.round(gw / 2);
    this.groundImg.setPosition(Math.round(w / 2) - cx, horizonY);
    const ctx = this.ground.getContext();
    ctx.clearRect(0, 0, gw, gh);
    layBoards(ctx, this.path, cx, 0, gh, top, bottom, this.scroll);
  }
}
