# Build brief: "Marble's Island Run"

Build a browser game for children aged 4–12: a learning gate-runner. English UI; keep every visible string in one i18n file (src/i18n/en.json) so Chinese can be added later.

## Reference feel
Hyper-casual gate runner (like xiangnningm.pages.dev and no-far-shore.pages.dev): the hero auto-runs forward along a path; the player drags/swipes (or presses ←/→ or A/D) to steer through the LEFT or RIGHT gate; along the way the hero auto-fires friendly "spark" shots at cute fog monsters; each stage ends with a mini-boss. No guns, no blood, nothing scary. Bright, cel-shaded, cartoon island look.

## World & story
Marble is a small, curious explorer. Design an ORIGINAL character (a round, pebble-like hero with a backpack); do not copy any art from withmarble.com. A fog has covered the archipelago and only knowledge clears it. There are 9 islands, one per age from 4 to 12, shown on a scrollable world map. Islands unlock in order. A hidden teacher menu (long-press the logo, PIN 1234) can unlock any island.

## Knowledge source (MUST cover every topic)
The data is already in ./os-taxonomy (copied from https://github.com/withmarbleapp/os-taxonomy). Use:
- os-taxonomy/data/topics.json: 1,810 topics. Fields: id, subject, domain, name, description, evidence[], ageRangeStart.
- os-taxonomy/data/dependencies.json: prerequisite edges.

Rules:
- Island age = clamp(ageRangeStart, 4, 12).
- Order within an island: topological sort by dependencies (prerequisites first), then group by subject so each stage has a theme (e.g. "Volcano Valley: Earth Science").
- Stage = 10 topics (the last stage of an island may be shorter). One topic = one gate pair.
- Each island gets biome zones that match its subjects (ocean reef for Ocean Life, volcano for Volcanoes, ruins for Ancient Egypt, market for Money, and so on).

## Island 4 is special: build interest, not testing
The age-4 island (71 topics) is the child's first contact with the game, so its job is to make them love it:
- Stages are 5 gates, not 10 (about 1 minute each).
- BOTH gates are "good". One is the target answer and gives a big reward (sparkle burst, a sticker, a happy sound). The other gives a small, friendly reaction ("Ooh, close! Look — this one!"), and Marble points at the target. No stumble, no lost power, no stars.
- Every prompt is spoken aloud. Options are big pictures/emoji with at most 1–2 words.
- After each stage the child picks a sticker for their "Island Sticker Book". Stickers are the only progress shown.
- Bosses are cuddly: the fog creature gets tickled by sparks and turns into a friend who joins Marble's parade.
- A 30-second "free play" beach between stages lets the child tap shells and animals for sounds. No questions there.

## Question bank (the critical part)
Write a script that produces questions/<island-age>.json. For EVERY topic id, write one gate question:
{ topicId, prompt, left, right, correct: "left"|"right", why (≤12 words, shown after a wrong pick), emojiLeft, emojiRight }

The question is always "pick the better/true one": two options, one clearly correct, based on the topic's description and evidence.

Age rules:
- Age 4: see the section above.
- Ages 5–6: pictures/emoji with 1–3 words; prompt read aloud via the Web Speech API (en-AU or en-GB voice); 🔊 replays it.
- Ages 7–9: short words/numbers; prompt ≤10 words; also read aloud.
- Ages 10–12: short phrase options; prompt ≤15 words; read-aloud optional.

Process:
- Generate in batches of about 50 topics per pass and save after each batch.
- Then run scripts/check-coverage.mjs. It FAILS if any topic id in topics.json has no question, if any `correct` is missing, or if any prompt exceeds the age word limit.
- Randomize which side is correct (about 50/50).

## Game rules (ages 5–12)
- Correct gate: the hero glows, gains +1 spark power (more shots), short happy sound.
- Wrong gate: the hero stumbles (no death), the "why" line shows for 2 seconds, and the hero loses 1 spark power. The run never ends in game over; the boss just takes longer.
- Mini-boss (end of stage): a fog monster. The player taps/holds to fire sparks. Its HP scales with how many gates were wrong. Defeating it earns 1–3 stars (by % correct).
- Missed topics go into a "Review Cove" on each island for replay.
- Session timer: after 25 minutes, Marble yawns and suggests a break (the child can continue).

## Pacing
About 8 s per gate and about 2 min per stage; 181 stages in total. Show stage progress as a dotted path at the top of the screen. HUD: stars, spark power, 🔊, pause. No leaderboards, no names, no ads, no network calls at runtime.

## Tech
- Vite + TypeScript + Phaser 3. A 2.5D road seen from behind is fine; use Three.js only if it stays smooth on an iPad.
- iPad/tablet touch first, then desktop.
- Save progress in localStorage.
- Ship as a static site (build to dist/, deployable to Cloudflare Pages).
- Accessibility: touch targets ≥64px; correct/wrong cues use icon + colour (colour-blind safe); reduced-motion option.

## Credits
Add a Credits screen: "Learning topics from the Marble Skill Taxonomy (withmarbleapp/os-taxonomy). Data ODbL, content CC BY-SA 4.0." Question files derived from it are released under CC BY-SA.

## Deliver in phases (stop after each and show me)
1. Playable Island 4 AND Island 6, with real questions for all their topics and the coverage check passing for those two islands.
2. All 9 islands + world map, with the full coverage check passing (1,810/1,810).
3. Polish: art, sound, animations, Review Cove, teacher menu.

Run the game in the browser and play-test each phase yourself before reporting.
