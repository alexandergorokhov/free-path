# Demo polish plan, round 2 (Alex's notes, Nov 30)

Feedback on the 1:44 video:
- It looks half-done: the "mall" is just a grid, with no stores.
- The 3D Pip and the floor arrows are good; keep them.
- The music is sinister and scary.
- The Specs view sits in half the screen; it should be the main focus, full screen.
- Add a short introduction: what the lens is and who it is for.

Rules that still apply: TDD for any logic (in `core/`, tested); preview-only stand-ins are labelled and never run on Specs; models are CC0/CC-BY and credited; total video under 3:00 (aim for 2:15-2:30).

## A. A real-looking mall (preview stand-in)
1. **Mall shell from the map, in core (TDD).** A new `core/MallLayout.ts` turns `demoMall` into simple shapes in plan metres:
   - corridor floor strips along walk edges (about 3 m wide);
   - storefront boxes at each `shop`/`place` node, set back from the corridor, with the door facing it;
   - lift shafts, the escalator and stairs at their nodes, and the information desk.
   Tests check that shapes sit on the right floor, doors face their corridor, and nothing overlaps the route line.
2. **Lens wiring (`MallView.ts`, preview only, like `DemoCamera`).**
   - Builds the shapes with MeshBuilder. Light colours only: Specs is an additive display, where dark renders see-through.
   - Each store gets its name sign (the same names as the store data: Northwind Outdoor, Page Turner Books, Golden Crust Bakery and so on).
   - Only the current floor is shown, and the view switches after a ride.
   - Labelled "Mall mock-up (preview only)".
3. **Props from CC0 packs** (Kenney: Furniture Kit, City Kit Commercial; Quaternius), placed by `MallLayout`: benches, plants, a shop counter or shelf per store, the café tables, and lift doors.
   - Low poly, fitted to size like `ItemPeek` does.
   - Credited in `Assets/models/CREDITS.md`.
4. Check with LEAF (a `mall-view` scenario): the shell exists, shows the right floor after a ride, and is hidden on device.

## B. Full-screen presentation
1. **Try a wide preview render** for recording, so the lens view fills 16:9:
   - set the Preview device to a wide or no-device mode with `PreviewPanelTool setConfig deviceCategory`;
   - re-run all 11 LEAF scenarios in that mode before trusting it.
   - If it is honest and works, the main shots are full screen, with a small "Lens Studio preview render" label.
2. **Fallback if the wide mode breaks the Specs UI:** scale the Specs view to full height and fill the sides with a soft blurred copy of the same frame. Captions become lower thirds over the picture, not a side column.
3. Captions as short lower thirds (one line plus one smaller line), beat numbers dropped.

## C. Introduction (about 15-20 s, before the demo)
- Voice-over and captions, recorded with the same Kokoro voice pipeline as Pip (`tools/render_voice.py`, Apache-2.0).
- Who it is for:
  - wheelchair users, and parents with strollers, who need step-free routes;
  - blind and low-vision visitors;
  - anyone lost in a big mall.
- The problem: phone maps need a free hand and a look down.
- What it does (3 pillars): ask the mall, follow Pip, get there your way.
- Then: "Here's how it works", and the demo.
- End card: the same as now (test-first numbers), plus "Specs-only parts are simulated in the preview".

## D. Sound
1. **New music:** bright and warm, in a major key.
   - piano with nylon guitar or music box, about 96 BPM;
   - no detuned pads and no sub bass, which made it eerie;
   - quieter under the voice.
   - Render 3 short candidates; Alex picks one.
2. **Pip's voice and the chimes, in sync** (from round 1):
   - the lens now logs `[Audio] clip <name>` and `[Audio] chime`;
   - mix those exact WAVs in at the logged times, with the music ducked under voice.
3. **Fix test-first:** a new destination after arriving says "new way" instead of "let's go".

## E. Pacing and story
- Hold beat 4 (the café) and the arrival after the lift about 2 s longer.
- Add the opening-hours question ("Is Northwind open?") as a short beat.
- Optional: the "ask staff" case when there is no step-free way.
- Pip's speech bubble must be readable in the final frame size.

