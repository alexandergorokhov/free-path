# Lens Studio MCP log

What each MCP call built or checked. One line per action. Newest last.

| Date | Tool | What it did | Result |
|---|---|---|---|
| 2026-11-23 | RecompileTypeScriptTool | First compile of the fresh project with `tests/`, `node_modules/`, `stryker.config.json` at the root | Failed only inside `Packages/Leaf.lspkg`: LEAF 4.0.0 imports `InteractionKit.lspkg/*`, but the project has SIK 2.0.0 (`SpectaclesInteractionKit.lspkg`). No errors from root tooling. |
| 2026-11-23 | ListInstalledPackagesTool | Listed packages | SIK 2.0.0, UIKit 2.0.0, LEAF 4.0.0, Utilities 2.0.0, SnapDecorators 2.0.0, Bitmoji 3D 10.0.1 |
| 2026-11-23 | SearchLensStudioAssetLibrary | Looked up LEAF versions | 2.0.0 to 4.0.0 available; 4.0.0 pairs with InteractionKit 4 |
| 2026-11-23 | InstallLensStudioPackage | Installed LEAF 2.0.2 (matches SIK 2.x) | Landed as `Leaf 2.lspkg` |
| 2026-11-23 | ExecuteEditorCode | AssetManager: removed LEAF 4.0.0, renamed `Leaf 2.lspkg` → `Leaf.lspkg` | ok |
| 2026-11-23 | RecompileTypeScriptTool | Recompile after the LEAF swap | Timed out ×3; Lens Studio crashed and restarted; new session shows plugin "Permission(s) were not granted" |
| 2026-11-24 | (manual) | Alex restarted Lens Studio (main thread was spinning after the live package rename) | — |
| 2026-11-24 | RecompileTypeScriptTool | Recompile with LEAF 2.0.2 + SIK 2.0.0, root tooling present | **succeeded**, 0 errors |
| 2026-11-24 | ExecuteEditorCode | Read root scene objects for the smoke scenario | Camera Object (Camera, DeviceTracking), Lighting, SpectaclesInteractionKit, SIKExamples |
| 2026-11-24 | RecompileTypeScriptTool | Compile `Assets/Scripts/leaf/SmokeScenario.ts` + `LeafIndex.ts` | succeeded |
| 2026-11-24 | ExecuteEditorCode | Created root object `LeafIndex` with a ScriptComponent → `LeafIndex.ts` | ok |
| 2026-11-24 | open_leaf_panel / RunAndCollectLogsTool | Opened LEAF panel, refreshed preview | No runtime errors |
| 2026-11-24 | list_leaf_scenarios / run_leaf_scenario | Ran `smoke` in preview | **succeeded** (1 of 1) |
| 2026-11-24 | ExecuteEditorCode | `project.save()` | saved |
