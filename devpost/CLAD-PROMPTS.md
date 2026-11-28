# CLAD prompts: Find Your Way Inside v2 (hero first, then every add-on)

Run in a Claude session started **in this folder** with Lens Studio open (so `.mcp.json` loads the Lens Studio MCP). Paste one prompt, let it finish, check its report, then paste the next. Every prompt ends with a stop.

No dates anywhere: work in this order only. Already done: setup, baseline B1–B3, floor route with lift closures in `findRoute`, voice in + typed box (200 Vitest, 6 of 6 LEAF). `devpost/BUILD-PLAN.md` is synced (hero = Maya).

**Every prompt follows these rules (from AGENTS.md / CLAD-HANDOFF.md):** red test commit `test(x): … [red]` before `feat(x)` · logic in `Assets/Scripts/core/` (pure), tests in `tests/` · Lens components only wire ports · every Lens change through the Lens Studio MCP, one line per call in `devpost/MCP-LOG.md` · LEAF scenarios check **visible state** (enabled objects, world positions, text on screen) and print measured numbers · `npm test` green · `npm run mutate -- --mutate <changed core files>` ≥ 80%, equivalent survivors in `devpost/MUTANTS.md` · no Round 1 code · no GitHub Actions · don't push · if the MCP is missing, stop and tell Alex.

---

## H1. Re-brief with plan-lens
```
/plan-lens
Revise devpost/design-brief.md for the locked hero in devpost/BUILD-PLAN.md § "Lead with one hero moment" and § 7 "Demo story". First rename the current brief to devpost/design-brief-v1.md (keep it).

The one spatial moment: Maya, a wheelchair user, both hands on the rims, rolls into the mall. Step-free is on by default (her profile), so there is no Walk/Step-free screen. She picks Northwind Outdoor (umbrellas) on floor 2. The route draws on the floor to Lift A. Mid-route, "Lift A out of order" is triggered: the old line fades red, the new line draws to Lift B, and one caption reads "Lift out, new route via Lift B, +N m".

Move "broken-lift re-routing" INTO scope. Store questions, Pip the companion, Pip chat, voice "take me to", the blind voice guide, captions and obstacle heads-up go in a section "Later steps (after the hero passes)", not in Out of scope.

Keep cm placements for every element (path height and width, chevrons, beacon, distance pill, caption, hidden "Lift out" control).

Write exactly 5 done criteria, each a number a LEAF scenario measures and prints, with a pass limit:
1. Overview: after "Take me there", the whole route draws within ≤ 3.0 s. Print seconds.
2. Floor path: ≤ 3 cm above the floor, 35–45 cm wide, chevrons only within 3 m ahead of Maya. Print height, width, farthest chevron.
3. Beacon + pill: beacon above Northwind in view from the entrance (print m); pill "Northwind · N m · lift to floor 2 · N min", N = route length ±1 m.
4. HERO lift-out: new route via Lift B drawn ≤ 0.5 s after "Lift A out", no stairs/escalators, old line red then hidden. Print delay and extra metres.
5. Arrival: "You have arrived" when Maya ≤ 1.5 m from the Northwind door. Print the distance.

LEAF moves Maya through a pose-override input on our controller (not the camera). Mark values I didn't choose as (default). Set status: approved only after I confirm. Stop.
```
Read the brief, change numbers if you want, then say "approved".

## H2. Real two-lift mall from OpenStreetMap
```
Replace the made-up demo mall with a map based on a real mall from OpenStreetMap (indoor or level tagging, 2+ floors, 2+ lifts).
1. Propose 2-3 candidates with links and stop so I can pick. Don't download before I pick.
After I pick:
2. Raw export in data/osm/ with SOURCE.md (OSM id, "© OpenStreetMap contributors, ODbL"); row in CREDITS.md.
3. Red tests: real mall has Lift A and Lift B, Northwind on floor 2, step-free route entrance → Northwind exists, Lift A closed → via Lift B and longer. Commit [red].
4. Assets/Scripts/core/maps/riversideMall.ts (pure data, header). Invented things (store names, a lift OSM lacks) get "// demo data, not from OSM". TripFlow: step-free is the default; keep previousRoute after closeLift. TripController uses the new map; keep demoMall only for old tests.
5. validateMap passes, npm test green, Stryker ≥ 80% on changed core, all LEAF pass (update scenarios to the new map via MCP). Commit.
Report: mall, node/edge count, route length via Lift A and via Lift B. Stop.
```

