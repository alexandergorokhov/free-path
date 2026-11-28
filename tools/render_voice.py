# Owns: rendering every clip in Assets/Scripts/core/VoiceClips.ts to Assets/Audio/voice/<key>.wav with Kokoro (af_heart).  Talks to: kokoro-onnx (MIT), Kokoro-82M weights (Apache-2.0), VoiceClips.ts (read as text).  Must not: ship model weights in the repo, or touch anything outside Assets/Audio/voice/.
"""
Render the voice-clip manifest with Kokoro TTS.

Setup (once, outside the repo):
  py -3.11 -m venv <dir>/venv
  <dir>/venv/Scripts/python -m pip install kokoro-onnx==0.6.1
  download kokoro-v1.0.onnx and voices-v1.0.bin from
  https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 into <dir>/model

Run from the repo root:
  <dir>/venv/Scripts/python -I tools/render_voice.py --model <dir>/model [--only key1,key2] [--force]

Output: mono 16-bit PCM WAV, resampled 24 -> 22.05 kHz (keeps the set under 3 MB), leading/trailing silence trimmed (30 ms pad), peak-normalised to -1 dBFS.
"""
import argparse
import re
import sys
import wave
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "Assets" / "Scripts" / "core" / "VoiceClips.ts"
OUT_DIR = ROOT / "Assets" / "Audio" / "voice"
VOICE = "af_heart"
SPEED = 1.0
PAD_S = 0.03
SILENCE_DB = -42.0
PEAK_DB = -1.0
OUT_RATE = 22050


def read_manifest() -> list[tuple[str, str]]:
    """(key, text) pairs from the CLIP_TEXT object literal in VoiceClips.ts."""
    src = MANIFEST.read_text(encoding="utf-8")
    block = re.search(r"export const CLIP_TEXT = \{(.*?)\n\} as const;", src, re.S)
    if not block:
        sys.exit("CLIP_TEXT block not found in VoiceClips.ts")
    pairs = re.findall(r'^\s*([a-z][a-z0-9_]*): "([^"]+)",\s*$', block.group(1), re.M)
    if not pairs:
        sys.exit("no clips parsed from CLIP_TEXT")
    return pairs


def trim(audio: np.ndarray, rate: int) -> np.ndarray:
    level = 10 ** (SILENCE_DB / 20) * max(float(np.max(np.abs(audio))), 1e-9)
    loud = np.nonzero(np.abs(audio) > level)[0]
    if loud.size == 0:
        return audio
    pad = int(PAD_S * rate)
    return audio[max(0, loud[0] - pad) : min(audio.size, loud[-1] + pad + 1)]


def resample(audio: np.ndarray, rate: int, out_rate: int) -> np.ndarray:
    """Band-limited (FFT) resample; exact for these short clips."""
    if rate == out_rate:
        return audio
    n_out = int(round(audio.size * out_rate / rate))
    spec = np.fft.rfft(audio)
    keep = np.zeros(n_out // 2 + 1, dtype=spec.dtype)
    m = min(keep.size, spec.size)
    keep[:m] = spec[:m]
    return np.fft.irfft(keep, n_out) * (n_out / audio.size)


def write_wav(path: Path, audio: np.ndarray, rate: int) -> None:
    peak = max(float(np.max(np.abs(audio))), 1e-9)
    audio = audio * (10 ** (PEAK_DB / 20) / peak)
    pcm = np.clip(audio * 32767.0, -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm.tobytes())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, help="folder with kokoro-v1.0.onnx and voices-v1.0.bin")
    ap.add_argument("--only", default="", help="comma-separated keys to render")
    ap.add_argument("--force", action="store_true", help="re-render clips that already exist")
    args = ap.parse_args()

    model = Path(args.model)
    tts = Kokoro(str(model / "kokoro-v1.0.onnx"), str(model / "voices-v1.0.bin"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    only = {k for k in args.only.split(",") if k}
    clips = read_manifest()
    total = 0
    for key, text in clips:
        if only and key not in only:
            continue
        out = OUT_DIR / f"{key}.wav"
        if out.exists() and not args.force:
            total += out.stat().st_size
            continue
        audio, rate = tts.create(text, voice=VOICE, speed=SPEED, lang="en-us")
        audio = resample(trim(np.asarray(audio, dtype=np.float64), rate), rate, OUT_RATE)
        rate = OUT_RATE
        write_wav(out, audio, rate)
        size = out.stat().st_size
        total += size
        print(f"{key:24s} {audio.size / rate:5.2f}s {size / 1024:6.1f} KB  {text}")
    print(f"{len(clips)} clips in manifest, {total / 1024 / 1024:.2f} MB on disk")


if __name__ == "__main__":
    main()
