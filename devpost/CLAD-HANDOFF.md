# CLAD hand-off: Find Your Way Inside v2

For a local Claude Code session on Alex's PC with **CLAD + the Lens Studio MCP**. Self-contained; details live in `devpost/BUILD-PLAN.md` (read it first, sections referenced below as §).

## Goal
Build **Find Your Way Inside v2** for Round 2 of *Learn AR with SPECS* (Devpost). An indoor guide on Snap Specs with a companion (robot/dog) and three pillars:
- 🛍 **Commercial:** ask a store "do you have X?" without walking in, deals, "take me there".
- 🐶 **Fun:** talk freely to the companion (any LLM, 6 s timeout, offline answers).
- ♿ **Accessibility:** step-free routes, voice-only guide for blind users, obstacle heads-up.

No dates: work in the order below. Hero (Maya, step-free, live lift-out re-route) comes first; the current prompts are in `devpost/CLAD-PROMPTS.md`.

## Paths
| What | Path |
|---|---|
| **v2 project (work here)** | `C:\Sasha\Projects\Lens\find-your-way-inside-v2` |
| Plan | `...\find-your-way-inside-v2\devpost\BUILD-PLAN.md` |
| Old Pathpal (behaviour reference only) | `C:\Sasha\Projects\Lens\first-step\first-step` |
| Third-party code to adapt | `C:\Sasha\Projects\Lens\inspect\_extracted\scripts\` (see its `README.md` for source + license) |
| Third-party models | `C:\Sasha\Projects\Lens\inspect\_extracted\models\` (see its `README.md`) |

## Rules (non-negotiable)
1. **New code only.** Old Pathpal = read for *what it does*, then write tests and new code. Never copy files, code, scenes, prefabs or GLBs from it.
2. **Third-party reuse: MIT or Apache only.** Keep the original header, add `// Adapted from <repo> (MIT)`, put the license in `third_party/<project>/LICENSE`, add a row to `CREDITS.md`. **load-walk has no license: do not copy it** (use allergylens `VoiceListener`).
3. **TDD gate (BUILD-PLAN "TDD gate").** Commit the failing test (`test(x): … [red]`) before the code. Logic in `Assets/Scripts/core/` (no Lens/Node globals), tests in `tests/` at root (never under `Assets/`). Lens components only wire ports. LEAF for Lens behaviour. Stryker ≥ 80% on changed core files.
4. **AI never drives the core flow.** Routes, matching, store facts = plain TS. LLM only talks.
5. **Every script starts with** `// Owns: …  Talks to: …  Must not: …`
6. **No GitHub Actions** (budget). All tests, LEAF and Stryker run locally.
7. **Lens Studio MCP:** use only the MCP tools loaded from this folder. Never call the MCP by direct HTTP (localhost + token). Avoid `PreviewInteractTool` (it once auto-installed packages and broke the build). If the MCP is missing, stop and tell Alex.
8. **Honest labels:** ASR, Remote Service Gateway (LLM) and camera are Specs-only. Preview uses labelled stand-ins (typed box, canned answers).
9. **Disclosure** (goes in README + Devpost), keep as is:
   > *Find Your Way Inside v2 is a new project started Nov 2026. It re-implements ideas from my Round 1 entry, Pathpal, with all new code written from scratch in a fresh Lens Studio project; no Round 1 code or assets were copied. Third-party open-source code (MIT/Apache) is credited in CREDITS.md.*
10. Don't post, submit or register anything for Alex. Commit locally; push only when Alex says.

## PC tips
- Open the v2 project in **Lens Studio 5.23.2 first**, then start Claude **in the v2 folder** so `.mcp.json` loads. Check with `/mcp`.
- PowerShell: use `npx.cmd` (not `npx`), e.g. `npx.cmd stryker run`.
- Lens Studio preview resets about every 50 min: run LEAF in short batches.
- No CI: before each commit run `npm test`, then the LEAF scenarios for what changed.

## Build order and definition of done

