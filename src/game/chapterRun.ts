import type { SfxKind } from '../audio';
import { t, type I18nKey } from '../i18n';
import type { QuestionItem } from '../types';
import { BOSSES, doorQuestion, MINI_BOSSES, ShieldFight, type BossDef, type MoveDef } from './bosses';
import type { BridgeRoad, RoadView } from './bridgeRoad';
import type { StagePlan } from './chapters';
import { GAP_LENGTH, Section, speedUp, TIMES_TARGETS, type Gap, type SectionId, type TwistId } from './sections';

/** What a chapter run needs from the scene */
export interface ChapterHost {
  heroX(): number;
  heroZ(): number;
  steer(x: number): void;
  /** Section speed at the chosen game speed; milder than the gates, because twists are steered */
  pace(): number;
  calm(): boolean;
  sfx(kind: SfxKind): void;
  say(text: string): void;
  callout(text: string, color: string): void;
  /** A bump or a splash. `free` ones (on the way round) cost nothing. */
  stumble(kind: 'slip' | 'splash', free: boolean): void;
  /** Every step of a twist was right */
  reward(): void;
  /** Two Boss doors; the scene answers with `doorAnswered` */
  openDoors(q: QuestionItem): void;
  hud(): void;
}

export interface Cue {
  icon: string;
  title: string;
  hint: string;
}

const TWIST_CUES: Record<TwistId, { icon: string; title: I18nKey; hint: I18nKey }> = {
  rocks: { icon: '🪨', title: 'twistRocks', hint: 'twistRocksHint' },
  raft: { icon: '🛶', title: 'twistRaft', hint: 'twistRaftHint' },
  rope: { icon: '🌉', title: 'twistRope', hint: 'twistRopeHint' },
  stones: { icon: '🔢', title: 'twistStones', hint: 'twistStonesHint' },
  tide: { icon: '🌊', title: 'twistTide', hint: 'twistTideHint' },
  lilies: { icon: '🪷', title: 'twistLilies', hint: 'twistLiliesHint' },
  compare: { icon: '🔢', title: 'moveCompare', hint: 'moveCompareSmall' },
  roll: { icon: '🪨', title: 'twistRoll', hint: 'twistRollHint' },
  sweep: { icon: '⚡', title: 'twistSweep', hint: 'twistSweepHint' },
  makeTen: { icon: '🧮', title: 'twistTen', hint: 'twistTenHint' },
  times: { icon: '🔢', title: 'twistTimes', hint: 'twistTimesHint' },
  halves: { icon: '🍕', title: 'twistHalves', hint: 'twistHalvesHint' },
};

/** Something to read, remember or wait for: these follow the chosen speed through `Section.rate`, with a least time */
const TIMED = new Set<SectionId>(['stones', 'tide', 'lilies', 'thunder', 'compare', 'roll', 'sweep', 'makeTen', 'times', 'halves']);

const TELL_SEC = 1.5;
/** At any speed the words before a move stay at least this long */
const READ_SEC = 1.05;
/** An open Boss is beaten down after this long, whatever happened to the shots */
const OPEN_MAX_SEC = 5;
const BASE_SPEED = 0.34;
/** The gap keeps this far in front of the question gate, so it reaches the hero just after the answer */
const GAP_AHEAD = 0.24;

/** Stretches with a rule of their own, unlike the boards and the way round */
const SHOWN = { ...TWIST_CUES, thunder: true };

type BossStep = 'tell' | 'move' | 'open' | 'over';

/** One run on an island with chapters: bridges, ways round, twists and the shield Boss. */
export class ChapterRun {
  section: Section | null = null;
  /** The broken bridge behind the open question gate */
  private approach: Gap | null = null;
  private roadSpeed = BASE_SPEED;
  private pendingCue: Cue | null = null;
  /** The last answer was wrong: she is on the way round, or has just left it */
  wayRound = false;

  fight: ShieldFight | null = null;
  step: BossStep = 'over';
  private stepTime = 0;
  private asked = new Set<string>();
  private missed: string[] = [];
  private doorOpen = false;
  /** Number stones: drawn before the words are shown, so they name the real rule */
  private big = false;
  /** Times stones: drawn early for the same reason */
  private target = 0;
  /** Things she has been shown on this run */
  private shown = new Set<SectionId>();
  /** Asked for so far; kept with a run that is picked up later */
  challenges = 0;

  constructor(
    readonly plan: StagePlan,
    private questions: QuestionItem[],
    private host: ChapterHost,
    private road: BridgeRoad | null
  ) {}

  /* ---------- Between questions ---------- */

  allowChallenge(): boolean {
    return this.challenges++ < this.plan.maxChallenges;
  }

