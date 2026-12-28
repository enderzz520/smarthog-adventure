export type SfxKind =
  | 'spark'
  | 'correct'
  | 'wrong'
  | 'gentle'
  | 'tickle'
  | 'bossHit'
  | 'victory'
  | 'click'
  | 'shell'
  | 'crab'
  | 'bird'
  | 'dolphin'
  | 'wave'
  | 'levelUp'
  | 'shield'
  | 'bossWarn'
  | 'enrage';

export interface SpeakQuestionOptions {
  age: number;
  topicId?: string;
  prompt: string;
  left?: string;
  right?: string;
  muted?: boolean;
  rateMultiplier?: number;
  onDone?: () => void;
}

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
let cachedVoice: SpeechSynthesisVoice | null = null;
let voiceListenerAttached = false;
let ttsAudio: HTMLAudioElement | null = null;
let voiceSpeaking = false;
let speechSeq = 0;
let audioUnlocked = false;
const SILENT_WAV =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function unlockAudio(): void {
  if (audioUnlocked || typeof window === 'undefined') return;
  audioUnlocked = true;
  getAudioContext();
  if (typeof Audio === 'undefined') return;
  if (!ttsAudio) {
    ttsAudio = new Audio();
    ttsAudio.preload = 'auto';
    ttsAudio.setAttribute('playsinline', '');
  }
  if (!voiceSpeaking) {
    const el = ttsAudio;
    el.muted = true;
    el.src = SILENT_WAV;
    const cleanup = () => {
      if (el.src === SILENT_WAV) {
        el.pause();
        el.muted = false;
      }
    };
    try {
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(cleanup, cleanup);
      } else {
        cleanup();
      }
    } catch {
      cleanup();
    }
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.6);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function tone(
  ctx: AudioContext,
  type: OscillatorType,
  freqStart: number,
  freqEnd: number,
  startOffset: number,
  duration: number,
  gainPeak: number
): void {
  const t0 = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, t0);
  if (freqEnd !== freqStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, freqEnd),
      t0 + duration
    );
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.018, duration * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function softNoise(
  ctx: AudioContext,
  centerFreq: number,
  q: number,
  duration: number,
  gainPeak: number
): void {
  const t0 = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(centerFreq, t0);
  filter.frequency.linearRampToValueAtTime(centerFreq * 0.6, t0 + duration);
  filter.Q.value = q;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(gainPeak, t0 + duration * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

export function playNote(
  freq: number,
  duration = 0.28,
  type: OscillatorType = 'triangle',
  muted = false
): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  tone(ctx, type, freq, freq, 0, duration, 0.14);
}

export function playSfx(kind: SfxKind, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (kind) {
    case 'spark':
      tone(ctx, 'sine', 760, 1120, 0, 0.08, 0.045);
      break;
    case 'correct':
      tone(ctx, 'triangle', 523.25, 523.25, 0, 0.12, 0.14);
      tone(ctx, 'triangle', 659.25, 659.25, 0.08, 0.12, 0.14);
      tone(ctx, 'triangle', 783.99, 783.99, 0.16, 0.14, 0.14);
      tone(ctx, 'sine', 1046.5, 1046.5, 0.24, 0.24, 0.15);
      break;
    case 'wrong':
      // Gentle playful boop — never harsh or scary
      tone(ctx, 'sine', 370, 310, 0, 0.15, 0.12);
      tone(ctx, 'sine', 295, 245, 0.13, 0.2, 0.1);
      break;
    case 'gentle':
      // Warm encouraging bell for Island 4
      tone(ctx, 'sine', 587.33, 587.33, 0, 0.16, 0.12);
      tone(ctx, 'sine', 783.99, 880, 0.11, 0.22, 0.11);
      break;
    case 'tickle':
      tone(ctx, 'sine', 540, 820, 0, 0.09, 0.11);
      tone(ctx, 'sine', 680, 1040, 0.07, 0.11, 0.11);
      break;
    case 'bossHit':
      tone(ctx, 'triangle', 420, 190, 0, 0.1, 0.13);
      tone(ctx, 'sine', 880, 1220, 0.03, 0.08, 0.07);
      break;
    case 'victory': {
      const notes = [523.25, 659.25, 783.99, 880, 1046.5];
      notes.forEach((n, i) => {
        tone(ctx, 'triangle', n, n, i * 0.09, i === notes.length - 1 ? 0.36 : 0.15, 0.14);
      });
      tone(ctx, 'sine', 523.25, 523.25, 0.36, 0.4, 0.09);
      tone(ctx, 'sine', 783.99, 783.99, 0.36, 0.4, 0.09);
      break;
    }
    case 'click':
      tone(ctx, 'triangle', 620, 740, 0, 0.055, 0.09);
      break;
    case 'shell':
      softNoise(ctx, 900, 3.5, 0.32, 0.08);
      tone(ctx, 'sine', 659.25, 783.99, 0.04, 0.28, 0.1);
      break;
    case 'crab':
      tone(ctx, 'triangle', 920, 680, 0, 0.045, 0.11);
      tone(ctx, 'triangle', 1020, 760, 0.08, 0.045, 0.11);
      break;
    case 'bird':
      tone(ctx, 'sine', 1350, 1850, 0, 0.1, 0.09);
      tone(ctx, 'sine', 1650, 1250, 0.11, 0.13, 0.09);
      break;
    case 'dolphin':
      tone(ctx, 'sine', 900, 1950, 0, 0.18, 0.1);
      tone(ctx, 'sine', 1950, 1300, 0.16, 0.14, 0.08);
      break;
    case 'wave':
      softNoise(ctx, 480, 1.4, 0.55, 0.12);
      break;
    case 'levelUp':
      tone(ctx, 'triangle', 523.25, 659.25, 0, 0.1, 0.13);
      tone(ctx, 'triangle', 783.99, 1046.5, 0.08, 0.16, 0.14);
      tone(ctx, 'sine', 1318.5, 1568, 0.18, 0.2, 0.12);
      break;
    case 'shield':
      tone(ctx, 'sine', 440, 880, 0, 0.18, 0.13);
      tone(ctx, 'triangle', 660, 990, 0.08, 0.2, 0.11);
      break;
    case 'bossWarn':
      tone(ctx, 'triangle', 260, 390, 0, 0.2, 0.14);
      tone(ctx, 'triangle', 260, 440, 0.24, 0.24, 0.15);
      tone(ctx, 'sine', 520, 390, 0.48, 0.2, 0.1);
      break;
    case 'enrage':
      tone(ctx, 'triangle', 220, 520, 0, 0.22, 0.15);
      tone(ctx, 'sine', 520, 880, 0.14, 0.2, 0.12);
      break;
  }
}

const NATURAL_VOICE_PATTERNS: Array<[RegExp, number]> = [
  [/natural|neural/i, 60],
  [/enhanced|premium/i, 50],
  [/siri/i, 45],
  [/google uk english female|google us english/i, 42],
  [/\b(samantha|karen|daniel|libby|natasha|martha|moira)\b/i, 36],
  [/compact|espeak|fred|zarvox|trinoids|whisper|bells/i, -50],
];

function scoreVoice(v: SpeechSynthesisVoice): number {
  const lang = v.lang.toLowerCase();
  if (!lang.startsWith('en')) return -1000;
  let score = 0;
  if (lang.startsWith('en-au')) score += 16;
  else if (lang.startsWith('en-gb')) score += 14;
  else if (lang.startsWith('en-us')) score += 8;

  for (const [re, pts] of NATURAL_VOICE_PATTERNS) {
    if (re.test(v.name)) score += pts;
  }
  return score;
}

function pickBestVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
  const voices = synth.getVoices();
  if (!voices.length) return cachedVoice;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const sc = scoreVoice(v);
    if (sc > bestScore) {
      bestScore = sc;
      best = v;
    }
  }
  cachedVoice = best ?? voices[0] ?? null;
  return cachedVoice;
}

