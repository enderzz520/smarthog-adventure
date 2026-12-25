import { t } from '../i18n';
import { damagedCopy, undoCopyTime } from '../storage';
import { openNativeDialog, type DialogHandle } from './dialogs';
import { el } from './dom';

const copy = (text: string) => el('p', { className: 'dialog-copy', text });

const button = (kind: string, text: string, onClick: () => void) =>
  el('button', { className: `btn ${kind}`, text, attrs: { type: 'button' }, onClick });

const when = (at: number) => new Date(at).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' });

/** A copy button; the text also shows in a box, for when the clipboard is blocked. */
function copyBox(label: string, getText: () => string | Promise<string>): HTMLElement {
  const status = el('p', { className: 'sync-save-status is-hidden', attrs: { role: 'status' } });
  const area = el('textarea', {
    className: 'sync-save-textarea is-hidden',
    attrs: { readonly: 'true', rows: '3', spellcheck: 'false', 'aria-label': t('syncSaveCopyFallback') },
  });
  return el('div', {
    className: 'dialog-stack',
    children: [
      button('btn-primary btn-block', `📋 ${label}`, async () => {
        area.value = await getText();
        area.classList.remove('is-hidden');
        try {
          await navigator.clipboard.writeText(area.value);
          status.textContent = `✓ ${t('safetyCopied')}`;
          status.className = 'sync-save-status is-ok';
        } catch {
          area.select();
          status.textContent = t('syncSaveCopyFallback');
          status.className = 'sync-save-status';
        }
      }),
      status,
      area,
    ],
  });
}

function openCard(title: string, body: Node[], actions: Node[], onClose?: () => void): DialogHandle {
  return openNativeDialog({
    titleId: 'dialog-save-safety-title',
    titleText: title,
    plainTitle: true,
    className: 'dialog-save-safety',
    body,
    actions,
    dismissibleBackdrop: false,
    onClose,
  });
}

/** The last change was not written. `code` also holds that change. */
export function openNotSavedDialog(code: Promise<string>): DialogHandle {
  const handle: DialogHandle = openCard(
    `⚠️ ${t('notSavedTitle')}`,
    [copy(t('notSavedBody')), copyBox(t('syncSaveCopyCode'), () => code), copy(t('notSavedNext'))],
    [button('btn-secondary', t('close'), () => handle.close())]
  );
  return handle;
}

/** A plain message for a grown-up. */
export function openSaveNotice(title: string, body: string, undo?: () => void): DialogHandle {
  const handle: DialogHandle = openCard(
    title,
    [copy(body)],
    [
      undo &&
        button('btn-accent', `↩️ ${t('undoBtn')}`, () => {
          handle.close();
          undo();
        }),
      button('btn-primary', t('close'), () => handle.close()),
    ].filter((n) => n !== undefined)
  );
  return handle;
}

export function openDamagedDialog(opts: { onLoadCode: () => void; onStartNew: () => void }): DialogHandle {
  const handle: DialogHandle = openCard(
    `⚠️ ${t('damagedTitle')}`,
    [
      copy(t('damagedBody')),
      button('btn-primary btn-block', `💾 ${t('damagedLoadCode')}`, () => {
        handle.close();
        opts.onLoadCode();
      }),
      button('btn-secondary btn-block', `🌱 ${t('damagedStartNew')}`, () => {
        handle.close();
        opts.onStartNew();
      }),
    ],
    []
  );
  return handle;
}

/** Stays open until the page is refreshed: this version must not write the save. */
export function openNewerSaveDialog(): DialogHandle {
  return openCard(
    `🔄 ${t('newerTitle')}`,
    [copy(t('newerBody'))],
    [button('btn-primary', `🔄 ${t('newerRefresh')}`, () => window.location.reload())],
    () => openNewerSaveDialog()
  );
}

/** Parent menu page: how to put the game on the Home Screen without losing the save. */
export function openSaveSafetyDialog(onExportCode: () => Promise<string>): DialogHandle {
  const onHomeScreen =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  const kept = copy('');
  void navigator.storage?.persisted?.().then((yes) => {
    kept.textContent = t(yes ? 'safetyKeptYes' : 'safetyKeptNo');
  });
  const damaged = damagedCopy();
  const handle: DialogHandle = openCard(
    `🛟 ${t('safetyTitle')}`,
    [
      copy(t(onHomeScreen ? 'safetyOnHome' : 'safetyWhy')),
      ...(onHomeScreen
        ? []
        : [
            el('p', { className: 'sync-save-status is-warn', text: t('safetyOrder') }),
            el('ol', {
              className: 'safety-steps',
              children: (['safetyStep1', 'safetyStep2', 'safetyStep3', 'safetyStep4', 'safetyStep5', 'safetyStep6'] as const).map(
                (key) => el('li', { text: t(key) })
              ),
            }),
          ]),
      copyBox(t('syncSaveCopyCode'), onExportCode),
      kept,
      ...(damaged
        ? [copy(t('safetyDamaged', { when: when(damaged.at) })), copyBox(t('safetyDamagedCopy'), () => damaged.text)]
        : []),
    ],
    [button('btn-secondary', t('close'), () => handle.close())]
  );
  return handle;
}

/** For the PIN-protected part of the parent menu; null when there is nothing to undo. */
export function undoLabel(): string | null {
  const at = undoCopyTime();
  return at === null ? null : `↩️ ${t('undoFrom', { when: when(at) })}`;
}
