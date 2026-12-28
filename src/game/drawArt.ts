import Phaser from 'phaser';
import type { BiomeTheme } from '../biomes';

const INK = 0x2b2d42;
const BUDDY_CAPS = [0x38bdf8, 0x4ade80, 0xf472b6, 0xfacc15, 0xc084fc];

export type MarbleMood =
  | 'run'
  | 'happy'
  | 'oops'
  | 'pointLeft'
  | 'pointRight'
  | 'cheer';

function fillTrap(
  g: Phaser.GameObjects.Graphics,
  x0Left: number,
  x0Right: number,
  y0: number,
  x1Left: number,
  x1Right: number,
  y1: number
): void {
  g.beginPath();
  g.moveTo(x0Left, y0);
  g.lineTo(x0Right, y0);
  g.lineTo(x1Right, y1);
  g.lineTo(x1Left, y1);
  g.closePath();
  g.fillPath();
}

export function drawSkyAndHorizon(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  horizonY: number,
  biome: BiomeTheme,
  time: number,
  reducedMotion: boolean
): void {
  // Bright cel-shaded sky bands
  g.fillStyle(biome.skyTop, 1);
  g.fillRect(0, 0, w, horizonY * 0.45);
  g.fillStyle(biome.skyMid, 1);
  g.fillRect(0, horizonY * 0.42, w, horizonY * 0.36);
  g.fillStyle(biome.skyHorizon, 1);
  g.fillRect(0, horizonY * 0.74, w, horizonY * 0.28 + 2);

  // Glowing cartoon sun
  const sunX = w * 0.83;
  const sunY = Math.max(46, horizonY * 0.34);
  const pulse = reducedMotion ? 1 : 1 + Math.sin(time * 2.2) * 0.04;
  g.fillStyle(biome.sunHalo, 0.34);
  g.fillCircle(sunX, sunY, 48 * pulse);
  g.fillStyle(biome.sunColor, 1);
  g.fillCircle(sunX, sunY, 30 * pulse);
  g.lineStyle(2.5, INK, 0.2);
  g.strokeCircle(sunX, sunY, 30 * pulse);

  // Fluffy drifting clouds
  const drift = reducedMotion ? 0 : time * 11;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 310 + drift * (0.55 + i * 0.14)) % (w + 180)) - 90;
    const cy = horizonY * (0.22 + (i % 2) * 0.22);
    const s = 0.78 + (i % 3) * 0.18;
    drawCloud(g, cx, cy, s);
  }

  // Layered parallax archipelago hills
  g.fillStyle(biome.hillBack, 1);
  g.fillEllipse(w * 0.16, horizonY + 8, w * 0.44, 82);
  g.fillEllipse(w * 0.85, horizonY + 10, w * 0.48, 90);
  g.fillStyle(biome.hillFront, 1);
  g.fillEllipse(w * 0.06, horizonY + 14, w * 0.3, 58);
  g.fillEllipse(w * 0.94, horizonY + 14, w * 0.32, 62);

  // Sparkling island lagoon beneath the sky-bridge
  g.fillStyle(biome.waterColor, 1);
  g.fillRect(0, horizonY, w, h - horizonY);

  // Deeper water band near foreground for horizon depth
  g.fillStyle(INK, 0.1);
  g.fillRect(0, horizonY + (h - horizonY) * 0.52, w, (h - horizonY) * 0.48);

  // Shimmering cartoon ocean waves on both flanks
  const waveShift = reducedMotion ? 0 : Math.sin(time * 2.4) * 9;
  g.lineStyle(3, biome.waterShimmer, 0.65);
  for (let row = 0; row < 5; row++) {
    const wy = horizonY + 20 + row * ((h - horizonY) * 0.18);
    const offset = (row % 2 === 0 ? 1 : -1) * waveShift;
    g.lineBetween(18 + offset, wy, 74 + offset, wy);
    g.lineBetween(w - 78 - offset, wy + 8, w - 20 - offset, wy + 8);
  }
}

function drawCloud(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  s: number
): void {
  g.fillStyle(0xffffff, 0.94);
  g.fillCircle(x - 18 * s, y + 4 * s, 14 * s);
  g.fillCircle(x, y - 4 * s, 19 * s);
  g.fillCircle(x + 20 * s, y + 4 * s, 15 * s);
  g.fillRoundedRect(x - 28 * s, y + 2 * s, 56 * s, 16 * s, 8 * s);
}