## H3. Floor path you can see (criteria 1 and 2)
```
Build done criteria 1 and 2 from devpost/design-brief.md.
1. Pure core PathLayout.ts: route → floor points every 0.5 m, chevrons only within 3 m ahead of a pose, overview draw schedule ≤ 3.0 s. Red first.
2. Lens via MCP: path 2 cm above floor, ~40 cm wide, light cyan, chevrons. Remove the Walk/Step-free screen from TripPanelUI.
3. Pose-override input on TripController so LEAF moves Maya without the camera.
4. LEAF overview-draw ("overview: X.XX s (limit 3.0)") and floor-path ("path: H cm high, W cm wide, chevrons to D m (limit 3)"), both measured on scene objects.
5. CapturePanelScreenshotTool at seated eye height (~115 cm), start and halfway → devpost/shots/.
Run all LEAF. Commit. Report values vs limits, LEAF N of N. Stop.
```

## H4. HERO: live lift-out re-route (criterion 4)
```
Build done criterion 4 from devpost/design-brief.md.
1. Hidden demo control "Lift A out" (preview key + small labelled button where the brief says) → TripFlow.closeLift. No re-route logic in Lens code.
2. Old path turns red and fades over 0.6 s; new path draws in; caption "Lift out, new route via Lift B, +N m", N from the core.
3. LEAF hero-lift-out: Take me there → Northwind, walk Maya 8 m, press Lift A out; measure delay to the new path's first enabled segment (≤ 0.5 s), new path passes Lift B with no stairs/escalator, old path red then disabled, caption metres = core. Print "hero: re-route X.XX s, +N m, via Lift B".
4. Screenshots before/during/after → devpost/shots/hero-*.png.
Run all LEAF. Commit "feat(hero): live lift-out re-route". Report. Stop.
```

## H5. Beacon, distance pill, arrival (criteria 3 and 5)
```
Build done criteria 3 and 5. Red tests for core (pill text, minutes, arrival distance), Stryker ≥ 80%, Lens via MCP, LEAF prints:
- "beacon visible from X m" (screen-bounds check from the entrance pose)
- pill text and core route length, pass if equal ±1 m
- walk to the Northwind door in 0.25 m steps: "arrival at X.XX m (limit 1.5)"
Run all LEAF. Commit. Report "done criteria: 5 of 5" in one table. Stop.
```

## H6. Alex's preview walk → design-changes-1.md
You: open the preview, sit at ~115 cm, run the hero, note what feels wrong. Then paste:
```
Create devpost/design-changes-1.md from my notes below: what I saw · what to change (cm or seconds) · which done criterion. Apply every change with the MCP, re-run ALL LEAF, append a "Result" section (before → after, LEAF N of N). Commit "design: changes round 1".
My notes:
- <…>
```

---

## A1. Pip the companion (B8–B9 + Shiba model)
```
Build step 4 in devpost/BUILD-PLAN.md (B8, B9, § 5).
1. Pure CompanionPacer.ts: Pip stays ~7 m ahead on the route polyline (never off it, so never through walls), waits at lifts until Maya is within 2 m, waits when Maya falls > 10 m behind, faces Maya when she speaks. Red first, Stryker ≥ 80%.
2. Pure CompanionLines.ts: fixed lines per event (start, lift, re-route, arrive), repeat guard, mute. Red first.
3. Lens via MCP: import Assets/models/companion/Quaternius_ShibaInu.glb (short anim names, drop the "AnimalArmature|" duplicates), light warm colours for the additive display, origin at feet. Map anims: idle=Idle, walk=Walk, listen=Idle_2_HeadLow, talk=Idle_2, happy=Gallop_Jump, trick=Jump_ToIdle. Caption bubble by Pip.
4. LEAF: pip-loads (on floorY ±3 cm, all 6 clips present, print tris), pip-lead (walk Maya 10 m: print lead distance, limit 5–9 m), pip-waits-at-lift.
Quality bar from § 5; if the rig fails after one fix attempt, use the Fox fallback and say so.
Run all LEAF. Commit. Report. Stop.
```

