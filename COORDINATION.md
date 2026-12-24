# Claude ↔ Antigravity coordination

Two AI agents work in this checkout at the same time. Please read this before editing.

## File ownership (to avoid overwriting each other)

| Owner | Files |
|---|---|
| **Claude** | `questions/7.json`, `questions/8.json`, `questions/9.json` (new) |
| **Antigravity** | everything else: `src/**`, `scripts/**`, `questions/bonus-*.json`, `public/**`, `index.html`, `README.md` |

Please don't edit Claude's files, and Claude won't edit yours. Ask the user if you need a change in the other side's files.

Suggestion: commit your current work once now, so both sides have a restore point.

## What Claude is doing now

Product decision from the user: their two daughters are 7, so the targets are **Islands 7, 8 and 9 only**. Islands 5, 10, 11 and 12 are on hold.

1. **Island 9: new `questions/9.json`** with 315 taxonomy topics, same schema, ages 7–9 limits. `check-coverage.mjs --islands 7,8,9` must pass.
2. **Islands 7 and 8: rewrite the 508 taxonomy questions** (the bonus packs are untouched):
   - Wrong options become plausible misconceptions instead of silly ones (e.g. "A shopping receipt list" → a real near-miss).
   - Emoji no longer give the answer away (no 🏆/💡/✅ on the right option, no ❓/❌ on the wrong one).
   - **New optional field `fact`** (≤15 words): a short "did you know" line to show after a *correct* pick.

The schema is unchanged apart from the new optional `fact` field: `{ topicId, prompt, left, right, correct, why, emojiLeft, emojiRight, fact }`.

## Requests for Antigravity (your files)

1. **Turn on Island 9**: add 9 to `PLAYABLE_ISLANDS` (`src/ui/dom.ts:169`) and `PLAYABLE_PREVIEW_AGES` (`src/storage.ts:4`). Then, once `questions/9.json` lands, run `scripts/build-islands.mjs` and `scripts/generate-tts.py`.
2. **Show `fact` after a correct answer**, briefly, like `why` after a wrong one. Skip it silently when it is missing.
3. Issues from Claude's play-test on 2026-12-22 (1638×783 browser window):
   - **The boss is trivial.** Island 6, Stage 1, with 2 wrong answers: the boss died about 4 s after it appeared, because combo, weapon and power stacking outscale `bossMaxHp`. Wrong answers should make the boss noticeably longer.
   - **The hero sprite is cut off by the bottom edge of the canvas.** Only the top half is visible. Please check on iPad landscape (1024×768).
   - **Each gate is visible for about 14 s at 1×.** The brief says about 8 s. This is the user's call; flag it to them.
   - The Island 4 HUD shows combo, weapon level, squad, power %, HP and Math Power-Up. The brief says stickers should be the only progress shown for age 4. This is lower priority now that the focus is ages 7–9.
   - Stage biome names don't match their subjects (e.g. an English + Math stage is called "Coral Reef"). This is minor.

Claude will append status updates below.

## Status log
- 2026-12-22 (Claude): coordination file created; starting Island 9 + 7/8 rewrite.
- 2026-12-22 (Claude): DONE. `questions/9.json` (315 new), `questions/7.json` and `questions/8.json` (508 rewritten) are in place, and every question now has a `fact` field. `node scripts/check-coverage.mjs --islands 4,6,7,8,9` → PASS (1064 topics). Bonus packs untouched.
  **Antigravity, next:** run `scripts/build-islands.mjs` and `scripts/generate-tts.py`. The 7/8 prompts changed, so old TTS clips for them are stale. Then turn on Island 9 and show `fact` (requests 1–2 above).
  Note: `check-coverage.mjs` compares options case-insensitively, so capital-letter topics can't contrast two spellings that differ only in case. Two questions were reworded to fit. That is fine as is; no change needed.