export function drawPerspectiveRoad(
  g: Phaser.GameObjects.Graphics,
  w: number,
  h: number,
  horizonY: number,
  topHalfW: number,
  bottomHalfW: number,
  biome: BiomeTheme,
  roadScroll: number
): void {
  const cx = w * 0.5;
  const roadH = h - horizonY;
  const segments = 14;

  // Drop shadow of elevated island bridge onto lagoon water
  g.fillStyle(INK, 0.22);
  fillTrap(
    g,
    cx - topHalfW * 1.38,
    cx + topHalfW * 1.38,
    horizonY,
    cx - bottomHalfW * 1.36,
    cx + bottomHalfW * 1.36,
    h
  );

  // Warm charcoal-graphite sketchbook bridge base deck (high contrast so paper-cutout sprites & sparks POP!)
  g.fillStyle(0x3a3f54, 1);
  fillTrap(g, cx - topHalfW, cx + topHalfW, horizonY, cx - bottomHalfW, cx + bottomHalfW, h);

  // Subtle warm inner lane sheen & wheel-track depth
  g.fillStyle(0x4c526b, 0.72);
  fillTrap(
    g,
    cx - topHalfW * 0.74,
    cx + topHalfW * 0.74,
    horizonY,
    cx - bottomHalfW * 0.74,
    cx + bottomHalfW * 0.74,
    h
  );

  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const p0 = t0 * t0;
    const p1 = t1 * t1;
    const y0 = horizonY + p0 * roadH;
    const y1 = horizonY + p1 * roadH + 1;

    const rw0 = topHalfW + (bottomHalfW - topHalfW) * p0;
    const rw1 = topHalfW + (bottomHalfW - topHalfW) * p1;
    const curbOut0 = rw0 * 1.13;
    const curbOut1 = rw1 * 1.13;
    const shoreOut0 = rw0 * 1.32;
    const shoreOut1 = rw1 * 1.32;

    const stripeIndex = Math.floor(i - roadScroll * segments);
    const isAlt = ((stripeIndex % 2) + 2) % 2 === 0;

    // Outer biome craft-paper railing skirt
    g.fillStyle(isAlt ? biome.groundLight : biome.groundDark, 0.95);
    fillTrap(g, cx - shoreOut0, cx - curbOut0, y0, cx - shoreOut1, cx - curbOut1, y1);
    fillTrap(g, cx + curbOut0, cx + shoreOut0, y0, cx + curbOut1, cx + shoreOut1, y1);

    // High-contrast beveled alternating yellow-crayon & graphite curb strips
    g.fillStyle(isAlt ? 0xfacc15 : 0x2b2d42, 1);
    fillTrap(g, cx - curbOut0, cx - rw0, y0, cx - curbOut1, cx - rw1, y1);
    fillTrap(g, cx + rw0, cx + curbOut0, y0, cx + rw1, cx + curbOut1, y1);

    // Subtle alternating sketchbook deck plank sheen for speed sense
    if (isAlt) {
      g.fillStyle(0x646b88, 0.25);
      fillTrap(g, cx - rw0 * 0.94, cx + rw0 * 0.94, y0, cx - rw1 * 0.94, cx + rw1 * 0.94, y1);

      // Crisp warm-cream sketch-chalk center dashes
      const lw0 = Math.max(1.8, 4.5 * p0);
      const lw1 = Math.max(2.4, 7.5 * p1);
      g.fillStyle(0xfffdf6, 0.94);
      fillTrap(g, cx - lw0, cx + lw0, y0, cx - lw1, cx + lw1, y1);
    }
  }

  // Crisp bridge edge ink lines
  g.lineStyle(3, INK, 0.85);
  g.lineBetween(cx - topHalfW, horizonY, cx - bottomHalfW, h);
  g.lineBetween(cx + topHalfW, horizonY, cx + bottomHalfW, h);
  g.lineStyle(2.5, 0xfef08a, 0.55);
  g.lineBetween(cx - topHalfW * 1.13, horizonY, cx - bottomHalfW * 1.13, h);
  g.lineBetween(cx + topHalfW * 1.13, horizonY, cx + bottomHalfW * 1.13, h);
}

export function drawBridgePylon(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  side: -1 | 1,
  scale: number,
  biome: BiomeTheme
): void {
  if (scale < 0.14) return;
  const s = scale;
  const towerW = 18 * s;
  const towerH = 115 * s;

  // Suspension cables angling toward road deck
  g.lineStyle(Math.max(1, 2 * s), 0xe2e8f0, 0.72);
  g.lineBetween(x, y - towerH * 0.84, x - side * 14 * s, y + 8 * s);
  g.lineBetween(x, y - towerH * 0.62, x - side * 8 * s, y + 6 * s);

  // Craft-paper cream bridge pylon with warm paper bevel & bold graphite outline
  g.fillStyle(0xfffdf6, 1);
  g.fillRoundedRect(x - towerW * 0.5, y - towerH, towerW, towerH + 10 * s, 4 * s);
  g.fillStyle(0xe7e2d3, 1);
  g.fillRect(x, y - towerH, towerW * 0.5, towerH + 10 * s);
  g.fillStyle(biome.accent, 1);
  g.fillRoundedRect(x - towerW * 0.56, y - towerH - 6 * s, towerW * 1.12, 18 * s, 4 * s);
  g.fillStyle(0xfde047, 1);
  g.fillCircle(x, y - towerH - 10 * s, 5 * s);
  g.lineStyle(Math.max(1.5, 2.5 * s), INK, 0.9);
  g.strokeRoundedRect(x - towerW * 0.5, y - towerH, towerW, towerH + 10 * s, 4 * s);
}

export function drawBiomeProp(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  biome: BiomeTheme
): void {
  if (scale < 0.12) return;
  const s = scale;

  g.fillStyle(INK, 0.16);
  g.fillEllipse(x, y + 4 * s, 34 * s, 10 * s);

  switch (biome.propKind) {
    case 'palm': {
      g.fillStyle(0xb45309, 1);
      g.fillRoundedRect(x - 5 * s, y - 42 * s, 10 * s, 44 * s, 4 * s);
      g.lineStyle(2 * s, INK, 0.85);
      g.strokeRoundedRect(x - 5 * s, y - 42 * s, 10 * s, 44 * s, 4 * s);
      g.fillStyle(biome.propPrimary, 1);
      g.fillEllipse(x - 16 * s, y - 42 * s, 30 * s, 12 * s);
      g.fillEllipse(x + 16 * s, y - 42 * s, 30 * s, 12 * s);
      g.fillEllipse(x, y - 50 * s, 26 * s, 14 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillCircle(x - 4 * s, y - 38 * s, 4 * s);
      g.fillCircle(x + 4 * s, y - 37 * s, 4 * s);
      break;
    }
    case 'crystal': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillTriangle(x - 12 * s, y, x, y - 48 * s, x + 12 * s, y);
      g.fillStyle(biome.propSecondary, 1);
      g.fillTriangle(x - 20 * s, y, x - 12 * s, y - 28 * s, x - 2 * s, y);
      g.fillTriangle(x + 2 * s, y, x + 14 * s, y - 32 * s, x + 22 * s, y);
      g.lineStyle(2 * s, INK, 0.75);
      g.strokeTriangle(x - 12 * s, y, x, y - 48 * s, x + 12 * s, y);
      break;
    }
    case 'volcano': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillTriangle(x - 24 * s, y, x, y - 40 * s, x + 24 * s, y);
      g.lineStyle(2 * s, INK, 0.8);
      g.strokeTriangle(x - 24 * s, y, x, y - 40 * s, x + 24 * s, y);
      g.fillStyle(biome.propSecondary, 1);
      g.fillCircle(x, y - 38 * s, 7 * s);
      g.fillStyle(0xfef08a, 0.85);
      g.fillCircle(x + 3 * s, y - 48 * s, 6 * s);
      break;
    }
    case 'circuit': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillRoundedRect(x - 7 * s, y - 42 * s, 14 * s, 42 * s, 4 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillCircle(x, y - 46 * s, 9 * s);
      g.lineStyle(2 * s, INK, 0.8);
      g.strokeCircle(x, y - 46 * s, 9 * s);
      break;
    }
    case 'coral': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillRoundedRect(x - 6 * s, y - 34 * s, 12 * s, 34 * s, 6 * s);
      g.fillRoundedRect(x - 18 * s, y - 26 * s, 11 * s, 22 * s, 5 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillRoundedRect(x + 7 * s, y - 28 * s, 11 * s, 24 * s, 5 * s);
      break;
    }
    case 'ruin': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillRoundedRect(x - 10 * s, y - 40 * s, 20 * s, 40 * s, 3 * s);
      g.fillRoundedRect(x - 14 * s, y - 44 * s, 28 * s, 8 * s, 3 * s);
      g.lineStyle(2 * s, INK, 0.75);
      g.strokeRoundedRect(x - 10 * s, y - 40 * s, 20 * s, 40 * s, 3 * s);
      break;
    }
    case 'stall': {
      g.fillStyle(0x92400e, 1);
      g.fillRect(x - 15 * s, y - 30 * s, 4 * s, 30 * s);
      g.fillRect(x + 11 * s, y - 30 * s, 4 * s, 30 * s);
      g.fillStyle(biome.propPrimary, 1);
      g.fillRoundedRect(x - 20 * s, y - 42 * s, 40 * s, 15 * s, 5 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillRect(x - 8 * s, y - 42 * s, 8 * s, 15 * s);
      g.fillRect(x + 8 * s, y - 42 * s, 8 * s, 15 * s);
      break;
    }
    case 'pine': {
      g.fillStyle(0x78350f, 1);
      g.fillRect(x - 5 * s, y - 14 * s, 10 * s, 14 * s);
      g.fillStyle(biome.propPrimary, 1);
      g.fillTriangle(x - 22 * s, y - 12 * s, x, y - 38 * s, x + 22 * s, y - 12 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillTriangle(x - 17 * s, y - 26 * s, x, y - 52 * s, x + 17 * s, y - 26 * s);
      break;
    }
    case 'lighthouse': {
      g.fillStyle(biome.propPrimary, 1);
      g.fillRoundedRect(x - 10 * s, y - 44 * s, 20 * s, 44 * s, 4 * s);
      g.fillStyle(biome.propSecondary, 1);
      g.fillRect(x - 10 * s, y - 32 * s, 20 * s, 9 * s);
      g.fillRect(x - 10 * s, y - 14 * s, 20 * s, 9 * s);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(x, y - 48 * s, 7 * s);
      break;
    }
  }
}

