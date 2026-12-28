import Phaser from 'phaser';
import { BIOMES, type BiomeTheme } from '../biomes';
import {
  isVoiceSpeaking,
  playSfx,
  speakPrompt,
  speakQuestion,
  stopSpeech,
} from '../audio';
import { drawIconsOn } from '../ui/icons';
import { t } from '../i18n';
import { cosmeticArtUrl, ensurePhaserCosmeticTexture, HERO_ANCHORS } from '../avatarArt';
import { GUEST_IDS } from '../guests';
import { throwsFireballs } from '../guests';
import { HERO_RIGS } from '../heroRig';
import { drawHero, mixPose, poseAt, REST, type Pose, type PoseName } from '../heroPuppet';
import { ITEM_ART, ITEM_BY_ID, type Loadout } from '../rewards';
import type {
  HeroId,
  MissedAnswerRecord,
  PetSkillId,
  QuestionItem,
  SpeedMultiplier,
  SpeedStay,
  StageData,
  StageResult,
} from '../types';
import {
  drawBiomeProp,
  drawBoss,
  drawBossOrb,
  drawBridgePylon,
  drawBuddy,
  drawBuddyShadow,
  drawGroundRingAndShadow,
  drawLaneTelegraph,
  drawMarble,
  drawMonsterHpBar,
  drawMonsterShadow,
  drawPerspectiveRoad,
  drawRoadMonster,
  drawSkyAndHorizon,
  drawFireball,
  drawSparkBolt,
  drawSplashRing,
  drawUpgradeFx,
  type MarbleMood,
} from './drawArt';
import {
  compareSides,
  createMathBoostGate,
  resetMathBoostHistory,
  type MathBoostGate,
  type MathBoostSide,
} from './mathBoost';
import { AdaptiveTracker, swapSides, voiceClip, type BonusKind } from './adaptive';
import {
  BOSS_ART,
  BOSS_CONTACT_Z,
  BOSS_LANES,
  BOSS_MARCH_SEC,
  BOSS_START_Z,
  bossHpFor,
  classicBoss,
  classicBossSeconds,
  OPEN_SEC,
  STORM_ARMOR_WRONGS,
} from './bosses';
import { BridgeRoad, type RoadView } from './bridgeRoad';
import { ChapterRun } from './chapterRun';
import { chaptersOf, stagePlan } from './chapters';
import { MONSTERS, type MonsterArt, monsterKey, pickMonster } from './monsterArt';
import { BackdropLayers } from './backdropLayers';
import { PencilWorld } from './pencilWorld';
import { readingSec } from './readingTime';
import type {
  GameCallbacks,
  GateFeedback,
  HudState,
  RewardKind,
  RunCard,
  StartStageOptions,
  UpgradeNotice,
} from './GameController';

interface PropEntity {
  side: -1 | 1;
  z: number;
}

interface PylonEntity {
  z: number;
}

interface RoadMonster {
  lane: number;
  z: number;
  tier: 1 | 2 | 3;
  hp: number;
  maxHp: number;
  hitFlash: number;
  alive: boolean;
  /** Picks which small monster shows up on the pencil island */
  look: number;
}

interface SparkEntity {
  x: number;
  z: number;
  vx: number;
  color: number;
  damage: number;
  tier: number;
  sizeMult: number;
  pierceLeft: number;
  splash: boolean;
  isBuddy: boolean;
}

interface SplashRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: number;
  life: number;
  maxLife: number;
}

interface LaneTelegraph {
  laneCenter: number; // -0.58 | 0 | 0.58
  timer: number;
  maxTimer: number;
}

interface BossOrb {
  lane: number;
  z: number;
  dodged: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: number;
  life: number;
  maxLife: number;
}

interface FloatCallout {
  txt: Phaser.GameObjects.Text;
  x: number;
  y: number;
  timer: number;
  maxTimer: number;
}

interface ActiveGate {
  isMathBonus: boolean;
  /** Set on Helper / Challenge gates, which are not part of the stage's own questions */
  bonus?: BonusKind;
  /** The two doors of a shield Boss; `swapAt` is the moment they trade places */
  bossDoor?: { swapAt: number | null };
  index: number;
  question?: QuestionItem;
  mathGate?: MathBoostGate;
  z: number;
  resolved: boolean;
  chosenSide?: 'left' | 'right';
  outcome?: 'correct' | 'wrong' | 'gentle';
  rewardKind: RewardKind;
  rewardAmount: number;
  fadeTimer: number;
  postVoiceRemaining: number;
  cruiseElapsed: number;
  /** Extra seconds for a wordy question (readingTime.ts), not used at 1x */
  readingSec?: number;
  /** A puzzle gate: the run waits here for the puzzle card, `solved` is what came of it */
  puzzle?: { solved?: boolean };
  /** The speeds chosen since a stage question came up, in order */
  speeds?: SpeedStay[];
}

interface SpeedProfile {
  /** Seconds a question gate takes, without the slow reading zone */
  gateSec: number;
  /** Pause after the voice ends, and the longest stay in the reading zone */
  postVoice: number;
  maxCruise: number;
  mathGateSec: number;
  worldSpeed: number;
  audioRate: number;
}

const SPEED_PROFILES: Record<SpeedMultiplier, SpeedProfile> = {
  1: { gateSec: 12.5, postVoice: 1.6, maxCruise: 6.5, mathGateSec: 5.5, worldSpeed: 1.0, audioRate: 1.0 },
  1.5: { gateSec: 8.5, postVoice: 0.8, maxCruise: 3.8, mathGateSec: 4.5, worldSpeed: 1.3, audioRate: 1.08 },
  2: { gateSec: 6.2, postVoice: 0.35, maxCruise: 2.2, mathGateSec: 3.7, worldSpeed: 1.65, audioRate: 1.2 },
  3: { gateSec: 4.3, postVoice: 0.1, maxCruise: 1.1, mathGateSec: 2.8, worldSpeed: 2.1, audioRate: 1.32 },
};

const INK = 0x2b2d42;
/** On a tall screen a shield Boss is this high while its doors are up, and stands on this much free road above them */
const BOSS_OVER_DOORS = { height: 150, gap: 34 };
/** A beaten Boss gets dizzy, laughs and gives a high five (ui/cheer.ts) */
const BOSS_CHEER_SEC = 2.4;
/** First question ever: each line of the hint stays this long */
const COACH_SEC = 3;
/** A smaller math door is explained this long at every speed */
const MATH_READ_SEC = 3;
/** A stage waits this long for its backdrop, then starts on the plain sky */
const BACKDROP_WAIT_MS = 8000;
/** Islands with the coloured-pencil boardwalk, gates and monsters (docs/ART-STYLE.md); Island 7 gets its own road */
const PENCIL_ISLANDS = [4, 6, 8, 9];
/** Puppet texture: square side, hero height inside it, and where the soles are (0 = top) */
const HERO_TEX = 680;
const HERO_TEX_H = 340;
const HERO_TEX_FOOT = 0.88;
/** Hero height with the tallest hat, mid-step; 1 = without */
const HERO_WITH_HAT = 1.4;
const MAX_SQUAD = 17; // Marble + 16 running Pebble Buddies
const MAX_SHOWN_BUDDIES = 8; // two staggered rows; a ×N badge stands for the rest
const MAX_WAND_LEVEL = 5;
const MAX_SIZE_LEVEL = 4;
const MAX_POWER_PERCENT = 300;
const SIZE_SCALES = [1.0, 1.22, 1.44, 1.66];
const WEAPON_NAMES = [
  '',
  'Star Spark',
  'Twin Bolts',
  'Rainbow Prism',
  'Comet Cannon',
  'Super Nova',
];
const REWARD_CYCLE: RewardKind[] = ['squad', 'weapon', 'power', 'giant', 'hp'];
const REWARD_COLORS: Record<RewardKind, number> = {
  squad: 0x38bdf8,
  weapon: 0xfacc15,
  power: 0xf97316,
  giant: 0xc084fc,
  hp: 0x2dd4bf,
};
const SPARK_COLORS = [0xfde047, 0x38bdf8, 0xf472b6, 0x4ade80, 0xc084fc];
const TICKLE_WORDS = ['Tee-hee!', 'Hehe!', 'Giggle!', 'Yay!'];
/** Helpers asked back to back after the last question, right before the Boss */
const MAX_FINAL_HELPERS = 2;
/** Canvas pixels per CSS pixel. 1.5 is the sharpness/speed trade-off for 2x iPads; the scene itself works in CSS pixels. */
export const RENDER_SCALE = typeof window === 'undefined' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

/** A run right after an answered question, as plain data. */
export interface RunState {
  /** The answered question, and whether it was a Helper or Challenge */
  index: number;
  wasExtra: boolean;
  run: object;
  adaptive: ReturnType<AdaptiveTracker['toState']>;
  challenges: number;
  teachTopicIds: string[];
}

export class RunnerScene extends Phaser.Scene {
  private callbacks: GameCallbacks;

  // Layered Canvas graphics (3 lightweight passes for crisp 2.5D sprite occlusion)
  /** Plain sky without a backdrop picture; its own layer, below the boardwalk */
  private skyGfx!: Phaser.GameObjects.Graphics;
  private worldGfx!: Phaser.GameObjects.Graphics;
  private gateGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  /** Monster HP bars: above every monster, below the answer text */
  private barGfx!: Phaser.GameObjects.Graphics;

  // Studio art sprites & pools (graceful fallback to drawArt if missing)
  private backdrop?: BackdropLayers;
  private heroSprite?: Phaser.GameObjects.Image;
  private loadout?: Loadout;
  /** Hero and gear are drawn as one paper puppet (src/heroPuppet.ts) into this texture */
  private heroCanvas?: Phaser.Textures.CanvasTexture;
  private heroPose: Pose = REST;
  /** Pencil boardwalk, roadside things, gates and monsters; only on PENCIL_ISLANDS */
  private pencilWorld?: PencilWorld;
  /** Bridges, twists and the shield Boss on islands with chapters; null everywhere else */
  private chapterRun: ChapterRun | null = null;
  private bridgeRoad?: BridgeRoad;
  /** The pencil boardwalk and gate boards: every run on an island with chapters */
  private boardwalk = false;
  private gateSprites: Phaser.GameObjects.Image[] = [];
  private gearPet?: Phaser.GameObjects.Image | Phaser.GameObjects.Text;
  private bossSprite?: Phaser.GameObjects.Image;
  private vignette!: Phaser.GameObjects.Image;
  private buddySprites: Phaser.GameObjects.Image[] = [];
  private monsterSprites: Phaser.GameObjects.Image[] = [];

  // Reusable pre-rasterized text objects (zero per-frame allocations)
  private leftEmojiTxt!: Phaser.GameObjects.Text;
  private leftLabelTxt!: Phaser.GameObjects.Text;
  private rightEmojiTxt!: Phaser.GameObjects.Text;
  private rightLabelTxt!: Phaser.GameObjects.Text;
  private gateRewardTxt!: Phaser.GameObjects.Text;
  private bossBubbleTxt!: Phaser.GameObjects.Text;
  private buddyCountTxt!: Phaser.GameObjects.Text;
  private warnIcons: Phaser.GameObjects.Text[] = [];
  private callouts: FloatCallout[] = [];
  private calloutCursor = 0;
  /** Monsters whose name has been shown this stage */
  private namedMonsters = new Set<string>();
  private nameTag: { m: RoadMonster; slot: FloatCallout } | null = null;
  /** Lower edge of the answer boards on screen */
  private gateBottom = 0;
  /** Width of the boards while Boss doors turn round to swap; 1 = facing the child */
  private gateTurn = 1;

  private ready = false;
  /** Asked for, but the scene or the stage's backdrop is still loading */
  private pendingStart: StartStageOptions | null = null;
  private startAsked = 0;
  /** When the stage starts even without its backdrop */
  private startBy = 0;
  private viewW = 960;
  private viewH = 640;

  // Game session state
  private phase: HudState['phase'] = 'idle';
  private paused = false;
  private muted = false;
  private reducedMotion = false;
  private speedMultiplier: SpeedMultiplier = 1;
  private heroId: HeroId = 'smarthog';
  private age = 4;
  private isReview = false;
  private gentleBoss = false;
  private stage: StageData | null = null;
  private biome: BiomeTheme = BIOMES.meadow;

  private gateResults: HudState['gateResults'] = [];
  private gateIndex = 0;
  private activeGate: ActiveGate | null = null;
  private gateCooldown = 0;
  private pendingMathBonus = false;
  private mathBonusCount = 0;
  private correctCount = 0;
  private rightAtSpeeds: SpeedStay[][] = [];
  private wrongCount = 0;
  private missedTopicIds: string[] = [];
  private clearedTopicIds: string[] = [];
  private missedDetails: MissedAnswerRecord[] = [];
  private bonusAnswers: NonNullable<StageResult['bonusAnswers']> = [];
  /** Misses cancelled by a correct Helper question */
  private forgivenCount = 0;
  private adaptive = new AdaptiveTracker(null);
  private finalHelpers = 0;
  private nextBonus: ReturnType<AdaptiveTracker['take']> = null;
  private teachTopicIds = new Set<string>();
  /** How to play, during the first question of a hero's first run; `time` is spent on this step */
  private coach: { step: 'side' | 'answer'; moved: boolean; time: number } | null = null;
  /** The open card; the run stands still until it is closed */
  private card: RunCard | null = null;

  // Hero, 5-Stat Progression, Upgrade VFX & Combo
  private marbleX = -0.52;
  private targetX = -0.52;
  private rowTrailX = [-0.52, -0.52, -0.52, -0.52];
  private marbleMood: MarbleMood = 'run';
  private moodTimer = 0;
  private squadCount = 1;
  private wandLevel = 1;
  private sizeLevel = 1;
  private visualSizeScale = 1;
  private hp = 100;
  private maxHp = 100;
  private powerPercent = 100;
  private combo = 0;
  private maxCombo = 0;
  private comboDecayTimer = 0;
  private shieldFlash = 0;
  private damageFlash = 0;
  private monstersCleared = 0;
  /** Bumps blocked or things picked up by the pet in this run */
  private petHelped = 0;
  private petBreezeAt = 0;

  private upgradeSeq = 0;
  private lastUpgrade?: UpgradeNotice;
  private upgradeFx: { timer: number; maxTimer: number; color: number } | null = null;
  private upgradePopTimer = 0;

  private pointerActive = false;
  private activePointerId: number | null = null;
  private inputAbort?: AbortController;
  private pointerStartX = 0;
  private pointerDragged = false;
  private keys = { left: false, right: false, fire: false };
  private keyDownHandler?: (e: KeyboardEvent) => void;
  private keyUpHandler?: (e: KeyboardEvent) => void;

  // Tactical Boss state
  private bossHp = 0;
  private bossMaxHp = 430;
  private bossLevel = 1;
  private bossName = 'Cloud-Dragon';
  private bossZ = 0.28;
  /** 0..1: a shield Boss moves beside the road, so it never hides pads or numbers she has to read, nor hides behind wide doors */
  private bossAside = 0;
  /** 0..1: on a tall screen there is no room beside the doors, so it goes above them */
  private bossAbove = 0;
  /** Bottom edge of the question box or HP bar over the Boss, in pixels. Picture only: nothing in the fight reads it. */
  private bossClearY = 0;
  private bossClearGoal = 0;
  private bossClearAt = 0;
  private bossLaneX = 0;
  private bossEnraged = false;
  private bossWarning = false;
  private bossWarningTimer = 0;
  private bossAttackTimer = 2.0;
  private bossHitFlash = 0;
  private bossFlashAt = -1;
  private bossDmgShownAt = -1;
  private bossDmgSum = 0;
  private bossFriend = false;
  private bossLost = false;
  /** Boss volleys fired so far, and how many of them by holding or tapping */
  private bossVolleys = 0;
  private bossHeldVolleys = 0;
  private bossOrbHits = 0;
  /** Islands 6 and 7: the Boss ran out of time or the hero out of HP, which still clears the stage */
  private bossFled = false;
  private bossOnly = false;
  /** The run as it stood when the Boss appeared, for a Boss-only retry */
  private bossStart?: { stage: StageData | null; run: object };
  private sparkShieldUsed = false;
  private lossReason?: StageResult['lossReason'];
  private bossCelebrateTimer = 0;
  private bossBubbleTimer = 0;
  private telegraphs: LaneTelegraph[] = [];
  private bossOrbs: BossOrb[] = [];

  // Timers & lightweight pools
  private elapsed = 0;
  private roadScroll = 0;
  private autoFireTimer = 0;
  private buddyFireTimer = 0;
  private turretFireTimer = 0;
  private manualFireTimer = 0;
  private waveSpawnTimer = 0;
  private feedbackClearTimer = 0;
  /** After its own time a message stays this much longer. The run stands still meanwhile, so it changes no result. */
  private readSec = 0;
  /** All the seconds stood still like that */
  private readTotal = 0;
  /** The Boss waits for the last answer's message, which would cover its face */
  private bossNext = false;
  private lastSparkSfxTime = 0;
  private idleDrawAccum = 0;

  private props: PropEntity[] = [];
  private pylons: PylonEntity[] = [];
  private monsters: RoadMonster[] = [];
  /** Only for show: monsters that bounced off the hero during a question and are flying off the road; `t` runs 0 to 1 */
  private bouncing: Array<{ m: RoadMonster; side: number; t: number }> = [];
  private sparks: SparkEntity[] = [];
  private splashRings: SplashRing[] = [];
  private particles: Particle[] = [];

  constructor(callbacks: GameCallbacks) {
    super('RunnerScene');
    this.callbacks = callbacks;
  }

  preload(): void {
    BackdropLayers.preload(this);
    this.load.image('hero-smarthog', './assets/art/hero-smarthog.png');
    for (const id of GUEST_IDS) this.load.image(`hero-${id}`, `./assets/art/hero-${id}.png`);
    this.load.image('hero-marble', './assets/art/hero-marble.png');
    this.load.image('buddy-pebble', './assets/pencil/scene/buddy.webp');
    for (const m of MONSTERS) this.load.image(monsterKey(m), m.file);
    // Worn gear is loaded by the puppet; only pets are sprites of their own
    for (const id of ITEM_ART) if (id.startsWith('pet_')) this.load.image(`item-${id}`, `./assets/items/${id}.png`);
    for (const { key, file } of BOSS_ART) if (!MONSTERS.some((m) => monsterKey(m) === key)) this.load.image(key, file);
    PencilWorld.preload(this);
    BridgeRoad.preload(this);
    for (const c of ['blue', 'orange', 'green', 'amber', 'purple', 'red']) this.load.image(`glass-${c}`, `./assets/pencil/scene/glass-${c}.webp`);
  }

  private makeGear(id: string | undefined, depth: number, originY: number) {
    if (!id) return undefined;
    if (cosmeticArtUrl(id) && !this.hasTex(`item-${id}`)) {
      ensurePhaserCosmeticTexture(this, id, () => {
        if (this.sys?.isActive()) this.syncGear();
      });
    }
    const obj = this.hasTex(`item-${id}`)
      ? this.add.image(0, 0, `item-${id}`)
      : this.add.text(0, 0, ITEM_BY_ID.get(id)?.emoji ?? '', { fontSize: '64px', padding: { top: 6, bottom: 6 } });
    return obj.setOrigin(0.5, originY).setDepth(depth).setVisible(false);
  }

  private syncGear(): void {
    this.gearPet?.destroy();
    // In front of the hero (5), or the wide cape hides it
    this.gearPet = this.makeGear(this.loadout?.petId, 5.05, 0.5);
  }

  /** The pet trots beside the hero in its HERO_ANCHORS box */
  private placePet(hx: number, footY: number, dispW: number, dispH: number, offsetY: number): void {
    const obj = this.gearPet;
    if (!obj) return;
    const a = HERO_ANCHORS[this.heroId].pet;
    const box = Math.max(dispW, dispH);
    const left = hx - box * 0.5;
    const top = footY - dispH * 0.92 - (box - dispH) * 0.5;
    const targetW = box * (a.w / 100);
    const targetH = box * (a.h / 100);
    const scale = Math.min(targetW / Math.max(1, obj.width), targetH / Math.max(1, obj.height));
    obj
      .setPosition(left + (a.x / 100) * box, top + (a.y / 100) * box + offsetY)
      .setScale(scale)
      .setVisible(true);
  }

  /** Poses the hero for this frame and draws them, gear included, into the hero texture */
  private drawHeroPuppet(tilt: number): void {
    const ctx = this.heroCanvas?.getContext();
    if (!ctx) return;
    const mood = this.marbleMood;
    let name: PoseName = 'run';
    if (mood === 'oops') name = 'hit';
    else if (mood !== 'run') name = 'jump';
    let pose = this.reducedMotion && name !== 'jump' ? REST : poseAt(name, this.reducedMotion ? 0 : this.elapsed);
    if (name === 'run' && !this.reducedMotion) {
      pose = mixPose(pose, poseAt('slide', this.elapsed, Math.sign(tilt)), Math.min(1, Math.abs(tilt)));
    }
    this.heroPose = mixPose(this.heroPose, pose, this.reducedMotion ? 1 : 0.35);
    const lo = this.loadout;
    ctx.clearRect(0, 0, HERO_TEX, HERO_TEX);
    drawHero(
      ctx,
      this.heroId,
      { hat: lo?.hatId, hair: lo?.hairId, makeup: lo?.makeupId, glasses: lo?.glassesId, cape: lo?.capeId, shoes: lo?.shoesId, wand: lo?.wandId, shield: lo?.shieldId },
      this.heroPose,
      { footX: HERO_TEX / 2, footY: HERO_TEX * HERO_TEX_FOOT, height: HERO_TEX_H, skin: lo?.skin }
    );
  }

  private getSpeedProfile(): SpeedProfile {
    return SPEED_PROFILES[this.speedMultiplier] ?? SPEED_PROFILES[1];
  }

