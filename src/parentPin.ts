import type { SaveState } from './types';

/** A forgotten PIN can be replaced one day after a grown-up asked for it */
export const PIN_WAIT_MS = 24 * 60 * 60 * 1000;
/** Two answers of the site can be a moment apart */
const SLACK_MS = 60_000;

/**
 * How far a request for a new PIN is. `now` is the time of the site (siteTime in ui/flow.ts), never the clock
 * of the iPad: a child can turn that forward. A request from the future counts as none.
 */
export function pinRequest(at: number, now: number | null): 'offline' | 'none' | 'waiting' | 'ready' {
  if (now === null) return 'offline';
  if (!at || at > now + SLACK_MS) return 'none';
  return now - at >= PIN_WAIT_MS ? 'ready' : 'waiting';
}

/** Asking again does not start the day again. */
export function askNewPin(s: SaveState, now: number): SaveState {
  return pinRequest(s.pinForgotAt, now) === 'none' ? { ...s, pinForgotAt: now } : s;
}

/** The one check of a typed PIN. The right one also ends a request for a new PIN; `save` is there only when it did. */
export function checkPin(s: SaveState, typed: string): { ok: boolean; save?: SaveState } {
  const ok = s.parentPin !== '' && typed.trim() === s.parentPin.trim();
  return ok && s.pinForgotAt ? { ok, save: { ...s, pinForgotAt: 0 } } : { ok };
}

/** "Wednesday 30 Dec, 3:45 pm": when the day of waiting is over, in whole minutes and never too early */
export function pinReadyDay(at: number): string {
  return new Date(Math.ceil((at + PIN_WAIT_MS) / 60_000) * 60_000).toLocaleString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}