export function drawRoadMonster(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  time: number,
  kind: 'slime' | 'storm',
  hp: number,
  maxHp: number,
  hitFlash: number,
  isIsland4: boolean
): void {
  const s = scale * (kind === 'storm' ? 1.18 : 0.96);
  const bounce = Math.abs(Math.sin(time * 7 + x * 0.04)) * 5 * s;
  const squash = hitFlash > 0 ? 1 + hitFlash * 0.22 : 1;
  const my = y - bounce;

  // Ground oval contact shadow
  g.fillStyle(INK, 0.28);
  g.fillEllipse(x, y + 16 * s, 38 * s, 11 * s);

  // High-contrast warm cartoon colors popping off the slate bridge!
  const bodyColor =
    hitFlash > 0.3
      ? 0xffffff
      : isIsland4
        ? kind === 'storm'
          ? 0xd8b4fe
          : 0xf9a8d4
        : kind === 'storm'
          ? 0xa855f7
          : 0xf97316;
  const highlight = isIsland4 ? 0xfdf4ff : kind === 'storm' ? 0xd8b4fe : 0xfdba74;

  if (kind === 'slime') {
    // Bouncy Berry-Orange Fog Slime
    g.fillStyle(bodyColor, 1);
    g.fillEllipse(x, my, 38 * s * squash, 30 * s / squash);
    g.fillStyle(highlight, 0.75);
    g.fillEllipse(x - 7 * s, my - 7 * s, 12 * s, 7 * s);
    g.lineStyle(2.8 * s, INK, 0.9);
    g.strokeEllipse(x, my, 38 * s * squash, 30 * s / squash);
  } else {
    // Silly Grumpy Storm Puff (chunky wave leader)
    g.fillStyle(bodyColor, 1);
    g.fillCircle(x - 13 * s, my + 3 * s, 13 * s);
    g.fillCircle(x + 13 * s, my + 3 * s, 13 * s);
    g.fillCircle(x, my - 4 * s, 17 * s * squash);
    g.lineStyle(2.8 * s, INK, 0.9);
    g.strokeCircle(x, my - 2 * s, 18 * s * squash);
    // Cute lightning curl tuft on top
    g.fillStyle(0xfacc15, 1);
    g.fillTriangle(x - 5 * s, my - 19 * s, x + 2 * s, my - 30 * s, x + 6 * s, my - 18 * s);
  }

  // Cute goofy cartoon eyes
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - 7 * s, my - 3 * s, 5.5 * s);
  g.fillCircle(x + 7 * s, my - 3 * s, 5.5 * s);
  g.fillStyle(INK, 1);
  g.fillCircle(x - 6.5 * s, my - 2.5 * s, 2.7 * s);
  g.fillCircle(x + 6.5 * s, my - 2.5 * s, 2.7 * s);

  // Silly cheeks & goofy grin
  g.fillStyle(0xfda4af, 0.8);
  g.fillCircle(x - 13 * s, my + 3 * s, 3.2 * s);
  g.fillCircle(x + 13 * s, my + 3 * s, 3.2 * s);
  g.fillStyle(INK, 0.9);
  g.fillEllipse(x, my + 5 * s, 9 * s, 5 * s);

  // Bouncy rounded pill HP bar overhead when damaged or wave leader
  if (hp < maxHp || kind === 'storm') {
    const barW = 36 * s;
    const barH = 6.5 * s;
    const bx = x - barW * 0.5;
    const by = my - (kind === 'storm' ? 35 : 24) * s;
    const ratio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);
    const barCol = ratio > 0.5 ? 0x4ade80 : ratio > 0.25 ? 0xfacc15 : 0xf43f5e;
    g.fillStyle(INK, 0.85);
    g.fillRoundedRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 4 * s);
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(bx, by, barW, barH, 3 * s);
    if (ratio > 0) {
      g.fillStyle(barCol, 1);
      g.fillRoundedRect(bx, by, barW * ratio, barH, 3 * s);
    }
  }
}

