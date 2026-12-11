# Alisha Streamer Clicker — premium production plan

The goal is to make the existing browser game feel like a cohesive, responsive premium idle-clicker, not to copy assets or code from other projects. Use other adult/18+ clickers only as high-level genre references for pacing, readable rewards, progression, collection, and presentation. Keep original characters, writing, visuals, and mechanics.

## Pass 1 — reliability and player respect (in progress)
- [x] Audit current gameplay loops, progression, upgrades, gallery, save path, and UI composition.
- [x] Fix autosave timer stability: fast resource updates previously recreated the interval before it could fire.
- [x] Save on interval, page hide, and tab visibility changes.
- [x] Validate persisted data before restoring it; tolerate malformed or older saves.
- [x] Add capped offline earnings (up to 8 hours at 50% passive rate) and a dismissible return summary.
- [x] Keep chat/Hype Train simulation ticking during the countdown instead of continually resetting its timer.
- [x] Persist language and mute preferences alongside progress.
- [ ] Add focused automated tests for save migration, offline cap, economy math, and progression gates.

## Genre-study notes
A quick review of the public [NekoHearts README](https://github.com/rar4/NekoHearts) suggests genre patterns worth evaluating (not copying): time-limited bonus collectibles, clear combo/frenzy payoffs, daily goals, character reactions, and careful mobile preload/tap handling. This game already has combo, reactions, quests, and progression; a short-lived collectible has now been added as an original Bits/Sub reward beat. Evaluate the remaining patterns against Alisha's existing streamer fantasy before adopting them.

## Pass 2 — feel and economy
- [x] Add an occasional expiring on-stream bonus collectible that rewards a deliberate tap and scales with click progression.
- [ ] Tune the first 10 minutes: reduce dead time before the first meaningful upgrade and surface a clear next-best action.
- [ ] Show compact progress toward the active sub-goal and explain what the next unlock changes.
- [ ] Add satisfying, accessible feedback for purchases, unlocks, and milestone rewards; respect reduced-motion preferences.
- [ ] Add upgrade caps/soft caps or diminishing returns where late-game numbers overwhelm the interface.
- [ ] Rebalance passive income, clicks, donations, quests, and prestige using simulated progression curves rather than guesses.

## Pass 3 — polish and QA
- [ ] Improve responsive layout at narrow mobile, tablet, and desktop sizes; verify chat, stage, and shop remain usable.
- [ ] Audit every image/audio path for failed requests and provide graceful fallbacks.
- [ ] Review Russian and English strings for consistent tone, grammar, and matching feature names.
- [ ] Check keyboard operation, focus states, contrast, audio controls, and save/reset confirmation.
- [ ] Run production build and a manual browser smoke-test at fresh save, midgame, late game, reload, and offline return.

## Working rules
- All production changes stay on the active Arena branch; no branch switching.
- Keep image-generation studies under `art/selection_tests/` and do not treat them as canon without user approval.
- Do not wholesale import unrelated repositories or assets. External projects can inform design patterns, not supply unreviewed code/content.
- Validate each gameplay change with a build; preserve the current save where possible and make migrations tolerant.
