import './coop.css';
import { playNote, playSfx, stopSpeech } from '../audio';
import { createHeroAvatar, el } from '../ui/dom';
import type { CoopProgress, HeroId } from '../types';
import { renderBridgeDash } from './bridgeDash';
import { renderPicnicExpress } from './picnicExpress';
import type {
  CoopCompletePayload,
  CoopGameOptions,
  CoopGameResult,
  CoopHeroSnapshot,
  CoopHubOptions,
  CoopMode,
  CoopView,
} from './types';

const DAILY_COINS = 25;
const DAILY_XP = 20;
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
    className: `coop-hero-card coop-${side}`,
    children: [
      createHeroAvatar(hero.heroId, 112, 'coop-hero-img', hero.equipped),
      el('div', {
        className: 'coop-hero-name',
        children: [
          el('span', { className: 'coop-badge-shape', text: side === 'mia' ? '●' : '◆', attrs: { 'aria-hidden': 'true' } }),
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
  let lastMode: CoopMode = 'bridgeDash';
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

  function showHub(): void {
    stopGame();
    const today = todayKey();
    const dailyReady = coop.lastDailyCoopDate !== today;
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
      className: 'coop-card coop-goal',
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

    const modeCard = (mode: CoopMode, icon: string, title: string, desc: string) =>
      el('button', {
        className: `coop-mode-card coop-mode-${mode}`,
        onClick: () => startGame(mode),
        children: [
          el('span', { className: 'coop-mode-icon', text: icon }),
          el('strong', { text: title }),
          el('span', { className: 'coop-muted', text: desc }),
        ],
      });

    root.replaceChildren(
      el('header', {
        className: 'coop-topbar',
        children: [
          el('button', { className: 'coop-btn coop-back', text: '← Back to Islands', onClick: () => { stopGame(); opts.onBack(); } }),
          el('h1', { text: 'Mia & Zoe Team Hub' }),
          el('span', {
            className: `coop-pill${dailyReady ? ' is-ready' : ''}`,
            text: dailyReady
              ? `🎁 Daily bonus ready: +${DAILY_COINS} coins & +${DAILY_XP} XP each`
              : '✓ Daily bonus earned today — stars still count!',
          }),
        ],
      }),
      el('div', { className: 'coop-heroes', children: [heroCard(opts.mia, 'mia'), el('span', { className: 'coop-heart', text: '💞' }), heroCard(opts.zoe, 'zoe')] }),
      goalBar,
      el('div', {
        className: 'coop-modes',
        children: [
          modeCard('bridgeDash', '🌉', 'Twin-Hero Bridge Dash', 'Run side by side, answer gates together, and beam the Storm Boss!'),
          modeCard('picnicExpress', '🧺', 'Island Picnic Express', 'Share your trays and fill picnic baskets as a team.'),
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
      className: 'coop-card coop-cheer',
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

  function startGame(mode: CoopMode): void {
    stopGame();
    lastMode = mode;
    playSfx('click', opts.muted);
    const gameOpts: CoopGameOptions = {
      mia: opts.mia,
      zoe: opts.zoe,
      muted: opts.muted,
      reducedMotion: opts.reducedMotion,
      questionsPool: opts.questionsPool,
      onFinish: finish,
      onExit: showHub,
    };
    activeGame = mode === 'bridgeDash' ? renderBridgeDash(gameOpts) : renderPicnicExpress(gameOpts);
    root.replaceChildren(activeGame.element);
  }

  function finish(result: CoopGameResult): void {
    const daily = coop.lastDailyCoopDate !== todayKey();
    const payload: CoopCompletePayload = {
      ...result,
      coinsEach: daily ? DAILY_COINS : 0,
      xpEach: daily ? DAILY_XP : 0,
    };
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
        text: `${side === 'mia' ? '●' : '◆'} 🙌 ${name}`,
        onClick: () => {
          fives[side] = true;
          b.classList.add('is-picked');
          playNote(side === 'mia' ? 659 : 880, 0.2, 'triangle', opts.muted);
          if (fives.mia && fives.zoe) {
            fiveMsg.textContent = '👏 HIGH FIVE! Best sister team ever!';
            root.querySelector('.coop-summary')?.classList.add('is-celebrate');
            playSfx('levelUp', opts.muted);
          }
        },
      });
      return b;
    };

    root.replaceChildren(
      el('section', {
        className: 'coop-card coop-summary',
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
              ? `🎁 Daily team bonus: +${p.coinsEach} coins & +${p.xpEach} XP for each of you!`
              : 'Daily coins already earned today — your sister stars still count toward the Team Chest!',
          }),
          fiveMsg,
          el('div', { className: 'coop-row', children: [fiveBtn('mia', opts.mia.name), fiveBtn('zoe', opts.zoe.name)] }),
          el('div', {
            className: 'coop-row',
            children: [
              el('button', { className: 'coop-btn', text: '🔁 Play again', onClick: () => startGame(lastMode) }),
              el('button', { className: 'coop-btn', text: '🏠 Team Hub', onClick: showHub }),
              el('button', { className: 'coop-btn coop-back', text: '← Back to Islands', onClick: () => opts.onBack() }),
            ],
          }),
          el('p', { className: 'coop-muted', text: 'Great stopping point! Maybe tell a grown-up what you learned together. 🌞' }),
        ],
      })
    );
  }

  showHub();

  return {
    element: root,
    cleanup: () => {
      stopGame();
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    },
  };
}