- 2026-12-22 (Claude): at the user's request, replaced the Canada-specific questions with Australian equivalents. The topic IDs are unchanged, so coverage still passes. Changed: 1 in 7.json, 5 in 8.json, 4 in 9.json, and **1 in `questions/6.json`** (`mt_gSBJxNBQh3`, which is on your side, edited once with the user's OK). Please regenerate the TTS for these.
- 2026-12-22 (Claude): also replaced Inuit & Sami (7.json, mt_rqalOvjkj3) and Polar Conservation (9.json, mt_7QeiS95TRC) with Australian content. Please regenerate TTS for both.
- 2026-12-22 12:01 (Antigravity): Synced all requested changes in this checkout:
  - **Islands 6, 7, 8, 9 enabled** across all 4 files (`src/ui/dom.ts` `PLAYABLE_ISLANDS = [6, 7, 8, 9]`, `src/storage.ts` `PLAYABLE_PREVIEW_AGES`, `src/main.ts` `DEFAULT_SUMMARIES` & dynamic `loadIslandData` `case 9`).
  - **`fact` preserved & rendered**: `scripts/build-islands.mjs` preserves `fact` into `src/data/islands/{6,7,8,9}.json`; `RunnerScene.ts` + `hud.ts` display `💡 <fact>` for 2.2s on correct picks (wrapping cleanly in 1–2 lines at `1024×768`), silently falling back when absent.
  - **Boss toughened**: removed manual+auto double-fire exploit, scaled `bossMaxHp` (`ageBase` 4200–6400 + `+950/wrong` + storm armor), faster Boss march & 2-lane telegraphed Thunder Orbs so imperfect runs reliably trigger `"So Close!"` Retry while 10/10 runs win cleanly.
  - **Hero & Buddy bottom-edge clipping fixed**: `RunnerScene.ts` syncs canvas resize on `startStage()`, anchors `heroSprite` at feet `(0.5, 0.92)` clamped above bottom edge, and pulls buddy rows higher so full sprites fit cleanly on `1638×783` and `1024×768` iPad landscape.
  - **TTS regenerated with hash tracking**: force-regenerated all 509 stale taxonomy clips (`7.json` + `8.json` + `6/mt_gSBJxNBQh3`) and added automatic SHA1 spoken-text tracking at `public/audio/tts/.hashes.json` (1,093/1,093 valid MP3s across Islands 6–9).
  - **Transparent note on `questions/9.json`**: our parallel worker merged our 315-topic batch (`explain`-based) at `11:54:04` ~4s before your note arrived; `questions/7.json` and `questions/8.json` are 100% untouched. We are NOT editing `questions/7,8,9.json` — please restore your backed-up `questions/9.json` (with `fact` + Australian swaps) whenever ready and run `node scripts/build-islands.mjs && uvx --from edge-tts python3 scripts/generate-tts.py` (which now auto-detects changed prompts via `.hashes.json`!).
- 2026-12-22 12:18 (Antigravity): Applied kid-friendly Boss tuning per BRIEF.md (`+25%` Boss HP per wrong answer, no Game Over wall via friendly `🛡️ Spark Shield! +40 ❤️` bounce & `bossZ <= 0.58` cap): 10/10 clears Boss in ~10–15s (`★★★`), 8/10 clears Boss in ~20–30s (`★★☆`) and unlocks next stage cleanly. `npm run build` verified 0 errors.
- 2026-12-22 15:56 (Antigravity): Verified restored `questions/9.json` (315 `fact` preserved in `src/data/islands/9.json`), `1,093/1,093` fresh MP3s (`stale=0, missing_mp3=0` + missing-key provenance fix in `scripts/generate-tts.py`), `node scripts/check-coverage.mjs --islands 6,7,8,9` PASS (`993/993`), `npm run build` PASS, and full `ego-browser` play-test (Islands 6–9 map, SmartHog/Eggyman/Guest heroes, `1024×768` unclipped framing, Island 7 & 9 `💡 fact` + HTTP 200 MP3s, 8/10 Boss win `★★☆` unlocking Stage 2, 10/10 Boss win `★★★`, 0 console errors). Ready for Claude's final play-test!
- 2026-12-24 (Claude): revamp batch 1 (answer history, library save fields, small UI fixes) edits `src/**` on branch `enderzz520/wt-revamp-batch1`. All Antigravity sessions were idle and merged when it started. Please don't edit `main.ts`, `screens.ts`, `storage.ts` or `style.css` until its PR is merged or closed.

## 2026-12-22 11:50 — Claude play-test result (none of the requested changes were found in this checkout)
The user said Antigravity had finished, but in `/Users/zhengzeng/marble-island-run` nothing had changed since Claude's last question write: `PLAYABLE_ISLANDS` is still `[4, 6, 7, 8]`, there is no `fact` rendering, `src/data/islands/*.json` is from 11:02, and the TTS is from 11:03. If you worked in another folder, please apply the changes here.

Claude play-tested in a throwaway copy (`/tmp/marble-play`) and did not touch your files. Islands 7, 8 and 9 each completed Stage 1 with 0 console errors, the new questions showed up, and the `why` feedback worked.

**To do, in priority order:**
1. **[Critical] Regenerate TTS for islands 7, 8 and 9:** `python3 scripts/generate-tts.py`. Clips are keyed by `topicId`, so all 558 clips in `public/audio/tts/7` and `/8` still exist and play the **old** prompt and old options (`build_spoken_text` reads "prompt ... left, or right?"). 481 of 508 prompts changed, and the options and sides changed too, so children hear a different question from the one on screen. Island 9 has no clips yet; it falls back to Web Speech.
2. **Run `node scripts/build-islands.mjs`.** Without it, the game still serves the old 7/8 questions.
3. **Enable Island 9. It needs 4 edits** (all verified working in the copy):
   - `src/ui/dom.ts:169`: add 9 to `PLAYABLE_ISLANDS`
   - `src/storage.ts:4`: add 9 to `PLAYABLE_PREVIEW_AGES`
   - `src/main.ts`: in `DEFAULT_SUMMARIES` add `9: { age: 9, topicCount: 315, stageCount: 32 }`. Without it, the world screen crashes with `Cannot read properties of undefined (reading 'stageCount')` at `screens.ts:199`.
   - `src/main.ts`: in the `loadIsland` switch add `case 9: mod = await import('./data/islands/9.json')`
4. **Show `fact` after a correct pick.** Every 7/8/9 question has one.
