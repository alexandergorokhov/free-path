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
| 2026-11-24 | RecompileTypeScriptTool | Compile `TripController`, `TripPanelUI`, `YouAreHereSign` (UI Kit BackPlate + FlexLayout + Buttons) | First try: 8 errors (Lens TS is non-strict, so `ok` unions don't narrow) → explicit casts in the Lens layer → succeeded |
| 2026-11-24 | ExecuteEditorCode | Created `Trip` root (TripController) with children `YouAreHereSign` and `TripPanel` | ok |
| 2026-11-24 | scene-graphql | Deleted template `SIKExamples`; placed the sign 1.5 m ahead (-22, -8, -150) and the panel to the right at 75 cm (11, -4, -75), yawed toward the user | ok |
| 2026-11-24 | RunAndCollectLogsTool / CapturePanelScreenshotTool | Checked runtime and layout; moved the panel twice (it clipped the right edge, then the bottom row) | No runtime errors; sign, status, Coffee/Restroom/Store all in view |
| 2026-11-24 | run_leaf_scenario | `scan-mode-route`: pinch QR → Step-free → Coffee (lift, 32.9 m); re-scan → Walk → Store (short stairs, 22 m) | **succeeded** |
| 2026-11-24 | run_leaf_scenario | `smoke` after the scene change | succeeded (2 of 2) |
| 2026-11-24 | ExecuteEditorCode | `project.save()` | saved |
| 2026-11-28 | RecompileTypeScriptTool | Recheck after the MCP reconnect | succeeded, 0 errors |
| 2026-11-28 | list_leaf_scenarios | List preview scenarios after the reconnect | `smoke`, `scan-mode-route` |
| 2026-11-28 | asset-graphql | Created `Materials/RouteUnlit.mat` (UnlitMaterialPreset) for the floor thread + chevrons | ok |
| 2026-11-28 | RecompileTypeScriptTool | Compile `RouteView`, new `TripController` (RouteCursor, PlanFrame, FloorLevel), trip section in `TripPanelUI` | succeeded, 0 errors |
| 2026-11-28 | scene-graphql | Created `Trip/RouteView` with RouteView.ts; set `material` = RouteUnlit, `camera` = Camera Object; TripController `camera` = Camera Object | ok |
| 2026-11-28 | RunAndCollectLogsTool | Runtime check after wiring | No runtime errors |
| 2026-11-28 | open_leaf_panel / run_leaf_scenario | `route-floor`, `route-ride-arrive`, `lift-out` first runs | succeeded (one "Widget is not initialized" bridge error → reopened panel, re-ran: succeeded) |
| 2026-11-28 | CapturePanelScreenshotTool | Checked thread + panel | Panel far too tall (hidden sections kept height; buttons stacked) → one button row + `FlexLayout.refreshChildren()` on section change; thread visible, bends left toward the lift |
| 2026-11-28 | run_leaf_scenario | `route-floor` after the panel fix | first run timed out with no Lens output (bridge reset twice); re-run succeeded |
| 2026-11-28 | (local) build-sfx | Generated `Assets/GeneratedSFX/route_chime.wav` (algorithmic, `uiNotify` preset) | ok |
| 2026-11-28 | scene-graphql | TripController `chime` = route_chime | ok |
| 2026-11-28 | run_leaf_scenario | Full suite: smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out | **5 of 5 succeeded** |
| 2026-11-28 | ExecuteEditorCode | `project.save()` | saved |
| 2026-11-28 | RecompileTypeScriptTool | Step 3: VoiceListener, typed box, TripController voice wiring, TypedBoxRouteScenario | succeeded |
| 2026-11-28 | RunAndCollectLogsTool | refresh timed out; tail: 6 scenarios registered, no runtime errors | ok |
| 2026-11-28 | open_leaf_panel | LEAF panel | opened |
| 2026-11-28 | run_leaf_scenario | typed-box-route | succeeded |
| 2026-11-28 | run_leaf_scenario | smoke, scan-mode-route, route-ride-arrive run in parallel: timed out (one LEAF bridge); route-floor, lift-out succeeded | 3 timeouts |
| 2026-11-28 | run_leaf_scenario | smoke, scan-mode-route, route-ride-arrive re-run one at a time | **6 of 6 succeeded** |
| 2026-11-28 | CapturePanelScreenshotTool | Preview: panel with typed box, Go, "Voice is Specs-only" note | ok |
| 2026-11-28 | ExecuteEditorCode | `project.save()` | saved |
| 2026-11-28 | asset-graphql | Found the Shiba Inu prefab and its 24 animation assets | ok |
| 2026-11-28 | scene-graphql | Created `Trip/Companion`, instantiated the Shiba prefab under it | ok |
| 2026-11-28 | scene-graphql | AnimationPlayer `autoplay` off (CompanionView plays one clip at a time) | ok |
| 2026-11-28 | GetBoundingBox | Shiba bounds (skinned mesh: ±86 m, not usable) | bogus |
| 2026-11-28 | SearchLensStudioAssetLibrary | Remote Service Gateway | v4.0.0 found |
| 2026-11-28 | InstallLensStudioPackage | Remote Service Gateway v4.0.0 | timed out; Lens Studio stuck in an asset operation (~2 h) until restart |
| 2026-11-28 | ExecuteEditorCode | `project.save()` retries | "asset operation in progress" until restart |
| 2026-11-28 | RunAndCollectLogsTool | After restart: RSG v4 needs `UIKit.lspkg` / `InteractionKit.lspkg` → whole project failed to compile | diagnosed |
| 2026-11-28 | ExecuteEditorCode | `assetManager.remove` for Remote Service Gateway, Icons, Motion packages | removed |
| 2026-11-28 | RecompileTypeScriptTool | Lens compile: two union-narrowing errors in VenueValidator / LlmProxy (stricter than our tsc) → fixed | succeeded |
| 2026-11-28 | ExecuteEditorCode | CompanionView on `Trip/Companion` (camera), new `Trip/ItemPeek` (24 item prefabs), TripController `voiceClips` (80 clips), save | wired |
| 2026-11-28 | QueryRuntimeSceneTool | Shiba runtime bounds ≈ 3 cm tall → `modelScale` 13 (≈ 40 cm) | fixed |
| 2026-11-28 | QueryRuntimeSceneTool | Item sizes vary 34 cm (mug) to 240 m (umbrella) → ItemPeek scales each to 18 cm from mesh bounds | fixed |
| 2026-11-28 | run_leaf_scenario | companion failed ("dog ahead": test assumed demo walk slower than the dog) → scenario fixed | then passed |
| 2026-11-28 | run_leaf_scenario | One at a time: companion, chat, store-ask, voice-guide, smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out, typed-box-route (results read from the log; the MCP call times out while the run continues) | **10 of 10 passed** |
| 2026-11-28 | CaptureRuntimeViewTool | Pip on the thread at the lift | ok |
| 2026-11-28 | MovePreviewCamera | Look down at the floor route; reset | ok |
| 2026-12-01 | RecompileTypeScriptTool | A2: MallView, MallMesh, MallViewState; TripController `venueMap` / `currentFloor` getters | succeeded |
| 2026-12-01 | ExecuteEditorCode | New `Trip/MallView` (above RouteView so the route draws on top): tripObject, camera, `RouteUnlit` material | wired |
| 2026-12-01 | RecompileTypeScriptTool | MallViewScenario: helper named `enabled` clashed with `Scenario.enabled` → renamed `isOn` | fixed, succeeded |
| 2026-12-01 | run_leaf_scenario | mall-view | succeeded |
| 2026-12-01 | CaptureRuntimeViewTool | Floor 2 from above: storefronts, lift shafts, corridors, escalator / stair markers | ok |
| 2026-12-01 | CapturePanelScreenshotTool | White sign text unreadable on the pale fascia; label in the dimmed band below the Specs FOV → deeper blue fascia, dark text outline, label moved to top centre | fixed |
| 2026-12-01 | MovePreviewCamera | Looked left from the entrance ("Information desk" sign reads) and down the west wing | ok |
| 2026-12-01 | ExecuteEditorCode | `project.save()` | saved |
| 2026-12-01 | run_leaf_scenario | One at a time: smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out, typed-box-route, companion, chat, voice-guide, store-ask, mall-view; demo-tour (MCP timeout, PASSED 90.8 s in the log) | **12 of 12 passed** |
| 2026-12-01 | ExecuteEditorCode | Alex: "the menu just sticks on the front". TripPanelDock on `Trip` (inputs tripObject, panelObject, camera); DemoCamera no longer moves the panel. Input first named `panel` → "Value is not a string" from the editor; renamed `panelObject`. `removeComponent` takes a type name; used `removeComponentAt` | wired |
| 2026-12-01 | run_leaf_scenario | panel-dock: menu away after picking a place (strip low-right at 12, -8, -66 cm), Menu → full menu in front, Hide menu → away, back on arrival (first run cut short by a Lens reset mid-walk; re-run) | PASSED 18.6 s |
| 2026-12-01 | scene-graphql | Tried moving the "You are here" sign out of the path (-75 / -42 cm left): out of / half out of the Specs FOV at the start, so the scan is hard; put back at -22 cm | reverted |
| 2026-12-01 | run_leaf_scenario | One at a time: smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out, typed-box-route, companion, chat, voice-guide, store-ask, mall-view, panel-dock; demo-tour (MCP timeout, PASSED 91.6 s in the log) | **13 of 13 passed** |
| 2026-12-03 | PreviewPanelTool screenshot (x40, during demo-tour) | UI rounds 1-4: dock strip clipped at the Specs edge and too big; preview grid around a see-through mall; mall missing before the scan; sign showing through the menu; umbrella peek over the place buttons; buttons that did not read as buttons; tilt -22 all floor; lift shaft filling the view | all fixed (outer walls + ceiling, pre-scan mall, answer form with its own item space, Primary buttons, tilt -13, glass lift shafts) |
| 2026-12-03 | ExecuteEditorCode | `Editor.Dock.IDockManager.activate(PreviewPanel)` to bring the Preview tab to the front for screen takes (Lens Studio window on the 4K monitor: Specs view 936 x 1070 px) | ok |
| 2026-12-03 | run_leaf_scenario | demo-tour takes 2-4 for the video (screen-recorded with ffmpeg gdigrab); take 2 showed a loose deal chip over the menu on the hours answer, "in stock" at a closed store, and the dock strip trailing the walk | fixed test-first (StoreTemplates/FactGuard closed note, PanelDock head-locked strip); demo-tour PASSED 105-107 s |
| 2026-12-03 | (Lens Studio crashed during a recompile while ffmpeg was encoding; restarted by Alex, MCP reconnected with /mcp) | — | — |
| 2026-12-03 | ExecuteEditorCode | `AutoTourDriver` ScriptComponent added to `Trip`; `project.save()` | wired |
| 2026-12-03 | run_leaf_scenario | auto-tour: pinch "▶ Auto tour (preview)", the story plays by itself (17 presses) and ends "done", walk and guide off (MCP timeout, PASSED 80 s in the log) | passed |
| 2026-12-03 | CapturePanelScreenshotTool | Auto tour button under the QR, inside the sign, readable | ok |
| 2026-12-03 | run_leaf_scenario | One at a time: smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out, typed-box-route, companion, chat, voice-guide, store-ask, mall-view, panel-dock, glass-look, ask-look, auto-tour; demo-tour (MCP timeout, PASSED in the log) | **16 of 16 passed** |
| 2026-12-05 | PreviewPanelTool / CapturePanelScreenshotTool | Demo-tour frames: path line hidden behind the see-through floor (distance sorting); fixed with a fixed render order (core/DrawOrder); line visible all walk | fixed |
| 2026-12-05 | run_leaf_scenario | route-floor PASSED; panel-dock PASSED (menu on the right, x 9-16 cm); demo-tour PASSED 105 s with the new story ("Take me to Northwind" first) (MCP timeouts; results read from the log) | passed |
| 2026-12-06 | CaptureRuntimeViewTool | Mall overview: storefronts with glass, awnings, goods, ceiling lights, benches; fictional shopfronts along the walls (40 names); benches kept 3 m from junctions | ok |
| 2026-12-06 | (Preview pauses when Lens Studio is not in front; a LEAF run reloads the lens for up to 4 min. Recording now starts on the log's "RUNS: demo-tour" line and grabs only the Preview area via ffmpeg ddagrab) | — | — |
| 2026-12-06 | (Recording switched to ffmpeg gfxcapture of the Lens Studio window by title, cropped to the Preview: a region grab had caught another window) | — | — |
| 2026-12-06 | run_leaf_scenario | demo-tour PASSED 99.7 s with sign hiding, lift glass dropping and café pacing; recorded as raw15 (window only) | passed |
| 2026-12-06 | run_leaf_scenario | mall-view: started 14:00:39, Lens Studio stopped responding (log silent, window not responding); not finished | hung |
| 2026-12-07 | PreviewPanelTool | Device 'none' for a wide view: SIK refuses to run without SPECS (rendering failed); back to SPECS 27, preview maximized instead | reverted |
| 2026-12-07 | run_leaf_scenario | mall-view PASSED, store-ask PASSED; demo-tour PASSED (one run reset by an OAuth refresh, re-run) and recorded as raw16 | passed |