export function drawBoss(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  time: number,
  isIsland4: boolean,
  hitFlash: number,
  isFriend: boolean
): void {
  const s = scale;
  const squash = hitFlash > 0 ? 1 + hitFlash * 0.18 : 1;
  const rx = s * squash;
  const ry = s / squash;

  g.fillStyle(INK, 0.26);
  g.fillEllipse(x, y + 54 * s, 102 * s, 24 * s);

  const baseColor =
    hitFlash > 0.35
      ? 0xffffff
      : isFriend
        ? 0xfef08a
        : isIsland4
          ? 0xd8b4fe
          : 0x818cf8;
  const rimColor = isFriend ? 0xf59e0b : isIsland4 ? 0xa855f7 : 0x4338ca;

  g.fillStyle(rimColor, 1);
  g.fillCircle(x - 36 * rx, y + 10 * ry, 28 * s);
  g.fillCircle(x + 36 * rx, y + 10 * ry, 28 * s);
  g.fillCircle(x - 22 * rx, y - 24 * ry, 28 * s);
  g.fillCircle(x + 22 * rx, y - 24 * ry, 28 * s);
  g.fillCircle(x, y, 42 * rx);

  g.fillStyle(baseColor, 1);
  g.fillCircle(x - 32 * rx, y + 8 * ry, 24 * s);
  g.fillCircle(x + 32 * rx, y + 8 * ry, 24 * s);
  g.fillCircle(x - 20 * rx, y - 20 * ry, 24 * s);
  g.fillCircle(x + 20 * rx, y - 20 * ry, 24 * s);
  g.fillCircle(x, y, 38 * rx);

  g.lineStyle(3.5 * s, INK, 0.85);
  g.strokeCircle(x, y, 42 * rx);

  if (isIsland4 || isFriend) {
    g.fillStyle(0xf472b6, 1);
    g.fillCircle(x - 10 * s, y - 42 * s, 8 * s);
    g.fillCircle(x + 10 * s, y - 42 * s, 8 * s);
    g.fillStyle(0xfef08a, 1);
    g.fillCircle(x, y - 42 * s, 5 * s);
  } else {
    g.lineStyle(4 * s, INK, 0.85);
    g.lineBetween(x - 18 * s, y - 34 * s, x - 26 * s, y - 52 * s);
    g.lineBetween(x + 18 * s, y - 34 * s, x + 26 * s, y - 52 * s);
    g.fillStyle(0x38bdf8, 1);
    g.fillCircle(x - 26 * s, y - 54 * s, 6 * s);
    g.fillCircle(x + 26 * s, y - 54 * s, 6 * s);
  }

  const eyeWiggle = Math.sin(time * 6) * 2 * s;
  if (isFriend) {
    g.lineStyle(4 * s, INK, 1);
    g.lineBetween(x - 22 * s, y - 2 * s, x - 14 * s, y - 10 * s);
    g.lineBetween(x - 14 * s, y - 10 * s, x - 6 * s, y - 2 * s);
    g.lineBetween(x + 6 * s, y - 2 * s, x + 14 * s, y - 10 * s);
    g.lineBetween(x + 14 * s, y - 10 * s, x + 22 * s, y - 2 * s);
  } else {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x - 15 * s, y - 6 * s, 11 * s);
    g.fillCircle(x + 15 * s, y - 6 * s, isIsland4 ? 11 * s : 13 * s);
    g.lineStyle(2.5 * s, INK, 0.9);
    g.strokeCircle(x - 15 * s, y - 6 * s, 11 * s);
    g.strokeCircle(x + 15 * s, y - 6 * s, isIsland4 ? 11 * s : 13 * s);

    g.fillStyle(INK, 1);
    g.fillCircle(x - 15 * s + eyeWiggle, y - 5 * s, 5 * s);
    g.fillCircle(x + 15 * s - eyeWiggle, y - 5 * s, 5.5 * s);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(x - 17 * s, y - 8 * s, 2.2 * s);
    g.fillCircle(x + 13 * s, y - 8 * s, 2.2 * s);
  }

  g.fillStyle(0xfb7185, 0.75);
  g.fillCircle(x - 27 * s, y + 8 * s, 6.5 * s);
  g.fillCircle(x + 27 * s, y + 8 * s, 6.5 * s);

  g.fillStyle(isFriend || isIsland4 ? 0xf43f5e : INK, 1);
  g.fillEllipse(x, y + 14 * s, 20 * s, hitFlash > 0 || isFriend ? 14 * s : 10 * s);
  if (!isIsland4 && !isFriend) {
    g.fillStyle(0xffffff, 1);
    g.fillRect(x - 4 * s, y + 9 * s, 8 * s, 6 * s);
  }
}

export function drawBuddy(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  time: number,
  index: number,
  reducedMotion: boolean
): void {
  const s = scale * 0.44;
  const hop = reducedMotion ? 0 : -Math.abs(Math.sin(time * 14 + index * 1.1)) * 7 * s;
  const by = y + hop;
  const capColor = BUDDY_CAPS[index % BUDDY_CAPS.length];

  // Contact shadow
  g.fillStyle(INK, 0.25);
  g.fillEllipse(x, y + 26 * s, 44 * s, 12 * s);

  // Tiny bouncy feet
  g.fillStyle(0x0284c7, 1);
  g.fillEllipse(x - 9 * s, y + 20 * s, 14 * s, 9 * s);
  g.fillEllipse(x + 9 * s, y + 20 * s, 14 * s, 9 * s);

  // Adorable round Pebble Buddy body
  g.fillStyle(0xfff7ed, 1);
  g.fillEllipse(x, by, 48 * s, 44 * s);
  g.lineStyle(4 * s, INK, 0.95);
  g.strokeEllipse(x, by, 48 * s, 44 * s);

  // Colorful explorer beanie + star antenna
  g.fillStyle(capColor, 1);
  g.fillEllipse(x, by - 16 * s, 40 * s, 20 * s);
  g.lineStyle(3 * s, INK, 0.9);
  g.strokeEllipse(x, by - 16 * s, 40 * s, 20 * s);
  g.fillStyle(0xfef08a, 1);
  g.fillCircle(x, by - 31 * s, 6.5 * s);

  // Bright happy eyes & rosy cheeks
  g.fillStyle(INK, 1);
  g.fillCircle(x - 9 * s, by - 2 * s, 4.5 * s);
  g.fillCircle(x + 9 * s, by - 2 * s, 4.5 * s);
  g.fillStyle(0xffffff, 1);
  g.fillCircle(x - 10 * s, by - 4 * s, 1.8 * s);
  g.fillCircle(x + 8 * s, by - 4 * s, 1.8 * s);
  g.fillStyle(0xfda4af, 0.85);
  g.fillCircle(x - 15 * s, by + 5 * s, 4.5 * s);
  g.fillCircle(x + 15 * s, by + 5 * s, 4.5 * s);
}

