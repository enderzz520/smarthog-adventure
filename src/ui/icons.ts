import { SHEET_COLS, SHEETS } from './iconSheet';

/** Drawn by scripts/pencil-icons.py */
const VS16 = /\uFE0F/g;
const CELLS = new Map(
  SHEETS.flatMap(({ cells }, sheet) => cells.flatMap((emojis, cell) => emojis.split(' ').map((e) => [e, { sheet, cell }] as const)))
);
// Longest first, so a joined emoji is not taken apart
const EMOJI = new RegExp(`(${[...CELLS.keys()].sort((a, b) => b.length - a.length).map((e) => `${[...e].join('\\uFE0F?')}\\uFE0F?`).join('|')})`, 'u');

/** Words cut at the emoji we have a drawing for; the odd ones are the emoji */
const cut = (text: string): string[] => text.split(EMOJI);
const placeOf = (emoji: string): { sheet: number; cell: number } => CELLS.get(emoji.replace(VS16, ''))!;

/** The emoji stays inside as text, so screen readers and `textContent` see what they always did */
function icon(emoji: string): HTMLElement {
  const { sheet, cell } = placeOf(emoji);
  const { url, rows } = SHEETS[sheet];
  const node = document.createElement('i');
  node.className = 'icon';
  node.textContent = emoji;
  node.style.background = `url(${url}) ${((cell % SHEET_COLS) / (SHEET_COLS - 1)) * 100}% ${(Math.floor(cell / SHEET_COLS) / (rows - 1)) * 100}% / ${SHEET_COLS * 100}% ${rows * 100}%`;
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

const loaded: HTMLImageElement[] = [];

/** The sheet as an image, asked for on first use; null until it is here */
function art(sheet: number): HTMLImageElement | null {
  if (!loaded[sheet]) {
    loaded[sheet] = new Image();
    loaded[sheet].src = SHEETS[sheet].url;
  }
  return loaded[sheet].complete && loaded[sheet].naturalWidth ? loaded[sheet] : null;
}

/** Makes a canvas write our drawings where its words have emoji. Returns the undo. */
export function drawIconsOn(ctx: CanvasRenderingContext2D): () => void {
  art(0);
  const proto = CanvasRenderingContext2D.prototype;
  const size = () => Number(/([\d.]+)px/.exec(ctx.font)?.[1] ?? 16) * 1.25;
  const widthOf = (part: string, i: number) => (i % 2 && art(placeOf(part).sheet) ? size() : proto.measureText.call(ctx, part).width);
  const width = (parts: string[]) => parts.reduce((sum, part, i) => sum + widthOf(part, i), 0);

  const write = (kind: 'fillText' | 'strokeText') => (text: string, x: number, y: number) => {
    const parts = cut(text);
    if (parts.length === 1) return proto[kind].call(ctx, text, x, y);
    const align = ctx.textAlign;
    const side = size();
    const middle = ctx.textBaseline === 'middle' ? y : y - side * 0.28;
    let at = x - (align === 'center' ? width(parts) / 2 : align === 'right' || align === 'end' ? width(parts) : 0);
    ctx.textAlign = 'left';
    parts.forEach((part, i) => {
      const { sheet, cell } = i % 2 ? placeOf(part) : { sheet: 0, cell: 0 };
      const image = i % 2 ? art(sheet) : null;
      if (image) {
        const w = image.naturalWidth / SHEET_COLS;
        if (kind === 'fillText') ctx.drawImage(image, (cell % SHEET_COLS) * w, Math.floor(cell / SHEET_COLS) * w, w, w, at, middle - side / 2, side, side);
      } else proto[kind].call(ctx, part, at, y);
      at += widthOf(part, i);
    });
    ctx.textAlign = align;
  };
  const own = ctx as { -readonly [K in 'fillText' | 'strokeText' | 'measureText']?: CanvasRenderingContext2D[K] };
  own.fillText = write('fillText');
  own.strokeText = write('strokeText');
  own.measureText = (text) => {
    const m = proto.measureText.call(ctx, text);
    const parts = cut(text);
    if (parts.length === 1) return m;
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
