# SmartHog — Island Adventure (Mia & Zoe Edition)

A bright, hand-drawn colored-pencil paper-cutout educational gate-runner built with **Vite + TypeScript + Phaser 4 (`Phaser.CANVAS`)**. Kids choose between **SmartHog (Zoe)** and **Eggyman (Mia)** to race across a sunny 2.5D sketchbook island sky-bridge, answer age-tuned learning gates and fast Action Math Boost Gates (`+ / − / × / ÷` + Anzan mental math chains), grow a squad of Pebble Buddies, upgrade their Magic Spark Wand through 5 tiers, clear 3-tier fog-monster waves, and battle high-stakes escalating tactical mini-bosses.

## Playable Islands & Content (1,093 Questions + 1,093 Offline Neural MP3s)

- **993 Marble Skill Taxonomy topics** (100% covered across Islands 6, 7, 8, and 9) + **100 handcrafted Mia & Zoe Age 7–8 bonus questions** (30 **Aussie Nature**, 30 **Physics & Science**, and 40 **Abacus & Mental Math** with visual Soroban bead diagrams) — all with **1,093 offline neural TTS MP3 voice clips** in `public/audio/tts/{6,7,8,9}/`:
  - **Island 6** (Age 6): 170 topics, 17 mixed adventure stages in 3 chapters + Review Cove.
  - **Island 7** (Age 7): 356 questions (306 taxonomy + 50 bonus), 36 mixed adventure stages + Review Cove.
  - **Island 8** (Age 8): 252 questions (202 taxonomy + 50 bonus), 26 mixed adventure stages in 4 chapters + Review Cove.
  - **Island 9** (Age 9): 315 topics, 32 mixed adventure stages in 5 chapters + Review Cove.
  - Chapters, what is new on the road in each and their Bosses are in `src/game/chapters.ts`; `npm run check:phase1` proves that every stretch can be done at every speed. `tools/sim.html` plays whole stages to compare pay and wins before and after a change.