function normalizeSpokenMath(text: string): string {
  return text
    .replace(/(\d)\s*[−-]\s*(\d)/g, '$1 minus $2')
    .replace(/(\d)×(?=[\d×]*\d (m|cm|centimetre)\b)/g, '$1 by ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/=/g, ' equals ')
    .replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildSpokenQuestionText(prompt: string, left?: string, right?: string): string {
  const p = normalizeSpokenMath(prompt);
  if (left && right) {
    return `${p} ... ${normalizeSpokenMath(left)}, or ${normalizeSpokenMath(right)}?`;
  }
  return p;
}

export function isVoiceSpeaking(): boolean {
  return voiceSpeaking;
}

export function stopSpeech(): void {
  speechSeq++;
  voiceSpeaking = false;
  if (ttsAudio) {
    ttsAudio.onended = null;
    ttsAudio.onerror = null;
    try {
      ttsAudio.pause();
      ttsAudio.currentTime = 0;
    } catch {
      // Ignore audio element reset errors
    }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }
}

function createUtterance(synth: SpeechSynthesis, text: string, rate: number): SpeechSynthesisUtterance {
  if (!voiceListenerAttached) {
    voiceListenerAttached = true;
    synth.addEventListener?.('voiceschanged', () => {
      pickBestVoice(synth);
    });
  }
  const utter = new SpeechSynthesisUtterance(text);
  const voice = pickBestVoice(synth);
  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else {
    utter.lang = 'en-AU';
  }
  utter.rate = rate;
  utter.pitch = 1.0;
  utter.volume = 0.95;
  return utter;
}

function speakWithWebSpeech(
  text: string,
  age: number,
  seq: number,
  onDone?: () => void,
  rateOverride?: number
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    if (seq === speechSeq) {
      voiceSpeaking = false;
      onDone?.();
    }
    return;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const baseRate = age <= 4 ? 0.88 : age <= 8 ? 0.94 : 0.98;
    const utter = createUtterance(synth, text, rateOverride ?? baseRate);

    const finish = () => {
      if (seq !== speechSeq) return;
      voiceSpeaking = false;
      onDone?.();
    };
    utter.onend = finish;
    utter.onerror = finish;

    voiceSpeaking = true;
    synth.speak(utter);
  } catch {
    if (seq === speechSeq) {
      voiceSpeaking = false;
      onDone?.();
    }
  }
}

/**
 * iPad Safari only lets the built-in voice talk later on if it was first used inside a tap.
 * Call this from the tap that starts a run.
 */
export function primeSpeech(muted = false): void {
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const silent = new SpeechSynthesisUtterance(' ');
    silent.volume = 0;
    window.speechSynthesis.speak(silent);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

function clampPlaybackRate(rateMultiplier?: number): number {
  if (typeof rateMultiplier !== 'number' || !Number.isFinite(rateMultiplier)) {
    return 1.0;
  }
  // Map speed presets cleanly if passed as 1 / 1.5 / 2 / 3 or direct rate
  if (rateMultiplier >= 2.5) return 1.32;
  if (rateMultiplier >= 1.8) return 1.2;
  if (rateMultiplier >= 1.4) return 1.08;
  return Math.min(1.35, Math.max(1.0, rateMultiplier));
}

export function speakQuestion(opts: SpeakQuestionOptions): void {
  stopSpeech();
  const seq = speechSeq;

  if (opts.muted || !opts.prompt.trim()) {
    opts.onDone?.();
    return;
  }

  const playbackRate = clampPlaybackRate(opts.rateMultiplier);
  const fallbackText = buildSpokenQuestionText(opts.prompt, opts.left, opts.right);
  const baseSpeechRate = opts.age <= 4 ? 0.88 : opts.age <= 8 ? 0.94 : 0.98;
  const speechRate = Math.min(1.28, baseSpeechRate * playbackRate);

  if (opts.topicId && typeof Audio !== 'undefined') {
    // ponytail: single reused HTMLAudioElement avoids element leaks across 10+ gates
    if (!ttsAudio) {
      ttsAudio = new Audio();
      ttsAudio.preload = 'auto';
      ttsAudio.setAttribute('playsinline', '');
    }

    const audio = ttsAudio;
    let fellBack = false;
    const fallback = () => {
      if (fellBack || seq !== speechSeq) return;
      fellBack = true;
      audio.onended = null;
      audio.onerror = null;
      speakWithWebSpeech(fallbackText, opts.age, seq, opts.onDone, speechRate);
    };

    audio.onended = () => {
      if (seq !== speechSeq) return;
      audio.onended = null;
      audio.onerror = null;
      voiceSpeaking = false;
      opts.onDone?.();
    };
    audio.onerror = fallback;

    voiceSpeaking = true;
    audio.muted = false;
    audio.src = `./audio/tts/${opts.age}/${encodeURIComponent(opts.topicId)}.mp3`;
    audio.playbackRate = playbackRate;
    audio.currentTime = 0;

    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(fallback);
      }
      return;
    } catch {
      fallback();
      return;
    }
  }

  speakWithWebSpeech(fallbackText, opts.age, seq, opts.onDone, speechRate);
}

