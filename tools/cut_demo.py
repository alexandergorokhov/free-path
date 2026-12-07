# Owns: cutting the demo video in one go from a screen take of the Lens Studio preview: intro cards with the voice-over, the tour full height over a soft blurred fill with one lower third per beat, the end card, and the audio mix (music ducked under the voice, Pip's clips and the chime at the times the lens logged them).  Talks to: ffmpeg/ffprobe, the Lens Studio log ([Tour] and [Audio] lines), devpost/video/script.json, intro/NN.wav, Assets/Audio/voice, Assets/GeneratedSFX/route_chime.wav.  Must not: change the lens or invent timings (every beat and clip time comes from the log).
"""
Run from the repo root (python 3, no extra packages):

  python -I tools/cut_demo.py --raw devpost/video/raw10.mp4 --start devpost/video/raw10-start.txt \
      --music devpost/video/music/a.wav --tests 952 --leaf 16 [--log <LensStudioLog.txt>] [--out devpost/video/final.mp4]

--start holds the wall-clock time (HH:MM:SS.fff) at which the take began; the log's [Tour] lines are on the same clock.
The newest Lens Studio log is used when --log is left out; the last demo-tour run inside the take is the one cut.
"""
import argparse
import json
import re
import subprocess
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VIDEO = ROOT / "devpost" / "video"
BUILD = VIDEO / "build"
LOG_DIR = Path.home() / "AppData" / "Local" / "Snap" / "Lens Studio" / "logs"
W, H, FPS = 1920, 1080, 30
ACCENT = "0x9fe8ff"
END_TRIM_S = 1.2  # cut this long before "[Tour] done" (the held last frame must not show LEAF's debug line)
EARLY_S = 2.0  # a run may start this long before the take (the recorder waits for its RUNS line)
LINE = re.compile(r"^\w (\d\d):(\d\d):(\d\d)\.(\d+) .*?(RUNS: demo-tour|\[Tour\] (\d+)\. (.*)|\[Tour\] (\d+) end|\[Tour\] done|\[Audio\] clip (\S+)|\[Audio\] chime)")


def secs(h, m, s, frac) -> float:
    return int(h) * 3600 + int(m) * 60 + int(s) + float("0." + frac)


def parse_log(path: Path, start: float, length: float):
    """The last demo-tour run that starts inside the take: beat times, clips and the end, in take seconds."""
    runs = []
    for raw in path.read_text(encoding="utf-8", errors="replace").splitlines():
        m = LINE.match(raw)
        if not m:
            continue
        t = secs(*m.group(1, 2, 3, 4)) - start
        if m.group(5) == "RUNS: demo-tour":
            runs.append({"start": t, "beats": [], "ends": {}, "audio": [], "done": None})
        elif runs and t >= runs[-1]["start"]:
            r = runs[-1]
            if m.group(6):
                r["beats"].append((t, m.group(6)))
            elif m.group(5) == "[Tour] done":
                r["done"] = t
            elif m.group(8):
                r["ends"][m.group(8)] = t
            elif m.group(9):
                r["audio"].append((t, m.group(9)))
            elif m.group(5) == "[Audio] chime":
                r["audio"].append((t, "@chime"))
    # The recorder starts on the RUNS line, so the run may begin a moment before the take.
    inside = [r for r in runs if -EARLY_S <= r["start"] < length and r["done"] is not None and r["done"] < length]
    if not inside:
        raise SystemExit("no finished demo-tour run inside the take")
    return inside[-1]


def wav_seconds(p: Path) -> float:
    with wave.open(str(p)) as w:
        return w.getnframes() / w.getframerate()


def probe_seconds(p: Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)], capture_output=True, text=True, check=True)
    return float(out.stdout.strip())


def wrap(text: str, width: int) -> str:
    lines, cur = [], ""
    for word in text.split():
        if cur and len(cur) + 1 + len(word) > width:
            lines.append(cur)
            cur = word
        else:
            cur = f"{cur} {word}".strip()
    if cur:
        lines.append(cur)
    return "\n".join(lines)


