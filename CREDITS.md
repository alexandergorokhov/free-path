# Credits

Find Your Way Inside v2 is a new project started Nov 2026. It re-implements ideas from my Round 1 entry, Pathpal, with all new code written from scratch in a fresh Lens Studio project; no Round 1 code or assets were copied. Third-party open-source code (MIT/Apache) is credited in CREDITS.md.

## Code (MIT / Apache only)

Each adapted file keeps its original header and adds `// Adapted from <repo> (MIT)`. Licenses live in `third_party/<project>/LICENSE`.

| Our file | Adapted from | License | License file |
|---|---|---|---|
| `Assets/Scripts/core/VoiceMatch.ts` (`normalizeSpeech`, matcher rule) | [mukesh-Guntumadugu/AllergyLens](https://github.com/mukesh-Guntumadugu/AllergyLens) `Assets/Scripts/AllergyLensVoice.ts` @ f627ee1 | MIT | `third_party/allergylens/LICENSE` |
| `Assets/Scripts/VoiceListener.ts` (ASR / VoiceML wrapper) | same file, `VoiceListener` class @ f627ee1 | MIT | `third_party/allergylens/LICENSE` |
| `Assets/Scripts/core/Sentences.ts` (`splitSentences`), `Assets/Scripts/core/LlmPort.ts` (`CancelSource` / token) | [theBlackfish01/roomscript](https://github.com/theBlackfish01/roomscript) `Assets/Scripts/Engine/ai/Speech.ts`, `LlmPort.ts` (commit unknown; via our Round 1 inspection copy) | MIT | `third_party/roomscript/LICENSE` |

## Voice clips

`Assets/Audio/voice/*.wav` (80 lines) were rendered offline with **Kokoro-82M v1.0** (hexgrad, voice `af_heart`, Apache-2.0, `third_party/kokoro/LICENSE`) through **kokoro-onnx 0.6.1** (thewh1teagle, MIT, `third_party/kokoro-onnx/LICENSE`; tool only, none of its code ships). Script: `tools/render_voice.py`.

## 3D models

See [`Assets/models/CREDITS.md`](Assets/models/CREDITS.md) (CC0 and CC-BY 3.0/4.0; CC-BY authors must also appear in the Devpost text).

## Lens Studio packages

Spectacles Interaction Kit, Spectacles UI Kit, LEAF, Utilities, SnapDecorators: installed from the Lens Studio Asset Library under Snap's terms.

## Dev tooling

Vitest (MIT), StrykerJS (Apache-2.0), TypeScript (Apache-2.0). Node only, never shipped in the Lens.

## Demo video

| Asset | Source | License |
|---|---|---|
| Background music in `devpost/video/demo-tour.mp4` | Generated algorithmically (no samples) with the Lens Studio CLAD `build-music` engine | Apache-2.0 engine; generated audio is license-clean |
| Background music in `devpost/video/final-*.mp4` | Our own synth, `tools/make_music.py` (sine partials in numpy, no samples) | Own code; numpy is BSD-3-Clause (tool only) |
| Intro voice-over | Kokoro-82M `af_heart` (Apache-2.0) via kokoro-onnx (MIT), `tools/render_intro.py` | as the voice clips above |
| Pip's lines and the route chime in the video | The lens's own bundled clips (`Assets/Audio/voice/`, `Assets/GeneratedSFX/route_chime.wav`) mixed by `tools/cut_demo.py` (ffmpeg, LGPL, tool only) | as above |