## A2. Store "do you have X?" (venue.json, StoreQuery, FactGuard)
```
Build step 5 in devpost/BUILD-PLAN.md (§ 2).
1. Assets/Scripts/core/venue/riverside.venue.ts (pure data in the § 2 schema; 12 fictional stores × ~20 items, no real brands; Northwind Outdoor sells umbrellas on floor 2). model keys = file names in Assets/models/items without .glb.
2. Red tests first: VenueValidator (every store on the map graph, unique aliases, hours parse, model keys exist), StoreQuery (found / not found / out of stock / low / "who sells" / "open now" with a fake clock / top 3 facts), template answer text, FactGuard (rejects a reply naming a store, price, stock word or deal not in the facts).
3. IntentRouter: "do you have / who sells / is X open" → StoreQuery; "take me there" after an answer → route to entranceNode. Typed box in preview.
4. Lens via MCP: answer card next to Pip, deal chip labelled "Sponsored", item peek (small model of the item floating by Pip, ≤ 20 cm).
5. LEAF ask-store: type "does anyone sell umbrellas?" → card text names Northwind, price range, stock; peek object enabled with the umbrella mesh; "Take me there" → route ends at Northwind's entrance. Print the card text.
Stryker ≥ 80% on StoreQuery, FactGuard, VenueValidator. Run all LEAF. Commit. Report. Stop.
```

## A3. Voice "take me to"
```
Voice in is built (VoiceListener, VoiceMatch, IntentRouter, typed box). Finish it:
1. Red tests: "take me to Northwind", "where's the umbrella shop" (store alias), "take me to the toilet" → route intents with the right node; store names from the venue join the place matcher; echo guard while Pip talks.
2. Lens via MCP: a small "Listening…" chip on Specs; preview keeps the typed box with "Voice is Specs-only".
3. LEAF voice-take-me-to via the typed box: print the matched place and route length.
Stryker ≥ 80%. Run all LEAF. Commit. Report. Stop.
```

## A4. Pip chat (any LLM)
```
Build step 6 in devpost/BUILD-PLAN.md (§ 3).
1. Red tests with a fake LlmPort and vi.useFakeTimers(): CompanionChat prompt = persona + live state + store facts, capped size; 6 s deadline; a new question cancels the old one; timeout / offline / error → OfflineAnswers (intent-keyed); route and store questions never reach the LLM; FactGuard on every reply.
2. Adapters behind LlmPort: GeminiRsgAdapter, OpenAiRsgAdapter (Remote Service Gateway, Specs) and HttpProxyAdapter (any model via your own proxy, no keys in the Lens). Provider = Inspector dropdown.
3. First run the Setup check: does RSG or fetch work in the preview? Write the answer in devpost/NOTES.md.
4. Lens via MCP: replies as caption sentences by Pip; Pip anims follow chat state (listen, think, talk, happy); preview shows a canned answer + "Live on Specs" chip unless the check said the preview works.
5. LEAF pip-chat: type "Pip, what's your favourite shop?" → caption appears within 6 s; print the source (live / offline) and the time.
Stryker ≥ 80% on CompanionChat, OfflineAnswers. Run all LEAF. Commit. Report. Stop.
```

