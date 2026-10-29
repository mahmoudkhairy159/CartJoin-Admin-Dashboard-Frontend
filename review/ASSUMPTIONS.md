# ASSUMPTIONS.md

1. **Deliverables live in `review/`** at the repo root (the brief says `/review/…`); the
   `design-audit/` directory from the earlier pass remains the source for its reports and
   is referenced, not duplicated.
2. **Analysis tools are dev-only and disposable**: knip + jscpd installed normally;
   madge needed `--legacy-peer-deps` (its TS 5 peer conflicts with the repo's TS 6) and
   was removed after the one-shot circular-deps report to keep future installs green.
3. **Screenshots stay out of git**: capture specs write under `AppData/Local/Temp` and
   `design-audit/{before,after}`; those directories are gitignored artifacts.
4. **`quill` restored as a declared dependency** is treated as a confirmed bug fix (the
   production build broke without it), not a behavior change.
5. **The three existing stashes are treated as candidates, not work to apply** — per
   repo memory, `git stash` is unreliable in this environment; TASKS.md §D10 tracks
   inspecting them.
6. **knip/jscpd reports run at default thresholds** (knip `--production`, jscpd
   `min-tokens 60` for the committed report; the 50-token default is noted in text) so
   re-runs are reproducible.
7. **"Entire dashboard" scope for picker sweeps** = the screens that exist in
   `src/app`; the currency/vendor lookup upgrades intentionally do not touch screens
   whose rows carry a serialized object (they already render names).