  private getHeroTextureKey(): string {
    if (this.hasTex(`hero-${this.heroId}`)) return `hero-${this.heroId}`;
    if (this.hasTex('hero-marble')) return 'hero-marble';
    if (this.hasTex('hero-smarthog')) return 'hero-smarthog';
    return '';
  }

  private applyHeroTexture(): void {
    if (!this.getHeroTextureKey() || this.heroSprite) return;
    this.heroCanvas = this.textures.createCanvas('hero-puppet', HERO_TEX, HERO_TEX) ?? undefined;
    this.heroSprite = this.add
      .image(0, 0, 'hero-puppet')
      // 8% of the hero hangs below mPos.y, as it always has
      .setOrigin(0.5, HERO_TEX_FOOT - (0.08 * HERO_TEX_H) / HERO_TEX)
      .setDepth(5)
      .setVisible(false);
  }

  private hasTex(key: string): boolean {
    return this.textures.exists(key) && this.textures.get(key).key !== '__MISSING';
  }

  private get pencil(): boolean {
    return PENCIL_ISLANDS.includes(this.age) && Boolean(this.pencilWorld);
  }

  private applyPencilWorld(): void {
    const on = PENCIL_ISLANDS.includes(this.age) && PencilWorld.ready(this);
    if (on) {
      this.pencilWorld ??= new PencilWorld(this);
      this.pencilWorld.setBiome(this.biome.id);
    }
    this.pencilWorld?.setVisible(on);
    for (const g of this.gateSprites) g.setVisible(false);
  }

  private applyBackdropTexture(): void {
    this.backdrop ??= new BackdropLayers(this);
    this.layoutBackground();
  }