export function drawMarble(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  time: number,
  tilt: number,
  mood: MarbleMood,
  wandLevel: number,
  reducedMotion: boolean
): void {
  const s = scale;
  const runPhase = reducedMotion ? 0 : time * 13.5;
  const hop =
    mood === 'happy' || mood === 'cheer'
      ? -18 * s
      : mood === 'pointLeft' || mood === 'pointRight'
        ? -12 * s
        : reducedMotion
          ? 0
          : -Math.abs(Math.sin(runPhase)) * 9 * s;
  const wobbleX =
    mood === 'oops' && !reducedMotion ? Math.sin(time * 36) * 7 * s : 0;

  const mx = x + wobbleX + tilt * 6 * s;
  const my = y + hop;

  // Ground contact shadow + bright golden hero foot ring (reference hero readability!)
  const shadowScale = Math.max(0.68, 1 + hop / (70 * s));
  g.fillStyle(INK, 0.3);
  g.fillEllipse(x, y + 32 * s, 58 * s * shadowScale, 16 * s * shadowScale);
  g.lineStyle(3.5 * s, 0xfacc15, 0.95);
  g.strokeEllipse(x, y + 30 * s, 66 * s, 20 * s);

  // Subtle wand-tier glow aura when upgraded
  if (wandLevel >= 2) {
    const auraPulse = reducedMotion ? 1 : 1 + Math.sin(time * 7) * 0.08;
    const auraCol = wandLevel >= 4 ? 0xf472b6 : 0xfde047;
    g.fillStyle(auraCol, Math.min(0.32, 0.1 + wandLevel * 0.045));
    g.fillCircle(mx, my, (36 + wandLevel * 2.5) * s * auraPulse);
  }

  // Fluttering coral-gold explorer scarf (lively forward velocity feel!)
  const flutter = reducedMotion ? 0 : Math.sin(time * 14) * 7 * s;
  g.fillStyle(0xf43f5e, 1);
  g.fillTriangle(
    mx - 14 * s,
    my + 6 * s,
    mx - 54 * s - tilt * 10 * s,
    my + 4 * s + flutter,
    mx - 42 * s - tilt * 8 * s,
    my + 22 * s + flutter * 0.6
  );
  g.lineStyle(2.2 * s, INK, 0.85);
  g.strokeTriangle(
    mx - 14 * s,
    my + 6 * s,
    mx - 54 * s - tilt * 10 * s,
    my + 4 * s + flutter,
    mx - 42 * s - tilt * 8 * s,
    my + 22 * s + flutter * 0.6
  );

  // Adventure backpack
  const packX = mx - 24 * s;
  const packY = my - 8 * s;
  g.fillStyle(0xf97316, 1);
  g.fillRoundedRect(packX, packY, 18 * s, 28 * s, 7 * s);
  g.lineStyle(3 * s, INK, 1);
  g.strokeRoundedRect(packX, packY, 18 * s, 28 * s, 7 * s);
  g.fillStyle(0xfef08a, 1);
  g.fillCircle(packX + 9 * s, packY + 10 * s, 4.5 * s);

  // Bouncy explorer feet
  const leftFootY = y + 24 * s + (reducedMotion ? 0 : Math.sin(runPhase) * 6 * s);
  const rightFootY = y + 24 * s - (reducedMotion ? 0 : Math.sin(runPhase) * 6 * s);
  g.fillStyle(0x0284c7, 1);
  g.fillEllipse(mx - 12 * s, leftFootY, 18 * s, 11 * s);
  g.fillEllipse(mx + 12 * s, rightFootY, 18 * s, 11 * s);
  g.lineStyle(2.5 * s, INK, 1);
  g.strokeEllipse(mx - 12 * s, leftFootY, 18 * s, 11 * s);
  g.strokeEllipse(mx + 12 * s, rightFootY, 18 * s, 11 * s);

  // Round pebble body
  g.fillStyle(0xfff7ed, 1);
  g.fillEllipse(mx, my, 56 * s, 50 * s);
  g.fillStyle(0xfed7aa, 0.55);
  g.fillEllipse(mx + 2 * s, my + 8 * s, 48 * s, 32 * s);
  g.fillStyle(0xffffff, 0.92);
  g.fillEllipse(mx - 10 * s, my - 12 * s, 16 * s, 9 * s);
  g.lineStyle(3.5 * s, INK, 1);
  g.strokeEllipse(mx, my, 56 * s, 50 * s);

  // Backpack straps
  g.lineStyle(3.5 * s, 0xea580c, 1);
  g.lineBetween(mx - 16 * s, my - 12 * s, mx - 18 * s, my + 10 * s);
  g.lineBetween(mx + 16 * s, my - 12 * s, mx + 18 * s, my + 10 * s);

  // Friendly Spark Wand held on right side (grows brighter with wandLevel!)
  const wandX = mx + 28 * s;
  const wandY = my - 4 * s;
  g.lineStyle(4 * s, 0xd97706, 1);
  g.lineBetween(mx + 19 * s, my + 10 * s, wandX, wandY - 12 * s);
  const tipCol =
    wandLevel >= 5
      ? 0xf43f5e
      : wandLevel >= 4
        ? 0xc084fc
        : wandLevel >= 3
          ? 0x38bdf8
          : 0xfde047;
  g.fillStyle(tipCol, 1);
  g.fillCircle(wandX, wandY - 14 * s, (6 + wandLevel * 1.1) * s);
  g.lineStyle(2 * s, INK, 0.85);
  g.strokeCircle(wandX, wandY - 14 * s, (6 + wandLevel * 1.1) * s);

  // Cute explorer leaf hat
  g.fillStyle(0x22c55e, 1);
  g.fillEllipse(mx - 8 * s, my - 28 * s, 20 * s, 11 * s);
  g.fillStyle(0x4ade80, 1);
  g.fillEllipse(mx + 8 * s, my - 30 * s, 18 * s, 10 * s);
  g.lineStyle(2.5 * s, INK, 1);
  g.strokeEllipse(mx - 8 * s, my - 28 * s, 20 * s, 11 * s);
  g.strokeEllipse(mx + 8 * s, my - 30 * s, 18 * s, 10 * s);

  // Expressive eyes
  if (mood === 'happy' || mood === 'cheer') {
    g.lineStyle(3.5 * s, INK, 1);
    g.lineBetween(mx - 15 * s, my - 2 * s, mx - 10 * s, my - 8 * s);
    g.lineBetween(mx - 10 * s, my - 8 * s, mx - 5 * s, my - 2 * s);
    g.lineBetween(mx + 5 * s, my - 2 * s, mx + 10 * s, my - 8 * s);
    g.lineBetween(mx + 10 * s, my - 8 * s, mx + 15 * s, my - 2 * s);
  } else if (mood === 'oops') {
    g.fillStyle(0xffffff, 1);
    g.fillCircle(mx - 10 * s, my - 4 * s, 6.5 * s);
    g.fillCircle(mx + 10 * s, my - 4 * s, 6.5 * s);
    g.lineStyle(2.5 * s, INK, 1);
    g.strokeCircle(mx - 10 * s, my - 4 * s, 6.5 * s);
    g.strokeCircle(mx + 10 * s, my - 4 * s, 6.5 * s);
    g.fillStyle(INK, 1);
    g.fillCircle(mx - 10 * s, my - 4 * s, 2.5 * s);
    g.fillCircle(mx + 10 * s, my - 4 * s, 2.5 * s);
  } else {
    g.fillStyle(INK, 1);
    g.fillCircle(mx - 10 * s, my - 4 * s, 5 * s);
    g.fillCircle(mx + 10 * s, my - 4 * s, 5 * s);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(mx - 11.5 * s, my - 6 * s, 2 * s);
    g.fillCircle(mx + 8.5 * s, my - 6 * s, 2 * s);
  }

  // Rosy cheeks & smile
  g.fillStyle(0xfda4af, 0.85);
  g.fillCircle(mx - 18 * s, my + 3 * s, 4.8 * s);
  g.fillCircle(mx + 18 * s, my + 3 * s, 4.8 * s);
  if (mood === 'oops') {
    g.fillStyle(INK, 1);
    g.fillCircle(mx, my + 8 * s, 3.8 * s);
  } else {
    g.lineStyle(3 * s, INK, 1);
    g.beginPath();
    g.arc(mx, my + 4 * s, 7 * s, 0.15, Math.PI - 0.15, false);
    g.strokePath();
  }

  // Island 4 friendly pointing arrow
  if (mood === 'pointLeft' || mood === 'pointRight') {
    const dir = mood === 'pointLeft' ? -1 : 1;
    const ax = mx + dir * 44 * s;
    const ay = my - 10 * s;
    g.fillStyle(0xfacc15, 1);
    g.fillTriangle(
      ax + dir * 16 * s,
      ay,
      ax - dir * 6 * s,
      ay - 12 * s,
      ax - dir * 6 * s,
      ay + 12 * s
    );
    g.lineStyle(2.5 * s, INK, 1);
    g.strokeTriangle(
      ax + dir * 16 * s,
      ay,
      ax - dir * 6 * s,
      ay - 12 * s,
      ax - dir * 6 * s,
      ay + 12 * s
    );
  }
}