- **Two Selectable Heroes**: Pick **⚔️ SmartHog (Zoe)** or **🥚 Eggyman (Mia)** right on the World Map — your choice updates the header, in-run HUD, and animated paper-cutout runner on the 2.5D bridge!
- **Guest Heroes**: the **🎈 Guest** button opens a list (Rosebud, Lucy), each with their own saved progress. To add one, add an entry to `src/guests.ts` and a picture at `public/assets/art/hero-<id>.png` (`scripts/cutout-photo.py` cuts it out of a photo of the drawing). `year5: true` on a guest gives that player Year 5 Island (`src/data/islands/10.json`), which nobody else sees; its three chapters and their backdrops are in `src/game/chapters.ts`.
- **Adventure Mix + Subject Filter Tabs**: Stages default to interleaved multi-subject adventures (strictly respecting prerequisite dependencies) with optional `🧮 Abacus & Mental`, `🔢 Math`, `🦘 Aussie Nature`, `⚡ Physics & Science`, `📖 English`, and `🌍 More` practice tabs.
- **Multi-Speed Selector (`1×`, `1.5×`, `2×`, `3×`)**: Switch live mid-stage or from the World Map / Pause menu — from comfy reading-zone `1×` to turbo `3×`.
- **High-Stakes Boss Battles & Click-to-Explain**: Answer gates accurately to maximize Weapon, Squad, Giant size, Power %, and HP, then break the Boss's shields one move at a time (doors, number stones, things to dodge) and tap/hold while it is open. Review Cove and Today's Adventure keep the classic Boss with red danger lanes. Holding is faster but never required. Islands 6 and 7 cannot be lost (an unbeaten Boss flies home and costs one star); Islands 8 and 9 can, with 1 coin per right answer and a Boss-only retry. Question gates, the pause after an answer, the stretches of road between questions and every part of a big shield Boss follow the chosen speed; whatever has to be read, remembered or dodged keeps a least time to look and move (`rate()` in `src/game/sections.ts`). Tap any missed question on Victory, "So Close!" Retry, or Review Cove to open a warm explanation dialog (with inline SVG Soroban Abacus diagrams and `🔊 Listen to Explanation`).
- **Teach, Explain, Review**: A wrong answer stops the run and explains why until the child taps "Got it". Two open misses, in a row or not, bring a Helper question (a right answer cancels one miss for the Boss); three right in a row bring a free Challenge. Review Cove shows the answer first, swaps the sides, and clears a topic after right answers on two days. The 10-second teach cards live in `questions/teach-cards.json`; run `node scripts/build-islands.mjs` after editing them.
- **Mia & Zoe's Library**: Five books to read in full, four public-domain and one of our own (saved page, read-aloud), borrow cards for Libby / BorrowBox behind the parent PIN, reading-day stamps and librarian badges. Sources and rights check: `LIBRARY-BOOKS.md`. Two iPads can be joined with **Parent → Sync Save → Merge**.
- **Today's Adventure**: One tap on the home card starts a 5-question run (3 weak topics + 2 known ones from that girl's own record, no Storm Armor, no stars), then a short read and a look back or a message to her sister. The logic is in `src/today.ts`. Adventure days are a running total that never resets.
- **Weekly Report** (Parent tab): the last 7 days for Mia or Zoe: mastered, practising, stuck, right answers by subject, reading days. The rules are in `src/learning.ts`. A topic with several versions is mastered after two versions right, at least a week apart; a topic with one question is only called "right on two days".
- **Other Numbers Each Time**: 229 maths and Soroban topics on Islands 6-9 have two more versions made by the rules in `questions/variants.mjs` (answers are computed). After a change run `node scripts/build-islands.mjs`, `scripts/generate-tts.py` for the voice, and `npm run check:variants`.
- **Daily Games**: all eight Workshop games and both co-op games open on today's new one, made from the date (`src/minigames/daily.ts`, `src/coop/daily.ts`), with two harder extras. Workshop difficulty follows how many fixed levels she has solved. The main one pays 15 coins once a day, a fixed level 15 once ever, extras stars only. `npm run check:minigames` makes 400 days of each and proves they can be solved.
- **First Screen and Loading**: the home and island pages put the next stage first (`nextStage()` in `src/ui/flow.ts`); speed, sound and calm motion are behind the gear. Load anything on demand through `loadOr()` in `src/main.ts`: it shows **Try again**, or a refresh button when a new version is online. A stage starts, or shows its first card, once its backdrop is up; after about 8 seconds, or if the picture fails, it starts on a plain sky. The rest reminder waits until no run, pause or card is open.
- **Bottom Bar**: Today / Islands / Library / Play / Parent on every menu; hidden during runs and inside Workshop and co-op games. Factory, pets, stocks and contracts are under **Town** on the home screen.
- **Island Exchange** (Town → Island Exchange & AU$ Bank): 12 made-up companies, an index, line and candle charts, market and limit orders, dividends, news and a portfolio. Prices are worked out from the time alone (`src/economy/market/engine.ts`), so nothing about them is saved and both iPads agree. Cash is whole coins plus 0–99 cents (`portfolio.cents`); all order sums are whole cents (`broker.ts`). The market clock never goes back. Company text is in `companies.ts`; changing a company's `start`, `temper`, `beta`, `dividend` or place in the list changes past prices of saves in use. News gives a heads-up first and the answer, with the price move, a day later; prices have no upward or downward drift.
- **Family savings and AU$ Bank** (same screen): a parent (PIN) sets how many coins, how many days and how many extra coins. At the end the child gets coins plus extra once; taking them back early returns just the coins. The bank rate follows the market clock, not the iPad's date.
- **Town** (home screen): a map with the Factory, Pets, Exchange and Jobs houses plus 12 places to build, one town per hero. Coins only ever leave through `buildPlace()` in `src/town/town.ts`; the town never pays. Prices, texts and positions are in `src/town/data.ts`. The drawings are placeholders: final art goes into `TOWN_FRAMES` in `src/town/art.ts`.
- **A run left in the middle**: every answer is written to the learning record when it is given, once. A stage or Today's Adventure can be picked up the same day from the home screen (`src/halfRun.ts`, key `smarthog_half_run`, not part of the save); another hero, day, stage or release drops it. Coins, XP, stars and chests come at the end only. `npm run check:halfrun` compares interrupted runs with whole ones. A new counter in `RunnerScene` that changes the result also belongs in `runState()`.
- **Without internet**: after one visit the game opens and everything opened before can be played (`public/sw.js`, `src/offline.ts`); the page that is online always comes first, so a release is there at the next start. Try it on a build (`npm run build`), never on `npm run dev`; `npm run check:offline` checks the rules. The pictures of the pages after a run are stored when the run starts: a new picture there also goes into `src/endPictures.ts`. **To switch it off** set `OFF = true` at the top of `public/sw.js` and release: every iPad removes its stored files at the next start. Never delete `sw.js` itself.
- **Accessibility & Zero Runtime Network Calls**: Touch-first (`>=64px` targets), drag/swipe/tap or `←`/`→`/`A`/`D` + `Space`, color-blind-safe icon+color cues, Calm Motion (`reduced-motion`) toggle, Parent Menu (Parent tab or long-press the hero logo for ~1.2s; the grown-up sets the PIN there), and 25-minute break reminder.

## Local Development

```bash
npm install
npm run dev
```

## Coverage & Quality Checks

```bash
# Islands 6, 7, 8, 9 taxonomy coverage check (993/993 topics)
node scripts/check-coverage.mjs --islands 6,7,8,9

# Saves, adaptive gates, Today's Adventure and the weekly report
npm run check:save && npm run check:adaptive && npm run check:today && npm run check:minigames && npm run check:ui

# Island Exchange: exact coins, old saves, prices that agree, clock changes, savings paid once, bank rate
npm run check:stocks

# Town: coins leave exactly once, old saves, a full town through export and import
npm run check:town
```

## Production Static Build (Cloudflare Pages)

```bash
npm run build
```

Outputs a static site to `dist/` (`tsc --noEmit && vite build`), ready to deploy directly to Cloudflare Pages or any static host.

## Credits & Licenses

- **Learning topics** from the Marble Skill Taxonomy ([withmarbleapp/os-taxonomy](https://github.com/withmarbleapp/os-taxonomy)): Data **ODbL**, content **CC BY-SA 4.0**.
- **Question files** derived from the taxonomy are released under **CC BY-SA 4.0**.
- Original heroes SmartHog & Eggyman, island illustrations, bonus Aussie Nature / Physics / Abacus packs, and Web Audio sound effects created for SmartHog — Island Adventure.
