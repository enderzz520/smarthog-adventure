import { t } from '../i18n';
import { playNote, playSfx, speakQuestion, stopSpeech } from '../audio';
import { backdropFor } from '../biomes';
import { paintBackdrop } from '../game/backdropLayers';
import { layBoards } from '../game/pencilWorld';
import { drawHero as drawPuppet, poseAt, REST, type Pose } from '../heroPuppet';
import { cosmeticArtUrl, HERO_ANCHORS } from '../avatarArt';
import { itemArtUrl, SKIN_BY_ID } from '../rewards';
import { openNativeDialog, type DialogHandle } from '../ui/dialogs';
import { ART_ASSETS, drawnEl as el, el as plainEl, heroArt, setDrawn } from '../ui/dom';
import { drawIconsOn } from '../ui/icons';
import type { BiomeId, QuestionItem } from '../types';
import { dailyBridge, GATE_COUNT } from './daily';
import type { CoopGameOptions, CoopView, Sister } from './types';

/** Smallest scene; a wider or taller screen shows more around it */
const MIN_W = 960;
const MIN_H = 540;
/** Boards stand on posts this tall, so a stopped gate is above the heroes' heads */
const POST = 136;
/** A board never looks smaller than this, so its words can be read as soon as the question is there */
const READ_SCALE = 0.84;
const READ_DEPTH = 0.35;
const RISE_SECONDS = 0.6;
const FRAME = 46; // wood of the board pictures, in their own pixels
/** Place for the day's three runs: the picture and the roadside things of the islands */
const PLACES: BiomeId[] = ['lighthouse', 'meadow', 'volcano'];
const SCENE = './assets/pencil/scene/';
const PROPS = 6;
/** A run waits this long for its pictures, then starts on a plain sky */
const PICTURE_WAIT_MS = 8000;
const WALK_SECONDS = 1.6; // from the parked gate up to it, once both sisters are ready
const ORB_SECONDS = 3.4;
const GATE_STOP = 0.12; // gate halts just ahead of the heroes so signs stay readable
const INK = '#2b2d42';
const MIA_COLOR = '#3b82f6';
const ZOE_COLOR = '#f472b6';
const LANE_TINT: Record<Sister, string> = { mia: 'rgba(59,130,246,0.38)', zoe: 'rgba(244,114,182,0.46)' };
const PAPER_TINT: Record<Sister, string> = { mia: '#dbeafe', zoe: '#fce7f3' };
const SVG_ARROW = '<svg viewBox="0 0 64 48" aria-hidden="true"><path d="M4 24 28 4v11h32v18H28v11z" fill="#facc15" stroke="#2b2d42" stroke-width="4" stroke-linejoin="round"/></svg>';

/** The big arrow, pointing left; CSS turns the ones to the right */
function arrow(): HTMLElement {
  const box = el('span', { className: 'coop-arrow' });
  box.innerHTML = SVG_ARROW;
  return box;
}

/** Mia's blue circle or Zoe's pink diamond; the colour comes from the coop-mia or coop-zoe around it */
export const badge = () => el('span', { className: 'coop-badge-shape', attrs: { 'aria-hidden': 'true' } });

/** A question's own ➡️ or ⬅️ would argue with the big arrow that shows the lane */
const plainEmoji = (emoji = '') => emoji.replace(/[←→⬅➡◀▶👈👉]\uFE0F?/gu, '');

/** The biggest letters (at most `size`) that fit a space, broken into lines */
export function fitLabel(ctx: CanvasRenderingContext2D, text: string, room: number, height: number, size: number): { lines: string[]; size: number } {
  for (; ; size -= 1) {
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    const lines: string[] = [];
    // A line may also end after a hyphen, a plus or an underscore
    for (const part of text.match(/[^\s\-+_]*(?:[-+_]|\s+|$)/g) ?? []) {
      const longer = (lines[lines.length - 1] ?? '') + part;
      if (lines.length && ctx.measureText(longer.trimEnd()).width <= room) lines[lines.length - 1] = longer;
      else if (part) lines.push(part);
    }
    const fits = lines.length * size * 1.1 <= height && lines.every((l) => ctx.measureText(l.trimEnd()).width <= room);
    if (fits || size <= 8) return { lines: lines.map((l) => l.trimEnd()), size };
  }
}

const FALLBACK_QUESTIONS: QuestionItem[] = [
  { topicId: 'coop-add', prompt: 'What is 7 + 5?', left: '12', right: '11', correct: 'left', why: '7 + 3 makes 10, then 2 more makes 12.', emojiLeft: '', emojiRight: '' },
  { topicId: 'coop-sub', prompt: 'What is 15 − 6?', left: '8', right: '9', correct: 'right', why: '15 − 5 is 10, then take 1 more to get 9.', emojiLeft: '', emojiRight: '' },
  { topicId: 'coop-mul', prompt: 'What is 3 × 4?', left: '12', right: '7', correct: 'left', why: '3 groups of 4: 4, 8, 12.', emojiLeft: '', emojiRight: '' },
  { topicId: 'coop-shape', prompt: 'Which shape has 3 sides?', left: 'Square', right: 'Triangle', correct: 'right', why: 'Tri means three — a triangle has 3 sides.', emojiLeft: '🟦', emojiRight: '🔺' },
  { topicId: 'coop-sci', prompt: 'What do plants need to grow?', left: 'Sunlight', right: 'Candy', correct: 'left', why: 'Plants use sunlight, water and air to make food.', emojiLeft: '☀️', emojiRight: '🍬' },
  { topicId: 'coop-half', prompt: 'What is half of 10?', left: '4', right: '5', correct: 'right', why: '10 split into 2 equal parts gives 5 each.', emojiLeft: '', emojiRight: '' },
  { topicId: 'coop-even', prompt: 'Which number is even?', left: '8', right: '7', correct: 'left', why: 'Even numbers split into pairs: 8 is 4 pairs.', emojiLeft: '', emojiRight: '' },
];

