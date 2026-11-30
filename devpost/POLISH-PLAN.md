# Demo video polish plan (next iteration)

Current video: `devpost/video/demo-tour.mp4`, 1080p, 1:44 (title card, 8 captioned beats, preview label, fades, generated score, end card). Poster: `devpost/video/poster.png`. All 11 LEAF scenarios pass; 836 unit tests, 100 % core coverage.

## 1. Pip's voice and the chimes in the video (biggest win)
- Done: `VoiceOut` prints `[Audio] clip <name>` and `TripController.playChime` prints `[Audio] chime` when they start (log only).
- Next: from a take's log, list each `[Audio]` line's time relative to the recording start. Mix `Assets/Audio/voice/<name>.wav` and `Assets/GeneratedSFX/route_chime.wav` in at those times (ffmpeg `adelay` + `amix`), with the music ducked about 6 dB under the voice (`sidechaincompress`).
- Check: listen to the whole mix once; voice lines must match the on-screen caption bubbles.
- The first take with these log lines (raw8) is NOT usable: the window capture froze on the start screen (another window covered Lens Studio). Re-record; keep Lens Studio un-minimized and on top for the whole take, and check one mid-tour frame before cutting.

## 2. Re-cut from the final code
- Re-record on the final code (raw8 failed, see above) so the video matches what ships.
- Same pipeline as now: trim from the first frame after the LEAF overlay is hidden to the end of beat 8's pause; caption times = beat markers in the log + pause.
- Script the cut (a small `tools/cut_demo.py` that reads the log and writes the ffmpeg filter) instead of hand-computing times, so each re-take takes minutes.

## 2b. Small bug seen in the raw8 log
- A fresh destination after arriving ("Take me to the cafe", "Where's the toilet") plays `pip_new_way` ("new way", the re-route line) instead of `pip_lets_go`. Only a lift-out or off-route re-plan should say "new way". Fix test-first (the choice of line belongs in core), then re-check the log.
- The raw8 run's log (beat markers, `[Trip]`, `[Audio]` lines) is saved in `.claude/tmp/raw8-log.txt` (gitignored); it shows the timing pattern even though its video failed.

## 3. Picture
- Pip's speech bubble: check it is readable at 1080p; if not, enlarge the caption in `CompanionView` for the preview only.
- Beat 4 ("Upstairs to the café") is short (about 6 s); hold it 2 s longer in `DemoTourScenario`.
- Beat 7 (ride the lift) shows an empty view while riding; hold on arrival 2 s longer instead.
- Consider a light zoom-in (ffmpeg `zoompan`, about 1.1x) on the Specs view during the store answer and the lift-out re-route, so the panel text reads.

## 4. Story beats the video does not show yet
- Hours question ("Is Northwind open?") as a 5 s mini-beat after the umbrella answer.
- "Lift out" when there is no other way: "ask staff" message (lift-out scenario covers it; the tour does not).
- Keep the total under 2:30 (limit 3:00).

## 5. Packaging
- A 30 s cut-down (hero: lift out, re-route, Pip) for social / Devpost thumbnail video.
- Export a GIF (about 8 s, 720p) of Pip walking the route for the README.
- Re-check the README hero image link and the CREDITS row for the music.

## Recording notes (what worked)
- Bring Lens Studio forward and un-minimize it (it pauses a hidden preview).
- Recording layout: `.claude/tmp/layout-record.yaml` via `IDockManager.read`; restore `layout-saved.yaml` after.
- Start ffmpeg (gdigrab on the window title) before `run_leaf_scenario`; trim by log timestamps.
- Specs view crop in the recording layout: `crop=480:544:550:124` of the 1600x828 window.
