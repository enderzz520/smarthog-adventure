import Phaser from 'phaser';
import type { Gap, Piece, Section } from './sections';

/**
 * Draws the boardwalk, the water in its gaps, new boards and the things on the road for ChapterRun.
 * It is its own layer above any backdrop, so it does not care how the island behind it is painted.
 * Pictures: scripts/pencil/bridge.py. The road itself is the boardwalk of scripts/pencil-draw.py.
 */
const DIR = './assets/pencil/bridge/';
const PICTURES = ['water', 'plank', 'rock', 'puddle', 'raft', 'stone', 'lily', 'lily-lit', 'wave', 'sign', 'finish'];
const PATH_TILES = 5;
const BOARDS = 4;
const INK = '#34323a';
/** Free space between two labels of a row, at the labels' own font size (64px): a bit more than half a digit */
const LABEL_GAP = 22;
/** Far away a label is never smaller than this (36px), and its stones are drawn apart until this much is free between them */
const FAR_SCALE = 0.56;
const FAR_GAP = 56;
/** Outer stones are drawn no further out than this (1 = the edge of the road) */
const FAR_EDGE = 1.05;
/** Width on the road (1 = half the road) and where the picture touches it */
const SIZE: Record<Piece['kind'], { w: number; foot: number }> = {
  rock: { w: 0.5, foot: 0.94 },
  puddle: { w: 0.56, foot: 0.6 },
  stone: { w: 0.72, foot: 0.45 },
  lily: { w: 0.74, foot: 0.5 },
  raft: { w: 0.86, foot: 0.6 },
  sign: { w: 0.5, foot: 0.97 },
  finish: { w: 2.3, foot: 0.98 },
};

export interface RoadView {
  w: number;
  h: number;
  horizonY: number;
  heroZ: number;
  heroX: number;
  time: number;
  calm: boolean;
  project(normX: number, z: number): { x: number; y: number; scale: number; roadHalfW: number };
}

type Tile = CanvasImageSource & { width: number; height: number };

export class BridgeRoad {
  private canvas: Phaser.Textures.CanvasTexture;
  private img: Phaser.GameObjects.Image;
  private pieces: Phaser.GameObjects.Image[] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private tiles: Record<'path' | 'water' | 'plank' | 'wave', Tile>;
  scroll = 0;

  static preload(scene: Phaser.Scene): void {
    for (const name of PICTURES) scene.load.image(`br-${name}`, `${DIR}${name}.webp`);
  }

  static ready(scene: Phaser.Scene): boolean {
    return scene.textures.exists('pw-path') && PICTURES.every((n) => scene.textures.exists(`br-${n}`));
  }

  constructor(scene: Phaser.Scene) {
    this.canvas = scene.textures.createCanvas('bridge-road', 16, 16)!;
    this.img = scene.add.image(0, 0, 'bridge-road').setOrigin(0, 0).setDepth(0.9);
    const source = (key: string) => scene.textures.get(key).getSourceImage() as HTMLImageElement;
    this.tiles = { path: source('pw-path'), water: source('br-water'), plank: source('br-plank'), wave: source('br-wave') };
    for (let i = 0; i < 16; i++) this.pieces.push(scene.add.image(0, 0, 'br-rock').setVisible(false));
    for (let i = 0; i < 12; i++) {
      this.labels.push(
        scene.add
          .text(0, 0, '', {
            fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
            fontSize: '64px',
            fontStyle: 'bold',
            color: '#0f172a',
            stroke: '#ffffff',
            strokeThickness: 10,
          })
          .setOrigin(0.5)
          .setVisible(false)
      );
    }
  }

  setVisible(on: boolean): void {
    this.img.setVisible(on);
    if (on) return;
    for (const o of [...this.pieces, ...this.labels]) o.setVisible(false);
  }

  render(view: RoadView, section: Section | null, approach: Gap | null): void {
    this.drawRoad(view, section?.gaps ?? (approach ? [approach] : []), section);
    this.drawPieces(view, section?.pieces ?? []);
  }

