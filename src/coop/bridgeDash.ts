import { playNote, playSfx, speakQuestion, stopSpeech } from '../audio';
import { ART_ASSETS, el } from '../ui/dom';
import type { QuestionItem } from '../types';
import type { CoopGameOptions, CoopView, Sister } from './types';

const W = 960;
const H = 540;
const HORIZON = 150;
const LANE_W = 170;
const GATE_COUNT = 6;
const GATE_SECONDS = 11; // slow reading-zone cruise
const ORB_SECONDS = 3.4;
const GATE_STOP = 0.12; // gate halts just ahead of the heroes so signs stay readable
const INK = '#2b2d42';
const MIA_COLOR = '#3b82f6';
const ZOE_COLOR = '#f472b6';

const FALLBACK_QUESTIONS: QuestionItem[] = [
  { topicId: 'coop-add', prompt: 'What is 7 + 5?', left: '12', right: '11', correct: 'left', why: '7 + 3 makes 10, then 2 more makes 12.', emojiLeft: '🍎', emojiRight: '🍐' },
  { topicId: 'coop-sub', prompt: 'What is 15 − 6?', left: '8', right: '9', correct: 'right', why: '15 − 5 is 10, then take 1 more to get 9.', emojiLeft: '🐟', emojiRight: '🐠' },
  { topicId: 'coop-mul', prompt: 'What is 3 × 4?', left: '12', right: '7', correct: 'left', why: '3 groups of 4: 4, 8, 12.', emojiLeft: '🍪', emojiRight: '🧁' },
  { topicId: 'coop-shape', prompt: 'Which shape has 3 sides?', left: 'Square', right: 'Triangle', correct: 'right', why: 'Tri means three — a triangle has 3 sides.', emojiLeft: '🟦', emojiRight: '🔺' },
  { topicId: 'coop-sci', prompt: 'What do plants need to grow?', left: 'Sunlight', right: 'Candy', correct: 'left', why: 'Plants use sunlight, water and air to make food.', emojiLeft: '☀️', emojiRight: '🍬' },
  { topicId: 'coop-half', prompt: 'What is half of 10?', left: '4', right: '5', correct: 'right', why: '10 split into 2 equal parts gives 5 each.', emojiLeft: '🍕', emojiRight: '🍰' },
  { topicId: 'coop-even', prompt: 'Which number is even?', left: '8', right: '7', correct: 'left', why: 'Even numbers split into pairs: 8 is 4 pairs.', emojiLeft: '🧦', emojiRight: '🧤' },
];

interface Orb { owner: Sister; lane: 0 | 1; z: number; bounce: number }
interface Spark { x: number; y: number; vx: number; vy: number; life: number; color: string }