/** One pencil ring at the hero's feet; size, HP, power and wand level are shown in the HUD */
export function drawGroundRingAndShadow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  time: number,
  _sizeLevel: number,
  shieldFlash: number,
  reducedMotion: boolean,
  _powerPercent = 100,
  _hp = 100,
  wandLevel = 1
): void {
  const s = scale;
  g.fillStyle(INK, 0.3);
  g.fillEllipse(x, y + 32 * s, 60 * s, 17 * s);
  // Two loose passes that don't quite meet, like a ring drawn twice with a crayon
  for (const [width, alpha, wobble, turn] of [[3.2, 0.95, 1.4, 0], [1.8, 0.6, 2.2, 2]]) {
    g.lineStyle(width * s, 0xfacc15, alpha);
    g.beginPath();
    for (let i = 0; i <= 40; i++) {
      const a = turn + (i / 40) * Math.PI * 2.06;
      const off = Math.sin(a * 3 + turn) * wobble + (i / 40) * wobble;
      const px = x + Math.cos(a) * (35 + off) * s;
      const py = y + 30 * s + Math.sin(a) * (10.5 + off * 0.5) * s;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.strokePath();
  }

  // Lv.5 Super Nova: two floating winged mini star-turrets hovering left & right of Marble!
  if (wandLevel >= 5) {
    const hover = reducedMotion ? 0 : Math.sin(time * 6) * 5 * s;
    for (const side of [-1, 1]) {
      const tx = x + side * 56 * s;
      const ty = y - 22 * s + hover;
      g.fillStyle(0x38bdf8, 0.92);
      g.fillTriangle(tx, ty - 4 * s, tx + side * 14 * s, ty - 12 * s, tx + side * 10 * s, ty + 4 * s);
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(tx, ty, 9 * s);
      g.lineStyle(2 * s, INK, 0.9);
      g.strokeCircle(tx, ty, 9 * s);
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(tx, ty, 4 * s);
    }
  }

  if (shieldFlash > 0) {
    g.fillStyle(0x38bdf8, 0.28 * shieldFlash);
    g.fillCircle(x, y - 6 * s, 56 * s);
    g.lineStyle(4 * s, 0x7dd3fc, 0.92 * shieldFlash);
    g.strokeCircle(x, y - 6 * s, 56 * s);
  }
}

export function drawUpgradeFx(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  progress: number,
  color: number,
  reducedMotion: boolean
): void {
  // progress runs 0 -> 1 over 0.75s
  const fade = Math.max(0, 1 - progress);
  const s = scale;

  if (reducedMotion) {
    g.lineStyle(4 * s, color, fade * 0.85);
    g.strokeCircle(x, y - 8 * s, (42 + progress * 46) * s);
    return;
  }

  // Vertical glowing transformation light pillar around Marble, no taller than the hero: the answers hang above
  const pillarW = (64 * (1 - progress * 0.45)) * s;
  const pillarH = 145 * s;
  g.fillStyle(color, fade * 0.34);
  g.fillRoundedRect(x - pillarW * 0.5, y - pillarH + 28 * s, pillarW, pillarH, pillarW * 0.4);
  g.fillStyle(0xffffff, fade * 0.38);
  g.fillRoundedRect(x - pillarW * 0.22, y - pillarH + 28 * s, pillarW * 0.44, pillarH, pillarW * 0.2);

  // Two staggered expanding shockwave rings
  for (let i = 0; i < 2; i++) {
    const p = Phaser.Math.Clamp((progress - i * 0.16) / 0.84, 0, 1);
    if (p <= 0 || p >= 1) continue;
    const rad = (26 + p * 115) * s;
    const a = (1 - p) * 0.92;
    g.lineStyle((6 - p * 4) * s, i === 0 ? color : 0xfde047, a);
    g.strokeEllipse(x, y + 10 * s, rad * 2, rad * 0.85);
  }
}

export function drawSplashRing(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  color: number,
  alpha: number
): void {
  g.fillStyle(color, alpha * 0.24);
  g.fillCircle(x, y, r);
  g.lineStyle(4, color, alpha * 0.92);
  g.strokeCircle(x, y, r);
  g.lineStyle(2, 0xffffff, alpha * 0.8);
  g.strokeCircle(x, y, r * 0.72);
}

export function drawLaneTelegraph(
  g: Phaser.GameObjects.Graphics,
  xTopL: number,
  xTopR: number,
  yTop: number,
  xBotL: number,
  xBotR: number,
  yBot: number,
  pulse: number
): void {
  // Bright pulsing red-amber danger warning stripe down the 2.5D lane
  g.fillStyle(0xef4444, 0.24 + pulse * 0.24);
  fillTrap(g, xTopL, xTopR, yTop, xBotL, xBotR, yBot);
  g.lineStyle(3.5, 0xfef08a, 0.65 + pulse * 0.35);
  g.lineBetween(xTopL, yTop, xBotL, yBot);
  g.lineBetween(xTopR, yTop, xBotR, yBot);
}

export function drawBossOrb(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  time: number
): void {
  // Glowing purple-crimson Thunder Fog Orb with crackling yellow arcs
  g.fillStyle(0xf43f5e, 0.34);
  g.fillCircle(x, y, r * 1.5);
  g.fillStyle(0x7e22ce, 1);
  g.fillCircle(x, y, r);
  g.lineStyle(3, 0xfacc15, 0.95);
  g.strokeCircle(x, y, r);
  g.fillStyle(0xfda4af, 0.9);
  g.fillCircle(x - r * 0.24, y - r * 0.24, r * 0.36);
  // Crackling lightning spikes
  const spin = time * 9;
  g.lineStyle(2.2, 0xfef08a, 0.95);
  for (let i = 0; i < 4; i++) {
    const a = spin + (i * Math.PI) / 2;
    g.lineBetween(
      x + Math.cos(a) * r * 0.8,
      y + Math.sin(a) * r * 0.8,
      x + Math.cos(a + 0.25) * r * 1.45,
      y + Math.sin(a + 0.25) * r * 1.45
    );
  }
}

export function drawBuddyShadow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number
): void {
  const s = scale * 0.44;
  g.fillStyle(INK, 0.26);
  g.fillEllipse(x, y + 24 * s, 44 * s, 12 * s);
}