  create(): void {
    this.viewW = this.scale.width / RENDER_SCALE || 960;
    this.viewH = this.scale.height / RENDER_SCALE || 640;
    this.cameras.main.setOrigin(0, 0).setZoom(RENDER_SCALE);

    if (this.pendingStart) this.biome = BIOMES[this.pendingStart.stage.biome] ?? BIOMES.meadow;
    this.applyBackdropTexture();

    this.skyGfx = this.add.graphics().setDepth(0);
    this.worldGfx = this.add.graphics().setDepth(1);
    this.gateGfx = this.add.graphics().setDepth(3);
    this.fxGfx = this.add.graphics().setDepth(6);
    this.barGfx = this.add.graphics().setDepth(4.5);

    for (const [key, rgb] of [['vignette-violet', '76, 29, 149'], ['vignette-crimson', '159, 18, 57']]) {
      const tex = this.textures.createCanvas(key, 256, 256);
      if (!tex) continue;
      const soft = tex.context.createRadialGradient(128, 128, 84, 128, 128, 181);
      soft.addColorStop(0, `rgba(${rgb}, 0)`);
      soft.addColorStop(1, `rgba(${rgb}, 0.7)`);
      tex.context.fillStyle = soft;
      tex.context.fillRect(0, 0, 256, 256);
      tex.refresh();
    }
    this.vignette = this.add.image(0, 0, 'vignette-violet').setOrigin(0).setDepth(6.2).setVisible(false);

    for (let i = 0; i < 2; i++) this.gateSprites.push(this.add.image(0, 0, 'glass-blue').setDepth(3.05).setVisible(false));

    this.applyHeroTexture();
    const defaultBossKey = this.hasTex('monster-t3')
      ? 'monster-t3'
      : this.hasTex('boss-storm-king')
        ? 'boss-storm-king'
        : '';
    if (defaultBossKey) {
      this.bossSprite = this.add
        .image(0, 0, defaultBossKey)
        .setDepth(4.2)
        .setVisible(false);
    }
    if (this.hasTex('buddy-pebble')) {
      for (let i = 0; i < MAX_SHOWN_BUDDIES; i++) {
        this.buddySprites.push(
          this.add
            .image(0, 0, 'buddy-pebble')
            .setOrigin(0.5, 0.88)
            .setDepth(5.2 + Math.floor(i / 4) * 0.1)
            .setVisible(false)
        );
      }
    }
    const defaultMonsterKey = this.hasTex('monster-t1')
      ? 'monster-t1'
      : this.hasTex('monster-t2')
        ? 'monster-t2'
        : this.hasTex('monster-t3')
          ? 'monster-t3'
          : '';
    if (defaultMonsterKey) {
      for (let i = 0; i < 12; i++) {
        this.monsterSprites.push(
          this.add
            .image(0, 0, defaultMonsterKey)
            .setOrigin(0.5, 0.68)
            .setDepth(2)
            .setVisible(false)
        );
      }
    }

    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const emojiStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif',
      fontSize: '84px',
      align: 'center',
      padding: { top: 8, bottom: 8, left: 8, right: 8 },
    };
    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: '26px',
      fontStyle: 'bold',
      color: '#0f172a',
      stroke: '#ffffff', // keeps the answer readable when drawn over a monster
      strokeThickness: 6,
      align: 'center',
      wordWrap: { width: 236, useAdvancedWrap: true },
    };

    this.leftEmojiTxt = this.add.text(0, 0, '', emojiStyle).setResolution(dpr).setOrigin(0.5).setDepth(4.6).setVisible(false);
    this.leftLabelTxt = this.add.text(0, 0, '', labelStyle).setResolution(dpr).setOrigin(0.5).setDepth(4.6).setVisible(false);
    this.rightEmojiTxt = this.add.text(0, 0, '', emojiStyle).setResolution(dpr).setOrigin(0.5).setDepth(4.6).setVisible(false);
    this.rightLabelTxt = this.add.text(0, 0, '', labelStyle).setResolution(dpr).setOrigin(0.5).setDepth(4.6).setVisible(false);

    this.gateRewardTxt = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 5,
        align: 'center',
      })
      .setResolution(dpr)
      .setOrigin(0.5)
      .setDepth(3.6)
      .setVisible(false);

    this.bossBubbleTxt = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#9333ea',
        stroke: '#ffffff',
        strokeThickness: 6,
      })
      .setResolution(dpr)
      .setOrigin(0.5)
      .setDepth(6.5)
      .setVisible(false);

    this.buddyCountTxt = this.add
      .text(0, 0, '', {
        fontFamily: 'system-ui, -apple-system, sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 6,
      })
      .setResolution(dpr)
      .setOrigin(0, 0.5)
      .setDepth(5.6)
      .setVisible(false);

    this.warnIcons = [];
    for (let i = 0; i < 3; i++) {
      this.warnIcons.push(
        this.add
          .text(0, 0, '', {
            fontFamily: 'Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif',
            fontSize: '40px',
            padding: { top: 4, bottom: 4, left: 4, right: 4 },
          })
          .setResolution(dpr)
          .setOrigin(0.5)
          .setDepth(6.4)
          .setVisible(false)
      );
    }

    this.callouts = [];
    for (let i = 0; i < 6; i++) {
      const txt = this.add
        .text(0, 0, '', {
          fontFamily: 'system-ui, -apple-system, sans-serif',
          fontSize: '26px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#1e293b',
          strokeThickness: 6,
          align: 'center',
        })
        .setResolution(dpr)
        .setOrigin(0.5)
        .setDepth(6.6)
        .setVisible(false);
      this.callouts.push({ txt, x: 0, y: 0, timer: 0, maxTimer: 0.85 });
    }
    // The answers on the doors keep their own emoji. Phaser hands canvases on, so each is put back.
    for (const txt of [this.gateRewardTxt, this.bossBubbleTxt, ...this.warnIcons, ...this.callouts.map((c) => c.txt)]) {
      txt.once('destroy', drawIconsOn(txt.context));
    }

    this.layoutBackground();
    this.seedScenery();
    this.bindInputs();

    this.scale.on('resize', (size: Phaser.Structs.Size) => {
      this.viewW = Math.max(320, size.width / RENDER_SCALE);
      this.viewH = Math.max(320, size.height / RENDER_SCALE);
      this.layoutBackground();
      if (this.phase === 'idle') this.renderFrame();
    });

    this.ready = true;
    if (this.pendingStart) this.prepareStage(this.pendingStart);
    else this.renderFrame();
  }

  private layoutBackground(): void {
    this.backdrop?.layout(this.biome.id, this.viewW, this.viewH, this.getHorizonY());
  }

  private seedScenery(): void {
    this.props = [];
    for (let i = 0; i < 8; i++) {
      this.props.push({ side: -1, z: i / 8 });
      this.props.push({ side: 1, z: (i + 0.5) / 8 });
    }
    this.pylons = [{ z: 0.15 }, { z: 0.55 }, { z: 0.95 }];
  }

  /** Pointer position as a place on the road */
  private roadX(px: number): number {
    return (px - this.viewW * 0.5) / Math.max(100, this.getRoadBottomHalfW() * 0.85);
  }

  /** Arrow keys pick a side at a question, and go one lane over where there are three */
  private keyLane(dir: -1 | 1): number {
    if (!this.chapterRun?.section) return dir * 0.58;
    return Phaser.Math.Clamp((Math.round(this.targetX / 0.58) + dir) * 0.58, -0.58, 0.58);
  }

  private bindInputs(): void {
    this.inputAbort?.abort();
    const ac = new AbortController();
    this.inputAbort = ac;
    const sig = { signal: ac.signal, passive: false };
    const canvas = this.game.canvas;

    const getCanvasX = (e: PointerEvent): number => {
      const rect = canvas.getBoundingClientRect();
      return ((e.clientX - rect.left) * this.viewW) / Math.max(1, rect.width);
    };

    canvas.addEventListener(
      'pointerdown',
      (e: PointerEvent) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (this.paused || this.card) return;
        if (this.phase !== 'running' && this.phase !== 'boss') return;
        e.preventDefault();
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // ignore if capture is unavailable
        }
        const px = getCanvasX(e);
        this.activePointerId = e.pointerId;
        this.pointerActive = true;
        this.pointerStartX = px;
        this.pointerDragged = false;

        if (this.phase === 'boss' && !this.bossFriend && !this.bossLost) {
          if (!this.bossWarning && this.manualFireTimer <= 0) {
            this.fireHeroVolley(true);
            this.manualFireTimer = 0.22;
          }
          // Tapping left/center/right during boss also steers Marble cleanly to dodge lanes!
          this.targetX = Phaser.Math.Clamp(this.roadX(px), -0.78, 0.78);
        }
        if (this.phase === 'running') {
          this.coachMoved();
          this.targetX = px < this.viewW * 0.5 ? -0.56 : 0.56;
          if (this.chapterRun?.section) this.targetX = this.roadX(px);
        }
      },
      sig
    );

    canvas.addEventListener(
      'pointermove',
      (e: PointerEvent) => {
        if (!this.pointerActive || this.paused || this.card) return;
        if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
        if (this.phase !== 'running' && this.phase !== 'boss') return;
        e.preventDefault();
        const px = getCanvasX(e);
        if (Math.abs(px - this.pointerStartX) > 6) {
          this.pointerDragged = true;
        }
        if (this.pointerDragged) {
          this.targetX = Phaser.Math.Clamp(this.roadX(px), -0.82, 0.82);
        }
      },
      sig
    );

    const release = (e: PointerEvent) => {
      if (this.activePointerId !== null && e.pointerId !== this.activePointerId) return;
      this.activePointerId = null;
      this.pointerActive = false;
      this.pointerDragged = false;
      if (this.phase === 'running' && !this.chapterRun?.section && Math.abs(this.targetX) < 0.1) {
        this.targetX = this.targetX < 0 ? -0.45 : 0.45;
      }
    };
    canvas.addEventListener('pointerup', release, { signal: ac.signal });
    canvas.addEventListener('pointercancel', release, { signal: ac.signal });
    canvas.addEventListener('lostpointercapture', release, { signal: ac.signal });

    this.keyDownHandler = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (this.paused || this.card || (this.phase !== 'running' && this.phase !== 'boss')) return;

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.keys.left = true;
        this.coachMoved();
        if (this.phase === 'running' || this.chapterRun?.section) this.targetX = this.keyLane(-1);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.keys.right = true;
        this.coachMoved();
        if (this.phase === 'running' || this.chapterRun?.section) this.targetX = this.keyLane(1);
      } else if (e.code === 'Space' || e.code === 'Enter') {
        if (this.phase === 'boss' && !this.bossFriend && !this.bossLost) {
          e.preventDefault();
          if (!this.bossWarning && !this.keys.fire && this.manualFireTimer <= 0) {
            this.fireHeroVolley(true);
            this.manualFireTimer = 0.22;
          }
          this.keys.fire = true;
        }
      }
    };

    this.keyUpHandler = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') this.keys.right = false;
      if (e.code === 'Space' || e.code === 'Enter') this.keys.fire = false;
    };

    window.addEventListener('keydown', this.keyDownHandler);
    window.addEventListener('keyup', this.keyUpHandler);
  }

  public startStage(opts: StartStageOptions): void {
    this.pendingStart = opts;
    this.startAsked = performance.now();
    if (this.ready) this.prepareStage(opts);
  }

  /** Fits the canvas and fetches the backdrop; the stage starts once that is up, has failed or takes too long */
  private prepareStage(opts: StartStageOptions): void {
    // Sync canvas dimensions once #game-root.is-active becomes visible
    const parent = this.scale.parent as HTMLElement | null;
    const rw = (parent?.clientWidth ?? 0) / RENDER_SCALE || window.innerWidth;
    const rh = (parent?.clientHeight ?? 0) / RENDER_SCALE || window.innerHeight;
    // A window resize while #game-root was hidden (display:none) shrinks the canvas to 0x0,
    // and resize() alone doesn't undo it in RESIZE mode: re-read the parent first.
    if (rw > 0 && rh > 0 && (rw !== this.viewW || rh !== this.viewH || this.game.canvas.width === 0)) {
      this.scale.getParentBounds();
      this.scale.refresh();
      this.scale.resize(rw * RENDER_SCALE, rh * RENDER_SCALE);
      this.viewW = rw;
      this.viewH = rh;
    }

    this.biome = BIOMES[opts.stage.biome] ?? BIOMES.meadow;
    this.applyBackdropTexture();
    this.startBy = Math.max(performance.now() + 2000, this.startAsked + BACKDROP_WAIT_MS);
    this.startIfReady();
  }

  private startIfReady(): boolean {
    const opts = this.pendingStart;
    if (!opts || !(this.backdrop?.settled || performance.now() > this.startBy)) return false;
    this.pendingStart = null;
    this.beginStage(opts);
    return true;
  }

  private beginStage(opts: StartStageOptions): void {
    stopSpeech();
    resetMathBoostHistory();

    this.age = opts.age;
    this.stage = opts.stage;
    this.isReview = opts.isReview;
    this.gentleBoss = opts.isReview || Boolean(opts.gentleBoss);
    this.muted = opts.muted;
    this.reducedMotion = opts.reducedMotion;
    this.speedMultiplier =
      opts.speedMultiplier ?? (opts.slowPace === false ? 1.5 : 1);
    this.heroId = opts.heroId ?? this.heroId;
    this.loadout = opts.loadout;
    this.applyHeroTexture();
    this.applyPencilWorld();
    this.startChapterRun(opts);

    this.paused = false;
    this.activePointerId = null;
    this.pointerActive = false;
    this.pointerDragged = false;
    this.keys = { left: false, right: false, fire: false };

    const total = opts.stage.questions.length;
    this.gateResults = new Array(total).fill('pending');
    this.gateIndex = 0;
    this.pendingMathBonus = false;
    this.mathBonusCount = 0;
    this.correctCount = 0;
    this.rightAtSpeeds = [];
    this.wrongCount = 0;
    this.missedTopicIds = [];
    this.clearedTopicIds = [];
    this.missedDetails = [];
    this.bonusAnswers = [];
    this.forgivenCount = 0;
    this.adaptive = new AdaptiveTracker(opts.adaptive ?? null);
    this.finalHelpers = 0;
    this.nextBonus = null;
    this.teachTopicIds = new Set(opts.teachTopicIds);
    this.coach = opts.firstRun ? { step: 'side', moved: false, time: 0 } : null;
    this.card = null;

    const lo = this.loadout;
    this.squadCount = 1 + (lo?.bonusBuddies ?? 0);
    this.wandLevel = lo?.startWand ?? 1;
    this.sizeLevel = 1;
    this.visualSizeScale = 1;
    this.maxHp = 100 + (lo?.bonusHp ?? 0);
    this.hp = this.maxHp;
    this.powerPercent = 100 + (lo?.bonusPower ?? 0);
    this.heroPose = REST;
    this.syncGear();
    this.combo = 0;
    this.maxCombo = 0;
    this.comboDecayTimer = 0;
    this.shieldFlash = 0;
    this.damageFlash = 0;
    this.monstersCleared = 0;
    this.petHelped = 0;
    this.petBreezeAt = 0;
    this.lastUpgrade = undefined;
    this.namedMonsters.clear();
    this.nameTag = null;
    this.upgradeFx = null;
    this.upgradePopTimer = 0;

    this.marbleX = -0.52;
    this.targetX = -0.52;
    this.rowTrailX = [-0.52, -0.52, -0.52, -0.52];
    this.marbleMood = 'run';
    this.moodTimer = 0;

    this.sparks = [];
    this.splashRings = [];
    this.particles = [];
    this.monsters = [];
    this.bouncing = [];
    this.telegraphs = [];
    this.bossOrbs = [];
    this.activeGate = null;
    this.gateCooldown = 0.3;
    this.waveSpawnTimer = 0.4;
    this.bossLevel = (opts.stage.index ?? 0) + 1;
    this.bossName = classicBoss(this.age, this.bossLevel).name;
    this.bossEnraged = false;
    this.bossWarning = false;
    this.bossWarningTimer = 0;
    this.bossFriend = false;
    this.bossLost = false;
    this.bossFled = false;
    this.sparkShieldUsed = false;
    this.lossReason = undefined;
    this.bossHitFlash = 0;
    this.bossCelebrateTimer = 0;
    this.bossBubbleTimer = 0;
    this.feedbackClearTimer = 0;
    this.readSec = 0;
    this.bossNext = false;
    for (const w of this.warnIcons) w.setVisible(false);
    for (const c of this.callouts) {
      c.timer = 0;
      c.txt.setVisible(false);
    }

    this.callbacks.onStageReady();
    this.callbacks.onGateFeedback(null);

    this.bossOnly = Boolean(opts.bossOnly) && this.bossStart?.stage === opts.stage;
    if (this.bossOnly) {
      Object.assign(this, this.bossStart?.run);
      this.hp = this.maxHp;
      this.gentleBoss = true;
      this.enterBossPhase();
    } else if (total === 0) {
      this.enterBossPhase();
    } else if (opts.goOn) {
      this.goOn(opts.goOn, opts.stage.questions);
    } else {
      this.phase = 'running';
      this.startKnowledgeGate(0);
    }

    this.emitHud();
  }

  /** Everything the result and the Boss are worked out from. What happens after the answer happens again. */
  private runState(gate: ActiveGate): RunState {
    const { gateResults, correctCount, rightAtSpeeds, wrongCount, forgivenCount, finalHelpers, mathBonusCount } = this;
    const { missedTopicIds, clearedTopicIds, missedDetails, bonusAnswers, combo, maxCombo, monstersCleared, petHelped } = this;
    const { squadCount, wandLevel, sizeLevel, hp, maxHp, powerPercent, waveSpawnTimer } = this;
    // On islands with chapters they hop off the road after each answer (leaveGate)
    const monsters = this.chapterRun ? [] : this.monsters;
    return {
      index: gate.index,
      wasExtra: Boolean(gate.bonus),
      run: {
        gateResults, correctCount, rightAtSpeeds, wrongCount, forgivenCount, finalHelpers, mathBonusCount,
        missedTopicIds, clearedTopicIds, missedDetails, bonusAnswers, combo, maxCombo, monstersCleared, petHelped,
        squadCount, wandLevel, sizeLevel, hp, maxHp, powerPercent, waveSpawnTimer, monsters,
      },
      adaptive: this.adaptive.toState(this.stage?.questions ?? []),
      challenges: this.chapterRun?.challenges ?? 0,
      teachTopicIds: [...this.teachTopicIds],
    };
  }

  private goOn(state: RunState, questions: QuestionItem[]): void {
    Object.assign(this, structuredClone(state.run));
    this.adaptive.goOn(state.adaptive, questions);
    if (this.chapterRun) this.chapterRun.challenges = state.challenges;
    this.sectionGate = null;
    this.gateIndex = state.index;
    this.phase = 'running';
    this.afterGate(state.wasExtra, state.index);
  }

  /** Review Cove and Today's Adventure keep the classic run, on every island */
  private startChapterRun(opts: StartStageOptions): void {
    this.chapterRun = null;
    this.boardwalk = chaptersOf(opts.age).length > 0 && BridgeRoad.ready(this);
    this.bridgeRoad?.setVisible(this.boardwalk);
    if (!this.boardwalk) return;
    this.bridgeRoad ??= new BridgeRoad(this);
    const plan = opts.isReview || opts.gentleBoss ? null : stagePlan(opts.age, opts.stage.index);
    if (!plan || opts.stage.questions.length === 0) return;
    this.chapterRun = new ChapterRun(plan, opts.stage.questions, {
      heroX: () => this.marbleX,
      heroZ: () => this.heroZ(),
      steer: (x) => (this.targetX = x),
      pace: () => Math.sqrt(this.getSpeedProfile().worldSpeed),
      calm: () => this.reducedMotion,
      sfx: (kind) => playSfx(kind, this.muted),
      say: (text) => speakPrompt(text, this.age, this.muted),
      callout: (text, color) => {
        const pos = this.getMarbleScreenPos();
        this.showCallout(text, pos.x, pos.y - 90, color);
      },
      stumble: (kind, free) => this.stumble(kind, free),
      reward: () => {
        const { kind, amount } = this.pickKnowledgeReward(this.gateIndex + 2);
        playSfx('levelUp', this.muted);
        this.applyReward(kind, 'add', amount);
        this.emitHud();
      },
      openDoors: (q) => this.spawnBossDoors(q),
      hud: () => this.emitHud(),
    }, this.bridgeRoad);
  }

  /** Where the hero stands on the road, as z */
  private heroZ(): number {
    const horizonY = this.getHorizonY();
    return Math.pow((this.getMarbleScreenPos().y - horizonY) / (this.viewH - horizonY), 1 / 1.75);
  }

  /** A bump or a splash: a wobble and a few hearts, never the end of the run */
  private stumble(kind: 'slip' | 'splash', free: boolean): void {
    const pos = this.getMarbleScreenPos();
    this.marbleMood = 'oops';
    this.moodTimer = 0.6;
    playSfx(kind === 'splash' ? 'wave' : 'gentle', this.muted);
    this.spawnSplashRing(pos.x, pos.y, kind === 'splash' ? 0x5cbcce : 0xfb923c, 100);
    this.showCallout(kind === 'splash' ? t('calloutSplash') : t('calloutBump'), pos.x, pos.y - 70, kind === 'splash' ? '#bae6fd' : '#fed7aa');
    if (free) return;
    this.combo = 0;
    this.hp = Math.min(this.hp, Math.max(20, this.hp - 6));
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.releaseInputs();
      stopSpeech();
    }
  }

  private releaseInputs(): void {
    this.activePointerId = null;
    this.pointerActive = false;
    this.pointerDragged = false;
    this.keys = { left: false, right: false, fire: false };
  }

  /** Stops the run until the child closes the card, then continues with `then`. */
  private showCard(card: RunCard, then?: (solved?: boolean) => void): void {
    this.card = card;
    this.releaseInputs();
    stopSpeech();
    this.renderFrame();
    if (card.kind !== 'missed') this.emitHud(); // takes the last question away from behind the card
    this.callbacks.onCard(card, (solved) => {
      if (this.card !== card) return; // the run was left or restarted meanwhile
      this.card = null;
      then?.(solved);
    });
  }

  public setSettings(opts: {
    muted?: boolean;
    reducedMotion?: boolean;
    slowPace?: boolean;
    speedMultiplier?: SpeedMultiplier;
    heroId?: HeroId;
  }): void {
    let changedHud = false;
    if (typeof opts.muted === 'boolean') {
      this.muted = opts.muted;
      if (this.muted) stopSpeech();
    }
    if (typeof opts.reducedMotion === 'boolean') {
      this.reducedMotion = opts.reducedMotion;
    }
    if (opts.speedMultiplier !== undefined) {
      const changed = opts.speedMultiplier !== this.speedMultiplier;
      this.speedMultiplier = opts.speedMultiplier;
      if (this.activeGate && !this.activeGate.resolved) {
        if (changed) this.activeGate.speeds?.push({ speed: this.speedMultiplier, sec: 0 });
        this.activeGate.postVoiceRemaining = Math.min(
          this.activeGate.postVoiceRemaining,
          this.getSpeedProfile().postVoice
        );
      }
      changedHud = true;
    } else if (typeof opts.slowPace === 'boolean') {
      this.speedMultiplier = opts.slowPace ? 1 : 1.5;
      changedHud = true;
    }
    if (opts.heroId && opts.heroId !== this.heroId) {
      this.heroId = opts.heroId;
      this.applyHeroTexture();
      changedHud = true;
    }
    if (changedHud && this.ready) {
      this.emitHud();
    }
  }

  public stopRun(): void {
    stopSpeech();
    this.pendingStart = null;
    this.phase = 'idle';
    this.paused = false;
    this.card = null;
    this.activePointerId = null;
    this.pointerActive = false;
    this.pointerDragged = false;
    this.keys = { left: false, right: false, fire: false };
    this.activeGate = null;
    this.sparks = [];
    this.splashRings = [];
    this.monsters = [];
    this.telegraphs = [];
    this.bossOrbs = [];
    this.particles = [];
    this.bossFriend = false;
    this.bossLost = false;
    this.sparkShieldUsed = false;
    this.lossReason = undefined;
    this.bossWarning = false;
    this.bossEnraged = false;
    this.upgradeFx = null;
    this.chapterRun = null;
    this.bridgeRoad?.setVisible(false);
    this.boardwalk = false;
    this.hideGateText();
    this.bossSprite?.setVisible(false);
    this.bossBubbleTxt?.setVisible(false);
    for (const w of this.warnIcons) w.setVisible(false);
    for (const s of this.monsterSprites) s.setVisible(false);
    for (const b of this.buddySprites) b.setVisible(false);
    for (const c of this.callouts) {
      c.timer = 0;
      c.txt.setVisible(false);
    }
    this.callbacks.onGateFeedback(null);
    this.emitHud();
    if (this.ready) this.renderFrame();
  }

  public cleanup(): void {
    stopSpeech();
    this.inputAbort?.abort();
    this.inputAbort = undefined;
    if (this.keyDownHandler) window.removeEventListener('keydown', this.keyDownHandler);
    if (this.keyUpHandler) window.removeEventListener('keyup', this.keyUpHandler);
  }

  private emitHud(): void {
    const isMathBonus = Boolean(this.activeGate?.isMathBonus && this.phase === 'running');
    const q = this.activeGate?.question ?? this.stage?.questions[this.gateIndex];
    const run = this.chapterRun;
    const cue = this.bossWarning ? null : (run?.cue ?? null);
    // On chapter islands nothing is asked while boards, twists or the finish are on
    const idleRoad = (Boolean(run) || Boolean(this.card && this.card.kind !== 'missed')) && (!this.activeGate || this.activeGate.resolved);
    const puzzle = Boolean(q?.puzzle) && !this.activeGate?.bonus && !this.activeGate?.bossDoor;
    const asking = !idleRoad && !puzzle && (this.phase === 'running' || Boolean(this.activeGate?.bossDoor)) && !isMathBonus;
    const prompt = idleRoad
      ? cue?.hint ?? ''
      : this.phase === 'boss' && !this.activeGate?.bossDoor
        ? this.age === 4
          ? t('island4BossTap')
          : t('bossTap')
        : isMathBonus
          ? 'Maths Power-Up! Pick the bigger boost!'
          : puzzle
            ? this.activeGate?.puzzle && !this.activeGate.resolved && !this.card ? t('puzzleAhead') : ''
            : q?.prompt ?? '';

    // The sign of the way round and the finish pass through the bottom corner of a tall screen. The card stays away
    // until something else begins, or it would blink in front of the next question.
    const signOnRoad = run?.section?.id === 'finish' || Boolean(run?.wayRound && this.phase === 'running' && (run.section || !this.activeGate));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      age: this.age,
      stageTitle: this.stage?.title ?? '',
      gateIndex: this.gateIndex,
      totalGates: this.stage?.questions.length ?? 0,
      gateResults: [...this.gateResults],
      prompt,
      questionSubject: asking ? q?.subject : undefined,
      leftOption: asking ? q?.left : undefined,
      rightOption: asking ? q?.right : undefined,
      topicId: asking && q ? voiceClip(q) : undefined,
      cue: cue ? { icon: cue.icon, title: cue.title } : undefined,
      shieldBoss: Boolean(run?.fight),
      signOnRoad,
      questionAge: q?.age ?? this.age,
      bonusKind: this.phase === 'running' ? this.activeGate?.bonus : undefined,
      sparkPower: this.wandLevel,
      squadCount: this.squadCount,
      wandLevel: this.wandLevel,
      hp: Math.max(0, Math.round(this.hp)),
      maxHp: this.maxHp,
      sizeLevel: this.sizeLevel,
      powerPercent: this.powerPercent,
      combo: this.combo,
      monstersCleared: this.monstersCleared,
      nextRewardKind: this.phase === 'running' && !cue ? this.activeGate?.rewardKind : undefined,
      nextRewardAmount: this.phase === 'running' ? this.activeGate?.rewardAmount : undefined,
      isMathBonus,
      coach: this.coach && asking ? { step: this.coach.step, moved: this.coach.moved } : undefined,
      bossHp: Math.max(0, Math.ceil(this.bossHp)),
      bossMaxHp: this.bossMaxHp,
      bossLevel: this.bossLevel,
      bossName: this.bossName,
      bossEnraged: this.bossEnraged,
      bossWarning: this.bossWarning,
      bossZ: this.bossZ,
      bossDanger: this.getBossDanger(),
      wrongCount: this.bossWrongs(),
      lastUpgrade: this.lastUpgrade,
      speedMultiplier: this.speedMultiplier,
      heroId: this.heroId,
      isIsland4: this.age === 4,
    });
  }

  private pushFeedback(fb: GateFeedback | null, durationSec = 0, readSec = 0): void {
    this.callbacks.onGateFeedback(fb);
    this.feedbackClearTimer = fb && durationSec > 0 ? durationSec : 0;
    this.readSec = readSec;
  }

  private pickKnowledgeReward(index: number): { kind: RewardKind; amount: number } {
    const raw = REWARD_CYCLE[index % REWARD_CYCLE.length];
    if (raw === 'squad' && this.squadCount < MAX_SQUAD) {
      return { kind: 'squad', amount: Math.min(2, MAX_SQUAD - this.squadCount) };
    }
    if (raw === 'weapon' && this.wandLevel < MAX_WAND_LEVEL) {
      return { kind: 'weapon', amount: this.wandLevel + 1 };
    }
    if (raw === 'giant' && this.sizeLevel < MAX_SIZE_LEVEL) {
      return { kind: 'giant', amount: this.sizeLevel + 1 };
    }
    if (raw === 'hp') {
      return { kind: 'hp', amount: 30 };
    }
    if (raw === 'power' && this.powerPercent < MAX_POWER_PERCENT) {
      return { kind: 'power', amount: 25 };
    }
    if (this.squadCount < MAX_SQUAD) {
      return { kind: 'squad', amount: Math.min(2, MAX_SQUAD - this.squadCount) };
    }
    return { kind: 'power', amount: 25 };
  }

  private waveSize(): number {
    return Math.min(5, 3 + Math.floor(this.gateIndex / 3));
  }

  /** Monsters a classic Boss calls when half its power is gone */
  private classicMinions(): number {
    return this.bossLevel >= 3 ? 3 : 2;
  }

  private spawnMonsterWave(startZ = 0.24, countOverride?: number, maxTierOverride?: 1 | 2 | 3): void {
    const stageProgress = this.gateIndex;
    const count = countOverride ?? this.waveSize();
    const lanes = [-0.56, -0.2, 0.2, 0.56, 0];

    for (let i = 0; i < count; i++) {
      if (this.monsters.length >= 10) break;
      let tier: 1 | 2 | 3 = 1;
      if (maxTierOverride) {
        tier = i === count - 1 ? maxTierOverride : (Math.max(1, maxTierOverride - 1) as 1 | 2 | 3);
      } else if (stageProgress >= 6) {
        tier = i === count - 1 ? 3 : 2;
      } else if (stageProgress >= 3) {
        tier = i >= count - 2 ? 2 : 1;
      }
      const baseHp =
        tier === 1
          ? 20 + Math.floor(Math.random() * 9)
          : tier === 2
            ? 55 + Math.floor(Math.random() * 21)
            : 120 + Math.floor(Math.random() * 41);
      const hp = this.age === 4 ? Math.round(baseHp * 0.65) : baseHp;
      const lane = lanes[i % lanes.length] + (Math.random() - 0.5) * 0.1;
      const z = startZ + Math.floor(i / 2) * 0.08 + Math.random() * 0.03;

      this.monsters.push({
        lane: Phaser.Math.Clamp(lane, -0.72, 0.72),
        z,
        tier,
        hp,
        maxHp: hp,
        hitFlash: 0,
        alive: true,
        look: Math.random(),
      });
    }
  }

  /** Largest answer text that fits the gate plaque without splitting a word across lines. */
  private fitGateLabel(txt: Phaser.GameObjects.Text, text: string): void {
    const wordCount = text.trim().split(/\s+/).length;
    for (const size of [40, 36, 32, 30, 28, 26, 24, 22, 20, 17]) {
      txt.setFontSize(`${size}px`).setText(text);
      const drawnWords = txt.getWrappedText(text).join(' ').trim().split(/\s+/).length;
      if (drawnWords === wordCount && txt.height <= 86) return;
    }
  }

  /** Next stage question, after its teach card (first meeting) or solution card (Review Cove). */
  private startKnowledgeGate(index: number): void {
    const q = this.stage?.questions[index];
    if (!q) {
      this.enterBossPhase();
      return;
    }
    this.gateIndex = index;
    const spawn = () => this.spawnKnowledgeGate(q, index);
    if (this.isReview) {
      this.showCard({ kind: 'solution', record: this.answerRecord(q) }, spawn);
    } else if (this.teachTopicIds.has(q.topicId)) {
      this.showCard({ kind: 'teach', question: q }, spawn);
    } else {
      spawn();
    }
  }

  /** Misses the Boss counts: each right Helper cancels one, and Review Cove and Today's Adventure never get Storm Armor. */
  private bossWrongs(): number {
    if (this.gentleBoss) return Math.min(this.wrongCount, STORM_ARMOR_WRONGS - 1);
    return Math.max(0, this.wrongCount - this.forgivenCount);
  }

  private spawnKnowledgeGate(q: QuestionItem, index: number, bonus?: BonusKind): void {
    const reward = this.pickKnowledgeReward(bonus ? index + 1 : index);
    this.callbacks.onQuestionShown?.(q);
    const sp = this.getSpeedProfile();

    this.activeGate = {
      isMathBonus: false,
      bonus,
      index,
      question: q,
      puzzle: q.puzzle && !bonus ? {} : undefined,
      speeds: [{ speed: this.speedMultiplier, sec: 0 }],
      // Nothing to read on the way to a puzzle, the run waits there
      readingSec: q.puzzle && !bonus ? 0 : readingSec(q, (this.stage?.questions ?? []).filter((other) => !other.puzzle)),
      z: 0.04,
      resolved: false,
      rewardKind: reward.kind,
      rewardAmount: reward.amount,
      fadeTimer: 0,
      postVoiceRemaining: sp.postVoice,
      cruiseElapsed: 0,
    };

    const puzzle = this.activeGate.puzzle;
    if (puzzle) this.writePuzzleGate();
    else this.writeDoors(q);

    this.spawnMonsterWave(0.28);
    this.waveSpawnTimer = 4.6;

    this.emitHud();
    if (this.age <= 10) {
      const gateRef = this.activeGate;
      const ask = () =>
        speakQuestion({
          age: q.age ?? this.age,
          topicId: voiceClip(q),
          prompt: puzzle ? t('puzzleAhead') : q.prompt,
          left: puzzle ? undefined : q.left,
          right: puzzle ? undefined : q.right,
          muted: this.muted,
          rateMultiplier: sp.audioRate,
          onDone: () => {
            if (this.activeGate === gateRef) {
              gateRef.postVoiceRemaining = this.getSpeedProfile().postVoice;
            }
          },
        });
      if (this.coach) speakQuestion({ age: this.age, prompt: `${t('coachTap')}. ${t('coachRun')}.`, muted: this.muted, onDone: ask });
      else ask();
    }
  }

  private coachMoved(): void {
    if (!this.coach || this.coach.moved || !this.activeGate) return;
    this.coach = { step: 'answer', moved: true, time: 0 };
    this.emitHud();
  }

  /** The second line follows the first, or her first move. After a move it leaves; the first answer ends it all. */
  private updateCoach(dt: number): void {
    const c = this.coach;
    if (!c || !this.activeGate) return;
    c.time += dt;
    if (this.activeGate.resolved || (c.moved && c.time >= COACH_SEC)) this.coach = null;
    else if (c.step === 'side' && c.time >= COACH_SEC) c.step = 'answer';
    else return;
    this.emitHud();
  }

  /** Two doors in front of a shield Boss, at the same pace as a question gate */
  private spawnBossDoors(q: QuestionItem): void {
    const swaps = Boolean(this.chapterRun?.fight?.move.door?.swap);
    const sp = this.getSpeedProfile();
    this.callbacks.onQuestionShown?.(q);
    this.activeGate = {
      isMathBonus: false,
      bossDoor: { swapAt: swaps ? 0.4 : null },
      index: this.gateIndex,
      question: q,
      z: 0.04,
      resolved: false,
      rewardKind: 'power',
      rewardAmount: 0,
      fadeTimer: 0,
      postVoiceRemaining: sp.postVoice,
      cruiseElapsed: 0,
    };
    this.writeDoors(q);
    this.gateRewardTxt.setText('');
    const gateRef = this.activeGate;
    speakQuestion({
      age: q.age ?? this.age,
      prompt: q.prompt,
      left: q.left,
      right: q.right,
      muted: this.muted,
      rateMultiplier: sp.audioRate,
      onDone: () => {
        gateRef.postVoiceRemaining = this.getSpeedProfile().postVoice;
      },
    });
  }

  private writeDoors(q: QuestionItem): void {
    this.writeDoorPicture(this.leftEmojiTxt, q.emojiLeft);
    this.fitGateLabel(this.leftLabelTxt, q.left);
    this.writeDoorPicture(this.rightEmojiTxt, q.emojiRight);
    this.fitGateLabel(this.rightLabelTxt, q.right);
  }

  /** One wide board, the same whichever way she steers */
  private writePuzzleGate(): void {
    const undo = drawIconsOn(this.leftEmojiTxt.setText('').context);
    this.writeDoorPicture(this.leftEmojiTxt, '🧩');
    undo();
    this.fitGateLabel(this.leftLabelTxt, t('puzzleGate'));
  }

  /** A white sticker edge round the picture, painted once per picture, keeps it clear of what walks behind the glass */
  private writeDoorPicture(txt: Phaser.GameObjects.Text, picture: string): void {
    if (txt.text === picture) return;
    txt.setText(picture);
    if (!picture) return;
    const { canvas, context: ctx } = txt;
    const white = document.createElement('canvas');
    white.width = canvas.width;
    white.height = canvas.height;
    const wctx = white.getContext('2d')!;
    wctx.drawImage(canvas, 0, 0);
    wctx.globalCompositeOperation = 'source-in';
    wctx.fillStyle = '#ffffff';
    wctx.fillRect(0, 0, white.width, white.height);
    const edge = 5 * txt.style.resolution;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'destination-over';
    for (let a = 0; a < 16; a++) ctx.drawImage(white, Math.cos((a * Math.PI) / 8) * edge, Math.sin((a * Math.PI) / 8) * edge);
    ctx.restore();
  }

  /** How far shut the swapping doors are: 1 open, 0 closed. Calm Motion changes them without the turn. */
  private doorOpenness(gate: ActiveGate): number {
    const at = gate.bossDoor?.swapAt;
    if (!at || this.reducedMotion) return 1;
    return Math.min(1, Math.abs(gate.z - at) / 0.025);
  }

  private updateBossDoors(gate: ActiveGate, dt: number): void {
    if (gate.resolved) {
      gate.fadeTimer -= dt;
      if (gate.fadeTimer <= 0) {
        this.activeGate = null;
        this.hideGateText();
      }
      return;
    }
    const before = gate.z;
    this.advanceKnowledgeGate(gate, dt, this.getSpeedProfile());
    const swapAt = gate.bossDoor!.swapAt;
    if (swapAt !== null && before < swapAt - 0.09 && gate.z >= swapAt - 0.09) {
      this.gateRewardTxt.setText(`🔄 ${t('doorsSwapping')}`);
      playSfx('bossWarn', this.muted);
    }
    if (swapAt !== null && before < swapAt && gate.z >= swapAt) {
      gate.question = swapSides(gate.question!);
      this.writeDoors(gate.question);
      this.gateRewardTxt.setText(`👀 ${t('doorsSwapped')}`);
      this.emitHud();
    }
    if (gate.z >= 0.96) this.resolveBossDoors(gate);
  }

  private resolveBossDoors(gate: ActiveGate): void {
    const q = gate.question!;
    gate.resolved = true;
    gate.chosenSide = this.marbleX < 0 ? 'left' : 'right';
    const ok = gate.chosenSide === q.correct;
    gate.outcome = ok ? 'correct' : 'wrong';
    gate.fadeTimer = 0.6;
    stopSpeech();
    if (ok) {
      this.bumpCombo();
      this.marbleMood = 'happy';
      this.moodTimer = 0.9;
    } else {
      this.marbleMood = 'oops';
      this.moodTimer = 1;
      playSfx('wrong', this.muted);
      // The next move waits behind this card
      this.showCard({ kind: 'missed', record: this.answerRecord(q, gate.chosenSide) }, () => this.afterBossDoors(false));
      return;
    }
    this.afterBossDoors(ok);
  }

  private afterBossDoors(ok: boolean): void {
    if (this.chapterRun?.doorAnswered(ok) === 'flyHome') this.loseBoss('flew_away');
    this.emitHud();
  }

  private spawnMathBonusGate(): void {
    stopSpeech();
    const mathGate = createMathBoostGate(this.age, this.mathBonusCount);
    this.mathBonusCount++;
    const better = mathGate.betterSide === 'left' ? mathGate.left : mathGate.right;

    this.activeGate = {
      isMathBonus: true,
      index: this.gateIndex,
      mathGate,
      z: 0.06,
      resolved: false,
      rewardKind: better.kind,
      rewardAmount: better.value,
      fadeTimer: 0,
      postVoiceRemaining: 0,
      cruiseElapsed: 0,
    };

    // Rewards are ours to draw; the next question writes its own emoji again
    const undo = [this.leftEmojiTxt, this.rightEmojiTxt].map((txt) => drawIconsOn(txt.setText('').context));
    this.writeDoorPicture(this.leftEmojiTxt, mathGate.left.emoji);
    this.leftLabelTxt.setFontSize('34px').setText(mathGate.left.label);
    this.writeDoorPicture(this.rightEmojiTxt, mathGate.right.emoji);
    for (const back of undo) back();
    this.rightLabelTxt.setFontSize('34px').setText(mathGate.right.label);

    this.spawnMonsterWave(0.26);
    this.emitHud();
  }

  private enterBossPhase(): void {
    this.bossNext = false;
    this.phase = 'boss';
    const { squadCount, wandLevel, sizeLevel, powerPercent, maxHp, correctCount, wrongCount } = this;
    const { forgivenCount, monstersCleared, maxCombo, missedDetails, gateResults } = this;
    this.bossClearY = 0;
    this.bossClearAt = 0;
    this.bossStart = {
      stage: this.stage,
      run: {
        squadCount, wandLevel, sizeLevel, powerPercent, maxHp, correctCount, wrongCount,
        forgivenCount, monstersCleared, maxCombo, missedDetails, gateResults,
      },
    };
    this.bossVolleys = 0;
    this.bossHeldVolleys = 0;
    this.bossOrbHits = 0;
    this.activeGate = null;
    this.monsters = [];
    this.telegraphs = [];
    this.bossOrbs = [];
    this.hideGateText();
    this.bossFriend = false;
    this.bossLost = false;
    this.bossEnraged = false;
    this.bossHitFlash = 0;
    this.bossDmgSum = 0;
    this.bossCelebrateTimer = 0;
    this.bossZ = this.age === 4 ? 0.28 : BOSS_START_Z;
    this.bossLaneX = 0;

    const stageIdx = this.stage?.index ?? 0;
    this.bossLevel = stageIdx + 1;

    if (this.chapterRun) {
      this.enterShieldBoss(this.chapterRun);
    } else if (this.age === 4) {
      // Gentle cuddly tickle boss on Island 4!
      this.bossName = 'Cuddly Puff';
      this.bossWarning = false;
      this.bossWarningTimer = 0;
      const powerMult = this.powerPercent / 100;
      const estDps = (this.wandLevel * 12 + this.squadCount * 5) * powerMult;
      this.bossMaxHp = Math.round(90 + estDps * 1.6);
      this.bossHp = this.bossMaxHp;
      if (this.bossSprite && this.hasTex('monster-t3')) {
        this.bossSprite.setTexture('monster-t3');
      }
      speakPrompt(t('island4BossIntro'), this.age, this.muted); // its bar shows what to do; a card would cover its face
    } else {
      // Real Escalating Tactical Boss Battle on Islands 6, 7, 8!
      this.sparkShieldUsed = false;
      const boss = classicBoss(this.age, this.bossLevel);
      this.bossName = boss.name;
      if (this.bossSprite && this.hasTex(boss.texture)) this.bossSprite.setTexture(boss.texture);

      const { sizeLevel, wandLevel, squadCount, powerPercent } = this;
      this.bossMaxHp = bossHpFor({ wandLevel, squadCount, sizeLevel, powerPercent }, this.loadout, classicBossSeconds(this.bossWrongs()));
      this.bossHp = this.bossMaxHp;

      this.bossWarning = true;
      this.bossWarningTimer = 1.5;
      this.bossAttackTimer = 0.85;
      playSfx('bossWarn', this.muted);

      this.pushFeedback(null); // the warning says it all, and a second box would cover the Boss
      if (this.age <= 10) {
        speakPrompt(`${this.bossName} ahead! Dodge and blast!`, this.age, this.muted);
      }
    }

    this.emitHud();
  }

  private enterShieldBoss(run: ChapterRun): void {
    run.startBoss(this.missedTopicIds);
    const def = run.bossDef;
    this.bossName = t(def.name);
    if (this.bossSprite && this.hasTex(def.art.key)) this.bossSprite.setTexture(def.art.key);
    const { sizeLevel, wandLevel, squadCount, powerPercent } = this;
    const perShield = bossHpFor({ wandLevel, squadCount, sizeLevel, powerPercent }, this.loadout, OPEN_SEC);
    this.bossMaxHp = perShield * def.moves.length;
    this.bossHp = this.bossMaxHp;
    this.bossAside = 0;
    this.bossAbove = 0;
    this.bossWarning = true;
    this.bossWarningTimer = 1.5;
    playSfx('bossWarn', this.muted);
    speakPrompt(t('bossAhead', { name: this.bossName }), this.age, this.muted);
  }

  /** HP left when the shield that is open now has been used up */
  private shieldFloor(run: ChapterRun): number {
    return (this.bossMaxHp / run.bossDef.moves.length) * (run.fight?.shieldsLeft ?? 0);
  }

  private updateShieldBoss(run: ChapterRun, dt: number): void {
    if (this.activeGate) this.updateBossDoors(this.activeGate, dt);
    if (this.card) return;
    this.bossLaneX = this.reducedMotion || run.step === 'open' ? this.bossLaneX * 0.9 : Math.sin(this.playTime * 1.1) * 0.4;
    // Open: it comes a little closer. Otherwise it stays back, behind the doors and the road pieces
    const goal = run.step === 'open' ? 0.36 : BOSS_START_Z;
    this.bossZ += (goal - this.bossZ) * Math.min(1, dt * 5);
    const doors = Boolean(this.activeGate?.bossDoor && !this.activeGate.resolved);
    this.bossAbove += (Number(doors && this.tallView()) - this.bossAbove) * Math.min(1, dt * 5);
    const id = run.section?.id;
    const stones = id === 'roll' || (id === 'rocks' && run.plan.known !== null); // they come from where it stands
    const aside = (doors && !this.tallView()) || stones || id === 'lilies' || Boolean(run.section?.pieces[0]?.label);
    this.bossAside += (Number(aside) - this.bossAside) * Math.min(1, dt * 5);
    if (run.step === 'open') this.fireAtBoss(dt);
    else this.sparks = [];
    const todo = run.updateBoss(dt);
    if (todo === 'flyHome') this.loseBoss('flew_away');
    else if (todo === 'spent') this.hitBoss(this.bossHp, false);
  }

  update(_time: number, deltaMs: number): void {
    if (!this.ready || (this.pendingStart && !this.startIfReady())) return;
    if (this.paused || this.card) return;
    const dt = Math.min(0.05, deltaMs / 1000);

    if (this.phase === 'idle') {
      this.idleDrawAccum += dt;
      if (this.idleDrawAccum < 0.066) return;
      const step = this.idleDrawAccum;
      this.idleDrawAccum = 0;
      this.elapsed += step;
      if (!this.reducedMotion) {
        this.roadScroll = (this.roadScroll + step * 0.35) % 1;
        this.advanceScenery(step * 0.2);
      }
      this.renderFrame();
      return;
    }

    this.elapsed += dt;
    const reading = this.reading;
    const stay = this.activeGate?.resolved ? undefined : this.activeGate?.speeds?.at(-1);
    if (stay) stay.sec += deltaMs / 1000;

    if (this.feedbackClearTimer > 0) {
      // The next question waits for an answer's message, so on the road it follows the chosen speed
      const onRoad = this.phase === 'running' && !this.bossFriend;
      this.feedbackClearTimer -= dt * (onRoad ? this.getSpeedProfile().worldSpeed : 1);
      if (this.feedbackClearTimer <= 0 && this.readSec <= 0) {
        this.callbacks.onGateFeedback(null);
      }
    }

    for (const b of this.bouncing) b.t += dt / 0.7;
    this.bouncing = this.bouncing.filter((b) => b.t < 1);

    if (this.shieldFlash > 0) {
      this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.2);
    }
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.8);
    }
    if (this.upgradePopTimer > 0) {
      this.upgradePopTimer = Math.max(0, this.upgradePopTimer - dt);
    }
    if (this.upgradeFx) {
      this.upgradeFx.timer -= dt;
      if (this.upgradeFx.timer <= 0) this.upgradeFx = null;
    }

    // Smooth spring-scaled Marble size growth (1.0x -> 1.22x -> 1.44x -> 1.66x)
    const targetSize = SIZE_SCALES[Math.min(this.sizeLevel - 1, SIZE_SCALES.length - 1)] ?? 1;
    this.visualSizeScale += (targetSize - this.visualSizeScale) * (1 - Math.exp(-8 * dt));

    if (this.combo > 0 && !reading) {
      this.comboDecayTimer -= dt;
      if (this.comboDecayTimer <= 0) {
        this.combo = 0;
        this.emitHud();
      }
    }

    // Hero steering + spring-lagged squad row trailing
    const keySteerSpeed = this.phase === 'boss' ? 1.85 : 1.45;
    if (this.chapterRun?.section) {
      const [min, max] = this.chapterRun.section.range();
      // One lane per key press; holding a key steers only where the way is not in lanes
      const drift = this.chapterRun.section.id === 'rope' ? Number(this.keys.right) - Number(this.keys.left) : 0;
      this.targetX = Phaser.Math.Clamp(this.targetX + drift * dt * 0.9, min, max);
    } else if (this.keys.left && !this.keys.right) {
      this.targetX = Math.max(-0.78, this.targetX - dt * keySteerSpeed);
    } else if (this.keys.right && !this.keys.left) {
      this.targetX = Math.min(0.78, this.targetX + dt * keySteerSpeed);
    }
    const steerLerp = 1 - Math.exp(-14 * dt);
    this.marbleX += (this.targetX - this.marbleX) * steerLerp;

    const r0 = 1 - Math.exp(-9 * dt);
    const r1 = 1 - Math.exp(-6.5 * dt);
    const r2 = 1 - Math.exp(-5 * dt);
    const r3 = 1 - Math.exp(-3.8 * dt);
    this.rowTrailX[0] += (this.marbleX - this.rowTrailX[0]) * r0;
    this.rowTrailX[1] += (this.rowTrailX[0] - this.rowTrailX[1]) * r1;
    this.rowTrailX[2] += (this.rowTrailX[1] - this.rowTrailX[2]) * r2;
    this.rowTrailX[3] += (this.rowTrailX[2] - this.rowTrailX[3]) * r3;

    if (this.moodTimer > 0) {
      this.moodTimer -= dt;
      if (this.moodTimer <= 0 && this.phase !== 'complete') {
        this.marbleMood = 'run';
      }
    }

    for (const c of this.callouts) {
      if (c.timer > 0) {
        c.timer -= dt;
        if (!this.chapterRun || !this.activeGate || c.y > this.gateBottom + 26) c.y -= 42 * dt;
        c.txt.setPosition(c.x, c.y).setAlpha(Phaser.Math.Clamp(c.timer / 0.35, 0, 1));
        if (c.timer <= 0) c.txt.setVisible(false);
      }
    }

    if (this.bossBubbleTimer > 0) {
      this.bossBubbleTimer -= dt;
      if (this.bossBubbleTimer <= 0) this.bossBubbleTxt.setVisible(false);
    }

    const sp = this.getSpeedProfile();
    const speedMult = (this.phase === 'boss' && (this.bossFriend || this.bossLost) ? 0.3 : 1) * sp.worldSpeed;
    this.roadScroll = (this.roadScroll + dt * 1.6 * speedMult) % 1;
    this.advanceScenery(this.chapterRun ? dt * this.chapterRun.speed : dt * 0.58 * speedMult);

    if (reading) {
      this.waitForReader(dt);
    } else if (this.phase === 'running') {
      this.updateRunning(dt);
    } else if (this.phase === 'boss') {
      this.updateBoss(dt);
    }

    if (!reading) this.updateSparks(dt);
    this.updateSplashRings(dt);
    this.updateParticles(dt);
    this.renderFrame();
  }

  /** A message stands past its own time: no gate, monster, spark or combo clock moves until it goes */
  private get reading(): boolean {
    return this.readSec > 0 && this.feedbackClearTimer <= 0 && !this.activeGate;
  }

  /** The clock of the fight and the shots, which such a wait does not move on */
  private get playTime(): number {
    return this.elapsed - this.readTotal;
  }

  private waitForReader(dt: number): void {
    this.readSec -= dt;
    this.readTotal += dt;
    this.chapterRun?.update(dt); // no section is on: only the boards roll by
    if (this.readSec > 0) return;
    this.callbacks.onGateFeedback(null);
    if (this.bossNext) this.enterBossPhase();
  }

  private advanceScenery(dz: number): void {
    if (this.pencil) this.pencilWorld?.advance(dz);
    if (this.boardwalk && !this.chapterRun && this.bridgeRoad) this.bridgeRoad.scroll += dz;
    for (const p of this.props) {
      p.z += dz;
      if (p.z > 1.15) p.z -= 1.15;
    }
    for (const py of this.pylons) {
      py.z += dz * 1.15;
      if (py.z > 1.18) py.z -= 1.18;
    }
  }

  /** Boards, ways round, twists and the finish line. Nothing is fired here: the road needs both eyes. */
  private updateSection(run: ChapterRun, dt: number): void {
    const gate = this.activeGate;
    if (gate) {
      gate.fadeTimer -= dt * 1.6;
      gate.z += dt * 0.35;
      if (gate.fadeTimer <= 0) {
        this.activeGate = null;
        this.hideGateText();
      }
    }
    const id = run.section?.id;
    if (!run.update(dt)) return;
    this.activeGate = null;
    this.hideGateText();
    if (id === 'finish') this.celebrateFinish();
    else if (this.sectionGate) {
      const { wasExtra, index } = this.sectionGate;
      this.sectionGate = null;
      this.afterGate(wasExtra, index);
    }
    this.emitHud();
  }

  private celebrateFinish(): void {
    this.bossFriend = true; // the same short cheer as after a Boss, without one
    this.bossCelebrateTimer = 1.4;
    this.marbleMood = 'cheer';
    this.moodTimer = 2;
    playSfx('victory', this.muted);
    const pos = this.getMarbleScreenPos();
    this.spawnBurst(pos.x, pos.y - 60, 30, SPARK_COLORS);
    this.pushFeedback(
      {
        kind: 'bossFriend',
        badge: t('finishBadge'),
        message: t('stageCompleteScore', { correct: this.correctCount, total: this.stage?.questions.length ?? 0 }),
      },
      1.5
    );
  }

  /** The answered gate a bridge or a way round belongs to */
  private sectionGate: { wasExtra: boolean; index: number } | null = null;

  private leaveGate(gate: ActiveGate, ok: boolean): void {
    if (!this.chapterRun) return;
    this.sectionGate = { wasExtra: Boolean(gate.bonus), index: gate.index };
    // Monsters still on the road hop off before the boards move
    for (const m of this.monsters) {
      const pos = this.project(m.lane, m.z);
      this.spawnBurst(pos.x, pos.y - 16 * pos.scale, 5, SPARK_COLORS);
    }
    this.monsters = [];
    this.sparks = [];
    this.chapterRun.answered(ok, gate.chosenSide === 'left' ? -1 : 1);
  }

  /** Chooses what comes after an answered gate: a twist, a bonus gate, the next question or the end */
  private afterGate(wasExtra: boolean, finishedIdx: number): void {
    const run = this.chapterRun;
    const nextIdx = finishedIdx + 1;
    const hasMore = Boolean(this.stage && nextIdx < this.stage.questions.length);
    const extraSlot = hasMore && !wasExtra && nextIdx % 2 === 0;
    // Open misses still get their Helper after the last question, before the Boss
    const finalHelper =
      !hasMore && this.adaptive.helperDue && this.finalHelpers < MAX_FINAL_HELPERS;
    if (finalHelper) this.finalHelpers++;
    if (extraSlot || finalHelper) this.nextBonus = this.adaptive.take();
    if (run && this.nextBonus?.kind === 'harder' && !run.allowChallenge()) this.nextBonus = null;
    if (!hasMore && !this.nextBonus) {
      if (run?.plan.known) this.monstersCleared += this.classicMinions() + 1;
      if (run?.plan.ending === 'finish') run.startFinish();
      else if (this.feedbackClearTimer > 0) {
        this.bossNext = true;
        this.readSec = this.feedbackClearTimer / this.getSpeedProfile().worldSpeed;
        this.feedbackClearTimer = 0;
      } else this.enterBossPhase();
      return;
    }
    this.pendingMathBonus = extraSlot && !this.nextBonus && (!run || run.mathAfter(nextIdx));
    // XP counts monsters, so a twist in the place of a math gate pays for the ones that gate would have brought.
    // The 1 more, here and before the Boss, is measured (tools/sim.html): with it the average XP is the classic run's at every speed.
    if (run?.plan.known && extraSlot && !this.nextBonus && !this.pendingMathBonus) this.monstersCleared += this.waveSize() + 1;
    this.gateCooldown = 0.25;
    const twist = extraSlot ? run?.twistAfter(nextIdx) : null;
    if (twist) run!.startTwist(twist);
  }

  private updateRunning(dt: number): void {
    if (this.bossFriend) {
      this.bossCelebrateTimer -= dt;
      this.chapterRun?.update(dt);
      if (this.bossCelebrateTimer <= 0) this.finishStage(true);
      return;
    }
    if (this.chapterRun?.section) {
      this.updateSection(this.chapterRun, dt);
      return;
    }
    const gateBefore = this.activeGate?.z ?? 0;
    this.updateGates(dt);
    this.updateCoach(dt);
    const gate = this.activeGate;
    if (!this.chapterRun?.section) {
      const open = gate && !gate.resolved && !gate.isMathBonus;
      this.chapterRun?.approachGate(open ? gate.z : null, dt, open ? gate.z - gateBefore : 0);
      this.chapterRun?.update(dt);
    }
  }

  /** A question gate comes closer; it slows down in the reading zone while the voice is on, up to `maxCruise`. */
  private advanceKnowledgeGate(gate: ActiveGate, dt: number, sp: SpeedProfile): void {
    let speedMult = 1;
    const inReadingZone = gate.z >= 0.48 && gate.z <= 0.62;

    if (inReadingZone && gate.cruiseElapsed < sp.maxCruise) {
      if (isVoiceSpeaking()) {
        speedMult = 0.18;
        gate.postVoiceRemaining = sp.postVoice;
        gate.cruiseElapsed += dt;
      } else if (gate.postVoiceRemaining > 0) {
        speedMult = 0.18;
        gate.postVoiceRemaining -= dt;
        gate.cruiseElapsed += dt;
      }
    }
    // A gate opens at 0.04 and is reached at 0.96
    const gateSec = sp.gateSec + (this.speedMultiplier === 1 ? 0 : (gate.readingSec ?? 0) / 0.92);
    gate.z += (dt / gateSec) * speedMult;
    // The next monsters wait as well, so a longer gate brings no more of them
    if (speedMult === 1) this.waveSpawnTimer += dt * sp.worldSpeed * (1 - sp.gateSec / gateSec);
  }

  private updateGates(dt: number): void {
    const sp = this.getSpeedProfile();
    const fireSpeedScale = Math.pow(sp.worldSpeed, 0.72);
    const rateBoost = (1 + (this.powerPercent - 100) * 0.0022) * fireSpeedScale;
    this.autoFireTimer -= dt * rateBoost;
    if (this.autoFireTimer <= 0) {
      this.fireHeroVolley(false);
      this.autoFireTimer = Math.max(0.2, 0.36 - (this.wandLevel - 1) * 0.024);
    }

    if (this.squadCount > 1) {
      this.buddyFireTimer -= dt * rateBoost;
      if (this.buddyFireTimer <= 0) {
        this.fireBuddyVolley();
        this.buddyFireTimer = 0.42;
      }
    }

    if (this.wandLevel >= 5) {
      this.turretFireTimer -= dt * rateBoost;
      if (this.turretFireTimer <= 0) {
        this.fireTurretVolley();
        this.turretFireTimer = 0.38;
      }
    }

    this.waveSpawnTimer -= dt * sp.worldSpeed;
    if (
      this.waveSpawnTimer <= 0 &&
      this.activeGate &&
      !this.activeGate.resolved &&
      this.activeGate.z < 0.72 &&
      this.monsters.filter((m) => m.alive).length <= 1
    ) {
      this.spawnMonsterWave(0.22);
      this.waveSpawnTimer = 4.2;
    }

    this.advanceRoadMonsters(dt * sp.worldSpeed, false);

    if (this.activeGate) {
      if (!this.activeGate.resolved) {
        if (this.activeGate.isMathBonus) {
          const mathSec = this.age === 4 ? sp.mathGateSec * 1.12 : sp.mathGateSec;
          this.activeGate.z += dt / mathSec;
        } else {
          this.advanceKnowledgeGate(this.activeGate, dt, sp);
        }

        if (this.activeGate.z >= 0.96) {
          if (this.activeGate.isMathBonus) {
            this.resolveMathBonusGate(this.activeGate);
          } else {
            this.resolveKnowledgeGate(this.activeGate);
          }
        }
      } else {
        this.activeGate.fadeTimer -= dt * Math.min(1.6, sp.worldSpeed);
        this.activeGate.z += dt * 0.35 * sp.worldSpeed;
        if (this.activeGate.fadeTimer <= 0) {
          const wasExtra = this.activeGate.isMathBonus || Boolean(this.activeGate.bonus);
          const finishedIdx = this.activeGate.index;
          this.activeGate = null;
          this.hideGateText();
          this.afterGate(wasExtra, finishedIdx);
        }
      }
    } else if (this.gateCooldown > 0 && this.feedbackClearTimer <= 0) {
      // The last answer's message is gone before the next question or teach card comes
      this.gateCooldown -= dt;
      if (this.gateCooldown <= 0) {
        if (this.nextBonus) {
          const { kind, question } = this.nextBonus;
          this.nextBonus = null;
          this.spawnKnowledgeGate(question, this.gateIndex, kind);
        } else if (this.pendingMathBonus) {
          this.pendingMathBonus = false;
          this.spawnMathBonusGate();
        } else {
          this.startKnowledgeGate(this.gateIndex + 1);
        }
      }
    }
  }

  private advanceRoadMonsters(dt: number, inBossPhase: boolean): void {
    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i];
      if (!m.alive) {
        this.monsters.splice(i, 1);
        continue;
      }
      if (m.hitFlash > 0) m.hitFlash = Math.max(0, m.hitFlash - dt * 6);
      const speed = m.tier === 3 ? 0.12 : m.tier === 2 ? 0.15 : 0.18;
      const breeze = inBossPhase ? 0 : this.petSkillAmount('slow');
      m.z += dt * speed * (1 - breeze / 100);
      if (breeze > 0 && m.z > 0.4 && this.elapsed > this.petBreezeAt) {
        this.petBreezeAt = this.elapsed + 1.6;
        const pos = this.project(m.lane, m.z);
        this.spawnSplashRing(pos.x, pos.y - 16 * pos.scale, 0x7dd3fc, 90 * pos.scale);
      }

      if (m.z >= 0.83 && m.z <= 0.93 && Math.abs(m.lane - this.marbleX) < 0.24) {
        this.handleMonsterBump(m, inBossPhase);
        this.monsters.splice(i, 1);
        continue;
      }

      if (m.z > 1.02) {
        m.alive = false;
        this.monsters.splice(i, 1);
      }
    }
  }

  /** After any hit: one Spark Shield rescue per stage, then 0 HP during the Boss is a real defeat. */
  private checkLowHp(): void {
    if (this.hp <= 15 && !this.sparkShieldUsed) {
      this.triggerSparkShield();
    } else if (this.hp <= 0 && this.phase === 'boss') {
      this.loseBoss('hp_zero');
    }
  }

  private loseBoss(reason: NonNullable<StageResult['lossReason']>): void {
    if (this.bossFriend || this.bossLost) return;
    this.bossLost = true;
    this.bossEnraged = false;
    this.telegraphs = [];
    this.bossOrbs = [];
    if (this.age <= 7 || this.chapterRun?.fight?.mini) {
      // Islands 6 and 7 and small Bosses have no defeat: the Boss flies home and the stage is cleared
      this.bossFled = true;
      this.monsters = [];
      this.bossCelebrateTimer = 1.65;
      this.marbleMood = 'cheer';
      this.moodTimer = 2.0;
      playSfx('victory', this.muted);
      this.pushFeedback({ kind: 'bossFriend', badge: t('bossFledBadge'), message: t('bossFledMessage') }, 1.7);
      this.emitHud();
      return;
    }
    this.lossReason = reason;
    this.marbleMood = 'oops';
    this.moodTimer = 1.5;
    playSfx('wrong', this.muted);
    if (reason === 'flew_away') {
      this.bossCelebrateTimer = 1.35;
      const bPos = this.getBossScreenPos();
      this.spawnBurst(bPos.x, bPos.y, 34, SPARK_COLORS);
      this.pushFeedback({ kind: 'wrong', badge: `🛡️ ${t('retryTitle')}`, message: t('retryBossFlewTitle') }, 1.35);
    } else if (reason === 'boss_contact') {
      this.bossCelebrateTimer = 1.35;
      const mPos = this.getMarbleScreenPos();
      this.spawnBurst(mPos.x, mPos.y - 20, 34, [0xf43f5e, 0x7c3aed, 0xfacc15]);
      this.showCallout('💥 CAUGHT!', mPos.x, mPos.y - 82, '#f43f5e');
      this.pushFeedback(
        {
          kind: 'wrong',
          badge: '💥 Caught!',
          message: this.bossTips()[0] === 'hold' ? t('bossTipHold') : t('retryBossContactTitle'),
        },
        1.35
      );
    } else {
      this.bossCelebrateTimer = 1.25;
      this.pushFeedback(
        {
          kind: 'wrong',
          badge: '💔 Shield Broken!',
          message: t('bossTipDodge'),
        },
        1.25
      );
    }
    this.emitHud();
  }

  /** What would have helped in this Boss fight, judged by what the child really did */
  private bossTips(): Array<'hold' | 'dodge' | 'read'> {
    if (this.chapterRun) return this.chapterRun.fight?.mini ? [] : ['read'];
    const tips: Array<'hold' | 'dodge'> = [];
    if (this.hp <= 0) tips.push('dodge');
    if (this.bossHeldVolleys < this.bossVolleys / 2) tips.push('hold');
    if (this.hp > 0 && this.bossOrbHits >= 2) tips.push('dodge');
    return tips;
  }

  private triggerSparkShield(): void {
    this.sparkShieldUsed = true;
    const mPos = this.getMarbleScreenPos();
    this.hp = Math.min(this.maxHp, this.hp + 40);
    this.combo = 0;
    this.shieldFlash = 1.4;
    playSfx('shield', this.muted);
    this.spawnBurst(mPos.x, mPos.y - 20, 22, [0x38bdf8, 0xfde047, 0xffffff]);
    this.showCallout('🛡️ Spark Shield! +40 ❤️', mPos.x, mPos.y - 82, '#7dd3fc');
    // Safely clear nearby boss orbs & bounce close minions away
    this.bossOrbs = this.bossOrbs.filter((o) => o.z < 0.55);
    for (const other of this.monsters) {
      if (other.alive && other.z > 0.6) {
        other.z = 0.44;
        other.hitFlash = 1;
      }
    }
  }

  /** Strength of the pet's skill if it is this one, else 0. Skills work on the road, never on the Boss. */
  private petSkillAmount(id: PetSkillId): number {
    const skill = this.loadout?.petSkill;
    return skill?.id === id ? skill.amount : 0;
  }

  /** Text for the reward banner; empty when the pet had nothing to heal */
  private petHeals(): string {
    const hearts = Math.min(this.petSkillAmount('heal'), this.maxHp - this.hp);
    if (hearts <= 0) return '';
    this.hp += hearts;
    return ` 🐾 +${hearts} ❤️`;
  }

  private petCallout(text: string): void {
    const pos = this.getMarbleScreenPos();
    this.showCallout(text, pos.x + 40 * pos.scale, pos.y - 34, '#a7f3d0');
  }

  private handleMonsterBump(m: RoadMonster, inBossPhase: boolean): void {
    m.alive = false;
    const mPos = this.getMarbleScreenPos();

    if (this.age === 4) {
      this.spawnBurst(mPos.x, mPos.y - 20, 10, SPARK_COLORS);
      playSfx('spark', this.muted);
      return;
    }

    if (!inBossPhase && this.petHelped < this.petSkillAmount('guard')) {
      this.petHelped++;
      playSfx('shield', this.muted);
      this.spawnSplashRing(mPos.x, mPos.y - 20, 0x7dd3fc, 110);
      this.petCallout('🐾 Blocked!');
      return;
    }

    // A question on the screen: reading costs no HP. The monster leaves the road as after any bump, and is not popped (XP counts pops)
    if (!inBossPhase && this.activeGate && !this.activeGate.resolved) {
      this.combo = 0;
      this.bouncing.push({ m, side: m.lane < this.marbleX ? -1 : 1, t: 0 });
      playSfx('gentle', this.muted);
      this.spawnBurst(mPos.x, mPos.y - 16, 10, [0x38bdf8, 0xffffff]);
      this.spawnSplashRing(mPos.x, mPos.y - 20, 0x7dd3fc, 90);
      this.emitHud();
      return;
    }

    const dmg = m.tier === 3 ? 18 : m.tier === 2 ? 15 : 12;
    this.hp = Math.max(0, this.hp - dmg);
    this.combo = 0;
    this.damageFlash = 0.9;
    this.marbleMood = 'oops';
    this.moodTimer = 0.55;
    playSfx('wrong', this.muted);
    this.spawnBurst(mPos.x, mPos.y - 16, 10, [0x38bdf8, 0xfb923c]);
    this.showCallout(`-${dmg} ❤️`, mPos.x, mPos.y - 54, '#fb7185');

    this.checkLowHp();
    this.emitHud();
  }

  private triggerUpgradeVfx(
    kind: RewardKind,
    before: string,
    after: string,
    title: string
  ): void {
    const color = REWARD_COLORS[kind];
    this.upgradeFx = { timer: 0.75, maxTimer: 0.75, color };
    this.upgradePopTimer = 0.45;
    this.upgradeSeq++;
    this.lastUpgrade = {
      seq: this.upgradeSeq,
      kind,
      before,
      after,
      title,
    };

    const mPos = this.getMarbleScreenPos();
    this.spawnBurst(mPos.x, mPos.y - 24, 24, [color, 0xfde047, 0xffffff]);
  }

  private applyReward(kind: RewardKind, op: 'add' | 'mul' | 'sub', value: number): string {
    switch (kind) {
      case 'squad': {
        const before = this.squadCount;
        if (op === 'mul') {
          this.squadCount = Math.min(MAX_SQUAD, Math.max(2, this.squadCount * value));
          const diff = this.squadCount - before;
          if (diff > 0) {
            const title = `👥 SQUAD ${before} → ${this.squadCount}!`;
            this.triggerUpgradeVfx('squad', `×${before}`, `×${this.squadCount}`, title);
            return title;
          }
          const pb = this.powerPercent;
          this.powerPercent = Math.min(MAX_POWER_PERCENT, this.powerPercent + 20);
          const title = `💥 POWER ${pb}% → ${this.powerPercent}%!`;
          this.triggerUpgradeVfx('power', `${pb}%`, `${this.powerPercent}%`, title);
          return title;
        }
        if (op === 'sub') {
          this.squadCount = Math.max(1, this.squadCount - value);
          return `−${value} Buddy`;
        }
        this.squadCount = Math.min(MAX_SQUAD, this.squadCount + value);
        if (this.squadCount > before) {
          const title = `👥 SQUAD ${before} → ${this.squadCount}!`;
          this.triggerUpgradeVfx('squad', `×${before}`, `×${this.squadCount}`, title);
          return title;
        }
        const pb = this.powerPercent;
        this.powerPercent = Math.min(MAX_POWER_PERCENT, this.powerPercent + 15);
        const title = `💥 POWER ${pb}% → ${this.powerPercent}%!`;
        this.triggerUpgradeVfx('power', `${pb}%`, `${this.powerPercent}%`, title);
        return title;
      }
      case 'giant': {
        const before = this.sizeLevel;
        if (this.sizeLevel < MAX_SIZE_LEVEL) {
          this.sizeLevel = Math.min(MAX_SIZE_LEVEL, this.sizeLevel + 1);
          const title = `⬆️ GIANT LV.${before} → LV.${this.sizeLevel}!`;
          this.triggerUpgradeVfx('giant', `Lv.${before}`, `Lv.${this.sizeLevel}`, title);
          return title;
        }
        const pb = this.powerPercent;
        this.powerPercent = Math.min(MAX_POWER_PERCENT, this.powerPercent + 20);
        const title = `💥 POWER ${pb}% → ${this.powerPercent}%!`;
        this.triggerUpgradeVfx('power', `${pb}%`, `${this.powerPercent}%`, title);
        return title;
      }
      case 'hp': {
        const beforeMax = this.maxHp;
        this.maxHp += value;
        this.hp = Math.min(this.maxHp, this.hp + value + 5);
        const title = `❤️ HP ${beforeMax} → ${this.maxHp}!`;
        this.triggerUpgradeVfx('hp', `${beforeMax}`, `${this.maxHp}`, title);
        return title;
      }
      case 'power': {
        const before = this.powerPercent;
        if (op === 'sub') {
          this.powerPercent = Math.max(85, this.powerPercent - value);
          return `−${value}% Power`;
        }
        this.powerPercent = Math.min(MAX_POWER_PERCENT, this.powerPercent + value);
        const title = `💥 POWER ${before}% → ${this.powerPercent}%!`;
        this.triggerUpgradeVfx('power', `${before}%`, `${this.powerPercent}%`, title);
        return title;
      }
      case 'weapon': {
        const before = this.wandLevel;
        if (this.wandLevel < MAX_WAND_LEVEL) {
          this.wandLevel = Math.min(MAX_WAND_LEVEL, this.wandLevel + 1);
          const wName = (WEAPON_NAMES[this.wandLevel] || 'Sparks').toUpperCase();
          const title = `🪄 LV.${before} → LV.${this.wandLevel} ${wName}!`;
          this.triggerUpgradeVfx('weapon', `Lv.${before}`, `Lv.${this.wandLevel}`, title);
          return title;
        }
        const pb = this.powerPercent;
        this.powerPercent = Math.min(MAX_POWER_PERCENT, this.powerPercent + 25);
        const title = `💥 POWER ${pb}% → ${this.powerPercent}%!`;
        this.triggerUpgradeVfx('power', `${pb}%`, `${this.powerPercent}%`, title);
        return title;
      }
    }
  }

  private resolveMathBonusGate(gate: ActiveGate): void {
    gate.resolved = true;
    const chosenSide: 'left' | 'right' = this.marbleX < 0 ? 'left' : 'right';
    gate.chosenSide = chosenSide;
    const mg = gate.mathGate!;
    const picked: MathBoostSide = chosenSide === 'left' ? mg.left : mg.right;
    const isBetter = chosenSide === mg.betterSide;
    const mPos = this.getMarbleScreenPos();

    const { good, less, same } = compareSides(mg, this.squadCount);
    const rewardText = this.applyReward(picked.kind, picked.op, picked.value);
    gate.fadeTimer = 0.9;

    if (picked.positive) {
      this.bumpCombo();
      this.marbleMood = 'happy';
      this.moodTimer = 0.95;
    } else {
      this.marbleMood = 'oops';
      this.moodTimer = 0.7;
      this.spawnBurst(mPos.x, mPos.y - 16, 8, [0xfb923c, 0xfde047]);
    }
    const sec = picked.positive ? 1.25 : 1.0;
    const readSec = MATH_READ_SEC - sec / this.getSpeedProfile().worldSpeed;
    if (isBetter || same) {
      gate.outcome = 'correct';
      playSfx(isBetter ? 'levelUp' : 'correct', this.muted);
      this.pushFeedback(
        {
          kind: 'correct',
          badge: isBetter ? '⚡ Super Boost!' : '⚡ Boost!',
          message: same ? t('mathSame', { good, less }) : rewardText,
          rewardText,
          targetSide: mg.betterSide,
        },
        sec,
        same ? readSec : 0
      );
    } else {
      // She keeps the reward; the message says why the other door was worth more
      gate.outcome = 'gentle';
      playSfx('gentle', this.muted);
      this.pushFeedback({ kind: 'math', badge: 'Maths Gate', message: t('mathMore', { good, less }), rewardText }, sec, readSec);
    }
    this.emitHud();
  }

  private answerRecord(q: QuestionItem, chosenSide?: 'left' | 'right'): MissedAnswerRecord {
    return {
      topicId: q.topicId,
      prompt: q.prompt,
      pickedText: !chosenSide ? '' : chosenSide === 'left' ? q.left : q.right,
      pickedEmoji: !chosenSide ? '' : chosenSide === 'left' ? q.emojiLeft : q.emojiRight,
      correctText: q.correct === 'left' ? q.left : q.right,
      correctEmoji: q.correct === 'left' ? q.emojiLeft : q.emojiRight,
      why: q.why,
      explain: q.explain,
      subject: q.subject,
      abacus: q.abacus ? [...q.abacus] : undefined,
    };
  }

  /** Helper / Challenge gate: a right answer helps, a wrong one costs nothing and is explained. */
  private resolveBonusGate(gate: ActiveGate, chosenSide: 'left' | 'right'): void {
    const q = gate.question!;
    const ok = chosenSide === q.correct;
    this.bonusAnswers.push({ topicId: q.topicId, subject: q.subject, age: q.age ?? this.age, ok, variant: q.variant });
    if (!ok) {
      gate.outcome = 'gentle';
      gate.fadeTimer = 0.4;
      playSfx('gentle', this.muted);
      this.showCard({ kind: 'missed', record: this.answerRecord(q, chosenSide) });
      return;
    }
    gate.outcome = 'correct';
    gate.fadeTimer = 1.0;
    this.bumpCombo();
    const helped = gate.bonus === 'easier' && this.wrongCount > this.forgivenCount;
    if (helped) {
      this.forgivenCount++;
      this.adaptive.forgive();
    }
    const rewardText = this.applyReward(gate.rewardKind, 'add', gate.rewardAmount);
    this.marbleMood = 'happy';
    this.moodTimer = 1.0;
    playSfx('levelUp', this.muted);
    this.pushFeedback(
      {
        kind: 'correct',
        badge: t('correctBadge'),
        message: helped ? t('helperForgives') : t('challengeWon'),
        rewardText,
        targetSide: q.correct,
      },
      2.2
    );
  }

  private resolveKnowledgeGate(gate: ActiveGate): void {
    const q = gate.question!;
    if (gate.puzzle && gate.puzzle.solved === undefined) {
      this.showCard({ kind: 'puzzle', question: q }, (solved) => {
        gate.puzzle = { solved: solved === true };
        this.resolveKnowledgeGate(gate);
      });
      return;
    }
    gate.resolved = true;
    // A solved puzzle counts as the right door, a missed one as the other
    const steered: 'left' | 'right' = this.marbleX < 0 ? 'left' : 'right';
    const chosenSide = !gate.puzzle ? steered : gate.puzzle.solved ? q.correct : q.correct === 'left' ? 'right' : 'left';
    gate.chosenSide = chosenSide;
    if (gate.bonus) {
      this.resolveBonusGate(gate, chosenSide);
      this.callbacks.onAnswer?.(q, chosenSide === q.correct, true, this.runState(gate));
      this.leaveGate(gate, chosenSide === q.correct);
      this.emitHud();
      return;
    }
    const isCorrect = chosenSide === q.correct;
    this.adaptive.answer(q, isCorrect);
    if (isCorrect) this.rightAtSpeeds.push(gate.speeds ?? []);
    const mPos = this.getMarbleScreenPos();

    if (this.age === 4) {
      if (isCorrect) {
        gate.outcome = 'correct';
        gate.fadeTimer = 1.05;
        this.gateResults[gate.index] = 'correct';
        this.correctCount++;
        const healed = this.petHeals();
        this.clearedTopicIds.push(q.topicId);
        this.bumpCombo();
        const rewardText = this.applyReward(gate.rewardKind, 'add', gate.rewardAmount) + healed;
        this.marbleMood = 'happy';
        this.moodTimer = 1.05;
        playSfx('levelUp', this.muted);
        const factText = q.fact?.trim();
        this.pushFeedback(
          {
            kind: 'correct',
            badge: t('correctBadge'),
            message: factText ? `💡 ${factText}` : t('island4Great'),
            rewardText,
            targetSide: q.correct,
          },
          factText ? 2.2 : 1.4
        );
      } else {
        gate.outcome = 'gentle';
        gate.fadeTimer = 1.75;
        this.gateResults[gate.index] = 'gentle';
        this.missedDetails.push(this.answerRecord(q, chosenSide));
        this.marbleMood = q.correct === 'left' ? 'pointLeft' : 'pointRight';
        this.moodTimer = 1.7;
        playSfx('gentle', this.muted);
        this.spawnBurst(mPos.x, mPos.y - 24, 10, [0xfde047, 0xf9a8d4, 0x7dd3fc]);
        this.showCallout(
          q.correct === 'left' ? '👈 Look!' : 'Look! 👉',
          mPos.x,
          mPos.y - 56,
          '#fef08a'
        );
        this.pushFeedback(
          {
            kind: 'gentle',
            badge: t('wrongBadge'),
            message: t('island4NiceTry'),
            targetSide: q.correct,
          },
          1.8
        );
      }
    } else if (isCorrect) {
      gate.outcome = 'correct';
      gate.fadeTimer = 1.0;
      this.gateResults[gate.index] = 'correct';
      this.correctCount++;
      const healed = this.petHeals();
      this.clearedTopicIds.push(q.topicId);
      this.bumpCombo();
      const rewardText = this.applyReward(gate.rewardKind, 'add', gate.rewardAmount) + healed;
      this.marbleMood = 'happy';
      this.moodTimer = 1.0;
      playSfx('levelUp', this.muted);
      const factText = q.fact?.trim();
      this.pushFeedback(
        {
          kind: 'correct',
          badge: t('correctBadge'),
          message: factText ? `💡 ${factText}` : rewardText,
          rewardText,
          targetSide: q.correct,
        },
        factText ? 2.2 : 1.45
      );
    } else {
      gate.outcome = 'wrong';
      gate.fadeTimer = 0.4; // the explanation card below holds the run, not this timer
      this.gateResults[gate.index] = 'wrong';
      this.wrongCount++;
      this.missedTopicIds.push(q.topicId);
      // At a puzzle gate she picked no door, and the card has shown the answer already
      const record = this.answerRecord(q, gate.puzzle ? undefined : chosenSide);
      this.missedDetails.push(record);
      this.combo = 0;
      const minSquad = 1 + (this.loadout?.bonusBuddies ?? 0);
      const minWand = this.loadout?.startWand ?? 1;
      if (this.squadCount > minSquad) {
        this.squadCount = Math.max(minSquad, this.squadCount - 1);
      } else {
        this.wandLevel = Math.max(minWand, this.wandLevel - 1);
      }
      this.marbleMood = 'oops';
      this.moodTimer = 1.1;
      if (!gate.puzzle) {
        playSfx('wrong', this.muted);
        this.spawnBurst(mPos.x, mPos.y - 16, 10, [0xfb923c, 0xfde047]);
        this.showCallout('✕', mPos.x, mPos.y - 56, '#fb923c');
        this.showCard({ kind: 'missed', record });
      }
    }

    this.callbacks.onAnswer?.(q, isCorrect, false, this.runState(gate));
    this.leaveGate(gate, isCorrect);
    this.emitHud();
  }

  private bumpCombo(): void {
    this.combo++;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.comboDecayTimer = 5.5;
  }

  private updateBoss(dt: number): void {
    if (this.bossHitFlash > 0) {
      this.bossHitFlash = Math.max(0, this.bossHitFlash - dt * 4.5);
    }

    if (this.bossFriend || this.bossLost) {
      this.bossCelebrateTimer -= dt;
      if (this.bossFled) this.bossZ = Math.max(BOSS_START_Z, this.bossZ - dt * 0.5);
      if (this.bossCelebrateTimer <= 0) {
        this.finishStage(this.bossFriend || this.bossFled);
      }
      return;
    }

    // 1.5s Boss Warning Splash before combat begins
    if (this.bossWarning) {
      this.bossWarningTimer -= dt * (this.chapterRun?.tellRate ?? 1);
      if (this.bossWarningTimer <= 0) {
        this.bossWarning = false;
        this.emitHud();
      }
      return;
    }

    if (this.chapterRun) {
      if (this.chapterRun.step === 'over') this.chapterRun.nextMove(); // the entrance is over
      this.updateShieldBoss(this.chapterRun, dt);
      return;
    }

    this.fireAtBoss(dt);
    const fireSpeedScale = Math.pow(this.getSpeedProfile().worldSpeed, 0.72);

    // Island 4 stays cozy & gentle (no attacks, no advance loss)
    if (this.age === 4) {
      this.bossLaneX = this.reducedMotion ? 0 : Math.sin(this.playTime * 1.4) * 0.25;
      return;
    }

    // Tactical Boss (Islands 6–9) marches all the way to the hero; contact is a real defeat
    const bossDt = dt * fireSpeedScale;
    this.bossLaneX = this.reducedMotion
      ? 0
      : Math.sin(this.playTime * (this.bossEnraged ? 1.55 : 1.05)) * 0.55;
    this.bossZ = Math.min(
      BOSS_CONTACT_Z,
      this.bossZ + (bossDt * (BOSS_CONTACT_Z - BOSS_START_Z)) / BOSS_MARCH_SEC
    );
    if (this.bossZ >= BOSS_CONTACT_Z) {
      this.loseBoss('boss_contact');
      return;
    }

    // Advance any Enrage-summoned road minions
    this.advanceRoadMonsters(bossDt, true);
    if (this.bossLost) return;

    // Boss lane telegraph & Thunder Fog Orb cycle (smooth, dodgeable: 1 lane early, 2 when Lv.3+ or Enraged)
    this.bossAttackTimer -= bossDt;
    if (this.bossAttackTimer <= 0 && this.telegraphs.length === 0) {
      const lanesToHit = this.bossLevel >= 3 || this.bossEnraged ? 2 : 1;
      const nearestLane = BOSS_LANES.reduce((best, lane) =>
        Math.abs(lane - this.marbleX) < Math.abs(best - this.marbleX) ? lane : best
      );
      const otherLanes = BOSS_LANES.filter((l) => l !== nearestLane).sort(
        () => Math.random() - 0.5
      );
      const chosenLanes = [nearestLane, ...otherLanes].slice(0, Math.min(2, lanesToHit));
      for (const laneCenter of chosenLanes) {
        this.telegraphs.push({
          laneCenter,
          timer: 1.05,
          maxTimer: 1.05,
        });
      }
      this.bossAttackTimer = this.bossEnraged ? 1.55 : 2.15;
    }

    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.timer -= bossDt;
      if (tg.timer <= 0) {
        this.bossOrbs.push({
          lane: tg.laneCenter,
          z: this.bossZ + 0.05,
          dodged: false,
        });
        this.telegraphs.splice(i, 1);
      }
    }

    // Advance Thunder Fog Orbs & check hits / dodges (Spark Shield rescues once per stage at <=15 HP)
    for (let i = this.bossOrbs.length - 1; i >= 0; i--) {
      const orb = this.bossOrbs[i];
      orb.z += bossDt * (this.bossEnraged ? 0.78 : 0.68);

      if (orb.z >= 0.8 && orb.z <= 0.92 && Math.abs(orb.lane - this.marbleX) < 0.25) {
        const dmg = Math.min(36, 22 + this.bossLevel * 2);
        this.bossOrbHits++;
        this.hp = Math.max(0, this.hp - dmg);
        this.combo = 0;
        this.damageFlash = 1;
        this.marbleMood = 'oops';
        this.moodTimer = 0.6;
        playSfx('wrong', this.muted);
        const mPos = this.getMarbleScreenPos();
        this.spawnBurst(mPos.x, mPos.y - 16, 12, [0xf43f5e, 0xfacc15]);
        this.showCallout(`-${dmg} ❤️`, mPos.x, mPos.y - 60, '#fb7185');
        this.bossOrbs.splice(i, 1);

        if (this.hp <= 15) {
          // Shield/defeat replaces this.bossOrbs; stop iterating the stale indices (rest handled next frame).
          this.checkLowHp();
          this.emitHud();
          break;
        }
        this.emitHud();
        continue;
      }

      if (!orb.dodged && orb.z > 0.94) {
        orb.dodged = true;
        this.bumpCombo();
        const mPos = this.getMarbleScreenPos();
        this.showCallout('✨ DODGE!', mPos.x, mPos.y - 54, '#38bdf8');
        this.emitHud();
      }

      if (orb.z > 1.06) {
        this.bossOrbs.splice(i, 1);
      }
    }
  }

  private fireAtBoss(dt: number): void {
    const sp = this.getSpeedProfile();
    const fireSpeedScale = Math.pow(sp.worldSpeed, 0.72);
    const rateBoost = (1 + (this.powerPercent - 100) * 0.0022) * fireSpeedScale;
    const manualActive = this.pointerActive || this.keys.fire;
    // Carry frame overshoot into the next shot so real DPS matches estimatePlayerBossDps at any frame rate/speed.
    const nextShot = (timer: number, interval: number) =>
      this.age === 4 ? interval : Math.max(0, timer + interval);

    // Eliminate double-fire melt exploit: holding/tapping fires boosted manualFireTimer ONLY (no simultaneous autoFireTimer!)
    if (manualActive) {
      this.manualFireTimer -= dt * rateBoost;
      if (this.manualFireTimer <= 0) {
        this.fireHeroVolley(true);
        this.manualFireTimer = nextShot(this.manualFireTimer, 0.22);
      }
    } else {
      this.manualFireTimer = Math.max(0, this.manualFireTimer - dt * fireSpeedScale);
      this.autoFireTimer -= dt * rateBoost;
      if (this.autoFireTimer <= 0) {
        this.fireHeroVolley(false);
        this.autoFireTimer = nextShot(this.autoFireTimer, this.age === 4 ? 0.31 : 0.3);
      }
    }

    if (this.squadCount > 1) {
      this.buddyFireTimer -= dt * rateBoost;
      if (this.buddyFireTimer <= 0) {
        this.fireBuddyVolley();
        this.buddyFireTimer = nextShot(this.buddyFireTimer, this.age === 4 ? 0.34 : 0.55);
      }
    }

    if (this.wandLevel >= 5) {
      this.turretFireTimer -= dt * rateBoost;
      if (this.turretFireTimer <= 0) {
        this.fireTurretVolley();
        this.turretFireTimer = nextShot(this.turretFireTimer, 0.42);
      }
    }
  }

  private fireHeroVolley(boosted: boolean): void {
    if (this.phase === 'boss') {
      this.bossVolleys++;
      if (boosted) this.bossHeldVolleys++;
    }
    const tier = this.wandLevel;
    const powerMult = (this.powerPercent / 100) * (boosted ? 1.2 : 1);
    const sizeMult = (1 + (this.sizeLevel - 1) * 0.24) * (1 + (this.powerPercent - 100) * 0.0012);
    const pierce = this.sizeLevel >= 3 ? 2 : this.sizeLevel >= 2 ? 1 : 0;

    const patterns: Record<number, Array<{ dx: number; vx: number; color: number; dmg: number }>> = {
      1: [{ dx: 0, vx: 0, color: 0xfde047, dmg: 9 }],
      2: [
        { dx: -0.09, vx: -0.04, color: 0x38bdf8, dmg: 11 },
        { dx: 0.09, vx: 0.04, color: 0xfde047, dmg: 11 },
      ],
      3: [
        { dx: -0.11, vx: -0.22, color: 0xf472b6, dmg: 13 },
        { dx: 0, vx: 0, color: 0xfde047, dmg: 14 },
        { dx: 0.11, vx: 0.22, color: 0x38bdf8, dmg: 13 },
      ],
      4: [
        { dx: -0.12, vx: -0.2, color: 0xc084fc, dmg: 17 },
        { dx: 0, vx: 0, color: 0xfacc15, dmg: 20 },
        { dx: 0.12, vx: 0.2, color: 0x38bdf8, dmg: 17 },
      ],
      5: [
        { dx: -0.15, vx: -0.34, color: 0xf43f5e, dmg: 19 },
        { dx: -0.07, vx: -0.14, color: 0xfacc15, dmg: 21 },
        { dx: 0, vx: 0, color: 0x4ade80, dmg: 24 },
        { dx: 0.07, vx: 0.14, color: 0x38bdf8, dmg: 21 },
        { dx: 0.15, vx: 0.34, color: 0xc084fc, dmg: 19 },
      ],
    };

    const shots = patterns[tier] ?? patterns[1];
    const wandColors = this.loadout?.sparkColors;
    for (const [i, shot] of shots.entries()) {
      const startX = Phaser.Math.Clamp(this.marbleX + shot.dx, -0.88, 0.88);
      const aimX = this.phase === 'boss' ? this.bossLaneX : 0;
      const vx = this.phase === 'boss' ? (aimX - startX) * 1.15 + shot.vx * 0.3 : shot.vx;
      this.sparks.push({
        x: startX,
        z: 0.88,
        vx,
        color: wandColors ? wandColors[i % wandColors.length] : shot.color,
        damage: Math.round(shot.dmg * powerMult * (1 + (this.sizeLevel - 1) * 0.15)),
        tier,
        sizeMult,
        pierceLeft: pierce,
        splash: tier >= 4,
        isBuddy: false,
      });
    }

    if (this.sparks.length > 62) {
      this.sparks.splice(0, this.sparks.length - 62);
    }
  }

  private fireTurretVolley(): void {
    // Lv.5 winged mini star-turrets flanking Marble fire synchronized prism streams!
    const powerMult = this.powerPercent / 100;
    const aimX = this.phase === 'boss' ? this.bossLaneX : 0;
    for (const side of [-1, 1]) {
      const sx = Phaser.Math.Clamp(this.marbleX + side * 0.22, -0.9, 0.9);
      const vx = this.phase === 'boss' ? (aimX - sx) * 1.15 : 0;
      this.sparks.push({
        x: sx,
        z: 0.86,
        vx,
        color: side < 0 ? 0x38bdf8 : 0xf472b6,
        damage: Math.round(14 * powerMult),
        tier: 2,
        sizeMult: 1.05,
        pierceLeft: 0,
        splash: false,
        isBuddy: false,
      });
    }
  }

  private fireBuddyVolley(): void {
    const buddies = Math.min(this.squadCount - 1, MAX_SQUAD - 1);
    if (buddies <= 0) return;
    const shotsThisTick = Math.min(buddies, 6);
    const step = buddies / shotsThisTick;
    const powerMult = this.powerPercent / 100;
    const aimX = this.phase === 'boss' ? this.bossLaneX : 0;

    for (let i = 0; i < shotsThisTick; i++) {
      const idx = Math.floor((i * step + Math.floor(this.playTime * 3)) % buddies);
      const pos = this.getBuddyNormPos(idx, buddies);
      const vx = this.phase === 'boss' ? (aimX - pos.x) * 1.1 : 0;
      this.sparks.push({
        x: pos.x,
        z: pos.z,
        vx,
        color: SPARK_COLORS[idx % SPARK_COLORS.length],
        damage: Math.round((5 + this.wandLevel * 1.5) * powerMult),
        tier: 1,
        sizeMult: 1,
        pierceLeft: 0,
        splash: false,
        isBuddy: true,
      });
    }
    const toss = this.phase === 'boss' ? 0 : this.petSkillAmount('toss');
    if (toss > 0) {
      const x = Phaser.Math.Clamp(this.marbleX + 0.16, -0.88, 0.88);
      this.sparks.push({
        x,
        z: 0.88,
        vx: 0,
        color: 0xfde047,
        damage: Math.round(toss * powerMult),
        tier: 2,
        sizeMult: 1.1,
        pierceLeft: 0,
        splash: false,
        isBuddy: true,
      });
    }

    if (this.sparks.length > 62) {
      this.sparks.splice(0, this.sparks.length - 62);
    }
  }

  private getBuddyNormPos(
    index: number,
    totalBuddies: number
  ): { x: number; z: number; row: number } {
    const perRow = 4;
    const row = Math.floor(index / perRow);
    const col = index % perRow;
    const rowSize = Math.min(perRow, totalBuddies - row * perRow);
    const centerOffset = (col - (rowSize - 1) * 0.5) * 0.24;
    const baseTrail = this.rowTrailX[Math.min(row, 3)] ?? this.marbleX;
    return {
      x: Phaser.Math.Clamp(baseTrail + centerOffset, -0.88, 0.88),
      z: 0.88 + row * 0.032,
      row,
    };
  }

  private updateSparks(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.z -= dt * (s.isBuddy ? 1.28 : 1.52);
      s.x += s.vx * dt;

      if (this.phase === 'running' || this.phase === 'boss') {
        let remove = false;
        for (const m of this.monsters) {
          if (!m.alive) continue;
          const hitRadius = m.tier === 3 ? 0.24 : m.tier === 2 ? 0.2 : 0.17;
          if (Math.abs(s.z - m.z) < 0.075 && Math.abs(s.x - m.lane) < hitRadius) {
            this.damageMonster(m, s.damage, s.splash);
            if (s.pierceLeft > 0) {
              s.pierceLeft--;
              s.z -= 0.06;
            } else {
              remove = true;
              break;
            }
          }
        }
        if (remove) {
          this.sparks.splice(i, 1);
          continue;
        }
      }

      if (this.phase === 'boss') {
        if (!this.bossFriend && !this.bossLost && !this.bossWarning && s.z <= this.bossZ + 0.12) {
          if (Math.abs(s.x - this.bossLaneX) < 0.55) {
            this.sparks.splice(i, 1);
            this.hitBoss(s.damage, s.splash);
            continue;
          }
        }
        if (s.z < 0.08) {
          this.sparks.splice(i, 1);
        }
      } else if (s.z < 0.08) {
        this.sparks.splice(i, 1);
      }
    }
  }

  private spawnSplashRing(x: number, y: number, color: number, maxR = 68): void {
    this.splashRings.push({ x, y, r: 10, maxR, color, life: 0.34, maxLife: 0.34 });
    if (this.splashRings.length > 10) this.splashRings.shift();
  }

  private updateSplashRings(dt: number): void {
    for (let i = this.splashRings.length - 1; i >= 0; i--) {
      const sr = this.splashRings[i];
      sr.life -= dt;
      if (sr.life <= 0) {
        this.splashRings.splice(i, 1);
        continue;
      }
      const prog = 1 - sr.life / sr.maxLife;
      sr.r = 10 + prog * (sr.maxR - 10);
    }
  }

  private damageMonster(m: RoadMonster, dmg: number, splash: boolean): void {
    const isCrit = this.combo >= 6 && Math.random() < 0.25;
    const actualDmg = isCrit ? Math.round(dmg * 1.5) : dmg;
    m.hp -= actualDmg;
    m.hitFlash = 1;
    m.z = Math.max(0.14, m.z - 0.022);

    const pos = this.project(m.lane, m.z);
    if (splash) {
      this.spawnSplashRing(pos.x, pos.y - 16 * pos.scale, 0xc084fc, 74 * pos.scale);
      for (const other of this.monsters) {
        if (
          other !== m &&
          other.alive &&
          Math.abs(other.z - m.z) < 0.14 &&
          Math.abs(other.lane - m.lane) < 0.34
        ) {
          other.hp -= Math.ceil(actualDmg * 0.5);
          other.hitFlash = 0.85;
          if (other.hp <= 0) this.popMonster(other);
        }
      }
    }

    if (m.hp <= 0) {
      this.popMonster(m);
    } else {
      this.spawnBurst(pos.x, pos.y - 12 * pos.scale, 3, [0xfde047, 0xffffff]);
      const readingQuestion = Boolean(this.activeGate && !this.activeGate.resolved && !this.activeGate.isMathBonus);
      if (!readingQuestion && (isCrit || Math.random() < 0.35)) {
        this.showCallout(
          t(isCrit ? 'calloutBigHit' : 'calloutHit', { count: actualDmg }),
          pos.x + (Math.random() - 0.5) * 20,
          pos.y - 30 * pos.scale,
          isCrit ? '#f472b6' : '#fef08a'
        );
      }
      if (this.elapsed - this.lastSparkSfxTime > 0.24) {
        this.lastSparkSfxTime = this.elapsed;
        playSfx('spark', this.muted);
      }
    }
  }

  private popMonster(m: RoadMonster): void {
    if (!m.alive) return;
    m.alive = false;
    this.monstersCleared++;
    const finds = this.petSkillAmount('nose') || this.petSkillAmount('gather');
    if (this.phase !== 'boss' && this.monstersCleared % 3 === 0 && this.petHelped < finds) {
      this.petHelped++;
      this.petCallout(this.petSkillAmount('nose') ? '🐾 +1 🪙' : '🐾 Found something!');
    }
    this.bumpCombo();
    const pos = this.project(m.lane, m.z);
    this.spawnBurst(pos.x, pos.y - 16 * pos.scale, m.tier === 3 ? 18 : m.tier === 2 ? 12 : 9, SPARK_COLORS);
    const readingQuestion = Boolean(this.activeGate && !this.activeGate.resolved && !this.activeGate.isMathBonus);
    if (!readingQuestion) {
      this.showCallout(
        m.tier === 3 ? '🌟 EPIC POP!' : m.tier === 2 ? '✨ POP!' : '⭐',
        pos.x,
        pos.y - 36 * pos.scale,
        '#fde047'
      );
    }
    if (this.elapsed - this.lastSparkSfxTime > 0.18) {
      this.lastSparkSfxTime = this.elapsed;
      playSfx('spark', this.muted);
    }
    this.emitHud();
  }

  private hitBoss(dmg: number, splash: boolean): void {
    if (this.bossFriend || this.bossLost) return;
    const run = this.chapterRun;
    if (run && run.step !== 'open') return;
    const isCrit = this.combo >= 5 && Math.random() < 0.25;
    const actual = Math.max(1, Math.round(dmg * (isCrit ? 1.4 : 1)));
    this.bossHp = Math.max(run ? this.shieldFloor(run) : 0, this.bossHp - actual);
    if (run && this.bossHp <= this.shieldFloor(run)) run.shieldSpent();
    this.bossDmgSum += actual;
    // One flash per 0.35 s (under 3 a second), however fast the hits land
    const flash = this.elapsed - this.bossFlashAt >= 0.35;
    if (flash) {
      this.bossFlashAt = this.elapsed;
      this.bossHitFlash = 1;
    }

    // Micro-recoil on heavy bursts: <10% of march speed even at ~30 hits/s, so it can never stall the Boss
    if (this.age !== 4 && !run && actual >= 28) {
      this.bossZ = Math.max(BOSS_START_Z, this.bossZ - 0.00005);
    }

    const bossPos = this.getBossScreenPos();
    if (flash) this.spawnBurst(bossPos.x, bossPos.y, 5, SPARK_COLORS);
    if (flash && splash) {
      this.spawnSplashRing(bossPos.x, bossPos.y, 0xfacc15, 92);
    }

    // 50% HP Enrage Trigger on Islands 6, 7, 8!
    if (this.age !== 4 && !run && !this.bossEnraged && this.bossHp > 0 && this.bossHp <= this.bossMaxHp * 0.5) {
      this.bossEnraged = true;
      this.bossHitFlash = 1.4;
      playSfx('enrage', this.muted);
      this.spawnBurst(bossPos.x, bossPos.y, 26, [0xf43f5e, 0xfacc15, 0xc084fc]);
      this.showCallout('💢 ENRAGED!', bossPos.x, bossPos.y - 74, '#f43f5e');
      // Summon 2-3 mini road monsters!
      this.spawnMonsterWave(Math.min(0.52, this.bossZ + 0.1), this.classicMinions(), 2);
    }

    if (this.age === 4) {
      if (this.elapsed - this.lastSparkSfxTime > 0.2) {
        this.lastSparkSfxTime = this.elapsed;
        playSfx('tickle', this.muted);
        const word = TICKLE_WORDS[Math.floor(Math.random() * TICKLE_WORDS.length)];
        this.bossBubbleTxt
          .setText(word)
          .setPosition(bossPos.x + (Math.random() - 0.5) * 80, bossPos.y - 76)
          .setVisible(true);
        this.bossBubbleTimer = 0.65;
      }
    } else if (this.elapsed - this.lastSparkSfxTime > 0.16) {
      this.lastSparkSfxTime = this.elapsed;
      playSfx('bossHit', this.muted);
      // One number at a time, beside the Boss: all damage since the last one
      if (this.elapsed - this.bossDmgShownAt >= 0.9) {
        this.bossDmgShownAt = this.elapsed;
        this.showCallout(
          t(isCrit ? 'calloutBigHit' : 'calloutHit', { count: this.bossDmgSum }),
          bossPos.x + 120 * bossPos.scale,
          bossPos.y - 40,
          isCrit ? '#f472b6' : '#fde047'
        );
        this.bossDmgSum = 0;
      }
    }

    if (this.bossHp <= 0) {
      this.bossFriend = true;
      this.bossEnraged = false;
      this.telegraphs = [];
      this.bossOrbs = [];
      this.monsters = [];
      this.bossCelebrateTimer = 1.65;
      this.marbleMood = 'cheer';
      this.moodTimer = 2.0;
      playSfx('victory', this.muted);
      this.spawnBurst(bossPos.x, bossPos.y, 34, SPARK_COLORS);

      if (this.age === 4) {
        this.bossBubbleTxt
          .setText('💖 Friends!')
          .setPosition(bossPos.x, bossPos.y - 76)
          .setVisible(true);
        this.bossBubbleTimer = 1.6;
        this.pushFeedback(
          {
            kind: 'bossFriend',
            badge: t('island4BossFriend'),
            message: t('island4StageDone'),
          },
          1.7
        );
      } else {
        this.bossCelebrateTimer = BOSS_CHEER_SEC;
        this.pushFeedback(null);
        this.callbacks.onBossBeaten?.(
          {
            name: this.bossName,
            art: (BOSS_ART.find((a) => a.key === this.bossSprite?.texture.key) ?? BOSS_ART[0]).file,
            correct: this.correctCount,
            total: this.stage?.questions.length ?? 0,
          },
          () => (this.bossCelebrateTimer = 0)
        );
      }
    }

    this.emitHud();
  }

  private finishStage(won: boolean): void {
    this.phase = 'complete';
    this.bossWarning = false;
    this.emitHud();
    const total = this.stage?.questions.length ?? 0;
    const pct = total > 0 ? this.correctCount / total : 1;
    const answerStars = pct >= 0.9 ? 3 : pct >= 0.7 ? 2 : 1;
    // A Boss that flew home unbeaten costs one star, but a cleared stage always keeps one. Small Bosses never cost one.
    const stars = !won ? 0 : this.age === 4 ? 1 : Math.max(1, answerStars - (this.bossFled && !this.chapterRun?.fight?.mini ? 1 : 0));
    const fight = this.chapterRun?.fight;
    const bossHpLeftPct = won
      ? 0
      : Math.max(1, Math.round((this.bossHp / Math.max(1, this.bossMaxHp)) * 100));

    const result: StageResult = {
      age: this.age,
      stageIndex: this.stage?.index ?? 0,
      isReview: this.isReview,
      won,
      correctCount: this.correctCount,
      totalCount: total,
      rightAtSpeeds: [...this.rightAtSpeeds],
      stars,
      missedTopicIds: [...this.missedTopicIds],
      clearedTopicIds: [...this.clearedTopicIds],
      missedDetails: [...this.missedDetails],
      bossHpLeftPct,
      ...(fight ? { bossShields: { broken: fight.broken, total: fight.def.moves.length } } : {}),
      maxCombo: this.maxCombo,
      monstersCleared: this.monstersCleared,
      petFinds: this.petSkillAmount('nose') || this.petSkillAmount('gather') ? this.petHelped : 0,
      ...(this.bonusAnswers.length ? { bonusAnswers: [...this.bonusAnswers] } : {}),
      wrongCount: this.bossWrongs(),
      ...(this.lossReason ? { lossReason: this.lossReason } : {}),
      ...(this.bossFled && !this.chapterRun?.fight?.mini ? { bossFled: true } : {}),
      ...(this.bossOnly ? { bossOnly: true } : {}),
      ...(this.lossReason || this.bossFled ? { bossTips: this.bossTips() } : {}),
    };
    this.callbacks.onStageComplete(result);
  }

  private spawnBurst(x: number, y: number, count: number, colors: number[]): void {
    const actual = this.reducedMotion ? Math.max(3, Math.floor(count * 0.45)) : count;
    for (let i = 0; i < actual; i++) {
      const ang = (Math.PI * 2 * i) / actual + Math.random() * 0.4;
      const spd = 75 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 55,
        r: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        life: 0.5 + Math.random() * 0.28,
        maxLife: 0.78,
      });
    }
    if (this.particles.length > 75) {
      this.particles.splice(0, this.particles.length - 75);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
    }
  }

  /** Once a stage, as soon as a named monster is clear of the answer cards: its name, walking along under its feet */
  private nameMonster(m: RoadMonster, art: MonsterArt, x: number, feetY: number, height: number): void {
    const showing = this.nameTag !== null && this.nameTag.slot.timer > 0;
    if (art.name && !showing && !this.namedMonsters.has(art.id) && (!this.activeGate || feetY - height * 0.85 > this.gateBottom)) {
      this.namedMonsters.add(art.id);
      this.showCallout(`${art.name}!`, x, feetY, '#fde047', 1.8);
      this.nameTag = { m, slot: this.callouts[(this.calloutCursor - 1) % this.callouts.length] };
    }
    if (this.nameTag?.m !== m || this.nameTag.slot.timer <= 0) return;
    const { slot } = this.nameTag;
    const half = Math.min(120, this.viewW / 2);
    slot.x = Phaser.Math.Clamp(x, half, this.viewW - half);
    slot.y = Math.min(feetY + 24, this.viewH - 40);
    slot.txt.setPosition(slot.x, slot.y);
  }

  private showCallout(text: string, x: number, y: number, color: string, seconds = 0.9): void {
    let slot = this.callouts[this.calloutCursor++ % this.callouts.length];
    // A name stays up until it is read, however many pops come meanwhile
    if (slot === this.nameTag?.slot && slot.timer > 0) slot = this.callouts[this.calloutCursor++ % this.callouts.length];
    if (this.chapterRun) {
      if (this.activeGate) y = Math.max(y, this.gateBottom + 26);
      // Two at once stand under each other
      while (this.callouts.some((c) => c !== slot && c.timer > 0.6 && Math.abs(c.y - y) < 34)) y += 36;
      y = Math.min(y, this.viewH - 40);
    }
    slot.x = x;
    slot.y = y;
    slot.timer = seconds;
    slot.maxTimer = seconds;
    slot.txt.setText(text).setColor(color).setPosition(x, y).setAlpha(1).setVisible(true);
  }

  private hideGateText(): void {
    for (const g of this.gateSprites) g.setVisible(false);
    this.leftEmojiTxt?.setVisible(false);
    this.leftLabelTxt?.setVisible(false);
    this.rightEmojiTxt?.setVisible(false);
    this.rightLabelTxt?.setVisible(false);
    this.gateRewardTxt?.setVisible(false);
  }

  private getHorizonY(): number {
    if (this.viewW <= 540 && this.viewH > this.viewW) {
      return Math.round(Phaser.Math.Clamp(this.viewH * 0.37, 235, 315));
    }
    if (this.viewH <= 480) {
      return Math.round(Phaser.Math.Clamp(this.viewH * 0.34, 128, 285));
    }
    return Math.round(Phaser.Math.Clamp(this.viewH * 0.34, 145, 285));
  }

  private getRoadBottomHalfW(): number {
    if (this.viewW <= 540) {
      return Math.min(this.viewW * 0.46, 330);
    }
    return Math.min(this.viewW * 0.42, 330);
  }

  private project(
    normX: number,
    z: number
  ): { x: number; y: number; scale: number; roadHalfW: number } {
    const horizonY = this.getHorizonY();
    const bottomHalfW = this.getRoadBottomHalfW();
    const topHalfW = bottomHalfW * 0.22;
    const clampedZ = Phaser.Math.Clamp(z, 0, 1.25);
    const p = Math.pow(clampedZ, 1.75);
    const y = horizonY + p * (this.viewH - horizonY);
    const roadHalfW = topHalfW + (bottomHalfW - topHalfW) * p;
    const x = this.viewW * 0.5 + normX * roadHalfW;
    const scale = 0.22 + 0.98 * p;
    return { x, y, scale, roadHalfW };
  }

  private getMarbleScreenPos(): { x: number; y: number; scale: number } {
    const pos = this.project(this.marbleX, 0.84);
    const baseScale = Math.min(1.1, Math.max(0.82, this.viewW / 790));
    const popBoost =
      this.upgradePopTimer > 0 && !this.reducedMotion
        ? 1 + Math.sin((this.upgradePopTimer / 0.45) * Math.PI) * 0.22
        : 1;
    const bottomMargin = this.viewH <= 480 ? 74 : this.viewW <= 540 ? 118 : 135;
    return {
      x: pos.x,
      y: Math.min(this.viewH - bottomMargin, pos.y),
      scale: baseScale * this.visualSizeScale * popBoost,
    };
  }

  /** Pixels the hero is drawn further back, so no hat covers the first lily pads while they glow. Only the picture moves. */
  private lilyRoom(hero: { y: number; scale: number }): number {
    const section = this.chapterRun?.section;
    if (!section?.makeRoom) return 0;
    const pad = this.project(0, section.pieces[0].z);
    const hatTop = hero.y - 104 * hero.scale * HERO_WITH_HAT;
    return section.makeRoom * Math.max(0, pad.y + pad.roadHalfW * 0.16 - hatTop);
  }

  /** Picture of the Boss on stage: its usual height at scale 1, and where head and feet are */
  private bossLook(): { height: number; tall: number; foot: number } {
    const { tall, foot } = BOSS_ART.find((a) => a.key === this.bossSprite?.texture.key) ?? { tall: 1, foot: 0.99 };
    return { height: 190 * (this.chapterRun?.bossDef.size ?? 1), tall, foot };
  }

  /** Glides along with the box at the top of the screen, measured a few times a second */
  private updateBossClear(): void {
    if (this.elapsed >= this.bossClearAt) {
      this.bossClearAt = this.elapsed + 0.2;
      const top = this.game.canvas.getBoundingClientRect().top;
      const boxes = [...document.querySelectorAll('.hud-prompt-banner, .hud-boss-wrap')];
      const bottom = Math.max(...boxes.map((box) => box.getBoundingClientRect().bottom - top));
      if (bottom > 0) this.bossClearGoal = bottom;
    }
    this.bossClearY = this.bossClearY === 0 ? this.bossClearGoal : Phaser.Math.Linear(this.bossClearY, this.bossClearGoal, 0.08);
  }

  private getBossScreenPos(): { x: number; y: number; scale: number } {
    const bob = this.reducedMotion ? 0 : Math.sin(this.elapsed * 4.2) * 8;
    const p = this.project(this.bossLaneX, this.bossZ);
    const baseScale = Math.min(1.25, Math.max(0.85, this.viewW / 680));
    const { height, tall, foot } = this.bossLook();
    const headY = this.bossClearY + 16;
    if (this.age === 4) {
      const scale = baseScale * (0.85 + p.scale * 0.52);
      return {
        x: p.x,
        y: Math.max(this.getHorizonY() + 32, p.y - 38 * p.scale, headY + (foot * tall - 0.41) * height * scale) + bob,
        scale,
      };
    }
    const danger = this.getBossDanger();
    const stomp =
      danger > 0.65 && !this.reducedMotion && !this.bossFriend && !this.bossLost
        ? Math.sin(this.elapsed * 22) * (3 + ((danger - 0.65) / 0.35) * 3)
        : 0;
    // Only a shield Boss goes aside
    const aside = this.chapterRun ? this.bossAside : 0;
    // Head and crown stay below the question box. On a low screen a big Boss shrinks a little, so its feet stay behind the hero.
    const farScale = baseScale * (0.85 + this.project(0, BOSS_START_Z).scale * 0.88);
    const room = (this.getMarbleScreenPos().y - headY) * 0.65;
    const fit = Phaser.Math.Clamp(room / (height * tall * farScale), 0.5, 1);
    const scale = baseScale * (0.85 + p.scale * 0.88) * (fit + (1 - fit) * danger) * (1 - 0.4 * aside);
    // Lift grows with the sprite so the Boss towers behind the hero instead of covering them
    const y = Math.max(p.y - (38 + 62 * danger) * p.scale, headY + (foot * tall - 0.41) * height * scale);
    const at = { x: p.x + stomp + (this.viewW * 0.87 - p.x) * aside, y: y + bob, scale };
    if (!this.chapterRun || this.bossAbove < 0.01) return at;
    const small = BOSS_OVER_DOORS.height / (height * tall);
    const above = headY + (foot * tall - 0.41) * height * small + bob * 0.4;
    return { x: at.x, y: Phaser.Math.Linear(at.y, above, this.bossAbove), scale: Phaser.Math.Linear(scale, small, this.bossAbove) };
  }

  private tallView(): boolean {
    return this.viewH > this.viewW;
  }

  /** 0 = far away, 1 = touching the hero; always 0 outside the Islands 6–9 Boss */
  private getBossDanger(): number {
    return this.phase === 'boss' && this.age !== 4 && !this.chapterRun
      ? Phaser.Math.Clamp((this.bossZ - BOSS_START_Z) / (BOSS_CONTACT_Z - BOSS_START_Z), 0, 1)
      : 0;
  }

  /** Steady (non-flashing) violet → crimson edge vignette as the Boss closes in */
  private drawBossPressure(w: number, h: number): void {
    const danger = this.getBossDanger();
    const on = danger > 0.4 && !this.bossFriend;
    this.vignette.setVisible(on);
    if (!on) return;
    this.vignette
      .setTexture(danger > 0.75 ? 'vignette-crimson' : 'vignette-violet')
      .setDisplaySize(w, h)
      .setAlpha((danger - 0.4) / 0.6);
  }

  private renderFrame(): void {
    const wg = this.worldGfx;
    const gg = this.gateGfx;
    const fg = this.fxGfx;
    this.skyGfx.clear();
    wg.clear();
    gg.clear();
    fg.clear();
    this.barGfx.clear();

    const w = this.viewW;
    const h = this.viewH;
    const horizonY = this.getHorizonY();
    const bottomHalfW = this.getRoadBottomHalfW();
    const topHalfW = bottomHalfW * 0.22;

    this.backdrop?.render(this.marbleX, this.elapsed, this.reducedMotion);
    if (!this.backdrop?.ready) {
      drawSkyAndHorizon(this.skyGfx, w, h, horizonY, this.biome, this.elapsed, this.reducedMotion);
    }

    if (this.pencil) {
      this.pencilWorld?.render({ w, h, horizonY, project: (x, z) => this.project(x, z) }, this.elapsed, this.reducedMotion);
    } else if (!this.boardwalk) {
      drawPerspectiveRoad(wg, w, h, horizonY, topHalfW, bottomHalfW, this.biome, this.roadScroll);
    }

    const run = this.chapterRun;
    const view: RoadView = {
      w,
      h,
      horizonY,
      heroX: this.marbleX,
      heroZ: this.heroZ(),
      time: this.elapsed,
      calm: this.reducedMotion,
      project: (x, z) => this.project(x, z),
    };
    if (run) run.render(view);
    else if (this.boardwalk) this.bridgeRoad?.render(view, null, null);

    if (!this.backdrop?.ready) {
      const sortedProps = [...this.props].sort((a, b) => a.z - b.z);
      for (const prop of sortedProps) {
        const p = this.project(prop.side * 1.62, prop.z);
        drawBiomeProp(wg, p.x, p.y, p.scale, this.biome);
      }
    }

    const sortedPylons = (this.pencil || this.boardwalk ? [] : [...this.pylons]).sort((a, b) => a.z - b.z);
    for (const py of sortedPylons) {
      const pl = this.project(-1.18, py.z);
      const pr = this.project(1.18, py.z);
      drawBridgePylon(wg, pl.x, pl.y, -1, pl.scale, this.biome);
      drawBridgePylon(wg, pr.x, pr.y, 1, pr.scale, this.biome);
    }

    // Telegraphed red-amber danger warning lanes during Boss battles!
    for (const wi of this.warnIcons) wi.setVisible(false);
    if (this.phase === 'boss' && this.telegraphs.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 18);
      for (let i = 0; i < this.telegraphs.length; i++) {
        const tg = this.telegraphs[i];
        const halfLane = 0.27;
        const topL = this.project(tg.laneCenter - halfLane, Math.max(0.24, this.bossZ));
        const topR = this.project(tg.laneCenter + halfLane, Math.max(0.24, this.bossZ));
        const botL = this.project(tg.laneCenter - halfLane, 0.96);
        const botR = this.project(tg.laneCenter + halfLane, 0.96);
        drawLaneTelegraph(wg, topL.x, topR.x, topL.y, botL.x, botR.x, botL.y, pulse);
        if (i < this.warnIcons.length) {
          const mid = this.project(tg.laneCenter, 0.72);
          this.warnIcons[i]
            .setText('⚠️')
            .setPosition(mid.x, mid.y)
            .setScale(0.85 + pulse * 0.22)
            .setVisible(true);
        }
      }
    }

    // 3-tier road monsters (and boss-summoned minions)
    const gateZ = this.activeGate ? this.activeGate.z : 99;
    const sortedMonsters = [...this.monsters].sort((a, b) => a.z - b.z);
    for (const sp of this.monsterSprites) sp.setVisible(false);

    let spriteIdx = 0;
    for (const m of sortedMonsters) {
      if (!m.alive) continue;
      const p = this.project(m.lane, m.z);
      const bounce = this.reducedMotion ? 0 : Math.abs(Math.sin(this.elapsed * 7 + p.x * 0.04)) * 6 * p.scale;
      // Every island has the bigger monsters the children draw; the small ones stay on Islands 6, 8 and 9
      const art = (this.pencil && this.age !== 4) || m.tier > 1 ? pickMonster(m.tier, m.look) : MONSTERS[0];
      const texKey = monsterKey(art);
      const targetHeight = art.height * p.scale;

      if (this.hasTex(texKey) && spriteIdx < this.monsterSprites.length) {
        const sp = this.monsterSprites[spriteIdx++];
        if (sp.texture.key !== texKey) sp.setTexture(texKey);
        const natH = Math.max(1, sp.height);
        const baseS = targetHeight / natH;
        const squashX = m.hitFlash > 0 ? 1 + m.hitFlash * 0.2 : 1;
        const squashY = m.hitFlash > 0 ? 1 - m.hitFlash * 0.14 : 1;
        const paperWobble = this.reducedMotion
          ? 0
          : Math.sin(this.elapsed * 7.5 + p.x * 0.03) * 0.085;
        // Monsters walk out from behind an open answer card, never over it
        const underCard =
          Boolean(this.activeGate && !this.activeGate.resolved) &&
          p.y - targetHeight * 0.69 - 12 * p.scale < this.gateBottom;
        const behindGate = this.activeGate !== null && (m.z < gateZ || underCard);
        // Shadow and health bar are drawn for feet a little below the road point
        sp.setPosition(p.x, p.y - bounce + targetHeight * 0.31)
          .setOrigin(0.5, art.foot)
          .setScale(baseS * squashX, baseS * squashY)
          .setRotation(paperWobble)
          .setDepth(m.z < gateZ || underCard ? 2.0 + m.z * 0.5 : 4.0 + m.z * 0.4)
          .setVisible(true);
        this.nameMonster(m, art, p.x, p.y + targetHeight * 0.31, targetHeight);
        drawMonsterShadow(wg, p.x, p.y + targetHeight * 0.31, targetHeight, bounce / targetHeight);
        // The bar is placed for the usual height of a tier; a taller drawing lifts it off its head
        const lift = (art.height - (m.tier === 3 ? 136 : m.tier === 2 ? 104 : 78)) * 0.69 * p.scale;
        if (!behindGate) drawMonsterHpBar(this.barGfx, p.x, p.y - bounce - lift, p.scale, m.tier, m.hp, m.maxHp, m.hitFlash);
      } else {
        drawRoadMonster(
          m.z < gateZ ? wg : fg,
          p.x,
          p.y - 16 * p.scale,
          p.scale * (m.tier === 3 ? 1.25 : 0.96),
          this.elapsed,
          m.tier >= 2 ? 'storm' : 'slime',
          m.hp,
          m.maxHp,
          m.hitFlash,
          this.age === 4
        );
      }
    }

    // Bounced off the hero: up in an arc and away over the side of the road
    for (const { m, side, t } of this.bouncing) {
      const art = (this.pencil && this.age !== 4) || m.tier > 1 ? pickMonster(m.tier, m.look) : MONSTERS[0];
      const sp = this.monsterSprites[spriteIdx];
      if (!sp || !this.hasTex(monsterKey(art))) break;
      spriteIdx++;
      const p = this.project(m.lane + side * t * 1.1, m.z - t * 0.12);
      const height = art.height * p.scale;
      const hop = this.reducedMotion ? 0 : Math.sin(Math.PI * t) * 90 * p.scale;
      sp.setTexture(monsterKey(art));
      sp.setPosition(p.x, p.y - hop + height * 0.31)
        .setOrigin(0.5, art.foot)
        .setScale(height / Math.max(1, sp.height))
        .setRotation(this.reducedMotion ? 0 : side * t * 1.2)
        .setDepth(4.45)
        .setVisible(true);
    }

    // Until the child has answered, shots and sparks fly behind the answer cards
    const shotGfx = this.activeGate && !this.activeGate.resolved ? gg : fg;

    // Boss (or Island 4 parade friend!)
    if (this.phase === 'boss' || (this.phase === 'complete' && this.bossFriend)) {
      const mPos = this.getMarbleScreenPos();
      const isParade = this.age === 4 && this.bossFriend;
      if (!isParade) this.updateBossClear();
      const bPos = isParade
        ? { x: mPos.x + 82 * mPos.scale, y: mPos.y - 12 * mPos.scale, scale: 0.58 * mPos.scale }
        : this.getBossScreenPos();

      const danger = this.getBossDanger();
      if (danger > 0.4 && !this.bossFriend) {
        // Looming fog shadow spilling down the road toward the hero
        const k = (danger - 0.4) / 0.6;
        wg.fillStyle(0x2e1065, 0.15 + 0.3 * k);
        wg.fillEllipse(bPos.x, bPos.y + 76 * bPos.scale, 210 * bPos.scale, (40 + 50 * k) * bPos.scale);
      }

      const bossTexKey = this.bossSprite?.texture.key ?? '';
      if (this.bossSprite && bossTexKey && this.hasTex(bossTexKey)) {
        const { height, tall, foot } = this.bossLook();
        const targetH = (isParade ? 92 : height) * bPos.scale;
        const baseS = (targetH * tall) / Math.max(1, this.bossSprite.height);
        const squashX = this.bossHitFlash > 0 ? 1 + this.bossHitFlash * 0.16 : 1;
        const squashY = this.bossHitFlash > 0 ? 1 - this.bossHitFlash * 0.12 : 1;
        const bossWobble = this.reducedMotion
          ? 0
          : Math.sin(this.elapsed * (this.bossEnraged ? 8.5 : 4.6)) * 0.075;
        this.bossSprite
          .setPosition(bPos.x, bPos.y)
          // The feet of every Boss stand 0.41 of the usual height below its middle, on its shadow
          .setOrigin(0.5, foot - 0.41 / tall)
          .setScale(baseS * squashX, baseS * squashY)
          .setRotation(bossWobble)
          // Doors and their words always stand in front of a shield Boss
          .setDepth(run ? 2.9 : 4.2)
          .setVisible(true);
        if (run?.fight && !this.bossFriend && !this.bossLost) this.drawShields(gg, bPos, targetH, run);

        wg.fillStyle(INK, 0.28);
        wg.fillEllipse(bPos.x, bPos.y + 62 * bPos.scale, 122 * bPos.scale, 26 * bPos.scale);
        const auraCol = this.bossFriend
          ? 0xfde047
          : this.bossEnraged
            ? 0xf43f5e
            : 0xa855f7;
        wg.fillStyle(auraCol, run ? 0 : this.bossEnraged ? 0.28 : 0.2);
        wg.fillCircle(bPos.x, bPos.y, (this.bossEnraged ? 90 : 78) * bPos.scale);
        if (this.bossEnraged) {
          wg.lineStyle(4, 0xfacc15, 0.8);
          wg.strokeCircle(bPos.x, bPos.y, 92 * bPos.scale);
        }
        if (!this.reducedMotion && this.elapsed - this.bossFlashAt < 0.08) {
          fg.fillStyle(0xffffff, 0.45);
          fg.fillCircle(bPos.x, bPos.y, 66 * bPos.scale);
        }
      } else {
        drawBoss(
          fg,
          bPos.x,
          bPos.y,
          bPos.scale,
          this.elapsed,
          this.age === 4,
          this.bossHitFlash,
          this.bossFriend
        );
      }
    } else {
      this.bossSprite?.setVisible(false);
    }

    // Boss Thunder Fog Orbs rolling down telegraphed lanes
    for (const orb of this.bossOrbs) {
      const p = this.project(orb.lane, orb.z);
      drawBossOrb(fg, p.x, p.y - 22 * p.scale, Math.max(11, 20 * p.scale), this.elapsed);
    }

    // Expanding Lv.4 / Lv.5 Comet AoE shockwave splash rings
    for (const sr of this.splashRings) {
      const alpha = Phaser.Math.Clamp(sr.life / sr.maxLife, 0, 1);
      drawSplashRing(shotGfx, sr.x, sr.y, sr.r, sr.color, alpha);
    }

    // Flying spark bolts (5 unmistakable weapon tiers!)
    // Fireballs come out of the hero's flame: nothing is drawn until the shot has passed it
    const hero = this.getMarbleScreenPos();
    const flameY = throwsFireballs(this.heroId) ? hero.y + this.lilyRoom(hero) - 80 * hero.scale : null;
    for (const s of this.reading ? [] : this.sparks) {
      const p = this.project(s.x, s.z);
      const r = s.isBuddy
        ? Math.max(3.5, 5.5 * p.scale)
        : Math.max(5.5, (7.0 + s.tier * 1.0) * p.scale * s.sizeMult);
      const y = p.y - 24 * p.scale;
      if (flameY !== null && !s.isBuddy) {
        if (y <= flameY) drawFireball(shotGfx, p.x, y, r, this.loadout?.sparkColors ? s.color : 0xfff3b0, s.tier, this.reducedMotion ? 0 : this.elapsed * 14 + s.x * 9);
      } else drawSparkBolt(shotGfx, p.x, y, r, s.color, s.tier, s.isBuddy);
    }

    // Hero Marble + Dramatic Upgrade VFX + Giant/Power/HP/Lv.3/Lv.5 visual indicators
    const mPos = this.getMarbleScreenPos();
    mPos.y += this.lilyRoom(mPos);
    const tilt = Phaser.Math.Clamp((this.targetX - this.marbleX) * 2.5, -1, 1);
    if (this.heroSprite && this.getHeroTextureKey()) {
      drawGroundRingAndShadow(
        wg,
        mPos.x,
        mPos.y - 24 * mPos.scale,
        mPos.scale,
        this.elapsed,
        this.sizeLevel,
        this.shieldFlash,
        this.reducedMotion,
        this.powerPercent,
        this.hp,
        this.wandLevel
      );
      const dispH = 104 * mPos.scale;
      const dispW = (dispH * HERO_RIGS[this.heroId].w) / HERO_RIGS[this.heroId].h;
      this.drawHeroPuppet(tilt);
      const wet = Boolean(run?.heroInWater());
      this.heroSprite.setPosition(mPos.x, mPos.y + (wet ? dispH * 0.12 : 0)).setScale(dispH / HERO_TEX_H).setVisible(true);
      if (wet) {
        fg.fillStyle(0x8ad5df, 0.85);
        fg.fillEllipse(mPos.x, mPos.y + dispH * 0.14, dispW * 0.95, dispH * 0.2);
        fg.lineStyle(3, 0xf2fafa, 0.95);
        fg.strokeEllipse(mPos.x, mPos.y + dispH * 0.14, dispW * 1.1, dispH * 0.24);
      }
      const petHop = this.reducedMotion ? 0 : -Math.abs(Math.sin(this.elapsed * 11 + 1)) * 6 * mPos.scale;
      this.placePet(mPos.x, mPos.y, dispW, dispH, petHop);
      this.gearPet?.setScale(this.gearPet.scale * (this.loadout?.petScale ?? 1));

      if (this.marbleMood === 'pointLeft' || this.marbleMood === 'pointRight') {
        const dir = this.marbleMood === 'pointLeft' ? -1 : 1;
        const ax = mPos.x + dir * 52 * mPos.scale;
        const ay = mPos.y - 16 * mPos.scale;
        fg.fillStyle(0xfacc15, 1);
        fg.fillTriangle(
          ax + dir * 18 * mPos.scale,
          ay,
          ax - dir * 6 * mPos.scale,
          ay - 14 * mPos.scale,
          ax - dir * 6 * mPos.scale,
          ay + 14 * mPos.scale
        );
        fg.lineStyle(2.5, INK, 1);
        fg.strokeTriangle(
          ax + dir * 18 * mPos.scale,
          ay,
          ax - dir * 6 * mPos.scale,
          ay - 14 * mPos.scale,
          ax - dir * 6 * mPos.scale,
          ay + 14 * mPos.scale
        );
      }
    } else {
      drawMarble(
        fg,
        mPos.x,
        mPos.y,
        mPos.scale,
        this.elapsed,
        tilt,
        this.marbleMood,
        this.wandLevel,
        this.reducedMotion
      );
    }

    // Transformation Light Pillar + Shockwave Rings on Upgrade!
    if (this.upgradeFx) {
      const prog = 1 - this.upgradeFx.timer / this.upgradeFx.maxTimer;
      drawUpgradeFx(
        fg,
        mPos.x,
        mPos.y,
        mPos.scale,
        prog,
        this.upgradeFx.color,
        this.reducedMotion
      );
    }

    // Running Pebble Buddy Squad (up to 16 buddies)
    const totalBuddies = run?.buddiesHidden ? 0 : Math.min(this.squadCount - 1, MAX_SQUAD - 1);
    const buddyBaseScale = Math.min(1.08, Math.max(0.82, this.viewW / 780));
    for (const sp of this.buddySprites) sp.setVisible(false);

    const shownBuddies = Math.min(totalBuddies, MAX_SHOWN_BUDDIES);
    // A second row of 2 or 4 would stand right behind the first; 1 or 3 already falls in the gaps
    const stagger = shownBuddies === 6 || shownBuddies === 8 ? 0.06 : 0;
    this.buddyCountTxt.setVisible(totalBuddies > shownBuddies);

    for (let i = 0; i < shownBuddies; i++) {
      const bp = this.getBuddyNormPos(i, shownBuddies);
      bp.x += bp.row === 0 ? -stagger : stagger;
      const bpPos = this.project(bp.x, bp.z);
      const screenX = this.viewW * 0.5 + bp.x * this.getRoadBottomHalfW();
      const screenY = Math.min(
        this.viewH - 36,
        Math.min(bpPos.y, mPos.y + (26 + bp.row * 34) * buddyBaseScale)
      );
      if (i === shownBuddies - 1) {
        this.buddyCountTxt.setText(`×${this.squadCount}`).setPosition(screenX + 30 * buddyBaseScale, screenY - 18 * buddyBaseScale);
      }
      const bHop = this.reducedMotion ? 0 : -Math.abs(Math.sin(this.elapsed * 14 + i * 1.1)) * 6;

      if (i < this.buddySprites.length && this.hasTex('buddy-pebble')) {
        const sp = this.buddySprites[i];
        const targetH = 44 * buddyBaseScale;
        const baseS = targetH / Math.max(1, sp.height);
        const buddyWobble = this.reducedMotion
          ? 0
          : Math.sin(this.elapsed * 14 + i * 1.1) * 0.085;
        sp.setPosition(screenX, screenY + bHop)
          .setScale(baseS)
          .setRotation(buddyWobble)
          .setVisible(true);
        drawBuddyShadow(wg, screenX, screenY - 12 * buddyBaseScale, buddyBaseScale);
      } else {
        drawBuddy(fg, screenX, screenY, buddyBaseScale, this.elapsed, i, this.reducedMotion);
      }
    }

    // Celebratory particles
    for (const p of this.particles) {
      const alpha = Phaser.Math.Clamp(p.life / p.maxLife, 0, 1);
      shotGfx.fillStyle(p.color, alpha);
      shotGfx.fillCircle(p.x, p.y, p.r * alpha);
    }

    // Drawn last: shares its layer with the shots, which must stay behind the cards
    if (this.activeGate) {
      this.drawGatePair(gg, this.activeGate);
    } else {
      this.hideGateText();
    }

    this.drawBossPressure(w, h);

    // Gentle screen-edge red flash on boss/monster HP hit
    if (this.damageFlash > 0 && !this.reducedMotion) {
      fg.lineStyle(18, 0xf43f5e, this.damageFlash * 0.45);
      fg.strokeRect(0, 0, w, h);
    }
  }

  /** One ring and one star badge per shield that is still up; none while the Boss is open */
  private drawShields(g: Phaser.GameObjects.Graphics, at: { x: number; y: number; scale: number }, height: number, run: ChapterRun): void {
    const open = run.step === 'open';
    const total = run.bossDef.moves.length;
    const left = run.fight!.shieldsLeft;
    if (!open) {
      g.lineStyle(Math.max(4, 7 * at.scale), 0x5ca4dc, 0.75);
      g.strokeCircle(at.x, at.y, height * 0.6);
      g.lineStyle(3, INK, 0.5);
      g.strokeCircle(at.x, at.y, height * 0.6 + 6 * at.scale);
    }
    for (let i = 0; i < total; i++) {
      const x = at.x + (i - (total - 1) / 2) * 34;
      const y = at.y + height * 0.5;
      g.fillStyle(i < left ? 0x5ca4dc : 0xe7e2d3, 1);
      g.fillCircle(x, y, 13);
      g.lineStyle(3, INK, 0.9);
      g.strokeCircle(x, y, 13);
      if (i >= left) {
        g.lineBetween(x - 6, y - 6, x + 6, y + 6);
        g.lineBetween(x + 6, y - 6, x - 6, y + 6);
      }
    }
  }

  private drawGatePair(g: Phaser.GameObjects.Graphics, gate: ActiveGate): void {
    // The puzzle card hangs in its place
    if (this.card?.kind === 'puzzle') return this.hideGateText();
    // An answered gate stays where it is and fades, so neither the hero nor any text crosses the words
    const p = this.project(0, Math.min(gate.z, 0.96));
    const alpha = gate.resolved
      ? Phaser.Math.Clamp(gate.fadeTimer / 0.6, 0, 1)
      : Phaser.Math.Clamp(gate.z * 5.5, 0.25, 1);

    const pad = this.viewW < 480 ? 20 : 36;
    const maxCardW = Math.min((this.viewW - pad) * 0.47, 340);
    const earlyRamp = Phaser.Math.Clamp((gate.z - 0.04) / 0.34, 0.42, 1);
    const roadRatio = p.roadHalfW / Math.max(1, this.getRoadBottomHalfW());
    const sizeFactor = Math.max(earlyRamp * 0.86, roadRatio);
    const minCardW = Math.min(132, maxCardW * 0.82);
    const cardW = Math.max(minCardW, Phaser.Math.Linear(maxCardW * 0.56, maxCardW, sizeFactor));
    const maxCardH = this.viewH <= 480 ? Math.min(this.viewH * 0.36, 172) : 244;
    const heroScale = Math.min(1.1, Math.max(0.82, this.viewW / 790)) * this.visualSizeScale;
    const headY = this.getMarbleScreenPos().y - 122 * heroScale;
    // 250 = prompt banner plus ribbon: a full-grown hero on a short screen gets a shorter card
    const cardH = Math.max(108, Math.min(cardW * 0.84, maxCardH, headY - 250));
    const bossRoom = gate.bossDoor && this.tallView() ? this.bossClearY + 16 + BOSS_OVER_DOORS.height + BOSS_OVER_DOORS.gap + cardH * 0.5 : 0;
    const minCy = Math.max(this.getHorizonY() + cardH * 0.52 + 12, bossRoom);
    const roadY = Math.max(minCy, p.y - cardH * 0.46);
    // The gate waits above the hero's head so the answers stay readable
    const baseY = Math.min(roadY, headY - cardH * 0.5);
    const cx = this.viewW * 0.5;
    const gap = Math.max(10, Math.min(22, this.viewW * 0.02));

    const leftX = cx - gap * 0.5 - cardW * 0.5;
    const rightX = cx + gap * 0.5 + cardW * 0.5;
    const steeredSide: 'left' | 'right' = this.marbleX < 0 ? 'left' : 'right';
    this.gateBottom = baseY + cardH * 0.5;
    this.gateTurn = Math.max(0.04, this.doorOpenness(gate));

    // Only news about Boss doors gets a ribbon, clear of the boards; the question box names the reward
    if (gate.bossDoor && this.gateRewardTxt.text) {
      const ribbonY = baseY - cardH * 0.52 - 26;
      const ribbonW = Math.min(224, cardW * 1.18);
      g.fillStyle(0x7c3aed, 0.96 * alpha);
      g.fillRoundedRect(cx - ribbonW * 0.5, ribbonY - 14, ribbonW, 28, 14);
      g.lineStyle(2.5, INK, 0.88 * alpha);
      g.strokeRoundedRect(cx - ribbonW * 0.5, ribbonY - 14, ribbonW, 28, 14);
      this.gateRewardTxt
        .setPosition(cx, ribbonY)
        .setScale(Phaser.Math.Clamp(cardW / 240, 0.9, 1.0))
        .setAlpha(alpha)
        .setVisible(true);
    }

    if (gate.puzzle) {
      this.drawSingleGate(g, cx, baseY, cardW * 1.3, cardH, 0xf97316, 0xffedd5, !gate.resolved, gate.outcome, false, alpha, this.leftEmojiTxt, this.leftLabelTxt);
      this.gateSprites[1]?.setVisible(false);
      this.rightEmojiTxt.setVisible(false);
      this.rightLabelTxt.setVisible(false);
      return;
    }

    const leftFrame = gate.isMathBonus
      ? gate.mathGate?.left.positive
        ? 0x06b6d4
        : 0xe11d48
      : 0x0ea5e9;
    const leftFill = gate.isMathBonus
      ? gate.mathGate?.left.positive
        ? 0xcffafe
        : 0xffe4e6
      : 0xe0f2fe;
    const rightFrame = gate.isMathBonus
      ? gate.mathGate?.right.positive
        ? 0x10b981
        : 0xe11d48
      : 0xf97316;
    const rightFill = gate.isMathBonus
      ? gate.mathGate?.right.positive
        ? 0xd1fae5
        : 0xffe4e6
      : 0xffedd5;

    const correctSide = gate.isMathBonus ? gate.mathGate?.betterSide : gate.question?.correct;

    this.drawSingleGate(
      g,
      leftX,
      baseY,
      cardW,
      cardH,
      leftFrame,
      leftFill,
      steeredSide === 'left' && !gate.resolved,
      gate.resolved && gate.chosenSide === 'left' ? gate.outcome : undefined,
      gate.resolved && gate.outcome === 'gentle' && correctSide === 'left',
      alpha,
      this.leftEmojiTxt,
      this.leftLabelTxt
    );

    this.drawSingleGate(
      g,
      rightX,
      baseY,
      cardW,
      cardH,
      rightFrame,
      rightFill,
      steeredSide === 'right' && !gate.resolved,
      gate.resolved && gate.chosenSide === 'right' ? gate.outcome : undefined,
      gate.resolved && gate.outcome === 'gentle' && correctSide === 'right',
      alpha,
      this.rightEmojiTxt,
      this.rightLabelTxt
    );
  }

  private drawSingleGate(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    w: number,
    h: number,
    frameColor: number,
    fillColor: number,
    selected: boolean,
    outcome: 'correct' | 'wrong' | 'gentle' | undefined,
    highlightTarget: boolean,
    alpha: number,
    emojiTxt: Phaser.GameObjects.Text,
    labelTxt: Phaser.GameObjects.Text
  ): void {
    const boost = selected || highlightTarget ? 1.04 : 1;
    const gw = w * boost * this.gateTurn;
    const gh = h * boost;
    const x = cx - gw * 0.5;
    const y = cy - gh * 0.5;

    let borderCol = frameColor;
    let bodyCol = fillColor;
    if (outcome === 'correct' || highlightTarget) {
      borderCol = 0x16a34a;
      bodyCol = 0xdcfce7;
    } else if (outcome === 'wrong') {
      borderCol = 0xd97706;
      bodyCol = 0xfef3c7;
    } else if (outcome === 'gentle') {
      borderCol = 0xa855f7;
      bodyCol = 0xf3e8ff;
    }

    const board = this.gateSprites[emojiTxt === this.leftEmojiTxt ? 0 : 1];
    const pencil = (this.pencil || this.boardwalk) && Boolean(board);
    // The pencil board has a wide wooden frame; picture and words stay on the paper inside it
    const frameW = pencil ? gw * 0.085 : 0;
    const paperTop = y + (pencil ? gh * 0.1 : 0);
    // Without a picture the words get the whole paper
    const plaqueH = emojiTxt.text ? gh * (pencil ? 0.42 : 0.5) : pencil ? gh * 0.8 : gh - 20;
    const plaqueY = y + gh - plaqueH - (pencil ? gh * 0.1 : 8);
    if (pencil) {
      let colour = frameColor === 0xe11d48 ? 'red' : frameColor === 0xf97316 ? 'orange' : frameColor === 0x10b981 ? 'green' : 'blue';
      if (outcome === 'correct' || highlightTarget) colour = 'green';
      else if (outcome === 'wrong') colour = 'amber';
      else if (outcome === 'gentle') colour = 'purple';
      board.setTexture(`glass-${colour}`).setPosition(cx, cy).setDisplaySize(gw, gh).setAlpha(alpha).setVisible(true);
      if (outcome || highlightTarget) {
        g.fillStyle(borderCol, 0.2 * alpha);
        g.fillRect(x + gw * 0.09, y + gh * 0.11, gw * 0.82, gh * 0.78);
      }
      // Smudge on the boards under the sign, and a crayon glow around the side the hero is on.
      // Only a ring: anything filled in would show through the glass
      g.fillStyle(INK, 0.2 * alpha);
      g.fillEllipse(cx, y + gh + 8, gw * 0.9, 18);
      if (selected || highlightTarget) {
        g.lineStyle(14, 0xfde047, 0.75 * alpha);
        g.strokeRoundedRect(x, y, gw, gh, 12);
      }
    } else {
      g.fillStyle(borderCol, (selected ? 0.5 : 0.3) * alpha);
      g.fillRoundedRect(x + 2, y + gh - 2, gw - 4, 24, 8);

      if (selected || highlightTarget) {
        g.lineStyle(8, 0xfde047, 0.6 * alpha);
        g.strokeRoundedRect(x - 3, y - 3, gw + 6, gh + 6, 18);
      }

      // Sturdy graphite-inked gate support pillars
      g.fillStyle(0x3a3f54, alpha);
      g.fillRoundedRect(x + 2, y + gh - 8, 14, 24, 4);
      g.fillRoundedRect(x + gw - 16, y + gh - 8, 14, 24, 4);

      // Crayon frame with thick dark-graphite ink on both sides
      g.lineStyle(8, borderCol, alpha);
      g.strokeRoundedRect(x + 4, y + 4, gw - 8, gh - 8, 13);
      g.lineStyle(4, INK, 0.94 * alpha);
      g.strokeRoundedRect(x, y, gw, gh, 16);
      g.lineStyle(2.5, INK, 0.6 * alpha);
      g.strokeRoundedRect(x + 8, y + 8, gw - 16, gh - 16, 10);

      // Clear glass with one soft line of light along the top
      g.fillStyle(bodyCol, (outcome || highlightTarget ? 0.32 : 0.16) * alpha);
      g.fillRoundedRect(x + 8, y + 8, gw - 16, gh - 16, 10);
      g.fillStyle(0xffffff, 0.24 * alpha);
      g.fillRoundedRect(x + 14, y + 13, gw - 28, gh * 0.08, 6);
    }

    // Several pictures in a row shrink until they fit between the sides of the frame
    const emojiScale = Math.min(
      Phaser.Math.Clamp((gh * (pencil ? 0.3 : 0.4)) / 84, 0.5, 1.25),
      (w * boost - 26 - frameW * 2) / Math.max(1, emojiTxt.width)
    );
    const turn = this.gateTurn;
    const maxLabelScaleW = (w * boost - 26 - frameW * 2) / 248;
    const maxLabelScaleH = (plaqueH - 10) / Math.max(24, labelTxt.height);
    const labelScale = Phaser.Math.Clamp(Math.min(maxLabelScaleW, maxLabelScaleH), 0.58, 1.4);

    emojiTxt
      .setScale(emojiScale * turn, emojiScale)
      .setPosition(cx, (paperTop + (pencil ? plaqueY : y + gh - plaqueH)) * 0.5)
      .setAlpha(alpha)
      .setVisible(true);

    labelTxt
      .setScale(labelScale * turn, labelScale)
      .setPosition(cx, plaqueY + plaqueH * 0.5)
      .setAlpha(alpha)
      .setVisible(true);

    // Just enough paper behind the words to read them over a dark monster. This layer is above every
    // monster and below the words.
    const padW = labelTxt.displayWidth + 8 * turn;
    const padH = labelTxt.displayHeight + 2;
    this.barGfx.fillStyle(0xfffdf6, 0.5 * alpha);
    this.barGfx.fillRoundedRect(cx - padW * 0.5, labelTxt.y - padH * 0.5, padW, padH, Math.min(12, padW * 0.5));
  }
}