interface Orb { owner: Sister; lane: 0 | 1; z: number; bounce: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }

const laneIdx = (who: Sister, lane: number) => (who === 'mia' ? lane : 2 + lane);

export function renderBridgeDash(o: CoopGameOptions): CoopView {
  const ac = new AbortController();
  const sig = { signal: ac.signal };
  let raf = 0;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  // ---------- scene size (fitCanvas) ----------
  let W = MIN_W;
  let H = MIN_H;
  let HORIZON = MIN_H * 0.34;
  let LANE_W = 170;
  let BOARD_H = 190;
  /** Bridge lane index 0..3: Mia owns 0-1, Zoe owns 2-3. Depth t: 0 = near heroes, 1 = horizon. */
  const proj = (idx: number, t: number): { x: number; y: number; s: number } => {
    const s = 1 - 0.78 * t;
    return { x: W / 2 + (idx - 1.5) * LANE_W * s, y: H - 46 - t * (H - 46 - HORIZON), s };
  };

  const today = dailyBridge(o.questionsPool, o.date, o.slot, o.replay);
  const questions = today.length === GATE_COUNT ? today : FALLBACK_QUESTIONS;

  // ---------- state ----------
  type Phase = 'gate' | 'walk' | 'feedback' | 'bossIntro' | 'boss' | 'won';
  let phase: Phase = 'gate';
  let gateIdx = 0;
  /** Seconds since the question came up, or since the walk to its gate began */
  let gateT = 0;
  let labels: Array<{ lines: string[]; size: number }> = [];
  const lane: Record<Sister, 0 | 1> = { mia: 0, zoe: 1 };
  /** Until she picks a lane, a sister stands between her two */
  const picked: Record<Sister, boolean> = { mia: false, zoe: false };
  const isReady: Record<Sister, boolean> = { mia: false, zoe: false };
  const drawLane: Record<Sister, number> = { mia: 0.5, zoe: 0.5 };
  let combo = 0;
  let comboMax = 0;
  let sisterCombos = 0;
  let charge = 0;
  let twinBeamT = 0;
  let megaBeamT = 0;
  let bossHp = 100;
  let orbs: Orb[] = [];
  let orbTimer = 1.2;
  let pads: Record<Sister, 0 | 1> | null = null;
  let padTimer = 2.5;
  let sparks: Spark[] = [];
  let calloutText = '';
  let calloutT = 0;
  let scroll = 0;
  let clock = 0;

  // ---------- art ----------
  const loadImg = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  const art = {
    mia: loadImg(heroArt(o.mia.heroId)),
    zoe: loadImg(heroArt(o.zoe.heroId)),
    boss: loadImg(ART_ASSETS.bossStormKing),
  };
  const petImg = (who: Sister) => {
    const id = o[who].petId;
    const src = id && (itemArtUrl(id) ?? cosmeticArtUrl(id));
    return src ? loadImg(src) : null;
  };
  const pets = { mia: petImg('mia'), zoe: petImg('zoe') };
  const place = PLACES[o.slot];
  const { file, horizon } = backdropFor(place);
  const scene = {
    backdrop: loadImg(`./assets/art/${file}.webp`),
    path: loadImg(`${SCENE}path.webp`),
    mia: loadImg(`${SCENE}gate-blue.webp`),
    zoe: loadImg(`${SCENE}gate-red.webp`),
    green: loadImg(`${SCENE}gate-green.webp`),
    amber: loadImg(`${SCENE}gate-amber.webp`),
  };
  const propImgs = [1, 2, 3, 4].map((i) => loadImg(`${SCENE}prop-${place}-${i}.webp`));
  const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;
  let backdrop: HTMLCanvasElement | null = null;
  let started = false;
  const start = () => { started = true; };
  // The hero pictures are drawn by the puppet; loading them here makes the run wait for them
  void Promise.allSettled([...Object.values(scene), ...propImgs, art.mia, art.zoe].map((img) => img.decode())).then(start);
  later(start, PICTURE_WAIT_MS);

  // ---------- DOM ----------
  const promptEl = el('div', { className: 'coop-q-prompt' });
  const answersEl = el('div', { className: 'coop-q-answers' });
  const tipEl = el('div', { className: 'coop-q-tip' });
  const readBtn = el('button', {
    className: 'coop-btn coop-read',
    text: '🔊 Read Aloud',
    onClick: () => {
      const q = questions[gateIdx];
      if (q && isQuestion()) speakQuestion({ age: 7, prompt: q.prompt, left: q.left, right: q.right, muted: o.muted });
    },
  });
  const nextBtn = el('button', { className: 'coop-btn coop-next', text: 'Next gate ▶', onClick: () => advance() });
  nextBtn.hidden = true;
  const progressEl = el('span', { className: 'coop-pill' });

  const canvas = el('canvas', { className: 'coop-canvas', attrs: { 'aria-label': t('dockBossTitle') } });
  const ctx = canvas.getContext('2d')!;
  drawIconsOn(ctx);
  /** Answers keep their own emoji: they are part of the question */
  const plainText = (text: string, x: number, y: number) => CanvasRenderingContext2D.prototype.fillText.call(ctx, text, x, y);
  const plainWidth = (text: string) => CanvasRenderingContext2D.prototype.measureText.call(ctx, text).width;

  /** The scene fills its box in any shape: upright shows more bridge, wide shows more island */
  function fitCanvas(): void {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    const scale = Math.min(clientWidth / MIN_W, clientHeight / MIN_H);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); // as sharp as the islands
    W = clientWidth / scale;
    H = clientHeight / scale;
    HORIZON = H * 0.34;
    LANE_W = Math.min(235, W * 0.225);
    BOARD_H = Math.min(230, H * 0.36);
    if (questions[gateIdx]) fitLabels();
    canvas.width = Math.round(clientWidth * dpr);
    canvas.height = Math.round(clientHeight * dpr);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    backdrop = null;
  }
  const sizes = new ResizeObserver(fitCanvas);
  sizes.observe(canvas);

  const moveBtn = (who: Sister, dir: -1 | 1) => {
    const b = el('button', {
      className: `coop-btn coop-move coop-${who}${dir < 0 ? '' : ' is-right'}`,
    });
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); setLane(who, dir < 0 ? 0 : 1); }, sig);
    return b;
  };

  /** One sister's lane buttons with the answer each stands for, her name with her next step, and her Ready button */
  const control = (who: Sister, laneKeys: string, readyKey: string) => {
    const state = el('span', { className: 'coop-state', attrs: { role: 'status' } });
    const ready = el('button', { className: `coop-btn coop-ready coop-${who}`, attrs: { 'aria-label': `${o[who].name} ready` } });
    ready.addEventListener('pointerdown', (e) => { e.preventDefault(); setReady(who); }, sig);
    const moves = [moveBtn(who, -1), moveBtn(who, 1)];
    const name = el('span', { className: 'coop-who', children: [el('span', { children: [badge(), ` ${o[who].name}`, el('span', { className: 'coop-keys', text: `  (${laneKeys})` })] }), state] });
    const box = el('div', { className: `coop-ctrl coop-${who}`, children: [moves[0], name, moves[1], ready] });
    /** A new question, or none: then the buttons only steer */
    const fill = (q?: QuestionItem) => {
      box.classList.toggle('is-asking', Boolean(q));
      moves.forEach((b, side) => {
        const [text, emoji] = !q ? ['', ''] : side === 0 ? [q.left, q.emojiLeft] : [q.right, q.emojiRight];
        const mark = q ? plainEl('span', { className: 'coop-move-pic', text: plainEmoji(emoji) }) : badge();
        b.replaceChildren(...(side === 0 ? [arrow(), mark] : [mark, arrow()]), ...(q ? [answerWords(text)] : []));
        b.setAttribute('aria-label', `${o[who].name} ${side === 0 ? 'left' : 'right'}${q ? `: ${text}` : ''}`);
      });
    };
    const update = () => {
      const asking = isQuestion();
      moves.forEach((b, side) => b.classList.toggle('is-picked', asking && picked[who] && lane[who] === side));
      ready.hidden = state.hidden = !asking;
      ready.disabled = !picked[who];
      ready.classList.toggle('is-next', picked[who] && !isReady[who]);
      ready.classList.toggle('is-ready', isReady[who]);
      ready.setAttribute('aria-pressed', String(isReady[who]));
      ready.replaceChildren(badge(), isReady[who] ? ' Ready ✓' : ' Ready', el('span', { className: 'coop-keys', text: `  (${readyKey})` }));
      state.textContent = isReady[who] ? 'is ready!' : picked[who] ? 'Now press Ready!' : '1. Pick your lane';
    };
    return { box, fill, update };
  };
  const controls = [control('mia', 'A / D', 'W'), control('zoe', '← / →', '↑')];
  const updateControls = () => {
    controls.forEach((c) => c.update());
    if (phase !== 'gate' && phase !== 'walk') return; // the answer or the Boss has the cards and the line below them
    [...answersEl.children].forEach((card, side) => {
      const here = (['mia', 'zoe'] as Sister[]).filter((who) => picked[who] && lane[who] === side);
      card.classList.toggle('is-picked', here.length > 0);
      card.querySelector('.coop-ans-who')!.replaceChildren(...here.map((who) => el('span', { className: `coop-${who}`, children: [badge()] })));
    });
    const waiting = isReady.mia !== isReady.zoe;
    tipEl.classList.toggle('is-waiting', isReady.mia || isReady.zoe);
    const [done, other] = isReady.mia ? [o.mia, o.zoe] : [o.zoe, o.mia];
    setDrawn(tipEl, waiting ? `${done.name} is ready! ${other.name}, take your time.` : isReady.mia ? 'Both ready! Here we go!' : 'Pick a lane of your own colour, then press Ready. Talk it over! 💬');
  };

  const element = el('div', {
    className: 'coop-game coop-bridge',
    children: [
      el('header', {
        className: 'coop-topbar crayon-frame',
        children: [
          el('button', { className: 'coop-btn coop-back', text: '← Back', onClick: () => o.onExit() }),
          el('h1', { text: `🌉 ${t('dockBossTitle')}` }),
          progressEl,
        ],
      }),
      el('div', { className: 'coop-card crayon-frame coop-q', children: [el('div', { className: 'coop-q-main', children: [promptEl, answersEl, tipEl] }), el('div', { className: 'coop-q-side', children: [readBtn, nextBtn] })] }),
      el('div', { className: 'coop-canvas-wrap crayon-frame', children: [canvas] }),
      el('div', { className: 'coop-controls', children: controls.map((c) => c.box) }),
    ],
  });

  function isQuestion(): boolean {
    return phase === 'gate' || phase === 'walk' || phase === 'feedback';
  }

  function setLane(who: Sister, l: 0 | 1): void {
    if (phase === 'walk' || phase === 'feedback') return;
    if (lane[who] === l && picked[who]) return;
    lane[who] = l;
    picked[who] = true;
    isReady[who] = false;
    updateControls();
    playNote(who === 'mia' ? 523 : 659, 0.08, 'triangle', o.muted);
  }

  function setReady(who: Sister): void {
    if (phase !== 'gate' || !picked[who] || isReady[who]) return;
    isReady[who] = true;
    updateControls();
    playNote(who === 'mia' ? 784 : 988, 0.12, 'triangle', o.muted);
  }

  // ---------- input: split keyboard ----------
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'a') setLane('mia', 0);
    else if (k === 'd') setLane('mia', 1);
    else if (k === 'w') setReady('mia');
    else if (e.key === 'ArrowUp') setReady('zoe');
    else if (e.key === 'ArrowLeft') setLane('zoe', 0);
    else if (e.key === 'ArrowRight') setLane('zoe', 1);
    else if ((e.key === 'Enter' || e.key === ' ') && !nextBtn.hidden) advance();
    else return;
    e.preventDefault();
  }, sig);

  // ---------- input: multi-touch zones (each pointerId sticks to one sister) ----------
  const owners = new Map<number, Sister>();
  const canvasX = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return ((e.clientX - r.left) / Math.max(1, r.width)) * W;
  };
  const steer = (who: Sister, x: number) => setLane(who, who === 'mia' ? (x < proj(0.5, 0).x ? 0 : 1) : x < proj(2.5, 0).x ? 0 : 1);
  canvas.addEventListener('pointerdown', (e) => {
    const x = canvasX(e);
    const who: Sister = x < W / 2 ? 'mia' : 'zoe';
    owners.set(e.pointerId, who);
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    steer(who, x);
  }, sig);
  canvas.addEventListener('pointermove', (e) => {
    const who = owners.get(e.pointerId);
    if (who) steer(who, canvasX(e));
  }, sig);
  const release = (e: PointerEvent) => owners.delete(e.pointerId);
  canvas.addEventListener('pointerup', release, sig);
  canvas.addEventListener('pointercancel', release, sig);

  // ---------- flow ----------
  /** An answer beside a big arrow to its lane */
  function answerCard(side: 'left' | 'right', emoji: string, text: string): HTMLElement {
    const words = plainEl('span', { text: `${plainEmoji(emoji)} ${text}`.trim() });
    const who = el('span', { className: 'coop-ans-who' });
    return el('span', { className: `coop-ans coop-ans-${side}`, attrs: { 'aria-label': `${side}: ${text}` }, children: side === 'left' ? [arrow(), words, who] : [words, arrow(), who] });
  }

  /** Long answers may also break after a plus or an underscore, as on the boards */
  function answerWords(text: string): HTMLElement {
    return plainEl('span', { className: 'coop-move-words', children: text.split(/(?<=[+_])/).flatMap((part) => [part, plainEl('wbr')]) });
  }

  /** Paper inside the wood of a board */
  const paper = () => ({ w: LANE_W * 0.98 - 26, h: BOARD_H - 26 });

  function fitLabels(): void {
    const q = questions[gateIdx];
    const { w, h } = paper();
    labels = [q.left, q.right].map((text) => fitLabel(ctx, text, w - 6, h - 44, 34));
  }

  function showQuestion(): void {
    const q = questions[gateIdx];
    fitLabels();
    progressEl.textContent = `Gate ${gateIdx + 1} / ${GATE_COUNT}`;
    promptEl.textContent = q.prompt;
    answersEl.replaceChildren(
      answerCard('left', q.emojiLeft, q.left),
      answerCard('right', q.emojiRight, q.right)
    );
    nextBtn.hidden = true;
    gateT = 0;
    phase = 'gate';
    owners.clear(); // a finger still on the bridge does not pick for the new question
    picked.mia = picked.zoe = isReady.mia = isReady.zoe = false;
    controls.forEach((c) => c.fill(q));
    updateControls();
  }

  function callout(text: string, secs = 2.2): void {
    calloutText = text;
    calloutT = secs;
  }

  function burst(x: number, y: number, color: string, n = 14): void {
    if (o.reducedMotion) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 80 + Math.random() * 160;
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.9, color });
    }
  }

  function resolveGate(): void {
    const q = questions[gateIdx];
    const right = q.correct === 'left' ? 0 : 1;
    const miaOk = lane.mia === right;
    const zoeOk = lane.zoe === right;
    const answer = right === 0 ? q.left : q.right;
    tipEl.classList.remove('is-waiting');
    if (miaOk && zoeOk) {
      combo++;
      sisterCombos++;
      comboMax = Math.max(comboMax, combo);
      charge += 2;
      twinBeamT = 1.4;
      callout('💖 SISTER COMBO! High five! 🙌');
      playSfx('correct', o.muted);
      later(() => playNote(1047, 0.25, 'triangle', o.muted), 180);
      burst(W / 2, H - 120, '#facc15', 24);
      tipEl.textContent = `Both right: “${answer}”! ${q.why}`;
    } else if (miaOk || zoeOk) {
      combo = 0;
      charge += 1;
      const hero = miaOk ? o.mia.name : o.zoe.name;
      callout(`🛡️ Great shield, ${hero}! Team keeps going!`);
      playSfx('spark', o.muted);
      tipEl.textContent = `The answer is “${answer}”. ${q.why}`;
    } else {
      combo = 0;
      callout('✨ Sparkle bounce! Let’s learn it together.');
      playSfx('gentle', o.muted);
      tipEl.textContent = `The answer is “${answer}”. ${q.why}`;
    }
    phase = 'feedback';
    nextBtn.textContent = gateIdx + 1 < GATE_COUNT ? 'Next gate ▶' : 'Next ▶';
    nextBtn.hidden = false;
  }

  function advance(): void {
    stopSpeech();
    playSfx('click', o.muted);
    if (phase === 'feedback') {
      gateIdx++;
      if (gateIdx < GATE_COUNT) return showQuestion();
      phase = 'bossIntro';
      controls.forEach((c) => c.fill());
      updateControls();
      progressEl.textContent = 'Boss Finale';
      setDrawn(promptEl, '⛈️ Twin-Shield Boss!');
      answersEl.replaceChildren(
        el('span', { className: 'coop-ans coop-mia', children: [badge(), ` ${o.mia.name} blocks Blue Circles`] }),
        el('span', { className: 'coop-ans coop-zoe', children: [badge(), ` ${o.zoe.name} blocks Pink Diamonds`] })
      );
      setDrawn(tipEl, 'When ⭐ pads light up, BOTH stand on your star for a 🌈 SISTER MEGA-BEAM!');
      nextBtn.textContent = 'Let’s go! ▶';
      playSfx('bossWarn', o.muted);
    } else if (phase === 'bossIntro') {
      phase = 'boss';
      nextBtn.hidden = true;
    }
  }

  function updateBoss(dt: number): void {
    orbTimer -= dt;
    if (orbTimer <= 0 && megaBeamT <= 0) {
      orbTimer = 1.6 + Math.random() * 0.8;
      orbs.push({ owner: Math.random() < 0.5 ? 'mia' : 'zoe', lane: Math.random() < 0.5 ? 0 : 1, z: 1, bounce: 0 });
    }
    for (const orb of orbs) {
      if (orb.bounce > 0) {
        orb.bounce -= dt;
        if (orb.bounce <= 0) orb.z = -1;
        continue;
      }
      orb.z -= dt / ORB_SECONDS;
      if (orb.z <= 0.06) {
        orb.z = 0.06;
        if (lane[orb.owner] === orb.lane) {
          const p = proj(laneIdx(orb.owner, orb.lane), 0.06);
          bossHp -= 4;
          charge += 0.5;
          playNote(orb.owner === 'mia' ? 784 : 988, 0.12, 'triangle', o.muted);
          burst(p.x, p.y - 40, orb.owner === 'mia' ? MIA_COLOR : ZOE_COLOR, 10);
          orb.z = -1;
        } else {
          orb.bounce = 0.5; // harmless sparkle bounce, no penalty
          playSfx('tickle', o.muted);
        }
      }
    }
    orbs = orbs.filter((b) => b.z >= 0);

    if (!pads && megaBeamT <= 0) {
      padTimer -= dt;
      if (padTimer <= 0) {
        pads = { mia: Math.random() < 0.5 ? 0 : 1, zoe: Math.random() < 0.5 ? 0 : 1 };
        callout('⭐ Star pads are glowing! Stand on them together!', 2.6);
        playSfx('shield', o.muted);
      }
    } else if (pads && lane.mia === pads.mia && lane.zoe === pads.zoe) {
      pads = null;
      padTimer = 4;
      megaBeamT = 1.3;
      const dmg = 22 + Math.min(14, Math.round(charge));
      bossHp -= dmg;
      charge = 0;
      callout('🌈 SISTER MEGA-BEAM!');
      playSfx('bossHit', o.muted);
      burst(W / 2, HORIZON + 30, '#a78bfa', 30);
    }
    if (bossHp <= 0) {
      bossHp = 0;
      phase = 'won';
      orbs = [];
      pads = null;
      callout('🏆 You beat the Storm Boss together!', 3);
      playSfx('victory', o.muted);
      later(() => {
        const stars = 1 + (sisterCombos >= 2 ? 1 : 0) + (sisterCombos >= 4 ? 1 : 0);
        o.onFinish({
          mode: 'bridgeDash',
          sisterStarsEarned: stars,
          teamComboMax: comboMax,
          summaryLine: `${o.mia.name} & ${o.zoe.name} crossed ${GATE_COUNT} gates with ${sisterCombos} Sister Combo${sisterCombos === 1 ? '' : 's'} and beat the Storm Boss together!`,
        });
      }, 2000);
    }
  }

  // ---------- drawing ----------
  function drawBridge(): void {
    if (!backdrop && ready(scene.backdrop)) {
      const k = canvas.width / W;
      backdrop = paintBackdrop(scene.backdrop, horizon, canvas.width, canvas.height, HORIZON * k);
    }
    if (backdrop) ctx.drawImage(backdrop, 0, 0, W, H);
    else {
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(0, 0, W, HORIZON);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, HORIZON, W, H - HORIZON);
    }
    // bridge deck: runs on below the heroes to the lower edge
    const edge = (y: number) => 2 * LANE_W * (1 - 0.78 * ((H - 46 - y) / (H - 46 - HORIZON)));
    const [top, bottom] = [edge(HORIZON), edge(H)];
    if (ready(scene.path)) {
      // In real pixels: strips that end between two pixels would leave light lines
      const k = canvas.width / W;
      const y0 = Math.round(HORIZON * k);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      layBoards(ctx, scene.path, canvas.width / 2, y0, canvas.height - y0, top * k, bottom * k, scroll);
      ctx.restore();
    } else {
      ctx.fillStyle = '#fcd9a5';
      ctx.beginPath();
      ctx.moveTo(W / 2 - top, HORIZON); ctx.lineTo(W / 2 + top, HORIZON); ctx.lineTo(W / 2 + bottom, H); ctx.lineTo(W / 2 - bottom, H);
      ctx.fill();
    }
    // track tints & center divider
    for (const who of ['mia', 'zoe'] as Sister[]) {
      const a = proj(laneIdx(who, 0) - 0.5, 0), b = proj(laneIdx(who, 1) + 0.5, 0);
      const c = proj(laneIdx(who, 1) + 0.5, 1), d = proj(laneIdx(who, 0) - 0.5, 1);
      ctx.fillStyle = LANE_TINT[who];
      ctx.beginPath(); ctx.moveTo(a.x, H); ctx.lineTo(b.x, H); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    }
    const m0 = proj(1.5, 0), m1 = proj(1.5, 1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(m0.x, H); ctx.lineTo(m1.x, m1.y); ctx.stroke();
    ctx.setLineDash([]);
    // roadside things, far ones first
    const props = propImgs.map((_, i) => i).concat([0, 1]).slice(0, PROPS).map((pic, i) => ({ pic, i, z: (i / PROPS + scroll) % 1 }));
    for (const { pic, i, z } of props.sort((p, q) => p.z - q.z)) {
      const img = propImgs[pic];
      if (!ready(img)) continue;
      const near = Math.pow(z, 1.75); // as the boards move
      const y = HORIZON + near * (H - HORIZON);
      const h = 170 * (0.22 + 0.98 * near);
      const w = (h * img.naturalWidth) / img.naturalHeight;
      const x = W / 2 + (i % 2 ? 1 : -1) * (edge(y) * (1.3 + (i % 3) * 0.12) + w / 2);
      ctx.globalAlpha = Math.min(1, z * 9);
      ctx.drawImage(img, x - w / 2, y - h * 0.97, w, h);
    }
    ctx.globalAlpha = 1;
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  /** Rises from the horizon to reading distance and waits there; walks up to the heroes once both are ready */
  function gateDepth(): number {
    if (phase === 'gate') return o.reducedMotion ? READ_DEPTH : 1 - (1 - READ_DEPTH) * Math.min(1, gateT / RISE_SECONDS);
    if (phase === 'walk') return READ_DEPTH - (READ_DEPTH - GATE_STOP) * Math.min(1, gateT / WALK_SECONDS);
    return GATE_STOP;
  }

  /** A board picture in nine parts, so the wood stays thin at any shape */
  function drawBoard(img: HTMLImageElement, x: number, y: number, w: number, h: number, wood: number): void {
    const [iw, ih] = [img.naturalWidth, img.naturalHeight];
    const cut = (size: number, at: number, len: number) => [[0, FRAME, at, wood], [FRAME, size - 2 * FRAME, at + wood, len - 2 * wood], [size - FRAME, FRAME, at + len - wood, wood]];
    for (const [sx, sw, dx, dw] of cut(iw, x, w)) for (const [sy, sh, dy, dh] of cut(ih, y, h)) ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }

  function drawArrow(side: number, x: number, y: number, r: number): void {
    const d = side === 0 ? -1 : 1;
    ctx.beginPath();
    for (const [px, py] of [[1, 0], [0, -0.75], [0, -0.34], [-1, -0.34], [-1, 0.34], [0, 0.34], [0, 0.75]]) ctx.lineTo(x + d * px * r, y + py * r);
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.5, r * 0.14);
    ctx.lineJoin = 'round';
    ctx.fill(); ctx.stroke();
  }

  function drawGate(): void {
    const q = questions[gateIdx];
    if (!q) return;
    const t = gateDepth();
    const right = q.correct === 'left' ? 0 : 1;
    const reveal = phase === 'feedback';
    for (let idx = 0; idx < 4; idx++) {
      const side = idx % 2;
      const who: Sister = idx < 2 ? 'mia' : 'zoe';
      const p = proj(idx, t);
      // At reading distance a board is a little wider than its lane
      const s = t > READ_DEPTH ? p.s : Math.max(p.s, READ_SCALE);
      const cx = W / 2 + (idx - 1.5) * LANE_W * s;
      const w = LANE_W * 0.98 * s;
      const h = BOARD_H * s;
      const x = cx - w / 2;
      const y = p.y - POST * s - h;
      ctx.fillStyle = '#a9774a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(1, 2 * s);
      for (const post of [x + w * 0.1, x + w * 0.9 - 9 * s]) {
        ctx.fillRect(post, y + h * 0.9, 9 * s, POST * s + h * 0.1);
        ctx.strokeRect(post, y + h * 0.9, 9 * s, POST * s + h * 0.1);
      }
      const wood = 13 * s;
      const board = scene[reveal ? (side === right ? 'green' : 'amber') : who];
      if (ready(board)) drawBoard(board, x, y, w, h, wood);
      else {
        ctx.fillStyle = INK;
        roundRect(x, y, w, h, 12 * s);
        ctx.fill();
      }
      ctx.fillStyle = reveal ? (side === right ? '#dcfce7' : '#fef3c7') : PAPER_TINT[who];
      ctx.fillRect(x + wood, y + wood, w - 2 * wood, h - 2 * wood);
      // arrow and picture on top, the words below them
      const emoji = plainEmoji(side === 0 ? q.emojiLeft : q.emojiRight);
      const d = side === 0 ? -1 : 1;
      const top = y + wood + 23 * s;
      // A row too wide for the paper gets smaller; the two sit in the middle together, 8 apart
      ctx.font = `${32 * s}px system-ui, sans-serif`;
      const wide = plainWidth(emoji);
      const row = Math.min(wide, w - 2 * wood - 64 * s);
      if (row < wide) ctx.font = `${(32 * s * row) / wide}px system-ui, sans-serif`;
      drawArrow(side, cx + (emoji ? (d * (row + 8 * s)) / 2 : 0), top, 20 * s);
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (emoji) plainText(emoji, cx - d * 24 * s, top);
      const { lines, size } = labels[side];
      ctx.font = `700 ${size * s}px system-ui, sans-serif`;
      const middle = (top + 18 * s + y + h - wood) / 2;
      lines.forEach((line, n) => plainText(line, cx, middle + (n - (lines.length - 1) / 2) * size * 1.1 * s));
    }
    if (phase === 'gate' && picked.mia && picked.zoe && lane.mia !== lane.zoe) {
      const pulse = o.reducedMotion ? 1 : 1 + Math.sin(clock * 6) * 0.06;
      ctx.save();
      ctx.translate(W / 2, 60);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#fffdf6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(-120, -26, 240, 52, 26);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '700 24px system-ui, sans-serif';
      ctx.fillText('Talk it over! 💬', 0, 2);
      ctx.restore();
    }
  }

  function drawShape(who: Sister, x: number, y: number, r: number): void {
    ctx.fillStyle = who === 'mia' ? MIA_COLOR : ZOE_COLOR;
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2, r * 0.18);
    ctx.beginPath();
    if (who === 'mia') ctx.arc(x, y, r, 0, Math.PI * 2);
    else { ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r, y); ctx.closePath(); }
    ctx.fill(); ctx.stroke();
  }

  function drawStar(x: number, y: number, r: number): void {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.fill(); ctx.stroke();
  }

  /** Standing at a gate: breathing, no steps */
  const waiting = (t: number): Pose => ({ ...REST, stretch: 1 + Math.sin(t * 2.2) * 0.012, head: Math.sin(t * 1.1) * 2.5, cape: Math.sin(t * 1.6) * 3 });

  /** Trots beside its hero, in the same place as in the island runs */
  function drawPet(who: Sister, x: number, footY: number, height: number): void {
    const img = pets[who];
    if (!img || !ready(img)) return;
    const a = HERO_ANCHORS[o[who].heroId].pet;
    const box = height / 100;
    const k = Math.min((a.w * box) / img.naturalWidth, (a.h * box) / img.naturalHeight) * o[who].petScale;
    const [w, h] = [img.naturalWidth * k, img.naturalHeight * k];
    const moving = phase === 'walk' || phase === 'boss' || phase === 'bossIntro';
    const hop = o.reducedMotion || !moving ? 0 : Math.abs(Math.sin(clock * 11 + 1)) * 6;
    ctx.drawImage(img, x + (a.x - 50) * box - w / 2, footY + (a.y - 92) * box - h / 2 - hop, w, h);
  }

  function drawHero(who: Sister): void {
    const p = proj(laneIdx(who, 0) + drawLane[who], 0);
    const { heroId, equipped } = o[who];
    // The same dressed puppet as in the island runs; the sisters are half a step apart
    const pose = o.reducedMotion || phase === 'feedback' ? REST : phase === 'gate' ? waiting(clock + (who === 'mia' ? 0 : 0.8)) : poseAt('run', clock + (who === 'mia' ? 0 : 0.12));
    ctx.fillStyle = 'rgba(43,45,66,0.2)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
    const at = { footX: p.x, footY: p.y, height: 118, skin: SKIN_BY_ID.get(equipped.skin) };
    if (!drawPuppet(ctx, heroId, equipped, pose, at)) drawShape(who, p.x, p.y - 50, 40);
    drawPet(who, p.x, p.y, at.height);
    ctx.fillStyle = INK;
    ctx.font = '700 23px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(who === 'mia' ? o.mia.name : o.zoe.name, p.x, p.y + 26);
    // Beside the name: hats need the room above the head
    drawShape(who, p.x - ctx.measureText(o[who].name).width / 2 - 18, p.y + 20, 11);
  }

  function rainbowLine(x1: number, y1: number, x2: number, y2: number, alpha: number): void {
    const colors = ['#f87171', '#fb923c', '#facc15', '#4ade80', '#60a5fa', '#a78bfa'];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    colors.forEach((c, i) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 7;
      const off = (i - 2.5) * 6;
      ctx.beginPath(); ctx.moveTo(x1 + off, y1); ctx.lineTo(x2 + off * 0.4, y2); ctx.stroke();
    });
    ctx.restore();
  }

  function drawBoss(): void {
    const cx = W / 2;
    const cy = HORIZON - 30;
    const img = art.boss;
    const sway = o.reducedMotion ? 0 : Math.sin(clock * 1.5) * 10;
    if (ready(img)) ctx.drawImage(img, cx - 74 + sway, cy - 103, 148, 163);
    else {
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx - 40 + sway, cy, 42, 0, Math.PI * 2); ctx.arc(cx + 30 + sway, cy - 8, 52, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '40px system-ui';
      ctx.fillText('⛈️', cx + sway, cy);
    }
    // HP bar
    ctx.fillStyle = '#fffdf6';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    roundRect(W - 250, 16, 230, 36, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a78bfa';
    roundRect(W - 246, 20, 222 * (bossHp / 100), 28, 14); ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Storm Boss', W - 135, 35);

    if (pads) {
      for (const who of ['mia', 'zoe'] as Sister[]) {
        const p = proj(laneIdx(who, pads[who]), 0.02);
        drawStar(p.x, p.y - 4, o.reducedMotion ? 30 : 30 + Math.sin(clock * 5) * 4);
      }
    }
    for (const orb of orbs) {
      const p = proj(laneIdx(orb.owner, orb.lane), orb.z);
      const lift = orb.bounce > 0 ? (0.5 - orb.bounce) * 180 : 0;
      ctx.globalAlpha = orb.bounce > 0 ? orb.bounce * 2 : 1;
      drawShape(orb.owner, p.x, p.y - 40 * p.s - lift, 24 * p.s);
      ctx.globalAlpha = 1;
    }
  }

  function draw(): void {
    drawBridge();
    if (phase === 'gate' || phase === 'feedback') drawGate();
    if (phase === 'boss' || phase === 'bossIntro' || phase === 'won') drawBoss();
    drawHero('mia');
    drawHero('zoe');
    const pm = proj(drawLane.mia, 0), pz = proj(2 + drawLane.zoe, 0);
    if (twinBeamT > 0) rainbowLine(pm.x, pm.y - 70, pz.x, pz.y - 70, Math.min(1, twinBeamT));
    if (megaBeamT > 0) {
      rainbowLine(pm.x, pm.y - 70, W / 2, HORIZON - 20, Math.min(1, megaBeamT));
      rainbowLine(pz.x, pz.y - 70, W / 2, HORIZON - 20, Math.min(1, megaBeamT));
    }
    for (const s of sparks) {
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(s.x, s.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (calloutT > 0 && calloutText) {
      ctx.font = '800 30px system-ui, sans-serif';
      const w = ctx.measureText(calloutText).width + 48;
      const y = phase === 'boss' || phase === 'won' ? HORIZON + 60 : 60; // below the Boss, above the boards
      ctx.fillStyle = '#fffdf6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(W / 2 - w / 2, y, w, 56, 28); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(calloutText, W / 2, y + 29);
    }
    // combo badge
    if (combo >= 2) {
      ctx.fillStyle = '#fce7f3';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      roundRect(16, 16, 250, 40, 20); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`💖 Team Combo ×${combo}`, 141, 37);
    }
  }

  /** Another app or a locked screen: the bridge waits until a sister taps Resume */
  let pause: DialogHandle | null = null;
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || phase === 'won' || pause) return;
    stopSpeech();
    pause = openNativeDialog({
      titleId: 'dialog-pause-title',
      titleText: t('pauseTitle'),
      className: 'dialog-pause',
      body: [el('button', { className: 'btn btn-primary btn-block', text: `▶ ${t('resume')}`, attrs: { type: 'button' }, onClick: () => pause?.close() })],
      onClose: () => (pause = null),
    });
  }, sig);

  let last = 0;
  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    raf = requestAnimationFrame(frame);
    if (pause) return;
    if (!started || !canvas.width) return;
    clock += dt;
    const ease = o.reducedMotion ? 1 : Math.min(1, dt * 14);
    for (const who of ['mia', 'zoe'] as Sister[]) drawLane[who] += ((picked[who] ? lane[who] : 0.5) - drawLane[who]) * ease;
    gateT += dt;
    if (phase === 'gate' && isReady.mia && isReady.zoe && gateT >= RISE_SECONDS) {
      phase = 'walk';
      gateT = 0;
    } else if (phase === 'walk' && gateT >= WALK_SECONDS) resolveGate();
    // The bridge stands still while a gate waits
    if (phase === 'walk' || phase === 'boss' || (phase === 'gate' && gateT < RISE_SECONDS)) scroll += dt * (o.reducedMotion ? 0.03 : 0.07);
    if (phase === 'boss') updateBoss(dt);
    twinBeamT = Math.max(0, twinBeamT - dt);
    megaBeamT = Math.max(0, megaBeamT - dt);
    calloutT = Math.max(0, calloutT - dt);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt; }
    sparks = sparks.filter((s) => s.life > 0);
    draw();
  }

  showQuestion();
  raf = requestAnimationFrame(frame);

  return {
    element,
    cleanup: () => {
      pause?.close();
      cancelAnimationFrame(raf);
      sizes.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      ac.abort();
      owners.clear();
      stopSpeech();
    },
  };
}
