import type { GateFeedback, HudState, RewardKind } from '../game/GameController';
import { t, type I18nKey } from '../i18n';
import type { Equipped, HeroId, SpeedMultiplier } from '../types';
import { drawnParts } from './icons';
import { createHeroAvatar, drawnEl as el, getSpeedVisual, getSubjectVisual, setDrawn } from './dom';

export interface ReplayVoicePayload {
  age: number;
  topicId?: string;
  prompt: string;
  left?: string;
  right?: string;
}

export interface HudView {
  root: HTMLElement;
  updateHud: (hud: HudState, progressCount: number) => void;
  updateFeedback: (fb: GateFeedback | null) => void;
  setSpeedMultiplier: (speed: SpeedMultiplier) => void;
  destroy: () => void;
}

const WAND_ICONS = ['✨', '🌟', '🌈', '☄️', '☀️'] as const;

const UPGRADE_ICONS: Record<RewardKind, string> = {
  squad: '👥',
  giant: '⬆️',
  hp: '❤️',
  power: '💥',
  weapon: '🪄',
};

function getWandTierName(level: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(level)));
  const key = `wandTier${clamped}` as I18nKey;
  return t(key);
}

function getWandIcon(level: number): string {
  const clamped = Math.max(1, Math.min(5, Math.round(level)));
  return WAND_ICONS[clamped - 1] ?? '✨';
}

function pulseNode(node: HTMLElement) {
  node.classList.remove('is-pop');
  void node.offsetWidth;
  node.classList.add('is-pop');
}