## F. Let Alex play with it now, and later without LEAF
- Already possible in the Lens Studio Preview (see "How to play" below).
- Add a preview-only **"Auto tour"** button on the panel that plays the same story as `demo-tour`, so the demo runs without the LEAF panel.
  - Its logic goes in core (tested).
  - The LEAF `demo-tour` stays as the test.

## G. Recording pipeline (make re-takes cheap)
- `tools/cut_demo.py`: reads the Lens Studio log (beat markers, `[Audio]` lines) and the recording start time. It writes the ffmpeg cut, the captions and the audio mix in one go.
- Keep Lens Studio un-minimized and on top for the whole take, and check one mid-tour frame before cutting. The last take froze because another window covered it.

## Order
1. D3 bug (small, TDD)
2. A1-A4 mall (A1, A2 and A4 done Dec 1: `MallLayout`, `MallMesh`, `MallViewState`, `MallView`, LEAF `mall-view`; A3 props done Dec 2: they show after the scale fix). Dec 2 look pass: square, see-through glass panels and captions (`GlassStyle`, LEAF `glass-look`); the menu stays away on arrival. Dec 2 round 2 (two fresh reviews applied): frosted tint that shows on the additive display; shop sign bands coloured by store type and walls shaded; docked strip smaller, keeps its status line; open menu centred at 72 cm (it overflowed the Specs view); item peek fitted by core `ItemFit` (was 3-5x off) and spinning in place over the place buttons; LEAF `ask-look`; 15 of 15 LEAF pass
3. B1/B2 full screen (Dec 3: B2. The Specs view is recorded at full height, 936 x 1070 px from the 4K monitor, over a soft blurred copy of itself; lower thirds over the picture's bottom-left; a small "preview render" label)
4. E pacing (Dec 3: "Is Northwind open?" beat after the scan; café and arrival beats +2 s; tour 106 s)
5. Record (Dec 3: ffmpeg gdigrab of the Preview panel while LEAF demo-tour runs; record 200 s, the LEAF reload takes about 45 s before the run)
6. C intro and D1/D2 sound (Dec 3: `devpost/video/script.json` holds every word; `tools/render_intro.py` renders the intro voice with Kokoro; `tools/make_music.py` makes 3 warm candidates a/b/c in `devpost/video/music/`. Alex picks one)
7. G script (Dec 3: `tools/cut_demo.py` cuts intro + tour + end card and mixes the voice, Pip's clips and the chime at their logged times, music ducked)
8. Final cut (`devpost/video/final.mp4`, about 2:10) (Dec 3: `tools/cut_demo.py` makes `final-a/b/c.mp4`, 2:11, -16 LUFS, one per music candidate; Alex picks, then copy to `final.mp4`)
9. F auto-tour button (Dec 3: done. "▶ Auto tour (preview)" under the sign, editor only; core `AutoTour.ts` (Stryker 96.6%) + `AutoTourDriver.ts`; LEAF auto-tour passes)
10. Fresh review, all LEAF, push (Dec 3: 16 of 16 LEAF passed; pushed b5e4fbd)

## Round 3: Alex's review of the cuts (Dec 3), for the next run

Music: **b and c are both OK** (`devpost/video/final-b.mp4`, `final-c.mp4`). Pick one at the final cut, after round 3 is re-recorded.

"The preview is no good." To fix, in order:
1. **The path line disappears.** The line to follow must stay visible for the whole walk, every floor, up to the door. Find out why it vanishes (walked-past trimming? floor switch? the strip or the mall drawing over it?) and add a LEAF check that it is drawn every step until arrival.
2. **It doesn't feel like going anywhere.** Now you walk about 3 m and arrive on an empty square. Routes must be real trips through the mall: longer corridors, turns, and floor changes. Every destination needs a model you can recognise: a coffee shop (counter, cups, tables), a restroom (door, sign), stairs, a lift (cab and doors), an escalator, and the shops. Use the CC0/CC-BY models (credited in `Assets/models/CREDITS.md`) or build them.
3. **Remove the beep (route chime) on arrival.** Arrival is shown, not beeped. Pip's spoken line is enough.
4. **Hide the menu once walking starts.** Bring it back by voice ("menu", "show menu", "options") or the small strip. Nothing should cover the path while walking.
5. **Make the mall look like a mall.** Look at the Round 1 Pathpal preview (`Lens/first-step/first-step`) for ideas only, never copy files, code, scenes or models (rule 1). Aim for real storefronts, signage, lighting and depth, so the trip reads at a glance.
6. **Video (Alex):** the intro explaining the situation is too long. Make it **10 s at most**. The core of the video is **how the app works**. Pay attention to it: show the whole tour, never trim it to save time, give each beat enough time, and add a caption that explains what the lens is doing and why. No arrival beep in the mix. (Tooling is ready: `script.json` has a 3-line intro, `cut_demo.py` leaves the chime out unless `--chime`. Do the real pass at the re-record.)
7. Then re-record demo-tour and the Auto tour, re-cut with music b or c, run all LEAF and the full review again.

### Round 3b: Alex's notes on the video (Dec 5)
- **Choosing the destination takes ~15 s.** Just pick or dictate one and go.
- **The menu covers the view.** Move it to the right side of the view so the person still sees what is ahead, and make it more transparent.
- **The line still disappears when following the dog (Pip).** (= item 1, still open.)
- **The venue doesn't look like a shopping mall:** no stores. (= items 2 and 5, still open.)

Decisions (Alex, Dec 5):
- First trip = one dictated line ("Take me to Northwind"), the route starts at once. Store questions move later as a short side beat, or go.
- Menu hides when walking starts; "menu" or the strip brings it back on the **right side**, more transparent.
- Storefronts are **built in code** (glass fronts, lit name signs, awnings, shelves/products, café counter and tables). No downloads.
- No screenshot checkpoint: fix everything, re-record, re-cut (music b or c), then show the new video.
- Then iterate at least 4 times with an adversarial review by fresh agents (code and video), up to 3 agents at once.

Status (Dec 6): line fixed (DrawOrder), tour starts with "Take me to Northwind", menu on the right and more see-through, mall storefronts/lights/benches/wall shopfronts done.

Status (Dec 6, afternoon): four review rounds of the code and three of the video (fresh agents) applied: sign stand-in hides while a route runs, the lift shaft you stand in drops its glass, bigger shop signs, café walk starts at once, Stryker 91-100% on the changed core files. raw15 recorded (window only) and cut: `final-b.mp4` / `final-c.mp4`, 1:50 (intro 9.9 s, tour 94 s, end 6 s), -16 LUFS.
Open (from the round-4 video review, need a re-record): camera parks for 5-10 s in a few beats (looking away from Pip, "look left"), the voice-only beat does not show voice-only clearly, the umbrella deal shows twice (chip and answer text). Lens Studio hung during the LEAF re-run (mall-view, 14:00).

## How to play with it now (Lens Studio Preview)
Use the mouse in the Preview panel; the Specs device simulation is on.
1. Click **QR** on the "You are here" sign (this stands in for scanning it).
2. Pick **Walk** or **Step-free**.
3. Click a place (Coffee, Restroom, Store), or type in the box at the bottom and press Go. Try:
   - "Does anyone sell umbrellas?", then **Take me there**
   - "Take me to the cafe"
   - "Is Northwind open?"
   - "Pip, tell me a joke"
   - "stop"
4. **Demo walk** walks you along the route (the camera walks, and Pip goes ahead). **Ride** takes the lift when you reach it.
5. **Lift out** closes the next lift (the route changes). **Voice guide** switches to voice-only, and **Fake obstacle** triggers the heads-up.
6. To watch the whole story: open the LEAF panel and run `demo-tour`.

### Round 3c: Alex's notes (Dec 6-7), done
- Giant chair: Kenney's "bench" is a chair-shaped seat; it was stretched to 1.4 m tall. Benches now 0.82 m, chairs 0.7 m (tests on fitted heights).
- "Lift ahead" said at most twice per lift; the panel line no longer counts down every frame.
- Reroute says why: "Lift out of service. Hmm, let's try another way."
- Lifts carry a "Lift · to floor N" sign at shop-sign height.
- Umbrella deal shown once (the chip, with "Sponsored").
- Video: tour fills the 16:9 frame (preview maximized, Specs view 1282 x 1664 px, centre band), captions at the top, music c. `devpost/video/final.mp4`, 1:51, -16 LUFS.
- Known left: in a few beats the demo camera parks for several seconds looking away from Pip; the lift approach is tinted by the lift glass; the voice-only beat shows little on screen.
