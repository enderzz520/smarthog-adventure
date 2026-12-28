/**
 * The stretches of road between questions, as plain numbers: no drawing, no Phaser.
 * x is -1..1 across the road; z is 0 at the horizon and grows toward the hero, as in RunnerScene.project().
 */
export type TwistId = 'rocks' | 'raft' | 'rope' | 'stones' | 'tide' | 'lilies' | 'compare' | 'roll' | 'sweep' | SumId;
/** Stones with a sum on them: one of each row is right */
export type SumId = 'makeTen' | 'times' | 'halves';
/** Used by Bosses only */
export type BossSectionId = 'thunder';
export type SectionId = TwistId | BossSectionId | 'bridge' | 'detour' | 'finish';

export interface Piece {
  kind: 'rock' | 'puddle' | 'stone' | 'lily' | 'raft' | 'sign' | 'finish';
  x: number;
  z: number;
  /** Stepping pieces of one row: the nearest one counts, and only a good one holds */
  row?: number;
  good?: boolean;
  label?: string;
  lit?: boolean;
  /** The hero stands on it */
  ridden?: boolean;
  done?: boolean;
  /** A rolling stone: the place it starts from and the place it stops */
  from?: number;
  to?: number;
}

/** Water across the road, from z `far` to z `near` */
export interface Gap {
  near: number;
  far: number;
  /** Boards laid so far, 0..1 */
  built: number;
  /** A way over the water: centre and half width at a distance `u` behind the near edge */
  path?: (u: number, time: number) => { x: number; half: number };
}

/** Part of the road that is hit after a warning */
export interface Strike {
  x: number;
  half: number;
  /** Seconds until the warning, the hit and the end */
  warnAt: number;
  hitAt: number;
  endAt: number;
  done?: boolean;
}

export type SectionEvent = 'slip' | 'splash' | 'step' | null;

export const GAP_LENGTH = 0.42;
const LANES3 = [-0.58, 0, 0.58];
const LANE2 = 0.46;
const DETOUR = { x: 0.56, half: 0.42 };

/** Least time to see a danger or a choice and act on it, and to look at what has to be remembered; each with a few frames to spare */
const REACT_SEC = 1.25;
const GLOW_SEC = 1.55;
/** Lily pads light up one by one, this far apart; the last one glows for GLOW_HOLD */
const GLOW_STEP = 0.6;
const GLOW_HOLD = 1;

/** A row of sums or of long numbers takes longer to read */
const SUM_SEC = 1.8;
const SUM_GAP = 0.55;
/** Rolling stones move between these two places on the road, and lie still long before the hero gets there */
const ROLL_Z = [0.12, 0.34];
const ROLL_GAP = 0.5;
/** Seconds between two lanes when the lightning walks across the road */
const SWEEP_STEP = 1.4;

export const TIMES_TARGETS = [12, 20, 24, 30, 40];
const SUMS = new Set<SectionId>(['makeTen', 'times', 'halves']);
const HALVES = ['2/4', '3/6', '4/8', '5/10', '6/12'];
const NOT_HALVES = ['2/3', '1/3', '3/4', '2/5', '3/5', '4/6', '3/8', '5/8', '4/10', '6/10', '5/12'];