export function createHudOverlay(opts: {
  heroId: HeroId;
  equipped?: Equipped;
  speedMultiplier: SpeedMultiplier;
  onReplayVoice: (payload: ReplayVoicePayload) => void;
  onCycleSpeed: () => SpeedMultiplier;
  onPause: () => void;
}): HudView {
  let lastVoicePayload: ReplayVoicePayload | null = null;
  let prevSquadCount = 1;
  let prevWandLevel = 1;
  let prevSizeLevel = 1;
  let prevPowerPercent = 100;
  let lastUpgradeSeq = 0;
  let upgradeTimerId: number | null = null;
  let waitingUpgrade: NonNullable<HudState['lastUpgrade']> | null = null;
  let promptWanted = false;
  let feedbackKind: GateFeedback['kind'] | null = null;

  // --- Top-Left Hero & Squad Glass Panel ---
  const heroAvatar = createHeroAvatar(opts.heroId, 56, 'hud-avatar-img', opts.equipped);
  const hpFill = el('div', { className: 'hud-hp-fill' });
  const hpText = el('span', { className: 'hud-hp-text', text: '' });
  const hpWrap = el('div', {
    className: 'hud-hp-bar',
    children: [
      el('span', { className: 'hud-hp-heart', text: '❤️' }),
      el('div', { className: 'hud-hp-track', children: [hpFill, hpText] }),
    ],
  });

  const squadBadge = el('span', { className: 'hud-squad-chip', text: '👥 ×1' });

  const heroPanel = el('div', {
    className: 'hud-hero-panel',
    children: [
      heroAvatar,
      el('div', {
        className: 'hud-hero-stats',
        children: [
          el('div', {
            className: 'hud-hero-top-line',
            children: [squadBadge],
          }),
          hpWrap,
        ],
      }),
    ],
  });

  const comboBadge = el('div', { className: 'hud-combo-badge is-hidden' });
  const topLeftCluster = el('div', {
    className: 'hud-top-left',
    children: [heroPanel],
  });

  // --- Top-Center Progress Track ---
  const progressTrack = el('div', {
    className: 'hud-progress-track',
    attrs: { 'aria-label': 'Stage progress' },
  });
  const topCenter = el('div', { className: 'hud-top-center', children: [progressTrack, comboBadge] });

  // --- Top-Right Controls ---
  const rewardBadge = el('div', { className: 'hud-pill hud-reward' });

  const initSpeedVis = getSpeedVisual(opts.speedMultiplier);
  const speedBtn = el('button', {
    className: `btn-utility hud-btn hud-speed-btn ${initSpeedVis.cls}`,
    text: `${t('speedLabel')}\n${initSpeedVis.icon} ${initSpeedVis.label}`,
    attrs: {
      type: 'button',
      'aria-label': `${t('speedLabel')}: ${initSpeedVis.label}`,
      title: t('speedLabel'),
    },
    onClick: () => {
      const next = opts.onCycleSpeed();
      setSpeedMultiplier(next);
    },
  });

  const pauseBtn = el('button', {
    className: 'btn-icon hud-btn hud-pause-btn',
    text: '⏸',
    attrs: {
      type: 'button',
      'aria-label': t('hudPause'),
      title: t('hudPause'),
    },
    onClick: () => opts.onPause(),
  });

  const topRightCluster = el('div', {
    className: 'hud-badges',
    children: [rewardBadge, speedBtn, pauseBtn],
  });

  const topRow = el('div', {
    className: 'hud-top-row',
    children: [topLeftCluster, topCenter, topRightCluster],
  });

  // --- Prompt Banner (Knowledge Gate or Math Power-Up Banner) ---
  const subjectChip = el('span', { className: 'hud-subject-chip is-hidden' });
  const nextRewardChip = el('span', { className: 'hud-reward-chip is-hidden' });
  const promptChipsRow = el('div', {
    className: 'hud-prompt-chips',
    children: [subjectChip, nextRewardChip],
  });
  const promptText = el('div', { className: 'hud-prompt-text' });
  const promptCopy = el('div', {
    className: 'hud-prompt-copy',
    children: [promptChipsRow, promptText],
  });

  const voiceBtn = el('button', {
    className: 'btn-icon hud-btn hud-voice-btn',
    text: '🔊',
    attrs: {
      type: 'button',
      'aria-label': t('hudReplayVoice'),
      title: t('hudReplayVoice'),
    },
    onClick: () => {
      if (lastVoicePayload && lastVoicePayload.prompt) {
        opts.onReplayVoice(lastVoicePayload);
      }
    },
  });

  const promptBanner = el('div', {
    className: 'hud-prompt-banner is-hidden',
    children: [promptCopy, voiceBtn],
  });

  // --- Boss HP / Cuddle Giggle Meter ---
  const bossLabel = el('span', { className: 'boss-bar-label' });
  const bossLvPill = el('span', { className: 'boss-lv-pill is-hidden' });
  const bossEnragePill = el('span', {
    className: 'boss-enrage-pill is-hidden',
    text: `💢 ${t('bossEnragedBadge')}`,
  });
  const bossFill = el('div', { className: 'boss-bar-fill' });
  const bossHint = el('div', { className: 'boss-bar-hint' });

  // Boss approach strip (Islands 6–9): 👾 walks left → right toward ⚔️
  const approachLabel = el('span');
  const stormArmorPill = el('span', { text: '🛡️ Storm Armor (2+ missed)' });
  stormArmorPill.style.cssText =
    'padding:1px 8px;border-radius:999px;background:#4c1d95;color:#fff;white-space:nowrap';
  const approachHead = el('div', { children: [approachLabel, stormArmorPill] });
  approachHead.style.cssText =
    'display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 8px;font-size:16px;font-weight:800';
  const approachFill = el('div');
  approachFill.style.cssText = 'height:100%;border-radius:999px';
  const approachMarker = el('span', { text: '👾' });
  approachMarker.style.cssText =
    'position:absolute;top:50%;transform:translate(-50%,-50%);font-size:16px;line-height:1';
  const approachGoal = el('span', { text: '⚔️' });
  approachGoal.style.cssText =
    'position:absolute;right:-6px;top:50%;transform:translateY(-50%);font-size:16px;line-height:1';
  const approachTrack = el('div', { children: [approachFill, approachGoal, approachMarker] });
  approachTrack.style.cssText =
    'position:relative;height:8px;margin:6px 8px 4px;border-radius:999px;background:rgba(15,23,42,.25)';
  const approachStrip = el('div', { children: [approachHead, approachTrack] });
  approachStrip.style.marginTop = '4px';
  const bossWarnTitle = el('div', { className: 'boss-warning-title' });
  const bossWarnName = el('div', { className: 'boss-warning-name' });
  const bossWarningSplash = el('div', {
    className: 'hud-boss-warning is-hidden',
    attrs: { role: 'status', 'aria-live': 'assertive' },
    children: [bossWarnTitle, bossWarnName],
  });
  const bossWrap = el('div', {
    className: 'hud-boss-wrap is-hidden',
    children: [
      el('div', {
        className: 'boss-bar-head',
        children: [
          el('div', {
            className: 'boss-head-left',
            children: [bossLabel, bossLvPill],
          }),
          bossEnragePill,
        ],
      }),
      el('div', { className: 'boss-bar-track', children: [bossFill] }),
      approachStrip,
      bossHint,
      bossWarningSplash,
    ],
  });

  // --- Eye-Catching Upgrade Callout Banner (Before -> After) ---
  const upgradeIcon = el('span', { className: 'upgrade-banner-icon' });
  const upgradeTitle = el('span', { className: 'upgrade-banner-title' });
  const upgradeDelta = el('span', { className: 'upgrade-banner-delta' });
  const upgradeBanner = el('div', {
    className: 'hud-upgrade-banner is-hidden',
    attrs: { role: 'status', 'aria-live': 'polite' },
    children: [
      upgradeIcon,
      el('div', {
        className: 'upgrade-banner-copy',
        children: [upgradeTitle, upgradeDelta],
      }),
    ],
  });

  // --- Gate Feedback Toast ---
  const feedbackIcon = el('span', { className: 'feedback-icon' });
  const feedbackBadge = el('span', { className: 'feedback-badge' });
  const feedbackReward = el('span', { className: 'feedback-reward is-hidden' });
  const feedbackMsg = el('span', { className: 'feedback-msg' });
  const feedbackArrow = el('span', { className: 'feedback-arrow' });
  const feedbackBanner = el('div', {
    className: 'hud-feedback is-hidden',
    attrs: { role: 'status', 'aria-live': 'polite' },
    children: [
      feedbackIcon,
      el('div', {
        className: 'feedback-copy',
        children: [
          el('div', {
            className: 'feedback-head-row',
            children: [feedbackBadge, feedbackReward],
          }),
          feedbackMsg,
        ],
      }),
      feedbackArrow,
    ],
  });

  // --- Bottom-Left Active Loadout Card (Weapon / Power / Size / Popped) ---
  const loadoutIcon = el('span', { className: 'loadout-icon', text: '✨' });
  const loadoutLevel = el('span', { className: 'loadout-level' });
  const loadoutName = el('span', { className: 'loadout-name' });
  const statPower = el('span', { className: 'loadout-stat is-power' });
  const statSize = el('span', { className: 'loadout-stat is-size' });
  const statPopped = el('span', { className: 'loadout-stat is-popped' });

  const loadoutCard = el('div', {
    className: 'hud-loadout-card',
    children: [
      loadoutIcon,
      el('div', {
        className: 'loadout-meta',
        children: [
          el('div', {
            className: 'loadout-title-row',
            children: [loadoutLevel, loadoutName],
          }),
          el('div', {
            className: 'loadout-stats-row',
            children: [statPower, statSize, statPopped],
          }),
        ],
      }),
    ],
  });

  // First question ever: the words under it, and a finger that taps one side of the road, then the other
  const coachWords = el('div', { className: 'hud-coach-words is-hidden', attrs: { role: 'status' } });
  const coachHands = el('div', {
    className: 'hud-coach-hands is-hidden',
    attrs: { 'aria-hidden': 'true' },
    children: ['is-left', 'is-right'].map((side) => el('span', { className: `hud-coach-hand ${side}`, text: '👆' })),
  });

  const root = el('div', {
    className: 'hud-overlay',
    children: [
      topRow,
      promptBanner,
      coachWords,
      bossWrap,
      upgradeBanner,
      feedbackBanner,
      loadoutCard,
      coachHands,
    ],
  });

  function setSpeedMultiplier(speed: SpeedMultiplier) {
    const v = getSpeedVisual(speed);
    setDrawn(speedBtn, `${t('speedLabel')}\n${v.icon} ${v.label}`);
    speedBtn.className = `btn-utility hud-btn hud-speed-btn ${v.cls}`;
    speedBtn.setAttribute('aria-label', `${t('speedLabel')}: ${v.label}`);
  }

  /** One message at a time at the top: an answer's result first, then the next question or a waiting reward. */
  function showInTurn() {
    promptBanner.classList.toggle('is-hidden', !promptWanted || feedbackKind === 'correct' || feedbackKind === 'math');
    if (feedbackKind) {
      upgradeBanner.classList.add('is-hidden');
    } else if (waitingUpgrade) {
      showUpgradeBanner(waitingUpgrade);
      waitingUpgrade = null;
    }
  }

  function showUpgradeBanner(up: NonNullable<HudState['lastUpgrade']>) {
    if (upgradeTimerId !== null) {
      window.clearTimeout(upgradeTimerId);
      upgradeTimerId = null;
    }

    setDrawn(upgradeIcon, UPGRADE_ICONS[up.kind] ?? '✨');
    setDrawn(upgradeTitle, up.title);
    upgradeDelta.textContent =
      up.before && up.after ? `${up.before} → ${up.after}` : up.after || '';
    upgradeBanner.className = `hud-upgrade-banner is-${up.kind}`;
    pulseNode(upgradeBanner);

    if (up.kind === 'squad') {
      pulseNode(squadBadge);
      pulseNode(heroPanel);
    } else if (up.kind === 'hp') {
      pulseNode(hpWrap);
      pulseNode(heroPanel);
    } else if (up.kind === 'weapon') {
      pulseNode(loadoutCard);
    } else if (up.kind === 'power') {
      pulseNode(statPower);
      pulseNode(loadoutCard);
    } else if (up.kind === 'giant') {
      pulseNode(statSize);
      pulseNode(loadoutCard);
    }

    upgradeTimerId = window.setTimeout(() => {
      upgradeTimerId = null;
      upgradeBanner.classList.add('is-hidden');
    }, 1650);
  }

  function updateHud(hud: HudState, progressCount: number) {
    lastVoicePayload = {
      age: hud.questionAge ?? hud.age,
      topicId: hud.topicId,
      prompt: hud.prompt,
      left: hud.leftOption,
      right: hud.rightOption,
    };

    if (hud.speedMultiplier) {
      setSpeedMultiplier(hud.speedMultiplier);
    }

    // Dotted stage progress path
    progressTrack.replaceChildren();
    const total = Math.max(hud.totalGates, hud.gateResults.length);
    for (let i = 0; i < total; i++) {
      const state = hud.gateResults[i] ?? 'pending';
      const isCurrent = hud.phase === 'running' && i === hud.gateIndex;
      const dot = el('span', {
        className: `progress-dot is-${state}${isCurrent ? ' is-current' : ''}`,
      });
      if (state === 'correct') dot.textContent = '✓';
      else if (state === 'wrong') dot.textContent = '✕';
      else if (state === 'gentle') dot.textContent = '★';
      else dot.textContent = isCurrent ? '●' : '';
      progressTrack.append(dot);
    }

    // Top-Left Hero HP + Squad + Combo
    const maxHp = Math.max(1, hud.maxHp ?? 100);
    const hp = Math.max(0, Math.min(maxHp, hud.hp ?? maxHp));
    const hpPct = Math.round((hp / maxHp) * 100);
    hpFill.style.width = `${hpPct}%`;
    hpFill.classList.toggle('is-low', hpPct <= 35);
    hpText.textContent = `${t('hudHpLabel')} ${Math.round(hp)}/${Math.round(maxHp)}`;
    hpWrap.setAttribute('aria-label', `${t('hudHpLabel')}: ${Math.round(hp)} / ${Math.round(maxHp)}`);

    const squad = Math.max(1, hud.squadCount ?? 1);
    setDrawn(squadBadge, `👥 ×${squad}`);
    squadBadge.setAttribute('aria-label', `${t('hudSquad')}: ${squad}`);
    if (squad > prevSquadCount) pulseNode(squadBadge);
    prevSquadCount = squad;

    const combo = hud.combo ?? 0;
    const showCombo = combo >= 3 && (hud.phase === 'running' || hud.phase === 'boss');
    comboBadge.classList.toggle('is-hidden', !showCombo);
    if (showCombo) {
      setDrawn(comboBadge, `🔥 ${t('hudCombo', { count: combo })}`);
    }

    // Top-Right Stars or Stickers badge
    setDrawn(rewardBadge, hud.isIsland4
      ? `🌟 ${progressCount}`
      : `★ ${progressCount}`);
    rewardBadge.setAttribute(
      'aria-label',
      `${hud.isIsland4 ? t('hudStickers') : t('hudStars')}: ${progressCount}`
    );

    // Prompt banner (Knowledge Gate vs Action Math Boost Gate)
    const isMathBonus = Boolean(hud.isMathBonus);
    const showPrompt =
      (hud.phase === 'running' || Boolean(hud.cue)) && (isMathBonus || Boolean(hud.prompt.trim()));
    const readingPrompt = showPrompt && !isMathBonus;

    // Bottom-Left Active Loadout Card (hidden during knowledge prompts for calmer reading focus)
    const wandLv = Math.max(1, Math.min(5, hud.wandLevel ?? hud.sparkPower ?? 1));
    const sizeLv = Math.max(1, hud.sizeLevel ?? 1);
    const powerPct = Math.max(100, Math.round(hud.powerPercent ?? 100));
    const cleared = hud.monstersCleared ?? 0;

    const showLoadout = (hud.phase === 'running' || hud.phase === 'boss') && !readingPrompt && !hud.signOnRoad;
    loadoutCard.classList.toggle('is-hidden', !showLoadout);
    if (showLoadout) {
      const lvText = t('hudWandLevel', { level: wandLv });
      setDrawn(loadoutIcon, getWandIcon(wandLv));
      setDrawn(loadoutLevel, `🪄 ${lvText}`);
      loadoutName.textContent = getWandTierName(wandLv);
      setDrawn(statPower, `💥 ${t('hudPowerPct', { pct: powerPct })}`);
      setDrawn(statSize, `⬆️ ${t('hudSizeLevel', { level: sizeLv })}`);
      setDrawn(statPopped, `✨ ${t('hudPopped', { count: cleared })}`);

      if (wandLv > prevWandLevel || sizeLv > prevSizeLevel || powerPct > prevPowerPercent) {
        pulseNode(loadoutCard);
      }
    }
    prevWandLevel = wandLv;
    prevSizeLevel = sizeLv;
    prevPowerPercent = powerPct;

    // Trigger Before->After Upgrade Banner when lastUpgrade.seq advances (skip during active reading prompt)
    if (hud.lastUpgrade && hud.lastUpgrade.seq > lastUpgradeSeq) {
      lastUpgradeSeq = hud.lastUpgrade.seq;
      // The result banner already names its reward
      if (feedbackReward.classList.contains('is-hidden') || !feedbackKind) waitingUpgrade = hud.lastUpgrade;
    }
    if (readingPrompt) {
      waitingUpgrade = null;
      upgradeBanner.classList.add('is-hidden');
    }

    promptWanted = showPrompt;
    showInTurn();
    promptBanner.classList.toggle('is-math-bonus', isMathBonus);

    if (showPrompt) {
      if (isMathBonus) {
        setDrawn(subjectChip, `⚡ ${t('mathBoostTitle')}`);
        subjectChip.className = 'hud-subject-chip is-math-bonus';
        nextRewardChip.className = 'hud-reward-chip is-hidden';
        promptText.textContent = t('mathBoostPrompt');
        voiceBtn.classList.add('is-hidden');
      } else {
        voiceBtn.classList.remove('is-hidden');
        promptText.textContent = hud.prompt;
        if (hud.questionSubject) {
          const subj = getSubjectVisual(hud.questionSubject);
          setDrawn(subjectChip, `${subj.icon} ${subj.label}`);
          subjectChip.className = `hud-subject-chip is-${subj.bucket}`;
        } else {
          subjectChip.className = 'hud-subject-chip is-hidden';
        }

        if (hud.bonusKind) {
          setDrawn(subjectChip, hud.bonusKind === 'easier' ? `🛟 ${t('helperGate')}` : `🚀 ${t('challengeGate')}`);
          subjectChip.className = 'hud-subject-chip is-math-bonus';
        }

        if (hud.cue) {
          setDrawn(subjectChip, `${hud.cue.icon} ${hud.cue.title}`);
          subjectChip.className = 'hud-subject-chip is-math-bonus';
        }

        const kind = hud.nextRewardKind;
        if (kind === 'squad') {
          const amt = hud.nextRewardAmount ?? 2;
          setDrawn(nextRewardChip, `👥 ${amt === 1 ? t('rewardBuddyOne') : t('rewardBuddies', { count: amt })}`);
          nextRewardChip.className = 'hud-reward-chip is-squad';
        } else if (kind === 'giant') {
          setDrawn(nextRewardChip, `⬆️ ${t('rewardGiantUp')}`);
          nextRewardChip.className = 'hud-reward-chip is-giant';
        } else if (kind === 'hp') {
          setDrawn(nextRewardChip, `❤️ ${t('rewardHpUp')}`);
          nextRewardChip.className = 'hud-reward-chip is-hp';
        } else if (kind === 'power') {
          setDrawn(nextRewardChip, `💥 ${t('rewardPowerUp')}`);
          nextRewardChip.className = 'hud-reward-chip is-power';
        } else if (kind === 'weapon') {
          const nextLv = Math.min(5, wandLv + 1);
          setDrawn(nextRewardChip, `🪄 ${t('rewardWeaponUp', { level: nextLv })}`);
          nextRewardChip.className = 'hud-reward-chip is-wand';
        } else {
          nextRewardChip.className = 'hud-reward-chip is-hidden';
        }
      }
    }

    // Boss Warning Splash & Boss Bar / Cuddle Giggle Meter
    const showBossWarn = hud.phase === 'boss' && Boolean(hud.bossWarning) && !hud.isIsland4;
    bossWarningSplash.classList.toggle('is-hidden', !showBossWarn);
    if (showBossWarn) {
      const lv = Math.max(1, hud.bossLevel ?? 1);
      setDrawn(bossWarnTitle, `⚠️ ${t('bossWarningSplash', { level: lv })}`);
      bossWarnName.textContent = `${hud.bossName || t('bossIntro')}${hud.shieldBoss ? '' : ` · ${t('bossTap')}`}`;
    }

    const showBoss = hud.phase === 'boss' && hud.bossMaxHp > 0 && !hud.cue && feedbackKind !== 'bossFriend';
    bossWrap.classList.toggle('is-hidden', !showBoss);
    bossWrap.classList.toggle('is-warning', showBossWarn);
    if (showBoss) {
      const ratio = Math.max(0, Math.min(1, hud.bossHp / hud.bossMaxHp));
      const fillPct = hud.isIsland4 ? Math.round((1 - ratio) * 100) : Math.round(ratio * 100);
      const isEnraged = !hud.isIsland4 && Boolean(hud.bossEnraged);
      bossWrap.classList.toggle('is-cuddle', hud.isIsland4);
      bossWrap.classList.toggle('is-enraged', isEnraged);

      if (hud.isIsland4) {
        setDrawn(bossLabel, `🤭 ${t('cuddleMeterLabel')}`);
        bossLvPill.classList.add('is-hidden');
        bossEnragePill.classList.add('is-hidden');
        bossHint.textContent = t('island4BossTap');
      } else {
        const lv = Math.max(1, hud.bossLevel ?? 1);
        setDrawn(bossLabel, `👾 ${hud.bossName || t('bossHpLabel')}`);
        bossLvPill.textContent = t('bossLevelBadge', { level: lv });
        bossLvPill.classList.remove('is-hidden');
        bossEnragePill.classList.toggle('is-hidden', !isEnraged);
        setDrawn(bossHint, t(hud.shieldBoss ? 'bossOpenHint' : 'bossDodgeHint'));
      }
      bossFill.style.width = `${fillPct}%`;

      approachStrip.style.display = hud.isIsland4 || hud.shieldBoss ? 'none' : '';
      if (!hud.isIsland4) {
        const danger = hud.bossDanger ?? 0;
        const pct = `${Math.round(danger * 100)}%`;
        setDrawn(approachLabel, danger > 0.75 ? '⚠️ TOO CLOSE!' : danger >= 0.5 ? 'Getting close!' : 'Approaching...');
        approachFill.style.width = pct;
        approachFill.style.background =
          danger > 0.75 ? '#e11d48' : danger >= 0.5 ? '#f59e0b' : '#64748b';
        approachMarker.style.left = pct;
        stormArmorPill.style.display = (hud.wrongCount ?? 0) >= 2 ? '' : 'none';
      }
    }

    coachWords.classList.toggle('is-hidden', !hud.coach);
    coachHands.classList.toggle('is-hidden', !hud.coach || hud.coach.moved);
    if (hud.coach) setDrawn(coachWords, hud.coach.step === 'side' ? `👆 ${t('coachTap')}` : `🚪 ${t('coachRun')}`);
  }

  function updateFeedback(fb: GateFeedback | null) {
    feedbackKind = fb?.kind ?? null;
    showInTurn();
    if (!fb) {
      feedbackBanner.classList.add('is-hidden');
      return;
    }

    feedbackBanner.className = `hud-feedback is-${fb.kind}`;
    setDrawn(feedbackBadge, fb.badge);

    if (fb.rewardText) {
      setDrawn(feedbackReward, fb.rewardText);
      feedbackReward.classList.remove('is-hidden');
    } else {
      feedbackReward.textContent = '';
      feedbackReward.classList.add('is-hidden');
    }

    const showMsg = Boolean(fb.message) && fb.message !== fb.rewardText;
    const fact = fb.message?.startsWith('💡 ');
    if (showMsg && fact) feedbackMsg.replaceChildren(...drawnParts('💡'), fb.message.slice(2)); // the fact itself is lesson text
    else setDrawn(feedbackMsg, showMsg ? fb.message : '');
    feedbackMsg.classList.toggle('is-hidden', !showMsg);

    if (fb.kind === 'correct') {
      feedbackIcon.textContent = '✓';
      feedbackArrow.textContent = '';
    } else if (fb.kind === 'wrong') {
      feedbackIcon.textContent = '✕';
      feedbackArrow.textContent = '';
    } else if (fb.kind === 'gentle') {
      setDrawn(feedbackIcon, '✨');
      setDrawn(feedbackArrow, fb.targetSide === 'left'
          ? `⬅️ ${t('leftGateLabel')}`
          : fb.targetSide === 'right'
            ? `${t('rightGateLabel')} ➡️`
            : '');
    } else if (fb.kind === 'math') {
      setDrawn(feedbackIcon, '💡');
      feedbackArrow.textContent = '';
    } else {
      setDrawn(feedbackIcon, '🎉');
      feedbackArrow.textContent = '';
    }
  }

  return {
    root,
    updateHud,
    updateFeedback,
    setSpeedMultiplier,
    destroy: () => {
      if (upgradeTimerId !== null) {
        window.clearTimeout(upgradeTimerId);
        upgradeTimerId = null;
      }
      root.remove();
    },
  };
}
