import { SHEET, SHEET_COLS, SHEET_ROWS } from './iconSheet';

/** Drawn by scripts/pencil-icons.py */
export const SHEET_URL = './assets/pencil/ui/icons.webp';
const VS16 = /\uFE0F/g;
const CELLS = new Map(SHEET.flatMap((emojis, cell) => emojis.split(' ').map((e) => [e, cell] as const)));
// Longest first, so a joined emoji is not taken apart
const EMOJI = new RegExp(`(${[...CELLS.keys()].sort((a, b) => b.length - a.length).map((e) => `${[...e].join('\\uFE0F?')}\\uFE0F?`).join('|')})`, 'u');

/** Words cut at the emoji we have a drawing for; the odd ones are the emoji */
const cut = (text: string): string[] => text.split(EMOJI);
const cellOf = (emoji: string): number => CELLS.get(emoji.replace(VS16, ''))!;

/** The emoji stays inside as text, so screen readers and `textContent` see what they always did */
function icon(emoji: string): HTMLElement {
  const cell = cellOf(emoji);
  const node = document.createElement('i');
  node.className = 'icon';
  node.textContent = emoji;
  node.style.background = `url(${SHEET_URL}) ${((cell % SHEET_COLS) / (SHEET_COLS - 1)) * 100}% ${(Math.floor(cell / SHEET_COLS) / (SHEET_ROWS - 1)) * 100}% / ${SHEET_COLS * 100}% ${SHEET_ROWS * 100}%`;
  return node;
}

/** Words and drawings stay one piece, so a button lays them out as it did plain words */
export function drawnParts(text: string): Array<Node | string> {
  const cuts = cut(text);
  const parts: Array<Node | string> = [];
  for (let i = 0; i < cuts.length; i++) {
    // A drawing tied to its word by a hard space moves to the next line with it
    const tied = i % 2 ? (/^\u00a0[^ ]*/.exec(cuts[i + 1])?.[0] ?? '') : '';
    if (tied) {
      const pair = document.createElement('i');
      pair.className = 'drawn is-tied';
      pair.append(icon(cuts[i]), tied);
      parts.push(pair);
      cuts[i + 1] = cuts[i + 1].slice(tied.length);
    } else if (cuts[i]) parts.push(i % 2 ? icon(cuts[i]) : cuts[i]);
  }
  if (parts.length < 2) return parts;
  const line = document.createElement('i');
  line.className = 'drawn';
  line.append(...parts);
  return [line];
}

let sheet: HTMLImageElement | null = null;

/** Makes a canvas write our drawings where its words have emoji. Returns the undo. */
export function drawIconsOn(ctx: CanvasRenderingContext2D): () => void {
  if (!sheet) {
    sheet = new Image();
    sheet.src = SHEET_URL;
  }
  const art = sheet;
  const proto = CanvasRenderingContext2D.prototype;
  const size = () => Number(/([\d.]+)px/.exec(ctx.font)?.[1] ?? 16) * 1.25;
  const width = (parts: string[]) => parts.reduce((sum, part, i) => sum + (i % 2 ? size() : proto.measureText.call(ctx, part).width), 0);
  const ready = () => art.complete && art.naturalWidth > 0;

  const write = (kind: 'fillText' | 'strokeText') => (text: string, x: number, y: number) => {
    const parts = cut(text);
    if (parts.length === 1 || !ready()) return proto[kind].call(ctx, text, x, y);
    const align = ctx.textAlign;
    const side = size();
    const middle = ctx.textBaseline === 'middle' ? y : y - side * 0.28;
    let at = x - (align === 'center' ? width(parts) / 2 : align === 'right' || align === 'end' ? width(parts) : 0);
    ctx.textAlign = 'left';
    parts.forEach((part, i) => {
      if (i % 2) {
        const cell = cellOf(part);
        const w = art.naturalWidth / SHEET_COLS;
        if (kind === 'fillText') ctx.drawImage(art, (cell % SHEET_COLS) * w, Math.floor(cell / SHEET_COLS) * w, w, w, at, middle - side / 2, side, side);
        at += side;
      } else {
        proto[kind].call(ctx, part, at, y);
        at += proto.measureText.call(ctx, part).width;
      }
    });
    ctx.textAlign = align;
  };
  const own = ctx as { -readonly [K in 'fillText' | 'strokeText' | 'measureText']?: CanvasRenderingContext2D[K] };
  own.fillText = write('fillText');
  own.strokeText = write('strokeText');
  own.measureText = (text) => {
    const m = proto.measureText.call(ctx, text);
    const parts = cut(text);
    if (parts.length === 1 || !ready()) return m;
    const { actualBoundingBoxAscent, actualBoundingBoxDescent, fontBoundingBoxAscent, fontBoundingBoxDescent } = m;
    const w = width(parts);
    return { width: w, actualBoundingBoxLeft: 0, actualBoundingBoxRight: w, actualBoundingBoxAscent, actualBoundingBoxDescent, fontBoundingBoxAscent, fontBoundingBoxDescent } as TextMetrics;
  };
  return () => {
    delete own.fillText;
    delete own.strokeText;
    delete own.measureText;
  };
}
