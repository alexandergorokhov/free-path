# Credits

Find Your Way Inside v2 is a new project started Nov 2026. It re-implements ideas from my Round 1 entry, Pathpal, with all new code written from scratch in a fresh Lens Studio project; no Round 1 code or assets were copied. Third-party open-source code (MIT/Apache) is credited in CREDITS.md.

## Code (MIT / Apache only)

Each adapted file keeps its original header and adds `// Adapted from <repo> (MIT)`. Licenses live in `third_party/<project>/LICENSE`.

| Our file | Adapted from | License | License file |
|---|---|---|---|
| `Assets/Scripts/core/VoiceMatch.ts` (`normalizeSpeech`, matcher rule) | [mukesh-Guntumadugu/AllergyLens](https://github.com/mukesh-Guntumadugu/AllergyLens) `Assets/Scripts/AllergyLensVoice.ts` @ f627ee1 | MIT | `third_party/allergylens/LICENSE` |
| `Assets/Scripts/VoiceListener.ts` (ASR / VoiceML wrapper) | same file, `VoiceListener` class @ f627ee1 | MIT | `third_party/allergylens/LICENSE` |

## 3D models

See [`Assets/models/CREDITS.md`](Assets/models/CREDITS.md) (CC0 and CC-BY 3.0/4.0; CC-BY authors must also appear in the Devpost text).

## Lens Studio packages

Spectacles Interaction Kit, Spectacles UI Kit, LEAF, Utilities, SnapDecorators: installed from the Lens Studio Asset Library under Snap's terms.

## Dev tooling

Vitest (MIT), StrykerJS (Apache-2.0), TypeScript (Apache-2.0). Node only, never shipped in the Lens.
