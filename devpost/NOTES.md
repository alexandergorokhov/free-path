# Day-1 checks (BUILD-PLAN § Day-1 checks)

| # | Check | Answer | How we know |
|---|---|---|---|
| 1 | RSG TTS in 5.23.2? RSG or `fetch` in preview? | **RSG not usable in this project.** The Asset Library's Remote Service Gateway v4.0.0 imports `UIKit.lspkg` / `InteractionKit.lspkg` (newer kits than our SpectaclesUIKit / SIK), so the whole project stopped compiling; installing it also left Lens Studio stuck in an asset operation until a restart. Removed (with its Icons and Motion deps). Chat stays offline (canned, labelled); `LlmPort` + HTTP-proxy shaping is ready for a proxy adapter. `fetch` not probed. | MCP-LOG Nov 28 |
| 2 | ASR mic in preview? | **Not used in preview.** AllergyLens found that starting ASR crashes the 5.23.2 preview, so `TripController` starts `VoiceListener` only when `deviceInfoSystem.isEditor()` is false; the preview gets the labelled typed box (same `IntentRouter`). Still to try on Specs | AllergyLens `VoiceListener` notes; LEAF `typed-box-route` Nov 28 |
| 3 | Third-party MIT code OK? | Yes, if licenses kept and we build on it | Rules, Nov 23 |
| 4 | `MotiRigged.glb` usable rig? | Dropped: companion is now Quaternius Shiba Inu / Robot Expressive (CC0) | BUILD-PLAN § 5 (Nov 23 pick) |
| 5 | Lens compiles with `tests/`, `node_modules/`, `stryker.config.json` at root? | **Yes.** Clean compile (0 errors) after the LEAF fix | MCP-LOG Nov 24 |
| 6 | World Query hit test in preview? | _pending_. Step 2 uses a labelled stand-in: floor = eyes − 1.5 m (`TripController.EYE_HEIGHT_CM`), fed through `core/FloorLevel` so a real hit-test can replace it | |

## Setup notes
- `npm install` fails on npm 9.9.3 (`Cannot read properties of null (reading 'edgesOut')`, optional peer of the Vitest runner). Fixed with `.npmrc` `legacy-peer-deps=true`.
- LEAF 4.0.0 needs InteractionKit 4; this 5.23.2 template ships SIK 2.0.0 / UIKit 2.0.0. Swapped LEAF to 2.0.2 instead of upgrading SIK + UIKit.
- Renaming or removing a package while Lens Studio is open can leave the editor spinning (recompile never returns). Restart Lens Studio after package swaps.
- `SIKExamples` is still in the scene from the template. Remove it before Step 1 content goes in.
- Stryker `incremental: true` kept reporting files after they were excluded from `mutate`. Delete `reports/stryker-incremental.json` after changing `mutate`.
- Map data (`core/maps/*.ts`) is excluded from mutation: it is data, checked by `validateMap` and the demo-mall route tests.
- Step 2: UI Kit `FlexLayout` only skips disabled children when it rescans. Call `refreshChildren()` after enabling/disabling a section, or hidden sections keep their height.
- LEAF bridge sometimes fails a run ("Widget is not initialized", or a timeout with no Lens output). Reopen the LEAF panel and re-run; not a Lens failure.