/** `footY` is where the feet touch the road; `lift` is the hop height as a share of the monster's height */
export function drawMonsterShadow(
  g: Phaser.GameObjects.Graphics,
  x: number,
  footY: number,
  height: number,
  lift: number
): void {
  const k = 1 - lift * 4;
  g.fillStyle(INK, 0.32 * k);
  g.fillEllipse(x, footY, height * 0.78 * k, height * 0.17 * k);
}

export function drawMonsterHpBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  scale: number,
  tier: 1 | 2 | 3,
  hp: number,
  maxHp: number,
  hitFlash: number
): void {
  const mult = tier === 3 ? 1.38 : tier === 2 ? 1.15 : 0.92;
  const s = scale * mult;

  if (hitFlash > 0.2) {
    g.fillStyle(0xffffff, hitFlash * 0.58);
    g.fillCircle(x, y - 6 * s, 22 * s);
  }

  if (hp < maxHp || tier >= 2) {
    const barW = (tier === 3 ? 58 : tier === 2 ? 48 : 40) * scale;
    const barH = (tier === 3 ? 8 : 6.5) * scale;
    const bx = x - barW * 0.5;
    const by = y - (tier === 3 ? 96 : tier === 2 ? 74 : 56) * scale;
    const ratio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);
    const barCol = ratio > 0.5 ? 0x4ade80 : ratio > 0.25 ? 0xfacc15 : 0xf43f5e;
    g.fillStyle(INK, 0.88);
    g.fillRoundedRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 4 * scale);
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(bx, by, barW, barH, 3 * scale);
    if (ratio > 0) {
      g.fillStyle(barCol, 1);
      g.fillRoundedRect(bx, by, barW * ratio, barH, 3 * scale);
    }
  }
}

/**
 * A fireball in coloured pencil: red-orange flame, yellow inside, a bright core in the wand's colour, and a tail behind.
 * Each level is bigger and adds something: 2 a side flame, 3 one on both sides, 4 flying sparks, 5 a glow and a star in the core.
 * `flick` moves the flames; keep it still for calm motion.
 */
