# Owns: synthesising the demo video's background music candidates (bright, warm, major key, about 96 BPM: piano, nylon-style pluck, music box) to devpost/video/music/<name>.wav.  Talks to: numpy only (all sound made from sine partials; no samples, no third-party audio).  Must not: use detuned pads or sub bass (round-1 music sounded eerie), or write outside devpost/video/music/.
"""
Run from the repo root:  python -I tools/make_music.py [--seconds 170]
Writes a.wav, b.wav, c.wav (44.1 kHz stereo 16-bit). Alex picks one; tools/cut_demo.py takes it with --music.
"""
import argparse
import wave
from pathlib import Path

import numpy as np

SR = 44100
ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "devpost" / "video" / "music"
NOTE = {"C": 0, "C#": 1, "D": 2, "D#": 3, "E": 4, "F": 5, "F#": 6, "G": 7, "G#": 8, "A": 9, "A#": 10, "B": 11}
MAJOR = [0, 2, 4, 5, 7, 9, 11]


def hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def tone(f: float, dur: float, partials, decay: float, attack: float = 0.004) -> np.ndarray:
    """Sum of sine partials (ratio, gain, decay multiplier), each fading exponentially; soft attack and release."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for ratio, gain, dk in partials:
        if f * ratio > SR / 2.2:
            continue
        x += gain * np.sin(2 * np.pi * f * ratio * t) * np.exp(-t * decay * dk)
    env = np.minimum(1, t / attack)
    rel = int(0.05 * SR)
    env[-rel:] *= np.linspace(1, 0, rel)
    return x * env


def piano(f, dur):
    return tone(f, dur, [(1, 1, 1), (2.0, 0.5, 1.6), (3.0, 0.22, 2.2), (4.01, 0.12, 3), (5.02, 0.06, 4)], decay=1.6, attack=0.006)


def pluck(f, dur):
    # Nylon-ish: bright start that mellows fast (higher partials die quicker).
    return tone(f, dur, [(1, 1, 1), (2, 0.6, 2.5), (3, 0.35, 4), (4, 0.2, 6), (5, 0.12, 8), (6, 0.07, 10)], decay=2.2, attack=0.002)


def musicbox(f, dur):
    return tone(f, dur, [(1, 1, 1), (2.76, 0.18, 2.5), (5.4, 0.08, 4), (4.0, 0.12, 2)], decay=2.8, attack=0.001)


def scale_note(key: int, degree: int, octave: int) -> int:
    o, d = divmod(degree, 7)
    return 12 * (octave + o + 1) + key + MAJOR[d]


def chord(key: int, root_degree: int, octave: int):
    return [scale_note(key, root_degree + k, octave) for k in (0, 2, 4)]


def reverb(x: np.ndarray, seconds=1.6, mix=0.22, seed=3) -> np.ndarray:
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 4.5)
    ir[: int(0.012 * SR)] = 0
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    wet = np.fft.irfft(np.fft.rfft(x, size) * np.fft.rfft(ir, size), size)[: len(x)]
    wet *= np.max(np.abs(x)) / (np.max(np.abs(wet)) or 1)
    return (1 - mix) * x + mix * wet


def render(spec: dict, seconds: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    bpm, key, prog = spec["bpm"], NOTE[spec["key"]], spec["prog"]
    beat = 60 / bpm
    bar = 4 * beat
    total = int(seconds * SR)
    left = np.zeros(total + SR * 3)
    right = np.zeros_like(left)

    def add(sig, start_s, gain, pan):
        i = int(start_s * SR)
        j = min(len(left), i + len(sig))
        left[i:j] += sig[: j - i] * gain * (1 - pan) ** 0.5
        right[i:j] += sig[: j - i] * gain * (1 + pan) ** 0.5 / 1.0

    bars = int(seconds / bar) + 1
    melody_cache = {}
    for b in range(bars):
        t0 = b * bar
        deg = prog[b % len(prog)]
        ch = chord(key, deg, 3)
        # Low warm root (octave 2, not sub bass: above 65 Hz).
        add(piano(hz(scale_note(key, deg, 2)), bar), t0, 0.32, -0.1)
        # Accompaniment pattern.
        if spec["accomp"] == "arp":
            pattern = [0, 1, 2, 1, 0, 2, 1, 2]
            for k, p in enumerate(pattern):
                add(spec["acc_voice"](hz(ch[p] + 12), beat * 1.6), t0 + k * beat / 2, 0.22, 0.25 if k % 2 else -0.25)
        else:  # block chords on beats 1 and 3, soft
            for k in (0, 2):
                for n in ch:
                    add(spec["acc_voice"](hz(n + 12), beat * 2.2), t0 + k * beat + rng.uniform(0, 0.012), 0.14, 0.0)
        # Melody: a gentle 2-bar phrase from chord tones and passing notes, repeated with variation every 4 bars.
        if b >= 2 and (b // 8) % 2 == 0 or b >= 16:
            phrase_key = (b % 4, deg)
            if phrase_key not in melody_cache:
                steps = []
                pos = 0.0
                cur = deg + 7
                while pos < 4:
                    dur = rng.choice([1, 1, 0.5, 2], p=[0.45, 0.2, 0.2, 0.15]) if pos + 2 <= 4 else 4 - pos
                    cur = int(np.clip(cur + rng.choice([-2, -1, 0, 1, 2], p=[0.15, 0.3, 0.1, 0.3, 0.15]), deg + 4, deg + 11))
                    if pos in (0, 2):
                        cur = deg + 7 + rng.choice([0, 2, 4])
                    steps.append((pos, float(dur), cur))
                    pos += dur
                melody_cache[phrase_key] = steps
            for pos, dur, d in melody_cache[phrase_key]:
                add(spec["mel_voice"](hz(scale_note(key, d, 4)), max(dur * beat * 1.5, 0.6)), t0 + pos * beat, spec["mel_gain"], 0.1)
        # Very soft shaker on off-beats for candidate C.
        if spec.get("shaker"):
            for k in range(4):
                n = int(0.05 * SR)
                noise = rng.standard_normal(n) * np.exp(-np.arange(n) / SR * 90)
                noise = np.diff(noise, prepend=0)  # bright, thin
                add(noise, t0 + k * beat + beat / 2, 0.012, 0.4)

    x = np.stack([left[:total], right[:total]])
    x = np.stack([reverb(x[0]), reverb(x[1], seed=5)])
    fade_in, fade_out = int(1.5 * SR), int(4 * SR)
    x[:, :fade_in] *= np.linspace(0, 1, fade_in)
    x[:, -fade_out:] *= np.linspace(1, 0, fade_out)
    return x / np.max(np.abs(x)) * 10 ** (-3 / 20)


SPECS = {
    "a": {"bpm": 96, "key": "C", "prog": [0, 4, 5, 3], "accomp": "arp", "acc_voice": pluck, "mel_voice": piano, "mel_gain": 0.3},
    "b": {"bpm": 92, "key": "G", "prog": [0, 3, 5, 4], "accomp": "block", "acc_voice": piano, "mel_voice": musicbox, "mel_gain": 0.26},
    "c": {"bpm": 100, "key": "D", "prog": [0, 5, 3, 4], "accomp": "arp", "acc_voice": pluck, "mel_voice": musicbox, "mel_gain": 0.22, "shaker": True},
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--seconds", type=float, default=170)
    args = ap.parse_args()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for i, (name, spec) in enumerate(SPECS.items()):
        x = render(spec, args.seconds, seed=11 + i)
        with wave.open(str(OUT_DIR / f"{name}.wav"), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes((x.T * 32767).astype("<i2").tobytes())
        print(f"{name}.wav  {spec['key']} major, {spec['bpm']} BPM")


if __name__ == "__main__":
    main()