/** Three rows of sums: the first of each row is right, no sum comes twice */
export function sumRows(id: SumId, target: number, random: () => number): string[][] {
  const mix = <T>(list: T[]): T[] => list.map((v) => [random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (id === 'makeTen') {
    const near = mix(range(2, 8));
    return mix(range(1, 9)).slice(0, 3).map((a, i) => [`${a} + ${10 - a}`, `${near[i]} + ${10 - near[i] + (random() < 0.5 ? 1 : -1)}`]);
  }
  if (id === 'halves') {
    const wrong = mix(NOT_HALVES);
    return mix(HALVES).slice(0, 3).map((h, i) => [h, wrong[i * 2], wrong[i * 2 + 1]]);
  }
  const tables = [2, 3, 4, 5, 10];
  const all = range(2, 10).flatMap((a) => range(2, 10).map((b) => [a, b])).filter((f) => f.some((n) => tables.includes(n)));
  const right = mix(all.filter(([a, b]) => a * b === target));
  // Close by, so she has to know the fact and cannot go by size
  const wrong = mix(all.filter(([a, b]) => a * b !== target && Math.abs(a * b - target) <= Math.max(4, target * 0.2)));
  const write = ([a, b]: number[]) => `${a} × ${b}`;
  return range(0, 2).map((i) => [right[i], wrong[i]].map(write));
}

/** How much faster than 1x a stretch of `sec` seconds may run and still last `least`. One that is shorter at 1x keeps its 1x time. */
export const speedUp = (pace: number, sec: number, least: number): number => Math.max(1, Math.min(pace, sec / least));

export interface SectionOptions {
  /** 0..1, how far into the island */
  level: number;
  /** Worlds move faster at 1.5x, 2x and 3x; sections with something to read or remember use `rate` instead */
  pace: number;
  calm: boolean;
  /** Where the gap in front of the hero is now (bridge and detour) */
  near?: number;
  side?: -1 | 1;
  rows?: number;
  /** Number stones: the biggest one is right, not the smallest */
  big?: boolean;
  /** Times stones: what the right one makes */
  target?: number;
  /** Island, where the numbers depend on it */
  age?: number;
  /** Something new: arrows show the way through the first part */
  guide?: boolean;
  random?: () => number;
}

export class Section {
  gaps: Gap[] = [];
  pieces: Piece[] = [];
  strikes: Strike[] = [];
  time = 0;
  slips = 0;
  done = false;
  /** Extra words for the cue, e.g. the counting step */
  vars: Record<string, string | number> = {};
  private speed = 0.34;
  /** The section is over when this point has passed the hero */
  private end = 0;
  private slipAt = -9;
  private raftSwing = { size: 0, rate: 0 };
  /** Lily pads: the glow is shown while the road stands still */
  private show = 0;
  private showing = false;
  private shownAt = 0;

  constructor(
    readonly id: SectionId,
    private opts: SectionOptions
  ) {
    const { level, pace } = opts;
    const rnd = opts.random ?? Math.random;
    const pick = <T>(list: T[]): T => list[Math.floor(rnd() * list.length)];
    const near = opts.near ?? 0;
    switch (id) {
      case 'bridge':
        this.gaps = [{ near, far: near - GAP_LENGTH, built: 0 }];
        this.speed = 0.44 * pace;
        this.end = near - GAP_LENGTH;
        break;

      case 'detour': {
        const side = opts.side ?? 1;
        const long = level > 0.3 ? 1.2 : 0.95;
        this.gaps = [{ near, far: near - long, built: 0, path: () => ({ x: side * DETOUR.x, half: DETOUR.half }) }];
        this.pieces.push({ kind: 'sign', x: -side * 0.12, z: near + 0.03 });
        let inner = rnd() < 0.5;
        for (let i = 0; i < (level > 0.3 ? 2 : 1); i++) {
          this.pieces.push({ kind: rnd() < 0.5 ? 'rock' : 'puddle', x: side * (inner ? 0.34 : 0.8), z: near - 0.55 - i * 0.42 });
          inner = !inner;
        }
        this.speed = 0.4 * pace;
        this.end = near - long;
        break;
      }

      case 'rocks': {
        const rows = opts.rows ?? 4 + Math.round(level * 2);
        let free = 1;
        for (let i = 0; i < rows; i++) {
          free = pick([0, 1, 2].filter((l) => l !== free));
          const blocked = [0, 1, 2].filter((l) => l !== free);
          if (rnd() > 0.35 + level * 0.6) blocked.splice(Math.floor(rnd() * 2), 1);
          for (const l of blocked) this.pieces.push({ kind: rnd() < 0.6 ? 'rock' : 'puddle', x: LANES3[l], z: -i * 0.42 });
        }
        this.speed = (0.33 + level * 0.07) * pace;
        this.end = -(rows - 1) * 0.42 - 0.08;
        break;
      }

      case 'raft': {
        const count = level > 0.45 ? 2 : 1;
        this.raftSwing = { size: 0.34 + level * 0.2, rate: 1 + level * 0.7 };
        for (let i = 0; i < count; i++) {
          const from = 0.06 - i * 0.95;
          this.gaps.push({ near: from, far: from - 0.5, built: 0 });
          this.pieces.push({ kind: 'raft', x: 0, z: from - 0.02, row: i });
        }
        this.speed = 0.3 * pace;
        this.end = this.gaps[count - 1].far;
        break;
      }

      case 'rope': {
        const long = 1.25 + level * 0.35;
        const half = 0.44 - level * 0.12;
        const turn = rnd() < 0.5 ? 1 : -1;
        this.gaps = [{
          near: 0.1,
          far: 0.1 - long,
          built: 0,
          path: (u, time) => ({
            x: turn * Math.sin(u * 5) * 0.42 * Math.min(1, u * 5) + (opts.calm ? 0 : Math.sin(time * 1.7) * 0.07),
            half,
          }),
        }];
        this.speed = 0.31 * pace;
        this.end = 0.1 - long;
        break;
      }

      case 'stones': {
        const step = pick(opts.age === 9 ? [3, 4, 6, 8] : level < 0.62 ? [2, 5, 10] : [3, 4, 5, 20]);
        const start = step * Math.floor(rnd() * 3 + 1);
        const rows = level > 0.75 ? 4 : 3;
        for (let i = 0; i < rows; i++) {
          const value = start + (i + 1) * step;
          const wrong = value + pick(step === 2 ? [-1, 1] : [-1, 1, step - 1]);
          const goodSide = rnd() < 0.5 ? -1 : 1;
          const z = -0.02 - i * 0.44;
          this.pieces.push(
            { kind: 'stone', x: goodSide * LANE2, z, row: i, good: true, label: String(value) },
            { kind: 'stone', x: -goodSide * LANE2, z, row: i, good: false, label: String(wrong) }
          );
        }
        this.vars = { step, start };
        this.gaps = [{ near: 0.2, far: -0.02 - (rows - 1) * 0.44 - 0.2, built: 0 }];
        this.speed = 0.25;
        this.end = this.gaps[0].far;
        break;
      }

      case 'compare': {
        const rows = 3;
        const big = opts.big ?? false;
        for (let i = 0; i < rows; i++) {
          const long = opts.age === 9;
          const base = long ? 1000 + Math.floor(rnd() * 7000) : 10 + Math.floor(rnd() * 80);
          // Same digits the other way round, or close by: she has to look at the tens and the ones
          const swap = long
            ? Math.floor(base / 1000) * 1000 + (Math.floor(base / 10) % 10) * 100 + (Math.floor(base / 100) % 10) * 10 + (base % 10)
            : (base % 10) * 10 + Math.floor(base / 10);
          const nums = [...new Set([base, swap, base + (long ? 1000 : 1 + Math.floor(rnd() * 9)), base + 21])].slice(0, long ? 2 : 3);
          const target = big ? Math.max(...nums) : Math.min(...nums);
          nums.sort(() => rnd() - 0.5);
          // Four digits need more room than three stones in a row leave
          const lanes = long ? [-LANE2, LANE2] : LANES3;
          nums.forEach((n, l) =>
            this.pieces.push({ kind: 'stone', x: lanes[l], z: 0.02 - i * 0.5, row: i, good: n === target, label: String(n) })
          );
        }
        this.speed = 0.25;
        this.end = 0.02 - (rows - 1) * 0.5 - 0.05;
        break;
      }

      case 'makeTen':
      case 'times':
      case 'halves': {
        const target = opts.target ?? pick(TIMES_TARGETS);
        const rows = sumRows(id, target, rnd);
        rows.forEach((sums, i) => {
          const lanes = sums.length === 2 ? [-LANE2, LANE2] : [...LANES3];
          for (const [n, label] of sums.entries()) {
            const [x] = lanes.splice(Math.floor(rnd() * lanes.length), 1);
            this.pieces.push({ kind: 'stone', x, z: 0.02 - i * SUM_GAP, row: i, good: n === 0, label });
          }
        });
        this.vars = { target };
        this.speed = 0.25;
        this.end = 0.02 - (rows.length - 1) * SUM_GAP - 0.05;
        break;
      }

      case 'roll': {
        const rows = opts.rows ?? 3 + Math.round(level * 2);
        for (let i = 0; i < rows; i++) {
          // Two stones leave one side free, then roll over and leave the other
          const way = rnd() < 0.5 ? -1 : 1;
          for (const l of [0, 1]) {
            const from = (l - (way > 0 ? 1 : 0)) * 0.58;
            const to = from + way * 0.58;
            this.pieces.push({ kind: 'rock', x: opts.calm ? to : from, from, to, z: -i * ROLL_GAP });
          }
        }
        this.speed = 0.28;
        this.end = -(rows - 1) * ROLL_GAP - 0.08;
        break;
      }

      case 'sweep': {
        const warn = 1.5 - level * 0.15;
        let at = 0.7;
        for (let i = 0; i < (opts.rows ?? 2); i++) {
          const lanes = rnd() < 0.5 ? LANES3 : [...LANES3].reverse();
          lanes.forEach((x, l) => {
            const hitAt = at + warn + l * SWEEP_STEP;
            this.strikes.push({ x, half: 0.27, warnAt: hitAt - warn, hitAt, endAt: hitAt + 0.5 });
          });
          at = this.strikes.at(-1)!.endAt + 0.4;
        }
        this.speed = 0.34;
        break;
      }

      case 'tide':
      case 'thunder': {
        const lanes = id === 'tide' ? [-0.5, 0.5] : LANES3;
        const half = id === 'tide' ? 0.5 : 0.27;
        const warn = 1.35 - level * 0.3;
        let at = 0.9;
        let last = -1;
        let same = 0;
        for (let i = 0; i < (opts.rows ?? 3 + Math.round(level)); i++) {
          let lane = Math.floor(rnd() * lanes.length);
          same = lane === last ? same + 1 : 0;
          if (same > 1) lane = (lane + 1) % lanes.length;
          last = lane;
          const hit = id === 'thunder' && level > 0.5 ? [lane, (lane + 1) % 3] : [lane];
          for (const l of hit) this.strikes.push({ x: lanes[l], half, warnAt: at, hitAt: at + warn, endAt: at + warn + 0.6 });
          at += warn + 0.85;
        }
        this.speed = 0.34;
        break;
      }

      case 'lilies': {
        const rows = level > 0.9 ? 4 : 3;
        const start = rnd() < 0.5 ? -1 : 1;
        // Never the same side three times, so there is something to remember
        const sides = pick(rows === 3 ? [[1, -1, 1], [1, 1, -1], [1, -1, -1]] : [[1, -1, -1, 1], [1, 1, -1, 1], [1, -1, 1, 1]]);
        sides.forEach((s, i) => {
          for (const x of [-1, 1]) this.pieces.push({ kind: 'lily', x: x * LANE2, z: -0.02 - i * 0.17, row: i, good: x === s * start });
        });
        this.gaps = [{ near: 0.1, far: -0.02 - (rows - 1) * 0.17 - 0.13, built: 0 }];
        this.speed = 0.42;
        this.show = 0.7 + rows * GLOW_STEP + 0.4;
        this.showing = true;
        this.end = this.gaps[0].far;
        break;
      }

      case 'finish':
        this.pieces = [{ kind: 'finish', x: 0, z: 0 }];
        this.speed = 0.42 * pace;
        this.end = -0.08;
        break;
    }
  }

  /** Road speed right now, in z per second */
  get velocity(): number {
    // The first board has to land before she runs on
    if (this.id === 'bridge' && this.time < 0.4) return 0.08;
    return this.showing && this.atWater ? 0 : this.speed;
  }

  /**
   * How fast time runs here when the game runs at `pace`, so there is still time to look and move.
   * Counting stones can be read from far away: at this rate each row is in sight for over 2.2 s, enough to count on.
   */
  rate(pace: number): number {
    if (pace <= 1) return 1;
    const soon = pace * 0.05; // the longest frame: slow down just before, never just after
    const strike = this.strikes.find((s) => this.time + soon >= s.warnAt && this.time < s.hitAt);
    if (strike) return speedUp(pace, strike.hitAt - strike.warnAt, REACT_SEC);
    if (this.showing) {
      if (this.show <= GLOW_HOLD + soon) return 1;
      return this.show <= GLOW_HOLD + GLOW_STEP + soon ? speedUp(pace, GLOW_STEP, GLOW_SEC - GLOW_HOLD) : pace;
    }
    if (this.id === 'roll') return speedUp(pace, ROLL_GAP / this.speed, REACT_SEC);
    if (!this.pieces.some((p) => p.row !== undefined && !p.done)) return pace;
    const rowZ = (row: number) => this.pieces.find((p) => p.row === row)!.z;
    const long = SUMS.has(this.id) || (this.id === 'compare' && this.opts.age === 9);
    return speedUp(pace, (rowZ(0) - rowZ(1)) / this.speed, long ? SUM_SEC : REACT_SEC);
  }

  /** Lily pads: rises to 1 as they float in, so the hero makes room to see the glow; back to 0 as the walk starts */
  get makeRoom(): number {
    if (this.id !== 'lilies') return 0;
    if (this.opts.calm) return this.showing ? 1 : 0;
    return this.showing ? Math.min(1, this.time / 0.5) : Math.max(0, 1 - (this.time - this.shownAt) / 0.5);
  }

  /** Where the arrows point while the first part of something new is on; null when she is on her own */
  guideX(heroX: number, heroZ: number): number | null {
    if (!this.opts.guide || this.showing) return null;
    const first = this.id === 'sweep' ? this.strikes[2] : this.strikes[0];
    const on = first ? this.time > first.warnAt - 0.2 - (this.id === 'sweep' ? 2 * SWEEP_STEP : 0) && this.time < first.endAt : this.id === 'rope' ? this.time < 3.5 : !this.pieces[0].done;
    return on ? this.bestX(heroX, heroZ) : null;
  }

  /** Lily pads wait here, right in front of the hero, until the glow has been shown */
  private get atWater(): boolean {
    return this.gaps[0].near >= 0.76;
  }

  /** Water without boards or a path under the hero */
  overWater(heroZ: number): boolean {
    return this.gaps.some((g) => g.near > heroZ && g.far < heroZ && g.built < 1 && !g.path);
  }

  /** The hero cannot leave the way round */
  range(): [number, number] {
    if (this.id !== 'detour') return [-0.82, 0.82];
    const side = this.opts.side ?? 1;
    return side > 0 ? [0.24, 0.88] : [-0.88, -0.24];
  }

  /** Calm way of asking "is this lane hit right now": seconds of the strike cycle */
  strikeState(s: Strike): 'none' | 'warn' | 'hit' {
    return this.time < s.warnAt || this.time > s.endAt ? 'none' : this.time < s.hitAt ? 'warn' : 'hit';
  }

  update(dt: number, heroX: number, heroZ: number): SectionEvent {
    this.time += dt;
    const dz = this.velocity * dt;
    let event: SectionEvent = null;
    const slip = (kind: 'slip' | 'splash') => {
      this.slips++;
      this.slipAt = this.time;
      event = kind;
    };

    if (this.id === 'bridge') this.gaps[0].built = Math.min(1, this.time / 0.75);
    if (this.showing && this.atWater) {
      this.show -= dt;
      const rows = Math.max(...this.pieces.map((p) => p.row ?? 0)) + 1;
      const shown = rows * GLOW_STEP + 0.4 - this.show;
      for (const p of this.pieces) p.lit = Boolean(p.good) && this.show > 0 && shown > (p.row ?? 0) * GLOW_STEP;
      if (this.show <= 0) {
        this.showing = false;
        this.shownAt = this.time;
        this.speed = 0.15;
      }
    }

    this.end += dz;
    for (const g of this.gaps) {
      g.near += dz;
      g.far += dz;
    }

    for (const p of this.pieces) {
      const swinging = p.kind === 'raft' && !p.ridden && !p.done;
      if (swinging) {
        const { size, rate } = this.raftSwing;
        // Calm Motion: the raft waits on one side instead of swinging
        p.x = (this.opts.calm ? ((p.row ?? 0) % 2 ? -1 : 1) : Math.sin(this.time * rate + (p.row ?? 0) * 2)) * size;
      }
      if (p.ridden) {
        p.x = heroX;
        p.ridden = this.gaps[p.row ?? 0].far < heroZ;
        if (p.ridden) continue;
      }
      p.z += dz;
      if (p.to !== undefined && !this.opts.calm) {
        const part = Math.min(1, Math.max(0, (p.z - ROLL_Z[0]) / (ROLL_Z[1] - ROLL_Z[0])));
        p.x = p.from! + (p.to - p.from!) * part * part * (3 - 2 * part);
      }
      if (p.done || p.z < heroZ - 0.02) continue;
      if (p.kind === 'raft') {
        p.done = true;
        p.ridden = Math.abs(p.x - heroX) < 0.38;
        if (p.ridden) {
          p.z = heroZ;
          event = 'step';
        } else slip('splash');
      } else if (p.row !== undefined) {
        const row = this.pieces.filter((o) => o.row === p.row);
        const near = row.reduce((a, b) => (Math.abs(b.x - heroX) < Math.abs(a.x - heroX) ? b : a));
        for (const o of row) o.done = true;
        near.lit = near.good;
        if (near.good) event = 'step';
        else slip('splash');
      } else if (p.kind === 'rock' || p.kind === 'puddle') {
        p.done = true;
        if (Math.abs(p.x - heroX) < 0.25) slip(p.kind === 'rock' ? 'slip' : 'splash');
      }
    }

    for (const s of this.strikes) {
      if (s.done || this.strikeState(s) !== 'hit') continue;
      if (Math.abs(s.x - heroX) < s.half - 0.02) {
        // Two lanes hit together are one slip
        for (const o of this.strikes) if (o.hitAt === s.hitAt) o.done = true;
        slip(this.id === 'tide' ? 'splash' : 'slip');
      }
    }

    if (this.id === 'rope') {
      const at = this.ropeAt(heroZ);
      if (at && Math.abs(at.x - heroX) > at.half + 0.06 && this.time - this.slipAt > 1.4) slip('splash');
    }

    const lastStrike = this.strikes.at(-1);
    this.done = lastStrike ? this.time > lastStrike.endAt + 0.2 : this.end >= heroZ;
    return event;
  }

  private ropeAt(z: number): { x: number; half: number } | null {
    const g = this.gaps[0];
    return g?.path && g.near >= z && g.far <= z ? g.path(g.near - z, this.time) : null;
  }

  /** Where a player who does everything right would steer. After a rope slip the hero is helped back here. */
  bestX(heroX: number, heroZ: number): number {
    const ahead = this.pieces.filter((p) => !p.done && !p.ridden && p.kind !== 'sign' && p.kind !== 'finish');
    if (this.id === 'rope') return (this.ropeAt(heroZ) ?? this.gaps[0].path!(0, 0)).x;
    if (this.strikes.length > 0) {
      const hot = this.strikes.filter((s) => this.strikeState(s) !== 'none');
      if (hot.length === 0) return heroX;
      if (this.id === 'sweep') {
        // Behind the lightning as soon as a lane has been hit; until then the far side
        const pass = this.strikes.slice(Math.floor(this.strikes.indexOf(hot[0]) / 3) * 3).slice(0, 3);
        return (pass.find((s) => this.time > s.endAt) ?? pass[2]).x;
      }
      const lanes = this.id === 'tide' ? [-0.5, 0.5] : LANES3;
      const safe = lanes.filter((x) => hot.every((s) => Math.abs(s.x - x) > s.half));
      return safe.reduce((a, b) => (Math.abs(b - heroX) < Math.abs(a - heroX) ? b : a), safe[0] ?? heroX);
    }
    if (ahead.length === 0) return heroX;
    const next = Math.max(...ahead.map((p) => p.z));
    const row = ahead.filter((p) => p.z > next - 0.01);
    if (row[0].kind === 'raft') return row[0].x;
    if (row[0].row !== undefined) return row.find((p) => p.good)!.x;
    const side = this.opts.side ?? 1;
    const lanes = this.id === 'detour' ? [side * 0.34, side * 0.8] : LANES3;
    const free = lanes.filter((x) => row.every((p) => Math.abs((p.to ?? p.x) - x) > 0.3));
    return free.reduce((a, b) => (Math.abs(b - heroX) < Math.abs(a - heroX) ? b : a), free[0]);
  }
}