  private drawRoad(view: RoadView, gaps: Gap[], section: Section | null): void {
    const { w, h, horizonY, project, time } = view;
    const gh = Math.ceil(h - horizonY);
    if (this.canvas.width !== Math.ceil(w) || this.canvas.height !== gh) {
      this.canvas.setSize(Math.ceil(w), gh);
      this.img.setTexture('bridge-road').setOrigin(0, 0);
    }
    this.img.setPosition(0, horizonY);
    const ctx = this.canvas.getContext();
    ctx.clearRect(0, 0, this.canvas.width, gh);
    const cx = w / 2;

    /** One thin strip of a picture that repeats `tiles` times per unit of z */
    const strip = (tile: Tile, tiles: number, z0: number, z1: number, x: number, y: number, width: number, band: number, shift = 0) => {
      const v0 = (z0 - this.scroll) * tiles + shift;
      const sy = (((v0 % 1) + 1) % 1) * tile.height;
      const sh = Math.max(1, Math.min(tile.height - sy, (z1 - z0) * tiles * tile.height));
      ctx.drawImage(tile, 0, Math.min(sy, tile.height - 1), tile.width, sh, x, y, width, band);
    };

    for (let y = 0; y < gh; ) {
      const band = y < gh * 0.12 ? 1 : y < gh * 0.4 ? 2 : 3;
      const z0 = Math.pow(y / gh, 1 / 1.75);
      const z1 = Math.pow((y + band) / gh, 1 / 1.75);
      const half = project(0, z0).roadHalfW;
      const gap = gaps.find((g) => z0 < g.near && z0 > g.far);
      if (!gap) {
        ctx.fillStyle = 'rgba(43,45,66,0.2)';
        ctx.fillRect(cx - half * 1.17, y, half * 2.4, band);
        strip(this.tiles.path, PATH_TILES, z0, z1, cx - half * 1.13, y, half * 2.26, band);
      } else {
        strip(this.tiles.water, 1.6, z0, z1, cx - half * 1.42, y, half * 2.84, band, view.calm ? 0 : -time * 0.06);
        ctx.fillStyle = 'rgba(242,250,250,0.85)';
        ctx.fillRect(cx - half * 1.45, y, half * 0.05, band);
        ctx.fillRect(cx + half * 1.4, y, half * 0.05, band);
        const u = gap.near - z0;
        const way = gap.path?.(u, view.calm ? 0 : section?.time ?? 0);
        const laid = Math.floor((u / (gap.near - gap.far)) * BOARDS) < Math.floor(gap.built * BOARDS + 1e-6);
        if (way) {
          ctx.fillStyle = 'rgba(43,45,66,0.28)';
          ctx.fillRect(cx + (way.x - way.half) * half + half * 0.04, y, way.half * 2 * half, band);
          strip(this.tiles.path, PATH_TILES, z0, z1, cx + (way.x - way.half) * half, y, way.half * 2 * half, band);
          if (section?.id === 'rope') {
            ctx.fillStyle = '#8a5a34';
            for (const s of [-1, 1]) ctx.fillRect(cx + (way.x + s * way.half) * half - 0.03 * half, y, 0.06 * half, band);
          }
        } else if (laid) {
          const board = (u / (gap.near - gap.far)) * BOARDS;
          const sy = (1 - (board % 1)) * this.tiles.plank.height;
          ctx.drawImage(this.tiles.plank, 0, Math.min(sy, this.tiles.plank.height - 1), this.tiles.plank.width, 1, cx - half * 1.1, y, half * 2.2, band);
        }
      }
      y += band;
    }

    const yAt = (z: number) => project(0, z).y - horizonY;
    for (const g of gaps) {
      // The broken ends of the boardwalk
      for (const [z, side] of [[g.near, 1], [g.far, -1]] as const) {
        if (z <= 0.02 || z >= 1.15 || g.built >= 1) continue;
        const { roadHalfW: half, scale } = project(0, z);
        const y = yAt(z);
        ctx.fillStyle = side > 0 ? '#c98f52' : '#7a5234';
        ctx.strokeStyle = INK;
        ctx.lineWidth = Math.max(1, 3 * scale);
        ctx.beginPath();
        ctx.moveTo(cx - half * 1.13, y);
        for (let i = 0; i <= 12; i++) ctx.lineTo(cx + half * 1.13 * (i / 6 - 1), y - side * (i % 2 ? 13 : 3) * scale);
        ctx.lineTo(cx + half * 1.13, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // The next board drops into its place; with Calm Motion it fades in there
      const board = Math.floor(g.built * BOARDS);
      if (g.built > 0 && g.built < 1) {
        const part = g.built * BOARDS - board;
        const len = (g.near - g.far) / BOARDS;
        const z1 = g.near - board * len;
        const top = yAt(Math.max(0, z1 - len));
        const { roadHalfW: half, scale } = project(0, Math.max(0, z1 - len / 2));
        ctx.globalAlpha = view.calm ? part : Math.min(1, part * 3);
        const drop = view.calm ? 0 : (1 - part) * (1 - part) * 170 * scale;
        ctx.drawImage(this.tiles.plank, cx - half * 1.1, top - drop, half * 2.2, Math.max(4, yAt(z1) - top));
        ctx.globalAlpha = 1;
      }
    }

    if (section) this.drawStrikes(ctx, view, section);
    const x = section?.guideX(view.heroX, view.heroZ) ?? null;
    if (x !== null) this.drawWay(ctx, view, x);
  }

  /** Arrows on the road: this is the way, the first time */
  private drawWay(ctx: CanvasRenderingContext2D, view: RoadView, x: number): void {
    const shift = view.calm ? 0 : (view.time * 0.5) % 1;
    for (let i = 0; i < 4; i++) {
      const at = view.project(x, view.heroZ - 0.03 - (i + shift) * 0.07);
      const k = at.scale * 1.7;
      ctx.save();
      ctx.translate(at.x, at.y - view.horizonY);
      ctx.scale(k, k);
      ctx.beginPath();
      [[0, -14], [30, 8], [30, 20], [0, -1], [-30, 20], [-30, 8]].forEach(([px, py], n) => (n ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawStrikes(ctx: CanvasRenderingContext2D, view: RoadView, section: Section): void {
    const { horizonY, project } = view;
    for (const s of section.strikes) {
      const state = section.strikeState(s);
      if (state === 'none') continue;
      const tide = section.id === 'tide';
      const edge = (x: number, z: number) => {
        const p = project(x, z);
        return [p.x, p.y - horizonY] as const;
      };
      const outer = (x: number) => (Math.abs(x) >= 0.99 ? Math.sign(x) * 1.13 : x);
      const l = outer(s.x - s.half);
      const r = outer(s.x + s.half);
      const quad = [edge(l, 0.12), edge(r, 0.12), edge(r, 1.15), edge(l, 1.15)];
      ctx.beginPath();
      quad.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fillStyle = tide ? (state === 'hit' ? 'rgba(92,188,206,0.92)' : 'rgba(92,188,206,0.42)') : state === 'hit' ? 'rgba(253,224,71,0.9)' : 'rgba(239,68,68,0.38)';
      ctx.fill();
      if (tide) {
        ctx.save();
        ctx.clip();
        ctx.globalAlpha = state === 'hit' ? 0.9 : 0.35;
        ctx.drawImage(this.tiles.water, Math.min(quad[0][0], quad[3][0]), 0, Math.abs(quad[2][0] - quad[3][0]) * 1.6, view.h - horizonY);
        ctx.restore();
        ctx.beginPath();
        quad.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      }
      ctx.strokeStyle = tide ? '#f2fafa' : '#facc15';
      ctx.lineWidth = 5;
      ctx.setLineDash(state === 'warn' ? [14, 10] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      if (tide) {
        // Waves come in from the side of the road
        const side = Math.sign(s.x);
        const p = state === 'hit' ? 1 : view.calm ? 0.35 : (section.time - s.warnAt) / (s.hitAt - s.warnAt);
        for (const z of [0.36, 0.56, 0.78, 0.98]) {
          const at = project(side * (1.28 - 0.62 * p), z);
          const width = 170 * at.scale * (0.6 + 0.4 * p);
          const height = (width * this.tiles.wave.height) / this.tiles.wave.width;
          ctx.save();
          ctx.translate(at.x, at.y - horizonY);
          ctx.scale(side < 0 ? 1 : -1, 1);
          ctx.drawImage(this.tiles.wave, -width / 2, -height * 0.85, width, height);
          ctx.restore();
        }
      } else {
        for (const z of [0.5, 0.74]) {
          const at = project(s.x, z);
          const k = at.scale * 1.5;
          ctx.save();
          ctx.translate(at.x, at.y - horizonY);
          ctx.scale(k, k);
          ctx.beginPath();
          [[6, -34], [-16, 4], [-2, 4], [-8, 34], [18, -8], [3, -8], [12, -34]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
          ctx.fillStyle = state === 'hit' ? '#ffffff' : '#facc15';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 3;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  private drawPieces(view: RoadView, pieces: Piece[]): void {
    let li = 0;
    const labelled: { p: Piece; txt: Phaser.GameObjects.Text; img: Phaser.GameObjects.Image }[] = [];
    const hero = view.project(0, view.heroZ);
    const headY = hero.y - 185 * hero.scale;
    this.pieces.forEach((img, i) => {
      const p = pieces[i];
      if (!p || p.z < 0.02 || p.z > 1.2) {
        img.setVisible(false);
        return;
      }
      const at = view.project(p.x, p.z);
      const { w, foot } = SIZE[p.kind];
      const key = p.kind === 'lily' && p.lit ? 'br-lily-lit' : `br-${p.kind}`;
      img.setTexture(key);
      const k = (w * at.roadHalfW) / img.width;
      const sunk = p.done && !p.good && p.row !== undefined && p.kind !== 'raft';
      img
        .setOrigin(0.5, foot)
        .setPosition(at.x, at.y)
        .setScale(k)
        .setFlipX(p.kind === 'sign' && p.x > 0)
        .setAlpha(sunk ? 0.35 : Math.min(1, p.z * 10))
        // Upright things that have passed the hero stand in front of them
        .setDepth(p.z > view.heroZ + 0.04 && (p.kind === 'rock' || p.kind === 'finish') ? 5.6 : 2 + p.z * 0.5)
        .setVisible(true);
      if (p.label && li < this.labels.length) {
        const txt = this.labels[li++];
        labelled.push({ p, txt, img });
        if (txt.text !== p.label) txt.setText(p.label);
        // Far numbers stay a little bigger than the road says, so they can be read early.
        // Close by they stay above the hero's head: the hero must never cover an answer.
        txt
          .setPosition(at.x, Math.min(at.y - img.displayHeight * 0.12, headY))
          .setScale(Math.max(FAR_SCALE, at.scale * 0.95))
          .setDepth(6 + p.z * 0.1)
          .setVisible(!p.done);
      }
    });
    // Far away the road is too narrow for a row's numbers: its stones are drawn apart (only drawn: what counts is p.x).
    // Where even that is not enough, the numbers shrink, or 2+8 and 3+8 read as one sum
    for (const row of new Set(labelled.map((l) => l.p.row))) {
      const set = labelled.filter((l) => l.p.row === row).sort((a, b) => a.p.x - b.p.x);
      const pairs = set.slice(1).map((b, i) => ({ apart: b.txt.x - set[i].txt.x, wide: (b.txt.width + set[i].txt.width) / 2 }));
      const scale = set[0].txt.scale;
      const edge = FAR_EDGE / Math.max(...set.map((l) => Math.abs(l.p.x)));
      const spread = Math.max(1, Math.min(edge, Math.max(...pairs.map((q) => ((q.wide + FAR_GAP) * scale) / q.apart))));
      const fit = Math.min(scale, ...pairs.map((q) => (q.apart * spread) / (q.wide + LABEL_GAP)));
      for (const { txt, img } of set) {
        const x = view.w / 2 + (txt.x - view.w / 2) * spread;
        txt.setX(x).setScale(fit);
        img.setX(x);
      }
    }
    for (; li < this.labels.length; li++) this.labels[li].setVisible(false);
  }
}