class Texts:
    """drawtext reads text from files, so no quoting of the words is needed."""

    def __init__(self):
        self.n = 0

    def file(self, text: str) -> str:
        self.n += 1
        name = f"t{self.n:03d}.txt"
        (BUILD / name).write_text(text, encoding="utf-8")
        return name

    def draw(self, text, size, color, x, y, bold=False, enable=None, spacing=10, box=False) -> str:
        font = "fontb.ttf" if bold else "font.ttf"
        on = f":enable='between(t,{enable[0]:.2f},{enable[1]:.2f})'" if enable else ""
        plate = ":box=1:boxcolor=0x0e1216@0.6:boxborderw=10" if box else ""
        return (f"drawtext=expansion=none:fontfile={font}:textfile={self.file(text)}:fontsize={size}:fontcolor={color}"
                f":line_spacing={spacing}:x={x}:y={y}{plate}{on}")


def run(args: list) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], cwd=BUILD, check=True)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True, type=Path)
    ap.add_argument("--start", required=True, type=Path)
    ap.add_argument("--music", required=True, type=Path)
    ap.add_argument("--tests", required=True, type=int)
    ap.add_argument("--leaf", required=True, type=int)
    ap.add_argument("--log", type=Path)
    ap.add_argument("--out", type=Path, default=VIDEO / "final.mp4")
    ap.add_argument("--reuse", action="store_true", help="keep build/intro.mp4 and build/main.mp4 from the last run (only the end card and the audio are redone)")
    ap.add_argument("--chime", action="store_true", help="keep the arrival chime in the mix (off by default)")
    ap.add_argument("--lead", type=float, default=2.6, help="seconds skipped after the run starts (LEAF's debug line is still on screen)")
    ap.add_argument("--yc", type=float, default=0.5, help="which band of a tall take stays in the full frame (0 top, 1 bottom)")
    ap.add_argument("--tail", type=float, default=1.0, help="seconds the last frame is held (LEAF's debug line comes back right after the tour ends)")
    a = ap.parse_args()

    BUILD.mkdir(exist_ok=True)
    for f in ("font.ttf", "fontb.ttf"):
        (BUILD / f).write_bytes((VIDEO / f).read_bytes())
    script = json.loads((VIDEO / "script.json").read_text(encoding="utf-8"))
    raw, music = a.raw.resolve(), a.music.resolve()
    hh, mm, ss = a.start.read_text().strip().split(":")
    start = int(hh) * 3600 + int(mm) * 60 + float(ss)
    log = a.log or max(LOG_DIR.glob("LensStudioLog-*.txt"), key=lambda p: p.stat().st_mtime)
    length = probe_seconds(raw)
    tour = parse_log(log, start, length)
    t_in = max(tour["start"] + a.lead, 0.0)
    # LEAF's debug line comes back as the run ends (up to a second before "[Tour] done" reaches the log).
    t_out = min(tour["done"] - END_TRIM_S, length - 0.1)
    shot_len = t_out - t_in
    main_len = shot_len + a.tail
    print(f"tour in the take: {t_in:.2f} to {t_out:.2f} s ({main_len:.1f} s), {len(tour['beats'])} beats, {len(tour['audio'])} sounds")

    tx = Texts()

    # 1. Intro: one card per voice line, on a dark, blurred, slowly drifting still of the mall.
    # The intro stays under 10 s: the tour (how it works) is the video.
    gap = 0.2
    intro_wavs = [VIDEO / "intro" / f"{i:02d}.wav" for i in range(len(script["intro"]))]
    durs = [wav_seconds(p) + gap for p in intro_wavs]
    intro_len = 0.3 + sum(durs) + 0.3
    still_t = tour["beats"][0][0] + 0.5
    cards, t = [], 0.3
    for line, d in zip(script["intro"], durs):
        cards.append(tx.draw(line["card"], 64, "white", "(w-text_w)/2", "(h-text_h)/2-40" if line.get("sub") else "(h-text_h)/2", True, (t, t + d)))
        if line.get("sub"):
            cards.append(tx.draw(line["sub"], 38, f"{ACCENT}", "(w-text_w)/2", "(h/2)+40", False, (t, t + d)))
        t += d
    if not a.reuse:
        run(["-ss", f"{still_t:.2f}", "-i", str(raw), "-frames:v", "1", "still.png"])
    if not a.reuse:
      run(["-loop", "1", "-framerate", str(FPS), "-t", f"{intro_len:.2f}", "-i", "still.png", "-vf",
         f"scale={W}:-2,crop={W}:{H},boxblur=24:2,eq=brightness=-0.32:saturation=0.6,"
         f"zoompan=z='1+0.0004*on':d=1:s={W}x{H}:fps={FPS}," + ",".join(cards) + ",fade=in:0:15,format=yuv420p",
         "-c:v", "libx264", "-crf", "18", "intro.mp4"])

    # 2. The tour: full frame; a caption per beat at the top; a small honest label bottom right.
    lower = []
    beats = tour["beats"]
    for i, (bt, num) in enumerate(beats):
        title, sub = script["beats"].get(num, ["", ""])
        # A beat runs from the end of the previous beat's hold to the end of its own ("[Tour] N end").
        s0 = max(0.0, tour["ends"][beats[i - 1][1]] - t_in) if i else 0.0
        s1 = tour["ends"][num] - t_in if i + 1 < len(beats) else main_len
        # The caption of a beat shows while its actions play (the log line comes when the beat is done).
        # The box grows with the lines, so a wrapped subtitle never spills out of it (or off the frame).
        t_txt, s_txt = wrap(title, 38), wrap(sub, 70) if sub else ""
        nt, ns = t_txt.count("\n") + 1, (s_txt.count("\n") + 1) if sub else 0
        # Line pitch of drawtext: about 1.2 x the font size plus the spacing (title 40 px + 10, subtitle 26 px + 12).
        box_h = 38 + 58 * nt + (43 * ns + 12 if sub else 0)
        # At the top (Alex, Dec 6: at the bottom it covered what you need to see).
        y_box = 22
        lower.append(f"drawbox=x=48:y={y_box}:w=920:h={box_h}:color=0x0e1216@0.74:t=fill:enable='between(t,{s0:.2f},{s1:.2f})'")
        lower.append(f"drawbox=x=48:y={y_box}:w=6:h={box_h}:color={ACCENT}@0.95:t=fill:enable='between(t,{s0:.2f},{s1:.2f})'")
        lower.append(tx.draw(t_txt, 40, "white", 78, y_box + 20, True, (s0, s1)))
        if sub:
            lower.append(tx.draw(s_txt, 26, "white@0.85", 80, y_box + 20 + 58 * nt, False, (s0, s1), spacing=12))
    # Bottom right, small, on its own dark plate (the footage now fills the frame).
    label = tx.draw(script["label"], 22, "white@0.8", "w-text_w-36", "h-text_h-30", box=True)
    if not a.reuse:
      run(["-ss", f"{t_in:.2f}", "-t", f"{shot_len:.2f}", "-i", str(raw), "-filter_complex",
         f"[0:v]tpad=stop_mode=clone:stop_duration={a.tail}[a];"
         # Full frame (Alex, Dec 6): scale to cover 16:9 and crop, keeping the band around --yc (0 top, 1 bottom).
         f"[a]scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H}:(iw-{W})/2:(ih-{H})*{a.yc}[fg];[fg]"
         + ",".join(lower) + "," + label + ",fps=" + str(FPS) + ",format=yuv420p[v]",
         "-map", "[v]", "-c:v", "libx264", "-crf", "18", "main.mp4"])

    # 3. End card.
    end_len = 6.0
    title, facts, honest = script["end"]
    facts = facts.format(tests=a.tests, leaf=a.leaf)
    run(["-f", "lavfi", "-i", f"color=c=0x0e1216:s={W}x{H}:r={FPS}:d={end_len}", "-vf",
         ",".join([tx.draw(title, 72, "white", "(w-text_w)/2", 380, True), tx.draw(facts, 36, ACCENT, "(w-text_w)/2", 500),
                   tx.draw(honest, 28, "white@0.75", "(w-text_w)/2", 570)]) + ",fade=in:0:12,fade=out:st=5.2:d=0.8,format=yuv420p",
         "-c:v", "libx264", "-crf", "18", "end.mp4"])

    # 4. Audio: intro voice lines, Pip's clips (and the chime only with --chime) where the lens played them, music ducked under all of it.
    total = intro_len + main_len + end_len
    inputs, parts = [], []
    t = 0.3
    for p, d in zip(intro_wavs, durs):
        inputs += ["-i", str(p)]
        parts.append((len(inputs) // 2 - 1, t, 1.0))
        t += d
    voice_dir = ROOT / "Assets" / "Audio" / "voice"
    chime = ROOT / "Assets" / "GeneratedSFX" / "route_chime.wav"
    for at, name in tour["audio"]:
        rel = at - t_in
        if rel < 0 or rel > main_len:
            continue
        if name == "@chime" and not a.chime:
            continue  # Alex: no beep on arrival (round 3 takes it out of the lens too).
        p = chime if name == "@chime" else voice_dir / f"{name}.wav"
        if not p.exists():
            print(f"  no file for {name}, skipped")
            continue
        inputs += ["-i", str(p)]
        parts.append((len(inputs) // 2 - 1, intro_len + rel, 0.55 if name == "@chime" else 0.95))
    graph = []
    for k, (idx, at, vol) in enumerate(parts):
        ms = int(at * 1000)
        graph.append(f"[{idx}:a]aresample=48000,aformat=channel_layouts=stereo,volume={vol},adelay={ms}|{ms}[v{k}]")
    mi = len(inputs) // 2
    graph.append("".join(f"[v{k}]" for k in range(len(parts))) + f"amix=inputs={len(parts)}:normalize=0:duration=longest,apad=whole_dur={total:.2f}[voice]")
    graph.append("[voice]asplit[vo][key]")
    graph.append(f"[{mi}:a]aresample=48000,atrim=0:{total:.2f},volume=0.32,afade=t=out:st={total - 3:.2f}:d=3[mus]")
    graph.append("[mus][key]sidechaincompress=threshold=0.015:ratio=5:attack=30:release=500[duck]")
    graph.append("[duck][vo]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,volume=1.4dB,alimiter=limit=0.84:level=false,aresample=48000[out]")
    subprocess.run(["ffmpeg", "-v", "error", "-y", *inputs, "-i", str(music), "-filter_complex", ";".join(graph),
                    "-map", "[out]", "-t", f"{total:.2f}", "-c:a", "pcm_s16le", "mix.wav"], cwd=BUILD, check=True)

    # 5. Join.
    (BUILD / "list.txt").write_text("file 'intro.mp4'\nfile 'main.mp4'\nfile 'end.mp4'\n", encoding="utf-8")
    run(["-f", "concat", "-safe", "0", "-i", "list.txt", "-i", "mix.wav", "-map", "0:v", "-map", "1:a",
         "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", str(a.out.resolve())])
    print(f"{a.out}  {total:.1f} s (intro {intro_len:.1f}, tour {main_len:.1f}, end {end_len:.1f})")


def raw_width(p: Path) -> int:
    return int(_dims(p)[0])


def raw_height(p: Path) -> int:
    return int(_dims(p)[1])


def _dims(p: Path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", str(p)],
                         capture_output=True, text=True, check=True)
    return out.stdout.strip().split(",")


if __name__ == "__main__":
    main()
