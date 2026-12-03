# Owns: rendering the video intro voice-over (devpost/video/script.json "intro" lines) to devpost/video/intro/NN.wav with Kokoro (af_heart, the same voice as Pip).  Talks to: kokoro-onnx (MIT), Kokoro-82M weights (Apache-2.0), script.json (read).  Must not: ship model weights in the repo, or write outside devpost/video/intro/.
"""
Setup: the same Kokoro venv and model folder as tools/render_voice.py.

Run from the repo root:
  <dir>/venv/Scripts/python -I tools/render_intro.py --model <dir>/model

Output: mono 16-bit PCM WAV at 24 kHz, one per intro line, silence trimmed (30 ms pad), peak -1 dBFS.
"""
import argparse
import json
import wave
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
SCRIPT = ROOT / "devpost" / "video" / "script.json"
OUT_DIR = ROOT / "devpost" / "video" / "intro"
VOICE = "af_heart"
SPEED = 1.05
PAD_S = 0.03


def trim(x: np.ndarray, sr: int) -> np.ndarray:
    loud = np.nonzero(np.abs(x) > 0.01)[0]
    if loud.size == 0:
        return x
    pad = int(PAD_S * sr)
    return x[max(0, loud[0] - pad): min(len(x), loud[-1] + pad)]


def write(path: Path, x: np.ndarray, sr: int) -> None:
    peak = float(np.max(np.abs(x))) or 1.0
    pcm = np.clip(x / peak * 10 ** (-1 / 20), -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((pcm * 32767).astype("<i2").tobytes())


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True, type=Path)
    args = ap.parse_args()
    lines = json.loads(SCRIPT.read_text(encoding="utf-8"))["intro"]
    tts = Kokoro(str(args.model / "kokoro-v1.0.onnx"), str(args.model / "voices-v1.0.bin"))
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for i, line in enumerate(lines):
        samples, sr = tts.create(line["say"], voice=VOICE, speed=SPEED, lang="en-us")
        x = trim(np.asarray(samples, dtype=np.float32), sr)
        out = OUT_DIR / f"{i:02d}.wav"
        write(out, x, sr)
        print(f"{out.name}  {len(x) / sr:.2f} s  {line['say']}")


if __name__ == "__main__":
    main()
