// Both are inside the script: without internet no picture can be fetched any more
import frame from '../assets/frame-amber-small.webp?inline';
import retryIcon from '../assets/icon-retry.webp?inline';
import { playSfx } from '../audio';
import { t, type I18nKey } from '../i18n';
import { saveState } from '../storage';
import type { SaveState } from '../types';
import { drawnEl as el } from './dom';
import { rememberPlace, siteState, type Place } from './flow';

/** When "Try again" was last tapped: a second failure soon after means only a refresh helps. */
let retriedAt = 0;

/** Shown in place of a screen that did not load. It never refreshes the page by itself. */
export function createLoadProblem(opts: {
  getSave: () => SaveState;
  /** The page a refresh opens again */
  place: Place;
  onRetry: () => void;
  onBack: () => void;
  backLabel?: string;
}): HTMLElement {
  const secondTime = Date.now() - retriedAt < 60_000;
  const card = el('div', { className: 'loading-card crayon-frame load-problem', attrs: { role: 'alert' } });
  card.style.borderImage = `url(${frame}) 23 stretch`;
  const button = (kind: string, text: string, onClick: () => void) =>
    el('button', {
      className: `btn ${kind} btn-block`,
      text,
      attrs: { type: 'button' },
      onClick: () => {
        playSfx('click', opts.getSave().muted);
        onClick();
      },
    });
  const back = () => button('btn-secondary', `← ${opts.backLabel ?? t('backToMap')}`, opts.onBack);
  const paint = (title: I18nKey, body: I18nKey, main?: HTMLElement) =>
    card.replaceChildren(el('h2', { text: t(title) }), el('p', { text: t(body) }), ...(main ? [main] : []), back());
  const retry = () => {
    const btn = button('btn-primary', `🔄 ${t('loadRetry')}`, () => {
      retriedAt = Date.now();
      opts.onRetry();
    });
    btn.querySelector<HTMLElement>('.icon')!.style.background = `url(${retryIcon}) center / contain no-repeat`;
    return btn;
  };
  const refresh = (label: I18nKey) =>
    button('btn-primary load-refresh', `✨ ${t(label)}`, () => {
      // When the save does not fit, watchSaveProblems opens its own card and this page stays
      if (!saveState(opts.getSave())) return;
      rememberPlace(opts.place);
      window.location.reload();
    });

  // One button, once it is known which one helps
  paint('loadCheckTitle', 'loadCheckBody');
  const running = document.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src ?? '';
  void siteState(new URL('./', document.baseURI).href, running).then((state) => {
    if (state === 'new') paint('newVersionTitle', 'newVersionBody', refresh('newVersionRefresh'));
    else if (state === 'offline') paint('loadOfflineTitle', 'loadOfflineBody', retry());
    // A browser can remember that a file failed, and then only a refresh asks for it again
    else if (secondTime) paint('loadProblemTitle', 'loadAgainBody', refresh('loadRefresh'));
    else paint('loadProblemTitle', 'loadProblemBody', retry());
  });
  return card;
}
