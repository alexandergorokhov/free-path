## Inspiration
Picture someone pushing a wheelchair into a big mall with both hands on the rims. To use a phone map they have to stop, take a hand off the wheel, look down and turn a flat map into the real building. Then they find out the lift is broken. My Round 1 entry, **Pathpal**, drew a step-free route on the floor. For Round 2 I wanted the whole trip, from "where can I buy an umbrella?" to standing at the shop, to happen hands-free and eyes-up on Specs.

## What it does
- **Ask the mall:** "Does anyone sell umbrellas?" The answer comes from store data (price, stock, and any deal marked *Sponsored*), then you pinch **Take me there**. Unknown stays unknown.
- **Pip, your companion:** a Shiba Inu walks about 7 m ahead of you on the route line. Pip waits at lifts and when you fall behind, and does a trick when you arrive.
- **Get there your way:** step-free routes (lifts and ramps only), and a live re-route when a lift goes out of service. There's also a voice-only guide for blind and low-vision users ("In 10 metres, turn left") and an obstacle heads-up.
- **The route:** a faint thread on the floor with bright chevrons for the next 3 m, an arrow when the next turn is out of view, a distance pill (metres · floors · minutes) and an arrival card.

## How we built it
- **A new Lens Studio 5.23.2 project from scratch.** It reuses the idea from Round 1 but no code or assets.
- **CLAD and the Lens Studio MCP did the editor work.** That covered compiling, building the scene, materials, installing packages, screenshots and LEAF runs. Every MCP action is logged in `devpost/MCP-LOG.md`.
- **The core is plain TypeScript.** Routing (Dijkstra with a step-free filter and out-of-service nodes), voice matching, store answers, the voice guide and Pip's pacing are all in `Assets/Scripts/core/` with no Lens globals. The Lens layer only wires up the camera, audio, UI and ports.
- **AI never drives the core flow.** Routes and store facts are deterministic. If a language model ever rephrases a store answer, `FactGuard` checks it and rejects any invented store, price, stock or deal, falling back to the template.
- **Tests come first.** Each feature starts with a failing test commit (`[red]`), then the code. There are 836 unit tests with 100% coverage of the core, a 98.29% StrykerJS mutation score, and 11 LEAF scenarios that pass inside the Lens Studio preview.
- **Off-route rule:** the route re-plans when you are \\( d > 4\,\text{m} \\) off the line for \\( t > 3\,\text{s} \\), because device tracking can drift a few metres.

## Challenges we ran into
- **Package versions:** LEAF 4.0.0 needs InteractionKit 4, but the 5.23.2 template ships SIK 2.0.0. I swapped to LEAF 2.0.2. Renaming a package while the editor was open left Lens Studio spinning until a restart.
- **No live LLM in this build:** the Remote Service Gateway v4 package needs newer kits than this project has, and installing it broke the whole compile. Pip's chat runs on labelled offline answers behind one `LlmPort`, which is ready for an adapter.
- **Specs-only features in a preview video:** starting ASR crashes the 5.23.2 preview, and World Query can't hit virtual objects. The preview uses clearly labelled stand-ins instead: a typed box, a "Fake obstacle" control, and floor height = eyes − 1.5 m.
- **Making it look good:** UI Kit `FlexLayout` kept the height of hidden sections, and the glass lift shaft turned the lift scene into a blue wash. There were also z-fighting shopfronts and a giant chair. Each one got a test and then a fix.

## What we learned
- On an additive display, bright on clear wins. Less on screen is better too: the line plus one pill.
- Keeping the logic out of the engine pays off, because 836 tests run in seconds without Lens Studio.
- Being honest in the preview is better than faking it: every stand-in is labelled on screen.
- CLAD is strongest when the agent can close the loop: compile, run LEAF, take a screenshot, fix.

## What's next
Test on real Specs with speech-to-text and World Query hits, connect a live LLM through the existing port, and try it with real wheelchair users and venue store data.