  /** The twist after question number `answered` (2, 4, 6, 8), if there is one */
  twistAfter(answered: number): TwistId | null {
    const slot = this.plan.slots[answered / 2 - 1];
    return slot && slot !== 'math' && slot !== 'none' ? slot : null;
  }

  mathAfter(answered: number): boolean {
    return this.plan.slots[answered / 2 - 1] === 'math';
  }

  private start(id: SectionId, extra: { near?: number; side?: -1 | 1; rows?: number; big?: boolean } = {}): Section {
    const { host } = this;
    // Nothing to do on the boards: they pass at the full game speed
    const pace = id === 'bridge' ? host.pace() ** 2 : host.pace();
    const { age, level, known } = this.plan;
    const guide = Boolean(known && id in SHOWN && !this.shown.has(id) && !known.includes(id as TwistId));
    this.shown.add(id);
    this.section = new Section(id, { level, age, pace, calm: host.calm(), guide, big: this.big, target: this.target, ...extra });
    this.approach = null;
    return this.section;
  }

  /** Right: boards drop into the gap. Wrong: the way round, on the side the hero chose. */
  answered(ok: boolean, side: -1 | 1): void {
    const near = this.approach?.near ?? 0.72;
    this.wayRound = !ok;
    this.start(ok ? 'bridge' : 'detour', { near, side });
    if (ok) {
      this.host.sfx('shield');
    } else {
      this.host.steer(side * 0.56);
    }
  }

  startTwist(id: TwistId): void {
    this.drawRule(id);
    const s = this.start(id);
    const cue = TWIST_CUES[id];
    this.setCue(cue.icon, cue.title, this.hintFor(id, cue.hint), s.vars);
  }

  /** What the numbers will ask for, before the words are shown */
  private drawRule(id?: SectionId): void {
    if (id === 'compare') this.big = Math.random() < 0.5;
    if (id === 'times') this.target = TIMES_TARGETS[Math.floor(Math.random() * TIMES_TARGETS.length)];
  }

  private hintFor(id: SectionId | undefined, hint: I18nKey): I18nKey {
    if (id !== 'compare') return hint;
    // Island 9 has two long numbers in a row, the others three short ones
    if (this.plan.age === 9) return this.big ? 'moveCompareBigger' : 'moveCompareSmaller';
    return this.big ? 'moveCompareBig' : hint;
  }

  startFinish(): void {
    this.start('finish');
  }

  private setCue(icon: string, title: I18nKey, hint: I18nKey, vars: Record<string, string | number> = {}): void {
    this.pendingCue = { icon, title: t(title), hint: t(hint, vars) };
    this.host.say(`${this.pendingCue.title}. ${this.pendingCue.hint}`);
    this.host.hud();
  }

  /** Shown at the top of the screen; null while a normal question is on */
  get cue(): Cue | null {
    if (this.doorOpen || this.step === 'tell') return this.pendingCue;
    return this.section && this.pendingCue ? this.pendingCue : null;
  }

  /** Nothing to answer on screen: boards, way round or finish */
  get quiet(): boolean {
    return this.section !== null && !this.cue;
  }

  /** The gap follows the question gate. `gateZ` null: no open question. */
  approachGate(gateZ: number | null, dt: number, gateDz = 0): void {
    if (this.section) return;
    const cruise = BASE_SPEED * this.host.pace();
    if (gateZ === null) {
      this.approach = null;
      this.roadSpeed = cruise;
      return;
    }
    const near = gateZ - GAP_AHEAD;
    this.approach = { near, far: near - GAP_LENGTH, built: 0 };
    // She slows down to a walk before the broken end comes into view
    const k = Math.min(1, Math.max(0, (gateZ - 0.35) / 0.2));
    this.roadSpeed = cruise + (gateDz / Math.max(dt, 1e-4) - cruise) * k;
  }

  get speed(): number {
    return this.section ? this.section.velocity * this.sectionRate : this.roadSpeed;
  }

  /** 1 at 1x, and always 1 for the stretches that got their speed when they were made */
  private get sectionRate(): number {
    return this.section && TIMED.has(this.section.id) ? this.section.rate(this.host.pace() ** 2) : 1;
  }

  /** For the entrance of a big Boss and the words before a move; small Bosses keep one pace */
  get tellRate(): number {
    return this.fight && !this.fight.mini ? speedUp(this.host.pace() ** 2, TELL_SEC, READ_SEC) : 1;
  }

