# AGENTS.md — SmartHog Child Game Design Constitution & Engineering Guide

> This document is the binding design and engineering constitution for **SmartHog — Island Adventure (Mia & Zoe Edition)**. Every new feature, refactor, PR, and Orca worker deliverable MUST review and report against the **5-Dimension Feature Review Gate** below.

---

## 1. Product Context

- **Game**: SmartHog — Island Adventure (Mia & Zoe Edition)
- **Target Core Ages**: **6–9 years** (Islands 6, 7, 8, 9; primary focus ages 7–8), plus gentle zero-penalty exploratory Island 4 (age 4).
- **Platform**: Touch-first iPad/tablet browser (landscape & split-table co-play), fully playable on desktop keyboard/mouse.
- **Core Loop**: Bright 2.5D hand-drawn colored-pencil paper-cutout learning gate-runner + tactical bosses, balanced with hands-on cognitive mini-games (Workshop), expressive avatar dress-up (Style Studio & Boutique), and same-device sibling co-op (Mia & Zoe).
- **Hard Privacy & Safety Constraints**: Ad-free, zero runtime network calls, zero real-money purchases, localStorage persistence only, parent-PIN-protected real-world coupons.

---

## 2. Evidence Base (4 Primary Research Sources)

1. **NAEYC — Developmentally Appropriate Practice (DAP) Position Statement** ([PDF](https://www.naeyc.org/sites/default/files/globally-shared/downloads/PDFs/resources/position-statements/dap-statement.pdf), Principles 3, 5, 6)
   - *Principle 3*: Play (self-directed, guided, social, physical, constructive, rule-based) promotes joyful learning and builds working memory, self-regulation, and language.
   - *Principle 5*: Children are active learners who build understanding through hands-on tinkering, inquiry, and concrete-to-abstract exploration—not passive drills.
   - *Principle 6*: Agency ("the ability to make and act upon choices about what activities one will engage in and how those activities will proceed") drives motivation and MUST belong to **all** children, not just top scorers.
   - *Age 6–9 implication*: Rules-based games, spatial puzzles, cooperative challenges, and creative expression remain developmentally essential.

2. **Takács, Swart, & Bus (2015), *Review of Educational Research*** ([PubMed 26640299](https://pubmed.ncbi.nlm.nih.gov/26640299/))
   - Meta-analysis of 43 studies: **congruent multimedia** (narration, aligned animations, visual models such as Soroban bead diagrams) yields reliable gains in comprehension ($g^+ = 0.17$) and expressive vocabulary ($g^+ = 0.20$).
   - **Excessive or unaligned interactivity** (gratuitous hotspots, mid-prompt popups, cluttered HUDs, unrelated mini-animations) causes **cognitive overload** and measurably harms comprehension.
   - *Design rule*: During learning gates and explanations, keep interaction singular and congruent. Separate break mini-games and dress-up customization cleanly from active quiz prompts.

3. **Horst, Parsons, & Bryan (2011), *Frontiers in Psychology* 2:17** (*Get the Story Straight*, [Full Text](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2011.00017/full))
   - Preschool/early-primary children retain vocabulary and concepts far better through **contextual repetition** (re-experiencing familiar contexts) than through constantly novel contexts, because familiarity lowers extraneous cognitive load and frees working memory for durable mapping.
   - *Design rule*: Replaying familiar stages, revisiting **Review Cove**, and re-listening to `why`/`fact` explanations are high-value learning loops—never chase endless shallow AI novelty at the expense of clarity and mastery.

4. **American Academy of Pediatrics (AAP) / HealthyChildren.org — The 5 C's of Media Use & Family Media Plan** ([Toddlers/Preschoolers](https://www.healthychildren.org/English/family-life/Media/Pages/kids-and-screen-time-5-cs-questions-for-toddlers-and-preschoolers.aspx), School-Age Ages 5–10)
   - **Child**: Respect each child's pace, temperament, and emotional response to transitions.
   - **Content**: High-quality, ad-free, educational or creative content—no dark patterns, FOMO timers, or gambling-style lootboxes.
   - **Calm**: Never rely on high-stress countdown panic or streak-shaming; support self-regulation and gentle retries.
   - **Crowding Out**: Design natural stopping points (stage end, break mini-game, configurable 15–30 min rest reminder, no infinite autoplay) so screens never displace sleep, outdoor play, reading, or family time.
   - **Communication**: Encourage sibling co-play and parent-child conversation extending screen experiences into real life (parent-PIN coupons, "Today's Adventure" summary).

---

## 3. Mandatory 5-Dimension Feature Review Gate

Every new feature, design change, and worker deliverable **must** include a brief self-check across all five dimensions:

| # | Dimension | Review Questions (Pass Criteria) |
|---|---|---|
| **1** | **儿童认知发展 (Cognitive & Developmental Fit)** | Is the challenge inside the Zone of Proximal Development for ages 6–9 (concrete → abstract ramps, progressive hints, error-safe debugging)? Is Island 4 kept zero-penalty and sticker-focused? Are rules clear without heavy reading? |
| **2** | **注意力负担 (Attentional Load)** | Zero distracting popups, flashing banners, or unrelated hotspots during prompts/explanations? Are audio and visual elements strictly congruent with the task? Are learning runs, workshop breaks, and dress-up cleanly separated? Does every animation honor `reduced-motion`? |
| **3** | **自主探索 (Agency & Self-Directed Play)** | Do children get meaningful creative and pacing choices (try-on before buying, outfit presets, free-build/free-jam sandboxes alongside puzzles, speed/subject/break choice)? Are customization themes playful, age-safe, and free of adult beauty standards? |
| **4** | **学习效果 (Learning & Retention)** | Does the feature support contextual repetition and mastery (Review Cove, replay mastery, `why`/`fact` recall, visual models) without exploitable coin-farming? Do mini-games build transferable skills (spatial, sequencing/loops, algebraic balance, working memory)? |
| **5** | **健康使用与亲子/姐妹共玩 (Healthy Use & Co-Play)** | Are there natural stopping points, gentle transitions, and configurable rest reminders (no infinite autoplay, no countdown FOMO, no streak-shaming)? Are real-world rewards protected by parent PIN? Does the feature foster positive Mia & Zoe cooperation and parent dialogue? |

---

## 4. Commercial 90-Point Quality Bar (10 Dimensions × 10 pts)

To ship at a commercial-grade **≥ 90/100** standard, every milestone is scored independently across:

1. **Core Runner Loop** (feel, pacing, reading-zone cruise, boss balance, zero frustration walls)
2. **Educational Rigor** (taxonomy coverage, misconception distractors, `why`/`fact`, Soroban visuals, TTS accuracy)
3. **Mini-Game Fun & Variety** (4 distinct cognitive/hands-on break games with progressive levels + sandboxes)
4. **Sibling Co-op Interaction** (true simultaneous multi-touch/split-keyboard co-play, shared goals, sister cheers)
5. **Avatar & Shop Depth** (live try-on mirror, hair/glasses/face-paint/cape/hat/wand/shield/pet/skin layering, presets, wishlist, custom coupons)
6. **Visual & Audio Craft** (cohesive colored-pencil paper-cutout aesthetic, calibrated anchors, Web Audio + neural TTS)
7. **iPad Touch & Accessibility** (`≥64px` touch targets, `touch-action: manipulation`, color-blind-safe icon+shape+color cues, calm-motion toggle)
8. **Economy & Save Integrity** (anti-farming daily caps, non-negative coins, isolated per-hero profiles, parent-PIN gates, safe migrations)
9. **Performance & Stability** (smooth 60fps Canvas, zero timer/listener/RAF leaks, 0 console errors, strict TS + clean Vite build)
10. **Healthy Use & Parental Controls** (natural stop points, configurable session goal reminder, teacher/parent PIN isolation, zero network/ads/dark patterns)

---

## 5. Engineering Guardrails

- **Minimal & Surgical**: Follow `karpathy-guidelines` and `ponytail` — reuse existing helpers (`el`, `createHeroAvatar`, `playNote`, `playSfx`, `speakQuestion`), avoid unrequested abstractions, keep diffs focused.
- **Zero Runtime Network Calls**: All art, SVG data URIs, Web Audio cues, and TTS MP3s stay local/bundled.
- **Internationalization**: Put every visible user-facing string in `src/i18n/en.json` when editing shared UI (never hardcode duplicate English strings where `t()` is available; self-contained modules may keep concise labels cleanly structured for easy future extraction).
- **Backward-Compatible Storage**: Never break existing `localStorage` saves (`marble_island_run_save_v1`); normalize all arrays/records defensively in `src/storage.ts`.
- **Verification Before Commit**: Always pass `npx tsc --noEmit && npm run build` with 0 errors and zero leftover listeners/timers on `cleanup()`.
- **Worker Hygiene**: Edit only files assigned to your task scope; report your 5-dimension `AGENTS.md` check and verification output when finishing.