export function drawFireball(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, core: number, tier: number, flick: number): void {
  const b = r * (0.87 + tier * 0.13);
  /** Round in front, waving and thinning out to a tip at the back */
  const flame = (dx: number, w: number, len: number, color: number, alpha = 1) => {
    const edge = (side: number, k: number) => ({
      x: x + dx * (1 + k * 0.5) + side * w * Math.cos((k * Math.PI) / 2) ** 1.25 + Math.sin(k * 5 - flick) * w * 0.32 * k,
      y: y + k * len,
    });
    const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
    const front = [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((c) => ({ x: x + dx + c * w, y: y - w * Math.sqrt(1 - c * c) }));
    g.fillStyle(color, alpha);
    g.beginPath();
    for (const p of [...front, ...steps.map((k) => edge(1, k)), edge(0, 1), ...steps.map((k) => edge(-1, k)).reverse()]) g.lineTo(p.x, p.y);
    g.closePath();
    g.fillPath();
  };
  const tail = b * (2.3 + tier * 0.25);
  if (tier >= 5) {
    g.fillStyle(0xfdba74, 0.3);
    g.fillCircle(x, y, b * 1.5);
  }
  if (tier >= 2) flame(b * 0.62, b * 0.5, tail * 0.62, 0xef4444);
  if (tier >= 3) flame(-b * 0.62, b * 0.5, tail * 0.62, 0xef4444);
  flame(0, b, tail, 0xe2401c);
  flame(0, b * 0.8, tail * 0.8, 0xf98a1c);
  flame(0, b * 0.56, tail * 0.55, 0xfde047);
  // Pencil strokes along the flame
  g.lineStyle(Math.max(1, b * 0.09), 0xa3230f, 0.45);
  for (const k of [-0.84, 0.78]) g.lineBetween(x + k * b, y - b * 0.25, x + k * b * 0.72, y + b * 0.85);
  g.fillStyle(core, 1);
  g.fillCircle(x, y, b * 0.42);
  g.fillStyle(0xffffff, 0.95);
  g.fillCircle(x, y - b * 0.05, b * 0.17);
  if (tier >= 4) {
    g.fillStyle(0xfbbf24, 0.95);
    for (const [dx, dy] of [[-1.25, 0.7], [1.2, 1.15], [-0.85, 1.75]]) g.fillCircle(x + dx * b + Math.sin(flick + dy) * b * 0.12, y + dy * b, b * 0.14);
  }
  if (tier >= 5) {
    g.lineStyle(Math.max(1.5, b * 0.12), 0xffffff, 0.95);
    for (const [dx, dy] of [[1, 0], [0, 1], [0.6, 0.6], [0.6, -0.6]]) g.lineBetween(x - dx * b * 0.68, y - dy * b * 0.68, x + dx * b * 0.68, y + dy * b * 0.68);
  }
}

export function drawSparkBolt(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  r: number,
  color: number,
  tier: number,
  isBuddyShot: boolean
): void {
  if (isBuddyShot) {
    g.fillStyle(color, 0.38);
    g.fillTriangle(x - r * 0.65, y, x + r * 0.65, y, x, y + r * 2.2);
    g.fillStyle(color, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(0xffffff, 0.92);
    g.fillCircle(x, y, r * 0.48);
    return;
  }

  // 5 unmistakable visual weapon tiers!
  if (tier <= 1) {
    // Lv.1 Star Spark: crisp yellow star + tiny sparkle dot
    g.fillStyle(color, 0.45);
    g.fillCircle(x, y + r * 1.4, r * 0.45);
    g.fillStyle(color, 1);
    g.fillCircle(x, y, r);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(x, y, r * 0.5);
    g.lineStyle(Math.max(1.8, r * 0.28), 0xfef08a, 0.95);
    g.lineBetween(x - r * 1.65, y, x + r * 1.65, y);
    g.lineBetween(x, y - r * 1.65, x, y + r * 1.65);
    return;
  }

  if (tier === 2) {
    // Lv.2 Twin Plasma Bolts: glowing elongated cyan/gold laser bolts with white core & long trail
    const len = r * 3.8;
    g.fillStyle(color, 0.42);
    g.fillTriangle(x - r * 0.85, y, x + r * 0.85, y, x, y + len);
    g.fillStyle(color, 1);
    g.fillRoundedRect(x - r * 0.65, y - r * 1.25, r * 1.3, r * 2.5, r * 0.6);
    g.fillStyle(0xffffff, 0.96);
    g.fillRoundedRect(x - r * 0.3, y - r * 0.95, r * 0.6, r * 1.9, r * 0.3);
    return;
  }

  if (tier === 3) {
    // Lv.3 Rainbow Prism Waves: wide glowing crescent waves sweeping forward!
    const w = r * 2.3;
    g.lineStyle(Math.max(3, r * 0.72), color, 0.94);
    g.beginPath();
    g.arc(x, y + r * 0.8, w, Math.PI * 1.15, Math.PI * 1.85, false);
    g.strokePath();
    g.lineStyle(Math.max(1.8, r * 0.32), 0xffffff, 0.95);
    g.beginPath();
    g.arc(x, y + r * 0.8, w * 0.92, Math.PI * 1.2, Math.PI * 1.8, false);
    g.strokePath();
    return;
  }

  if (tier === 4) {
    // Lv.4 Comet Meteor Cannon: blazing purple-gold comet sphere + fiery multi-layer tail
    g.fillStyle(0xf97316, 0.48);
    g.fillTriangle(x - r * 1.1, y, x + r * 1.1, y, x, y + r * 5.0);
    g.fillStyle(color, 0.65);
    g.fillTriangle(x - r * 0.75, y, x + r * 0.75, y, x, y + r * 3.6);
    g.fillStyle(0xfde047, 0.42);
    g.fillCircle(x, y, r * 1.55);
    g.fillStyle(color, 1);
    g.fillCircle(x, y, r * 1.12);
    g.fillStyle(0xffffff, 0.96);
    g.fillCircle(x, y, r * 0.56);
    return;
  }

  // Lv.5 Super Nova Hyper-Beam: dazzling giant rainbow star-lance!
  g.fillStyle(color, 0.52);
  g.fillTriangle(x - r * 1.15, y, x + r * 1.15, y, x, y + r * 6.0);
  g.fillStyle(0xffffff, 0.42);
  g.fillCircle(x, y, r * 1.75);
  g.fillStyle(color, 1);
  g.fillTriangle(x, y - r * 2.1, x - r * 1.0, y + r * 0.7, x + r * 1.0, y + r * 0.7);
  g.fillStyle(0xffffff, 0.98);
  g.fillCircle(x, y, r * 0.68);
  g.lineStyle(Math.max(2.2, r * 0.32), 0xfef08a, 0.98);
  g.lineBetween(x - r * 2.2, y, x + r * 2.2, y);
  g.lineBetween(x, y - r * 2.4, x, y + r * 1.8);
}
