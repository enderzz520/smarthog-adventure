import { svg } from './types';

/** Coloured pencil for the drawings that are made of code: strokes over a flat colour, and lines that a hand drew. */
export type XY = readonly [number, number];

/** Drawn by scripts/pencil-ui.py; the stylesheets lay the same strokes over the squares of a board */
const STROKES = './assets/pencil/ui/hatch.webp';

/** Paints to fill with, as `url(#pencil-<name>)`. `size`: how wide 170 px of strokes are in the drawing's own units. */
export const pencils = (colours: Record<string, string>, size: number): string =>
  `<defs>${Object.entries(colours)
    .map(([name, colour]) => `<pattern id="pencil-${name}" patternUnits="userSpaceOnUse" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${colour}"/><image href="${STROKES}" width="${size}" height="${size}"/></pattern>`)
    .join('')}<linearGradient id="pencil-light" x2="1" y2="1"><stop stop-color="#fffdf4" stop-opacity=".5"/><stop offset=".45" stop-color="#fffdf4" stop-opacity="0"/><stop offset=".55" stop-color="#3a2e54" stop-opacity="0"/><stop offset="1" stop-color="#3a2e54" stop-opacity=".3"/></linearGradient></defs>`;

/** A line through the points, gone over twice; every side bows a little and the corners just miss each other */
export function handLine(points: readonly XY[], wobble: number, closed = true): string {
  const ends = closed ? [...points.slice(1), points[0]] : points.slice(1);
  return [0, 1]
    .flatMap((pass) =>
      ends.map((b, i) => {
        const a = points[i];
        const seed = a[0] * 12.9 + a[1] * 7.8 + b[0] * 3.7 + b[1] * 5.3 + pass * 4.1;
        const at = (t: number) => [0, 1].map((k) => (a[k] + (b[k] - a[k]) * t + wobble * Math.sin(seed + t * 9 + k * 2.4)).toFixed(3)).join(' ');
        return `M${at(0)}C${at(0.33)} ${at(0.67)} ${at(1)}`;
      })
    )
    .join('');
}

/** The lines of a square board, to lie over its cells. `wall`: is there a thick line between these two cells? */
export function boardLines(n: number, wall: (r1: number, c1: number, r2: number, c2: number) => boolean): SVGSVGElement {
  const thin: string[] = [];
  const thick: string[] = [handLine([[0, 0], [n, 0], [n, n], [0, n]], 0.012)];
  for (let a = 0; a < n; a++) {
    for (let b = 1; b < n; b++) {
      (wall(a, b - 1, a, b) ? thick : thin).push(handLine([[b, a], [b, a + 1]], 0.012, false));
      (wall(b - 1, a, b, a) ? thick : thin).push(handLine([[a, b], [a + 1, b]], 0.012, false));
    }
  }
  const lines = svg('svg', { viewBox: `0 0 ${n} ${n}`, class: 'mg-board-lines', 'aria-hidden': 'true' });
  lines.append(svg('path', { d: thin.join(''), class: 'is-thin' }), svg('path', { d: thick.join('') }));
  return lines;
}