| Step | Work (§ in BUILD-PLAN) | Done when |
|---|---|---|
| **0. Setup** | Alex creates the fresh 5.23.2 Specs project. **Run plan-lens** (skill pack) so `devpost/` has its generated docs (Stage 1 rule). Add Vitest + Stryker (§ 6 config), `Assets/Scripts/core/`, `tests/`, `third_party/`, `CREDITS.md`, `AGENTS.md`, `devpost/MCP-LOG.md`, `devpost/MUTANTS.md`, LEAF index. Setup checks. | plan-lens docs in `devpost/` · `npm test` runs 1 test (`core-is-pure`) · `npm run mutate` runs and **fails on a deliberately weak test** (proves `break: 80` works), then passes · Lens compiles with tests at root · LEAF smoke passes · `/mcp` shows Lens Studio · setup-check answers in `devpost/NOTES.md` · first commit. |
| **1. Baseline B1–B3** | Map JSON graph + validator, Walk/Step-Free, Dijkstra, scan-sign start (§ Baseline) | **Gate** + tests: shortest path, step-free never uses stairs/escalators, unreachable → "ask staff", validator rejects bad map. LEAF: scan → mode picked → route exists. Stryker ≥ 80% `RouteModel`, `MapValidator`. |
| **2. Floor route + B4, B6, B7** | FloorLevel → thread → chevrons (3 m) → off-view arrow; re-route, lift out, floors, ride buttons, arrival card (§ 1a) | **Gate** + tests: `RouteCursor` slice / next turn / off-route > 4 m for 3 s (fake clock), lift-out re-route. Stryker ≥ 80% `RouteCursor`. LEAF: thread hidden until floor found, chevrons ≤ 3 m, arrow only when turn out of view, arrival within 3 m. |
| **3. Voice in** | allergylens `VoiceListener`, `matchByVoice` with aliases, `IntentRouter`, typed box (§ 1b). B5 multi-stop = stretch | **Gate** + tests: matcher (aliases, typos), each intent, echo guard, keepAlive give-up. Stryker ≥ 80% `IntentRouter`, `matchByVoice`. LEAF: typed box → route. |
| **4. Companion B8–B9 + model** | Companion 7 m ahead, waits at lifts / if you lag, no wall cutting; voice lines + caption; robot/dog import, 6 anims (§ 1c, § 5) | **Gate** + tests: lead distance, wait rules (pure `CompanionPacer`). Stryker ≥ 80%. LEAF: companion on floorY with all anim clips. Model meets quality bar or timebox → fallback. |
| **5. Commercial** | `venue.json` (12 stores), `StoreQuery`, `FactGuard`, template answers, deals, item peeks (§ 2). B10 = stretch | **Gate** + tests: found / not found / out of stock / who sells / open now / invented store or price rejected; venue validator. Stryker ≥ 80% `StoreQuery`, `FactGuard`, `VenueValidator`. LEAF: ask → answer card + item peek + "Take me there" routes. |
| **6. Fun** | `LlmPort` + Gemini/OpenAI RSG + HTTP proxy adapters, 6 s deadline, offline answers, persona, anims tied to chat (§ 3) | **Gate** + tests (fake `LlmPort` + fake timers): deadline, cancel, offline path, prompt cap, route questions never reach the LLM. Stryker ≥ 80% `CompanionChat`. Preview shows canned answer + "Live on Specs" chip. |
| **7. Accessibility** | Step-free + lift re-route, voice-only guide (clips). Stretch: spatial tick, B11, obstacle heads-up via `HitSource` (§ 4) | **Gate** + tests: cue scheduler, clock-face, `clips-complete`, `ObstacleDecider` (fake hits). Stryker ≥ 80%. LEAF: voice guide plays turn cues; fake hit triggers heads-up + label "Heads-up only. Keep your cane or guide dog." |
| **8. Polish** | Kokoro voice clips, demo controls, ≤ 2 things in view, Stryker ≥ 80% on core (§ 6) | All LEAF pass ("N of N"), `npm test` green, full Stryker ≥ 80% per module (report saved), every survivor tested or in `MUTANTS.md`, CREDITS complete. |
| **9. Freeze** | README with disclosure, credits, test + mutation claims, demo story (§ 7), `MCP-LOG.md`, repo public | Alex reviews; nothing new after this. |

Checkpoint after step 4: scan → route → companion works in preview, else cut all Stretch (BUILD-PLAN § Review). Cut order if late: Stretch → robot (keep dog) → item peeks beyond 6 → spoken LLM replies. Never cut the gate. Extras only after step 9 is ready: seated play → map builder → my-flight gate change → A* → Peek ahead.

## First prompt to paste

```
Read devpost/CLAD-HANDOFF.md and devpost/BUILD-PLAN.md fully. Follow the Rules section exactly.
Confirm /mcp shows the Lens Studio MCP; if not, stop and tell me.
Then do Step 0 only: run plan-lens for this idea (keep its devpost/ output), set up Vitest + Stryker
(BUILD-PLAN § 6), Assets/Scripts/core/, tests/, third_party/, CREDITS.md, AGENTS.md (copy the Rules
section), MCP-LOG.md, MUTANTS.md, one LEAF smoke scenario. Prove the Stryker gate fails on a weak
test, then passes. Run the Setup checks (BUILD-PLAN § Setup checks) and write the answers
to devpost/NOTES.md. Show me the results and the Step 0 "done when" checklist before Step 1.
```

After each step: show the "done when" checklist with ✅/❌, the red→green commit pair, the Stryker score, and add a line to `devpost/MCP-LOG.md` for each MCP action. Commit locally, wait for Alex's go before the next step.