  /** Moves the road; true in the frame the current section ends */
  update(dt: number): boolean {
    if (this.road) this.road.scroll += this.speed * dt;
    const rate = this.sectionRate;
    const s = this.section;
    if (!s) return false;
    const event = s.update(dt * rate, this.host.heroX(), this.host.heroZ());
    if (event === 'step') this.host.sfx('spark');
    else if (event) {
      this.host.stumble(event, s.id === 'detour');
      if (s.id === 'rope') this.host.steer(s.bestX(this.host.heroX(), this.host.heroZ()));
    }
    if (!s.done) return false;
    this.section = null;
    this.pendingCue = null;
    if (s.slips === 0 && s.id in TWIST_CUES && !this.fight) this.host.reward();
    return true;
  }

  /** Buddies wait on the bank while there is water around the hero */
  get buddiesHidden(): boolean {
    return Boolean(this.section?.gaps.length && this.section.id !== 'bridge');
  }

  heroInWater(): boolean {
    const s = this.section;
    if (!s || s.id === 'bridge') return false;
    const z = this.host.heroZ();
    if (s.pieces.some((p) => p.ridden)) return false;
    // On stepping pieces she is dry until the next one, unless the last one was wrong
    const last = s.pieces.filter((p) => p.done && p.row !== undefined).sort((a, b) => a.z - b.z);
    if (last.length > 0 && s.id !== 'raft') return s.overWater(z) && !last.some((p) => p.lit && p.row === last[0].row);
    return s.id === 'raft' && s.overWater(z);
  }

  /* ---------- Boss ---------- */

  get bossDef(): BossDef {
    const { chapter, ending, mini } = this.plan;
    return ending === 'boss' ? BOSSES[chapter.boss] : MINI_BOSSES[mini % MINI_BOSSES.length];
  }

  startBoss(missedTopicIds: string[]): void {
    this.section = null;
    this.approach = null;
    this.roadSpeed = BASE_SPEED * this.host.pace();
    this.missed = missedTopicIds;
    // One more try on Islands 6, 8 and 9, so a child who knows a bit more than half still wins
    this.fight = new ShieldFight(this.bossDef, this.plan.ending === 'mini', this.plan.known ? 3 : undefined);
  }

  /** Announces the next move. Called after the entrance and after every round. */
  nextMove(): void {
    this.go('tell');
    const { icon, title, hint, section } = this.fight!.move;
    this.host.sfx('bossWarn');
    this.drawRule(section?.id);
    this.setCue(icon, title, this.hintFor(section?.id, hint), { target: this.target });
  }

  private go(step: BossStep): void {
    this.step = step;
    this.stepTime = 0;
  }

  /** Returns what the scene has to do: nothing, take HP down to the next shield, or end the fight */
  updateBoss(dt: number): 'flyHome' | 'spent' | null {
    this.stepTime += this.step === 'tell' ? dt * this.tellRate : dt;
    if (!this.fight!.mini) this.roadSpeed = BASE_SPEED * this.host.pace();
    if (this.step === 'tell' && this.stepTime >= TELL_SEC) this.startMove(this.fight!.move);
    else if (this.step === 'move' && !this.doorOpen) {
      const slips = this.section?.slips ?? 0;
      if (this.update(dt)) return this.moveDone(slips <= 1);
      return null;
    } else if (this.step === 'open' && this.stepTime >= OPEN_MAX_SEC) return 'spent';
    if (this.road) this.road.scroll += this.speed * dt;
    return null;
  }

  private startMove(move: MoveDef): void {
    this.go('move');
    if (move.door) {
      this.doorOpen = true;
      this.host.openDoors(doorQuestion(this.questions, this.asked, this.missed));
    } else if (move.section) {
      this.start(move.section.id, { rows: move.section.rows });
    }
    this.host.hud();
  }

  doorAnswered(ok: boolean): 'flyHome' | null {
    this.doorOpen = false;
    this.pendingCue = null;
    return this.moveDone(ok);
  }

  private moveDone(ok: boolean): 'flyHome' | null {
    const next = this.fight!.after(ok);
    if (next === 'home') {
      this.go('over');
      return 'flyHome';
    }
    if (next === 'again') {
      this.host.callout(t('bossAgain'), '#c084fc');
      this.nextMove();
      return null;
    }
    this.go('open');
    this.host.sfx('levelUp');
    this.host.callout(t('shieldBroken'), '#fde047');
    this.host.hud();
    return null;
  }

  /** The HP of one shield is gone */
  shieldSpent(): void {
    if (this.fight!.shieldsLeft === 0) this.go('over');
    else this.nextMove();
  }

  /* ---------- Drawing and tools ---------- */

  render(view: RoadView): void {
    this.road?.render(view, this.section, this.approach);
  }

  /** For tools/sim.html: what a careful player does, and the name of the current part */
  bestX(): number | undefined {
    return this.section?.bestX(this.host.heroX(), this.host.heroZ());
  }

  label(): string {
    return this.section?.id ?? (this.fight ? (this.doorOpen ? 'door' : this.step) : '');
  }
}
