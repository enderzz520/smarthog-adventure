import './coop.css';
import { playNote, playSfx, stopSpeech } from '../audio';
import { t } from '../i18n';
import { createHeroAvatar, drawnEl as el, setDrawn } from '../ui/dom';
import type { CoopProgress, HeroId } from '../types';
import { DAILY_COUNT, solveDaily, WIN_COINS, WIN_XP } from '../minigames/award';
import { badge, renderBridgeDash } from './bridgeDash';
import { picnicMode, type PicnicMode } from './daily';
import { basketPicture, renderPicnicExpress } from './picnicExpress';
import type {
  CoopCompletePayload,
  CoopGameOptions,
  CoopGameResult,
  CoopHeroSnapshot,
  CoopHubOptions,
  CoopMode,
  CoopView,
} from './types';

const BRIDGE = 'Run side by side, answer gates together, and beam the Storm Boss!';
const PICNICS: Record<PicnicMode, { icon: string; title: string; desc: string }> = {
  yummy: { icon: '🥪', title: 'Yummy Picnic', desc: 'Each animal’s order needs food from BOTH trays. Talk and send your items!' },
  math: { icon: '🍎', title: 'Math Pair Picnic', desc: 'Mia has the sums, Zoe has the answers. Match them together!' },
  facts: { icon: '🧠', title: 'Fact Match Picnic', desc: 'Mia reads island clues, Zoe finds the matching answers!' },
};
const STICKERS = ['🌟', '💖', '🦄', '🌈', '🏆'];
const MESSAGES = [
  'You did awesome!',
  'Best teammate ever!',
  'Want to play together?',
  'High five, sister!',
];