export function speakExplanation(text: string, age: number, muted = false): void {
  stopSpeech();
  if (muted || !text.trim()) return;
  const seq = speechSeq;
  const clean = normalizeSpokenMath(text);
  const rate = age <= 4 ? 0.9 : 0.94;
  speakWithWebSpeech(clean, age, seq, undefined, rate);
}

/** Keeps queued utterances alive: some browsers drop their events once nothing refers to them */
let sentenceQueue: SpeechSynthesisUtterance[] = [];

/**
 * Reads sentences one after another. Every device reports when a sentence starts; only some report each word,
 * so callers must look right with `onSentence` alone. Nothing is called after stopSpeech().
 */
export function speakSentences(
  sentences: string[],
  on: { sentence: (index: number) => void; word: (index: number, charIndex: number) => void; done: () => void },
  muted = false
): void {
  stopSpeech();
  if (muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const seq = speechSeq;
  const synth = window.speechSynthesis;
  const live = (fn: () => void) => () => {
    if (seq === speechSeq) fn();
  };
  const finish = live(() => {
    voiceSpeaking = false;
    on.done();
  });
  try {
    sentenceQueue = sentences.map((text, i) => {
      const utter = createUtterance(synth, text, 0.94);
      utter.onstart = live(() => on.sentence(i));
      utter.onboundary = (e) => {
        if (seq === speechSeq && e.name !== 'sentence') on.word(i, e.charIndex);
      };
      utter.onerror = finish;
      if (i === sentences.length - 1) utter.onend = finish;
      return utter;
    });
    voiceSpeaking = sentenceQueue.length > 0;
    for (const utter of sentenceQueue) synth.speak(utter);
  } catch {
    stopSpeech();
    on.done();
  }
}

export function speakPrompt(text: string, age: number, muted = false): void {
  speakQuestion({ age, prompt: text, muted });
}