## A5. Blind voice guide + captions (short secondary modes)
```
Build step 7 voice guide (§ 4b) and captions (B11) as short secondary modes; the hero stays first.
1. Red tests: CuePhrases (turn in N m, lift ahead on your right, arrived door on your left, clock-face "your path is at 4 o'clock"), CueScheduler (one cue per turn, re-announce on > 30° drift for 2 s or "repeat"), clips-complete (every phrase the builder can output has a clip).
2. Clips: pre-rendered, bundled under Assets/Audio/voice/ (Kokoro af_heart or build-sfx for the tick), CREDITS row.
3. Lens via MCP: "Voice guide" mode toggle (hidden demo control): visuals fade to the thread only, cues play. Captions mode: scripted stand-in in preview, labelled "Specs only".
4. LEAF voice-guide (walk Maya past 2 turns: print each cue and the distance it fired at) and captions-label (label text visible).
Stryker ≥ 80%. Run all LEAF. Commit. Report. Stop.
```

## A6. Obstacle heads-up
```
Build step 7 obstacle heads-up (§ 4c), heads-up only.
1. Red tests with fake hits: ObstacleDecider (5 rays forward ±20°; nearest < 1.2 m for 2 checks → warn; cooldown 3 s; clear when gone).
2. HitSource port: WorldQueryHitSource (Specs) and FakeHitSource; hidden "Simulated obstacle" demo control, labelled.
3. Lens via MCP: rising tone + "Something ahead" caption + label "Heads-up only. Keep your cane or guide dog." Also in voice-guide mode.
4. LEAF obstacle-heads-up: fake hit at 1.0 m → warning visible, label text visible; print time from hit to warning; second hit within 3 s → no second warning.
Run the Setup check "World Query in preview" and note it in NOTES.md. Stryker ≥ 80%. Run all LEAF. Commit. Report. Stop.
```

## A7. Better 3D + polish
```
Build step 8 (§ 5, § 6).
1. Item peeks: import the Kenney + Poly Pizza items that venue.json uses (≤ 5k tris, ≤ 2 materials, light colours), scale ≤ 20 cm, gentle spin. CC-BY authors in CREDITS.md.
2. Beacon, lift and step-free icons as flat 3D, route cyan + Pip orange + white palette, rim light, smooth fades, at most 2 things in view.
3. Hidden demo controls (Lift A out, simulated obstacle, offline, voice guide) on one small panel, hidden for clean takes.
4. LEAF assets-quality: every model under its tri/material limit (print each), all on floorY or anchored; total model size ≤ 8 MB.
5. Full run: npm test, full Stryker (save the HTML report screenshot to devpost/shots/), every LEAF scenario one at a time.
Commit "polish: … (LEAF N of N, mutation X%)". Report. Stop.
```

## A8. README "For judges" + proof pack
```
Write README.md in the winners' style (devpost/BUILD-PLAN.md § "Lead with one hero moment" and § 7):
1. Banner from devpost/shots/ + tagline (6-8 words, Maya's action).
2. Problem as a story: Maya, hands on the rims.
3. The hero in 3 screenshots (route, lift out, re-route).
4. "For judges" table: Design / Technical (CLAD + Lens Studio + MCP) / Innovation / Presentation → where each is answered.
5. Claim → Code → Test table: one row per done criterion and per add-on, measured number, code file, LEAF scenario.
6. How it was built: plan-lens briefs (v1 → v2), red→green commits, MCP-LOG call count, design-changes rounds, LEAF N of N, Vitest count, Stryker per file.
7. Honest limits ("logic proven" vs "feel unproven", demo data not from OSM, Specs-only labels).
8. Credits (OSM ODbL, models, code) and the disclosure line from AGENTS.md word for word.
Only numbers measured in this repo; missing ones = TODO, listed at the end. Don't push. Stop.
```

## Before every commit (one-liner)
```
Before you commit: npm test, npm run mutate (changed core files ≥ 80%), run all LEAF scenarios one at a time, add the MCP calls to devpost/MCP-LOG.md, and put LEAF N of N in the commit message.
```