export function todayKey(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function heroCard(hero: CoopHeroSnapshot, side: 'mia' | 'zoe'): HTMLElement {
  return el('div', {
    className: `coop-hero-card crayon-frame coop-${side}`,
    children: [
      createHeroAvatar(hero.heroId, 112, 'coop-hero-img', hero.equipped),
      el('div', {
        className: 'coop-hero-name',
        children: [
          badge(),
          hero.name,
        ],
      }),
      el('div', { className: 'coop-hero-level', text: `Level ${hero.level}` }),
    ],
  });
}

export function renderCoopHub(opts: CoopHubOptions): CoopView {
  let coop: CoopProgress = opts.coop;
  let activeGame: CoopView | null = null;
  let last: [CoopMode, number] = ['bridgeDash', 0];
  const starts: Record<string, number> = {};
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  const root = el('div', {
    className: `coop-root${opts.reducedMotion ? ' coop-calm' : ''}`,
  });
  const nameOf = (id: HeroId) => (id === opts.mia.heroId ? opts.mia.name : opts.zoe.name);

  function stopGame(): void {
    activeGame?.cleanup();
    activeGame = null;
    stopSpeech();
  }

  const solvedToday = (mode: CoopMode): number[] => {
    const log = coop.daily[mode];
    return log?.date === todayKey() ? log.done : [];
  };

  /** Today's three games of one kind: the main one first, then two harder extras. */
  function showDaily(mode: CoopMode): void {
    stopGame();
    playSfx('click', opts.muted);
    const done = solvedToday(mode);
    const card = (slot: number) => {
      const { icon, title, desc } = mode === 'bridgeDash' ? { icon: '🌉', title: t('dockBossTitle'), desc: slot ? 'The same bridge and Boss, with harder questions.' : BRIDGE } : PICNICS[picnicMode(todayKey(), slot)];
      return el('button', {
        className: 'coop-mode-card crayon-frame',
        onClick: () => startGame(mode, slot),
        children: [
          el('span', { className: 'coop-mode-icon', text: icon }),
          el('strong', { text: `${slot ? `🌟 Extra ${slot}` : '☀️ Today'}: ${title}` }),
          el('span', { className: 'coop-muted', text: desc }),
          el('span', {
            className: 'coop-pill',
            text: done.includes(slot) ? '✓ Done today' : slot ? 'Harder, for sister stars' : `New today: +${WIN_COINS} coins each`,
          }),
        ],
      });
    };
    root.replaceChildren(
      el('header', {
        className: 'coop-topbar crayon-frame',
        children: [
          opts.startWith
            ? el('button', { className: 'coop-btn coop-back', text: `← ${opts.backLabel}`, onClick: opts.onBack })
            : el('button', { className: 'coop-btn coop-back', text: '← Team Hub', onClick: showHub }),
          el('h1', { children: mode === 'bridgeDash' ? [`🌉 ${t('dockBossTitle')}`] : [basketPicture(), ' Island Picnic Express'] }),
        ],
      }),
      el('p', { className: 'coop-pill coop-hint', text: 'Sit on each side of the iPad. Left side is Mia’s, right side is Zoe’s.' }),
      el('div', { className: 'coop-modes', children: Array.from({ length: DAILY_COUNT }, (_, slot) => card(slot)) })
    );
  }

  function showHub(): void {
    stopGame();
    const today = todayKey();
    const dailyReady = (['bridgeDash', 'picnicExpress'] as const).filter((mode) => !solvedToday(mode).includes(0)).length;
    const goalCount = coop.sisterStars % 5;

    const stars = el('div', {
      className: 'coop-goal-stars',
      attrs: { 'aria-label': `${goalCount} of 5 sister stars` },
      children: Array.from({ length: 5 }, (_, i) =>
        el('span', { className: `coop-goal-star${i < goalCount ? ' is-on' : ''}`, text: i < goalCount ? '⭐' : '☆' })
      ),
    });

    const chestBtn =
      coop.teamChestCount > 0
        ? el('button', {
            className: 'coop-btn coop-chest-btn',
            text: `🌈 Open Team Chest! (${coop.teamChestCount})`,
            onClick: () => {
              const res = opts.onClaimTeamChest();
              coop = res.coop;
              if (res.claimed) {
                playSfx('levelUp', opts.muted);
                toast('🎁 Rainbow Team Chest opened! Great teamwork!');
              }
              later(showHub, 900);
            },
          })
        : null;

    const chestEarnedToday = coop.lastTeamChestDate === today && coop.teamChestCount === 0;
    const goalBar = el('section', {
      className: 'coop-card crayon-frame coop-goal',
      children: [
        el('h2', { text: '💖 Sister Team Goal' }),
        el('p', { className: 'coop-muted', text: 'Earn 5 sister stars together for a daily Rainbow Team Chest!' }),
        stars,
        chestBtn,
        chestEarnedToday
          ? el('p', { className: 'coop-muted', text: '✓ Today’s Team Chest earned — sister stars still count toward tomorrow!' })
          : null,
      ],
    });

    const modeCard = (mode: CoopMode, icon: string | HTMLElement, title: string, desc: string) =>
      el('button', {
        className: `coop-mode-card crayon-frame coop-mode-${mode}`,
        onClick: () => showDaily(mode),
        children: [
          el('span', { className: 'coop-mode-icon', children: [icon] }),
          el('strong', { text: title }),
          el('span', { className: 'coop-muted', text: desc }),
        ],
      });

    root.replaceChildren(
      el('header', {
        className: 'coop-topbar crayon-frame',
        children: [
          el('button', { className: 'coop-btn coop-back', text: `← ${opts.backLabel}`, onClick: () => { stopGame(); opts.onBack(); } }),
          el('h1', { text: 'Mia & Zoe Team Hub' }),
          el('span', {
            className: `coop-pill${dailyReady ? ' is-ready' : ''}`,
            text: dailyReady
              ? `☀️ ${dailyReady} new game${dailyReady > 1 ? 's' : ''} today`
              : '✓ Today’s games are done. New ones come tomorrow!',
          }),
        ],
      }),
      el('div', { className: 'coop-heroes', children: [heroCard(opts.mia, 'mia'), el('span', { className: 'coop-heart', text: '💞' }), heroCard(opts.zoe, 'zoe')] }),
      goalBar,
      el('div', {
        className: 'coop-modes',
        children: [
          modeCard('bridgeDash', '🌉', t('dockBossTitle'), BRIDGE),
          modeCard('picnicExpress', basketPicture(), 'Island Picnic Express', 'Share your trays and fill picnic baskets as a team.'),
        ],
      }),
      cheerCard()
    );
  }

  function cheerCard(): HTMLElement {
    let fromMia = true;
    let sticker = STICKERS[0];
    let message = MESSAGES[0];

    const dirBtn = el('button', { className: 'coop-btn coop-dir' });
    const paintDir = () => {
      const [a, b] = fromMia ? [opts.mia.name, opts.zoe.name] : [opts.zoe.name, opts.mia.name];
      dirBtn.textContent = `${fromMia ? '●' : '◆'} ${a} → ${b} ${fromMia ? '◆' : '●'}  ⇄`;
      dirBtn.className = `coop-btn coop-dir ${fromMia ? 'coop-mia' : 'coop-zoe'}`;
    };
    dirBtn.addEventListener('click', () => {
      fromMia = !fromMia;
      paintDir();
      playSfx('click', opts.muted);
    });
    paintDir();

    const pickRow = (items: string[], current: () => string, set: (v: string) => void, cls: string) => {
      const row = el('div', { className: `coop-pick-row ${cls}` });
      const paint = () => row.querySelectorAll('button').forEach((b) => b.classList.toggle('is-picked', b.dataset.v === current()));
      for (const v of items) {
        const b = el('button', { className: 'coop-pick', text: v, attrs: { 'data-v': v }, onClick: () => { set(v); paint(); playSfx('click', opts.muted); } });
        row.append(b);
      }
      paint();
      return row;
    };

    const recent = el('ul', { className: 'coop-cheer-list' });
    const paintRecent = () => {
      const last = coop.cheers.slice(-3).reverse();
      recent.replaceChildren(
        ...(last.length
          ? last.map((c) => el('li', { text: `${c.sticker} ${nameOf(c.from)} → ${nameOf(c.to)}: “${c.message}”` }))
          : [el('li', { className: 'coop-muted', text: 'No cheers yet — send the first one!' })])
      );
    };
    paintRecent();

    const send = el('button', {
      className: 'coop-btn coop-send',
      text: '💌 Send Cheer',
      onClick: () => {
        const from = fromMia ? opts.mia.heroId : opts.zoe.heroId;
        const to = fromMia ? opts.zoe.heroId : opts.mia.heroId;
        coop = opts.onSendCheer(from, to, sticker, message);
        playNote(784, 0.18, 'triangle', opts.muted);
        later(() => playNote(1047, 0.22, 'triangle', opts.muted), 140);
        paintRecent();
        toast(`${sticker} Cheer sent to ${nameOf(to)}!`);
      },
    });

    return el('section', {
      className: 'coop-card crayon-frame coop-cheer',
      children: [
        el('h2', { text: '💌 Send a Sister Cheer' }),
        dirBtn,
        pickRow(STICKERS, () => sticker, (v) => (sticker = v), 'is-stickers'),
        pickRow(MESSAGES, () => message, (v) => (message = v), 'is-messages'),
        send,
        el('h3', { text: 'Latest cheers' }),
        recent,
      ],
    });
  }

  function toast(text: string): void {
    const t = el('div', { className: 'coop-toast', text, attrs: { role: 'status' } });
    root.append(t);
    later(() => t.remove(), 2200);
  }

  function startGame(mode: CoopMode, slot: number): void {
    stopGame();
    last = [mode, slot];
    const date = todayKey();
    const key = `${mode} ${date} ${slot}`;
    starts[key] = (starts[key] ?? -1) + 1;
    playSfx('click', opts.muted);
    const gameOpts: CoopGameOptions = {
      mia: opts.mia,
      zoe: opts.zoe,
      muted: opts.muted,
      reducedMotion: opts.reducedMotion,
      questionsPool: opts.questionsPool,
      date,
      slot,
      replay: starts[key],
      onFinish: (result) => finish(result, date, slot),
      onExit: showHub,
    };
    activeGame = mode === 'bridgeDash' ? renderBridgeDash(gameOpts) : renderPicnicExpress(gameOpts);
    root.replaceChildren(activeGame.element);
  }

  function finish(result: CoopGameResult, date: string, slot: number): void {
    const { coins } = solveDaily(coop.daily[result.mode], date, slot);
    const payload: CoopCompletePayload = { ...result, date, slot, coinsEach: coins, xpEach: coins ? WIN_XP : 0 };
    coop = opts.onComplete(payload);
    stopGame();
    showSummary(payload);
  }

  function showSummary(p: CoopCompletePayload): void {
    playSfx('victory', opts.muted);
    const fives = { mia: false, zoe: false };
    const fiveMsg = el('p', { className: 'coop-five-msg', text: 'Both press your hand for a high five!' });
    const fiveBtn = (side: 'mia' | 'zoe', name: string) => {
      const b = el('button', {
        className: `coop-btn coop-five coop-${side}`,
        children: [badge(), ` 🙌 ${name}`],
        onClick: () => {
          fives[side] = true;
          b.classList.add('is-picked');
          playNote(side === 'mia' ? 659 : 880, 0.2, 'triangle', opts.muted);
          if (fives.mia && fives.zoe) {
            setDrawn(fiveMsg, '👏 HIGH FIVE! Best sister team ever!');
            root.querySelector('.coop-summary')?.classList.add('is-celebrate');
            playSfx('levelUp', opts.muted);
          }
        },
      });
      return b;
    };

    root.replaceChildren(
      el('section', {
        className: 'coop-card crayon-frame coop-summary',
        children: [
          el('h1', { text: '🌈 Team Adventure Complete!' }),
          el('div', {
            className: 'coop-heroes',
            children: [
              createHeroAvatar(opts.mia.heroId, 96, 'coop-hero-img', opts.mia.equipped),
              el('span', { className: 'coop-heart', text: '💞' }),
              createHeroAvatar(opts.zoe.heroId, 96, 'coop-hero-img', opts.zoe.equipped),
            ],
          }),
          el('p', { className: 'coop-summary-line', text: p.summaryLine }),
          el('p', { className: 'coop-summary-stars', text: `${'⭐'.repeat(p.sisterStarsEarned)}  +${p.sisterStarsEarned} sister star${p.sisterStarsEarned === 1 ? '' : 's'}!` }),
          p.teamComboMax >= 2 ? el('p', { className: 'coop-pill is-ready', text: `🏅 Team Combo ×${p.teamComboMax}` }) : null,
          el('p', {
            className: 'coop-muted',
            text: p.coinsEach > 0
              ? `🎁 +${p.coinsEach} coins & +${p.xpEach} XP for each of you! New games come tomorrow.`
              : 'Your sister stars count toward the Team Chest. New games come tomorrow.',
          }),
          fiveMsg,
          el('div', { className: 'coop-row', children: [fiveBtn('mia', opts.mia.name), fiveBtn('zoe', opts.zoe.name)] }),
          el('div', {
            className: 'coop-row',
            children: [
              el('button', { className: 'coop-btn', text: '🔁 Play again', onClick: () => startGame(...last) }),
              el('button', { className: 'coop-btn', text: '🌟 Today’s games', onClick: () => showDaily(last[0]) }),
              el('button', { className: 'coop-btn', text: '🏠 Team Hub', onClick: showHub }),
              el('button', { className: 'coop-btn coop-back', text: `← ${opts.backLabel}`, onClick: () => opts.onBack() }),
            ],
          }),
          el('p', { className: 'coop-muted', text: 'Great stopping point! Maybe tell a grown-up what you learned together. 🌞' }),
        ],
      })
    );
  }

  if (opts.startWith) showDaily(opts.startWith);
  else showHub();

  return {
    element: root,
    cleanup: () => {
      stopGame();
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    },
  };
}
