import type { SfxKind } from '../audio';
import type { QuestionItem, SaveState } from '../types';

/** What every part of the pet screen gets from the shell. */
export interface PetCtx {
  getSave: () => SaveState;
  commit: (next: SaveState) => void;
  petId: () => string;
  petName: () => string;
  select: (petId: string) => void;
  render: () => void;
  /** Runs once unless the screen is redrawn or left first */
  later: (ms: number, run: () => void) => void;
  /** New coins in the top bar without redrawing the page */
  paintCoins: () => void;
  say: (text: string) => void;
  sfx: (kind: SfxKind) => void;
  calm: () => boolean;
  pickQuestions: () => Promise<QuestionItem[]>;
  recordLesson: (questions: QuestionItem[], right: boolean[]) => void;
}

/** Follows one finger or the mouse on `target`, also outside of it. */
export function follow(
  target: HTMLElement,
  handlers: {
    start?: (e: PointerEvent) => void;
    move?: (e: PointerEvent, moved: number) => void;
    end?: (e: PointerEvent, moved: number) => void;
  }
): void {
  let id: number | null = null;
  let from = { x: 0, y: 0 };
  let moved = 0;
  target.addEventListener('pointerdown', (e) => {
    if (id !== null || e.button !== 0) return;
    id = e.pointerId;
    from = { x: e.clientX, y: e.clientY };
    moved = 0;
    target.setPointerCapture(id);
    handlers.start?.(e);
  });
  target.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    moved = Math.max(moved, Math.hypot(e.clientX - from.x, e.clientY - from.y));
    handlers.move?.(e, moved);
  });
  const stop = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    handlers.end?.(e, e.type === 'pointercancel' ? 0 : moved);
  };
  target.addEventListener('pointerup', stop);
  target.addEventListener('pointercancel', stop);
}
