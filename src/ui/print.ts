import { t } from '../i18n';
import { el } from './dom';

export function longDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Buttons above a page that can be printed; they stay off the paper. */
export function createPrintBar(opts: { backLabel: string; onBack: () => void; onPrint: () => void }): HTMLElement {
  return el('header', {
    className: 'print-bar',
    children: [
      el('button', { className: 'btn btn-secondary', text: `← ${opts.backLabel}`, attrs: { type: 'button' }, onClick: opts.onBack }),
      el('button', { className: 'btn btn-primary', text: `🖨️ ${t('printBtn')}`, attrs: { type: 'button' }, onClick: opts.onPrint }),
    ],
  });
}
