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

/** Screen units per picture pixel: a picture's own size is its size at the roadside (320 px is a tree, 210 px a pot) */
const PROP_SCALE = 0.5;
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
  private groundImg: Phaser.GameObjects.Image;
  private view: WorldView | null = null;
  private props: Prop[] = [];
  private biome: BiomeId = 'meadow';
  private scroll = 0;

  static preload(scene: Phaser.Scene): void {
    scene.load.image('pw-path', `${DIR}path.webp`);
    for (const { id: biome, chaptersOnly } of Object.values(BIOMES)) {
      if (chaptersOnly) continue;
      for (let i = 1; i <= PROPS_PER_SHEET; i++) scene.load.image(`pw-prop-${biome}-${i}`, `${DIR}prop-${biome}-${i}.webp`);
    }
  }

  static ready(scene: Phaser.Scene): boolean {
    return scene.textures.exists('pw-path');
  }

  constructor(scene: Phaser.Scene) {
    // A copy on a canvas: the picture itself would be converted again for each of the strips
    const src = scene.textures.get('pw-path').getSourceImage() as HTMLImageElement;
    const path = document.createElement('canvas');
    path.width = src.width;
    path.height = src.height;
    path.getContext('2d')!.drawImage(src, 0, 0);
    // The boards go straight onto the screen: a canvas in between has to be cleared, scaled and copied every frame
    this.groundImg = scene.add.image(0, 0, 'pw-path').setDepth(0.5);
    Object.assign(this.groundImg, {
      renderCanvas: (renderer: Phaser.Renderer.Canvas.CanvasRenderer, _: unknown, camera: Phaser.Cameras.Scene2D.Camera) =>
        this.drawGround(renderer.currentContext, path, camera),
    });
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
    this.view = view;

    for (const p of this.props) {
      const at = view.project(0, p.z);
      const scale = PROP_SCALE * p.size * at.scale;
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

  private drawGround(ctx: CanvasRenderingContext2D, path: HTMLCanvasElement, camera: Phaser.Cameras.Scene2D.Camera): void {
    if (!this.view) return;
    const { w, h, horizonY, project } = this.view;
    const { a: k, e, f } = camera.matrixCombined;
    const half = (z: number) => project(0, z).roadHalfW * k;
    // In real pixels: strips that end between two pixels would leave light lines
    const y0 = Math.round(horizonY * k);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, Math.round(e), Math.round(f));
    layBoards(ctx, path, Math.round((w / 2) * k), y0, Math.ceil(h * k) - y0, half(0), half(1), this.scroll);
    ctx.restore();
  }
}