function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Bridge lane index 0..3: Mia owns 0-1, Zoe owns 2-3. Depth t: 0 = near heroes, 1 = horizon. */
function proj(idx: number, t: number): { x: number; y: number; s: number } {
  const s = 1 - 0.78 * t;
  return { x: W / 2 + (idx - 1.5) * LANE_W * s, y: H - 46 - t * (H - 46 - HORIZON), s };
}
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

  const pool = o.questionsPool.filter((q) => q.prompt && q.left && q.right);
  const questions = shuffle(pool.length >= GATE_COUNT ? pool : [...pool, ...FALLBACK_QUESTIONS]).slice(0, GATE_COUNT);

  // ---------- state ----------
  type Phase = 'gate' | 'feedback' | 'bossIntro' | 'boss' | 'won';
  let phase: Phase = 'gate';
  let gateIdx = 0;
  let gateZ = 1;
  const lane: Record<Sister, 0 | 1> = { mia: 0, zoe: 1 };
  const drawLane: Record<Sister, number> = { mia: 0, zoe: 1 };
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
  let plank = 0;
  let clock = 0;

  // ---------- art ----------
  const loadImg = (src: string) => {
    const img = new Image();
    img.src = src;
    return img;
  };
  const art = {
    mia: loadImg(ART_ASSETS[o.mia.heroId] ?? ART_ASSETS.marble),
    zoe: loadImg(ART_ASSETS[o.zoe.heroId] ?? ART_ASSETS.smarthog),
    boss: loadImg(ART_ASSETS.bossStormKing),
  };
  const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

  // ---------- DOM ----------
  const promptEl = el('div', { className: 'coop-q-prompt' });
  const answersEl = el('div', { className: 'coop-q-answers' });
  const tipEl = el('div', { className: 'coop-q-tip' });
  const readBtn = el('button', {
    className: 'coop-btn coop-read',
    text: '🔊 Read Aloud',
    onClick: () => {
      const q = questions[gateIdx];
      if (q && (phase === 'gate' || phase === 'feedback')) speakQuestion({ age: 7, prompt: q.prompt, left: q.left, right: q.right, muted: o.muted });
    },
  });
  const nextBtn = el('button', { className: 'coop-btn coop-next', text: 'Ready! Next ▶', onClick: () => advance() });
  nextBtn.hidden = true;
  const progressEl = el('span', { className: 'coop-pill' });

  const canvas = el('canvas', { className: 'coop-canvas', attrs: { width: String(W), height: String(H), 'aria-label': 'Twin-Hero Bridge' } });
  const ctx = canvas.getContext('2d')!;

  const moveBtn = (who: Sister, dir: -1 | 1) => {
    const b = el('button', {
      className: `coop-btn coop-move coop-${who}`,
      text: `${who === 'mia' ? '●' : '◆'} ${dir < 0 ? '◀' : '▶'}`,
      attrs: { 'aria-label': `${who === 'mia' ? o.mia.name : o.zoe.name} ${dir < 0 ? 'left' : 'right'}` },
    });
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); setLane(who, dir < 0 ? 0 : 1); }, sig);
    return b;
  };

  const element = el('div', {
    className: 'coop-game coop-bridge',
    children: [
      el('header', {
        className: 'coop-topbar',
        children: [
          el('button', { className: 'coop-btn coop-back', text: '← Team Hub', onClick: () => o.onExit() }),
          el('h1', { text: '🌉 Twin-Hero Bridge Dash' }),
          progressEl,
        ],
      }),
      el('div', { className: 'coop-card coop-q', children: [el('div', { className: 'coop-q-main', children: [promptEl, answersEl, tipEl] }), el('div', { className: 'coop-q-side', children: [readBtn, nextBtn] })] }),
      el('div', { className: 'coop-canvas-wrap', children: [canvas] }),
      el('div', {
        className: 'coop-controls',
        children: [
          el('div', { className: 'coop-ctrl coop-mia', children: [moveBtn('mia', -1), el('span', { text: `● ${o.mia.name}  (A / D)` }), moveBtn('mia', 1)] }),
          el('div', { className: 'coop-ctrl coop-zoe', children: [moveBtn('zoe', -1), el('span', { text: `◆ ${o.zoe.name}  (← / →)` }), moveBtn('zoe', 1)] }),
        ],
      }),
    ],
  });

  function setLane(who: Sister, l: 0 | 1): void {
    if (lane[who] === l) return;
    lane[who] = l;
    playNote(who === 'mia' ? 523 : 659, 0.08, 'triangle', o.muted);
  }

  // ---------- input: split keyboard ----------
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'a') setLane('mia', 0);
    else if (k === 'd') setLane('mia', 1);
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
  function showQuestion(): void {
    const q = questions[gateIdx];
    progressEl.textContent = `Gate ${gateIdx + 1} / ${GATE_COUNT}`;
    promptEl.textContent = q.prompt;
    answersEl.replaceChildren(
      el('span', { className: 'coop-ans', text: `⬅ ${q.emojiLeft} ${q.left}` }),
      el('span', { className: 'coop-ans', text: `${q.emojiRight} ${q.right} ➡` })
    );
    tipEl.textContent = 'Each sister picks a side of her own track. Talk it over! 💬';
    nextBtn.hidden = true;
    gateZ = 1;
    phase = 'gate';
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
    nextBtn.hidden = false;
  }

  function advance(): void {
    stopSpeech();
    playSfx('click', o.muted);
    if (phase === 'feedback') {
      gateIdx++;
      if (gateIdx < GATE_COUNT) return showQuestion();
      phase = 'bossIntro';
      progressEl.textContent = 'Boss Finale';
      promptEl.textContent = '⛈️ Twin-Shield Boss!';
      answersEl.replaceChildren(
        el('span', { className: 'coop-ans coop-mia', text: `● ${o.mia.name} blocks Blue Circles` }),
        el('span', { className: 'coop-ans coop-zoe', text: `◆ ${o.zoe.name} blocks Pink Diamonds` })
      );
      tipEl.textContent = 'When ⭐ pads light up, BOTH stand on your star for a 🌈 SISTER MEGA-BEAM!';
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
    const sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 40);
    sky.addColorStop(0, '#7dd3fc');
    sky.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, HORIZON, W, H - HORIZON);
    // bridge deck
    const nl = proj(-0.5, 0), nr = proj(3.5, 0), fl = proj(-0.5, 1), fr = proj(3.5, 1);
    ctx.fillStyle = '#fcd9a5';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fl.x, fl.y); ctx.lineTo(fr.x, fr.y); ctx.lineTo(nr.x, H); ctx.lineTo(nl.x, H); ctx.closePath();
    ctx.fill(); ctx.stroke();
    // planks
    ctx.strokeStyle = 'rgba(43,45,66,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const t = ((i / 14 + plank) % 1);
      const a = proj(-0.5, t), b = proj(3.5, t);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // track tints & center divider
    for (const who of ['mia', 'zoe'] as Sister[]) {
      const a = proj(laneIdx(who, 0) - 0.5, 0), b = proj(laneIdx(who, 1) + 0.5, 0);
      const c = proj(laneIdx(who, 1) + 0.5, 1), d = proj(laneIdx(who, 0) - 0.5, 1);
      ctx.fillStyle = who === 'mia' ? 'rgba(59,130,246,0.12)' : 'rgba(244,114,182,0.14)';
      ctx.beginPath(); ctx.moveTo(a.x, H); ctx.lineTo(b.x, H); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    }
    const m0 = proj(1.5, 0), m1 = proj(1.5, 1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.beginPath(); ctx.moveTo(m0.x, H); ctx.lineTo(m1.x, m1.y); ctx.stroke();
    ctx.setLineDash([]);
  }

  function roundRect(x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawGate(): void {
    const q = questions[gateIdx];
    if (!q) return;
    const t = Math.max(0, gateZ);
    const right = q.correct === 'left' ? 0 : 1;
    for (let idx = 0; idx < 4; idx++) {
      const side = idx % 2;
      const p = proj(idx, t);
      const w = LANE_W * 0.9 * p.s;
      const h = 70 * p.s;
      const reveal = phase === 'feedback';
      ctx.fillStyle = reveal ? (side === right ? '#bbf7d0' : '#fef3c7') : '#fffdf6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = Math.max(2, 4 * p.s);
      roundRect(p.x - w / 2, p.y - h - 90 * p.s, w, h, 12 * p.s);
      ctx.fill(); ctx.stroke();
      const label = `${side === 0 ? q.emojiLeft : q.emojiRight} ${side === 0 ? q.left : q.right}`;
      let fs = 26 * p.s;
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      if (tw > w - 10) { fs *= (w - 10) / tw; ctx.font = `700 ${fs}px system-ui, sans-serif`; }
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, p.x, p.y - h / 2 - 90 * p.s);
      // posts
      ctx.fillStyle = '#a16207';
      ctx.fillRect(p.x - w / 2, p.y - 90 * p.s, 6 * p.s, 90 * p.s);
      ctx.fillRect(p.x + w / 2 - 6 * p.s, p.y - 90 * p.s, 6 * p.s, 90 * p.s);
    }
    if (phase === 'gate' && gateZ < 0.5 && lane.mia !== lane.zoe) {
      const pulse = o.reducedMotion ? 1 : 1 + Math.sin(clock * 6) * 0.06;
      ctx.save();
      ctx.translate(W / 2, HORIZON + 120);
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

  function drawHero(who: Sister): void {
    const p = proj(laneIdx(who, 0) + drawLane[who], 0);
    const bob = o.reducedMotion || phase === 'feedback' ? 0 : Math.abs(Math.sin(clock * 8 + (who === 'mia' ? 0 : 1))) * 6;
    ctx.fillStyle = 'rgba(43,45,66,0.2)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, 44, 12, 0, 0, Math.PI * 2); ctx.fill();
    const img = art[who];
    const size = 118;
    if (ready(img)) ctx.drawImage(img, p.x - size / 2, p.y - size - bob, size, size);
    else drawShape(who, p.x, p.y - 50 - bob, 40);
    drawShape(who, p.x, p.y - size - 18 - bob, 13);
    ctx.fillStyle = INK;
    ctx.font = '700 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(who === 'mia' ? o.mia.name : o.zoe.name, p.x, p.y + 26);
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
    if (ready(img)) ctx.drawImage(img, cx - 80 + sway, cy - 100, 160, 160);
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
    roundRect(W - 250, 16, 230, 30, 15); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#a78bfa';
    roundRect(W - 246, 20, 222 * (bossHp / 100), 22, 11); ctx.fill();
    ctx.fillStyle = INK;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Storm Boss', W - 135, 32);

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
      ctx.fillStyle = '#fffdf6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(W / 2 - w / 2, 60, w, 56, 28); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(calloutText, W / 2, 89);
    }
    // combo badge
    if (combo >= 2) {
      ctx.fillStyle = '#fce7f3';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      roundRect(16, 16, 190, 34, 17); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.font = '700 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`💖 Team Combo ×${combo}`, 111, 34);
    }
  }

  let last = 0;
  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    clock += dt;
    const ease = o.reducedMotion ? 1 : Math.min(1, dt * 14);
    drawLane.mia += (lane.mia - drawLane.mia) * ease;
    drawLane.zoe += (lane.zoe - drawLane.zoe) * ease;
    if (phase === 'gate') {
      gateZ -= dt / GATE_SECONDS;
      if (gateZ <= GATE_STOP) { gateZ = GATE_STOP; resolveGate(); }
    }
    if (phase === 'gate' || phase === 'boss') plank = (plank - dt * (o.reducedMotion ? 0.15 : 0.4) + 1) % 1;
    if (phase === 'boss') updateBoss(dt);
    twinBeamT = Math.max(0, twinBeamT - dt);
    megaBeamT = Math.max(0, megaBeamT - dt);
    calloutT = Math.max(0, calloutT - dt);
    for (const s of sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 260 * dt; s.life -= dt; }
    sparks = sparks.filter((s) => s.life > 0);
    draw();
    raf = requestAnimationFrame(frame);
  }

  showQuestion();
  raf = requestAnimationFrame(frame);

  return {
    element,
    cleanup: () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      ac.abort();
      owners.clear();
      stopSpeech();
    },
  };
}
