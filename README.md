# Find Your Way Inside v2

*Ask the mall anything, follow a friend to it, and get there your way.*

[![Find Your Way Inside: demo video](devpost/video/poster.png)](devpost/video/demo-tour.mp4)

An indoor guide for Snap Specs (Lens Studio 5.23.2). Scan the "You are here" sign, say where you want to go, and follow a route drawn on the floor with Pip, a small dog who walks ahead of you.

> Find Your Way Inside v2 is a new project started Nov 2026. It re-implements ideas from my Round 1 entry, Pathpal, with all new code written from scratch in a fresh Lens Studio project; no Round 1 code or assets were copied. Third-party open-source code (MIT/Apache) is credited in CREDITS.md.

## What it does

| Pillar | In the lens |
|---|---|
| 🛍 **Ask the mall** | "Does anyone sell umbrellas?" → an answer from store data (price, stock, deal marked *Sponsored*), a 3D peek of the item, and **Take me there**. Opening hours ("is Northwind open?"). Unknown stays unknown. |
| 🐶 **Pip, your companion** | A Shiba Inu that walks ~7 m ahead on the route line, waits for you at lifts and when you fall behind, does a trick when you arrive, and says short pre-recorded lines with captions. Chat with Pip (offline answers in this build; any LLM can plug into one port). Pip never decides routes or store facts. |
| ♿ **Get there your way** | Step-free routes (lifts and ramps only), live re-route when a lift is out of service, "ask staff" when there is no way. A voice-only guide for blind and low-vision users ("In 10 metres, turn left", clock-face corrections, pre-recorded clips). Obstacle heads-up: *"Heads-up only. Keep your cane or guide dog."* |

The route itself: a faint thread on the floor, bright chevrons for the next 3 m, an arrow when the next turn is out of view, ride notices for lifts, escalators, stairs and ramps, a distance pill (metres · floors · minutes), and an arrival card within 3 m.

## Honest labels

- **Speech-to-text and World Query hits are Specs-only.** The Lens Studio preview uses labelled stand-ins: a typed box instead of the mic and a "Fake obstacle" demo control (World Query hits are not wired yet).
- **Pip's chat answers are offline in this build** (canned, in Pip's voice, labelled "offline reply"). The LLM side is ready behind one port (`LlmPort`, 6 s deadline, cancel, FactGuard, HTTP-proxy request/response shaping), but no live adapter is connected: the Remote Service Gateway package from the Asset Library (v4) needs newer kits than this Lens Studio 5.23.2 project. Store answers never depend on an LLM.
- Floor height in the preview is a labelled stand-in (eyes − 1.5 m). Ride, Demo walk, Lift out and Fake obstacle are demo controls, labelled on the panel. The walking preview camera is a stand-in for really walking.
- Position comes from the scanned sign plus device tracking and can drift a few metres; the route re-plans when you are more than 4 m off it for 3 s.

## How it's built

- **AI never drives the core flow.** Routes, matching, store facts, answers and the voice guide are plain TypeScript in `Assets/Scripts/core/` (no Lens globals). The LLM only talks, and a store rephrase is checked by `FactGuard` (no invented stores, prices, stock or deals; otherwise the template answer is used).
- **Thin Lens layer.** Components in `Assets/Scripts/` only wire ports (camera, audio, ASR, LLM, UI).
- **Test first.** Every feature has a failing test committed before the code (`test(…): … [red]` then `feat(…)` in the git log).
- Every script starts with `// Owns: …  Talks to: …  Must not: …`.
- Built with CLAD and the Lens Studio MCP; each MCP action is logged in [`devpost/MCP-LOG.md`](devpost/MCP-LOG.md).

| Core module | What it owns |
|---|---|
| `RouteModel`, `MapValidator`, `TripFlow` | Map graph, Dijkstra, step-free filter, out-of-service nodes, trip steps |
| `RouteCursor`, `RouteShapes`, `PlanFrame`, `FloorLevel`, `ViewMath` | Progress on the route, thread and chevrons, plan↔world, floor height |
| `IntentRouter`, `VoiceMatch`, `KeepAlive` | Phrase → route / store / command / chat, echo guard, mic restarts |
| `CompanionPacer`, `CompanionAnim` | Where Pip walks and which animation plays |
| `CompanionChat`, `LlmPort`, `PipPrompt`, `OfflineAnswers`, `Sentences` | Chat with deadline, cancel, offline path, prompt cap |
| `StoreQuery`, `StoreHours`, `StoreTemplates`, `FactGuard`, `VenueValidator` | Store answers from data, opening hours, the guard |
| `CueScheduler`, `CuePhrases`, `ClockFace`, `VoiceClips`, `ObstacleDecider` | Voice-only guide and obstacle heads-up |
| `WalkCam`, `PreviewGrid` | Preview-only walking camera pose and floor grid (demo stand-in) |

## Tests

```
npm install
npm test            # Vitest, pure-TS core (Windows: npx.cmd vitest run)
npm run mutate      # StrykerJS mutation testing, break at 80 % (Windows: npx.cmd stryker run)
```

- **Unit tests:** 836 of 836 pass, **100 % coverage** of the core (statements, branches, functions, lines; `npm run coverage` fails below 100 %).
- **Mutation testing:** 98.29 % overall, every core module ≥ 92.8 % ([`devpost/STRYKER.md`](devpost/STRYKER.md)). Equivalent survivors are explained one per line in [`devpost/MUTANTS.md`](devpost/MUTANTS.md).
- **LEAF (in-lens) scenarios: 11 of 11 pass** in the Lens Studio preview (smoke, scan-mode-route, route-floor, route-ride-arrive, lift-out, typed-box-route, companion, chat, store-ask, voice-guide, demo-tour); see `Assets/Scripts/leaf/`.
- **Demo tour:** `demo-tour` plays the whole story in the preview in ~100 s (beat markers `[Tour] n.` in the log); captioned 1080p recording with a soft generated score (1:44): [`devpost/video/demo-tour.mp4`](devpost/video/demo-tour.mp4). During Demo walk the preview camera walks the route and looks down at it, the panel moves to the lower right, and a faint 1 m floor grid shows the walking (`DemoCamera`, `core/WalkCam`, `core/PreviewGrid`; preview only, on Specs you walk).
- **Adversarial review:** two independent reviewers read the core and the Lens layer; every real bug they found was fixed test-first (git log).
- No GitHub Actions: everything runs locally.

## Credits

Third-party code, voice clips (Kokoro-82M, Apache-2.0), 3D models (CC0 / CC-BY) and Lens Studio packages: see [`CREDITS.md`](CREDITS.md) and [`Assets/models/CREDITS.md`](Assets/models/CREDITS.md).
