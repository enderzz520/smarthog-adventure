import { islandsOf, isYear5 } from '../guests';
import { currentIslandAge, type AdventureSave } from '../today';

/** The first stage without a star: on the island she plays most, then on the older ones, then on the younger ones. Year 5 is only sent to its own. */
export function nextStage(
  save: AdventureSave,
  islands: Record<number, { stageCount: number }>
): { age: number; index: number } | null {
  const now = currentIslandAge(save);
  const own = islandsOf(save.heroId);
  const ages = Object.keys(islands).map(Number).filter((a) => own.includes(a) && (!isYear5(save.heroId) || a === now)).sort((a, b) => a - b);
  for (const age of [...ages.filter((a) => a >= now), ...ages.filter((a) => a < now)]) {
    for (let index = 0; index < islands[age].stageCount; index++) {
      if (!save.stageStars[`${age}-${index}`]) return { age, index };
    }
  }
  return null;
}

/** Holds a due rest reminder back until nothing is in the way. Returns how to drop it. */
export function whenFree(isBusy: () => boolean, show: () => void, everyMs = 1000): () => void {
  if (!isBusy()) {
    show();
    return () => {};
  }
  const id = setInterval(() => {
    if (isBusy()) return;
    clearInterval(id);
    show();
  }, everyMs);
  return () => clearInterval(id);
}

/** A slow connection must not leave a child on a loading card for ever. */
export function withTimeout<T>(work: Promise<T>, ms = 30_000): Promise<T> {
  let id: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    id = setTimeout(() => reject(new Error('Loading took too long')), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(id));
}

/** Asks the site itself, past every stored copy. */
const askSite = (url: string, method = 'GET') => fetch(url, { method, cache: 'no-store' });

/** `new` = another version is online, and its files are there; `offline` = the game cannot be reached now. */
export type SiteState = 'same' | 'new' | 'offline';

/** Compares the page that is online now with the script this page was started from. */
export async function siteState(
  pageUrl: string,
  runningScript: string,
  get: (url: string) => Promise<Response> = askSite
): Promise<SiteState> {
  try {
    const page = await withTimeout(get(pageUrl), 8000);
    const src = page.ok ? /<script[^>]*\ssrc="([^"]*(?:index-|main)[^"]*)"/.exec(await page.text())?.[1] : undefined;
    if (!src) return 'offline';
    const online = new URL(src, pageUrl).href;
    // Refreshing is only safe when the script of the page online can be loaded too
    if (!(await withTimeout(get(online), 8000)).ok) return 'offline';
    return online === runningScript ? 'same' : 'new';
  } catch {
    return 'offline';
  }
}

/** The time by the clock of the site, for what a child could cheat by turning the iPad's clock. Null = not known now. */
export async function siteTime(
  pageUrl = new URL('./', document.baseURI).href,
  get: (url: string, method: string) => Promise<Response> = askSite
): Promise<number | null> {
  try {
    const page = await withTimeout(get(pageUrl, 'HEAD'), 8000);
    const at = page.ok ? Date.parse(page.headers.get('Date') ?? '') : NaN;
    return Number.isNaN(at) ? null : at;
  } catch {
    return null;
  }
}

/** A page of the game and what it was opened with; names are the keys of PAGES in main.ts */
export type Place = [page: string, ...args: unknown[]];
const PLACE_KEY = 'smarthog_come_back';

/** Kept for one refresh, in this tab only; the save is not touched. */
export function rememberPlace(place: Place): void {
  try {
    window.sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
  } catch {
    // No storage: the refresh ends on the home page
  }
}

export function takePlace(): Place | null {
  try {
    const place: unknown = JSON.parse(window.sessionStorage.getItem(PLACE_KEY) ?? 'null');
    window.sessionStorage.removeItem(PLACE_KEY);
    if (!Array.isArray(place) || typeof place[0] !== 'string') return null;
    // JSON writes a missing argument as null
    return place.map((arg) => arg ?? undefined) as Place;
  } catch {
    return null;
  }
}
