// Owns: checking the rendered clips on disk match the manifest (every file exists, is a short mono WAV, nothing extra, small total).  Talks to: VoiceClips, Assets/Audio/voice/ on disk.  Must not: render audio or touch Lens.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CLIPS, VOICE_DIR } from "../Assets/Scripts/core/VoiceClips";

const ROOT = process.cwd();
const DIR = join(ROOT, ...VOICE_DIR.split("/"));

function wavInfo(buf: Buffer): { channels: number; rate: number; bits: number; seconds: number } {
  expect(buf.toString("ascii", 0, 4)).toBe("RIFF");
  expect(buf.toString("ascii", 8, 12)).toBe("WAVE");
  let p = 12;
  let fmt: { channels: number; rate: number; bits: number } | null = null;
  while (p + 8 <= buf.length) {
    const id = buf.toString("ascii", p, p + 4);
    const size = buf.readUInt32LE(p + 4);
    if (id === "fmt ") fmt = { channels: buf.readUInt16LE(p + 10), rate: buf.readUInt32LE(p + 12), bits: buf.readUInt16LE(p + 22) };
    if (id === "data" && fmt) return { ...fmt, seconds: size / (fmt.rate * fmt.channels * (fmt.bits / 8)) };
    p += 8 + size + (size % 2);
  }
  throw new Error("no fmt/data chunk");
}

// Stryker's sandbox does not copy Assets/Audio: these checks run in the real repo only.
describe.runIf(existsSync(DIR))("voice clips on disk", () => {
  it("every manifest file exists", () => {
    const missing = CLIPS.filter((c) => !existsSync(join(ROOT, ...c.file.split("/")))).map((c) => c.file);
    expect(missing).toEqual([]);
  });

  it("no extra .wav files in the folder", () => {
    const want = new Set(CLIPS.map((c) => `${c.key}.wav`));
    const extra = readdirSync(DIR).filter((f) => f.endsWith(".wav") && !want.has(f));
    expect(extra).toEqual([]);
  });

  it("each is mono 16-bit PCM, 22-48 kHz, 0.1-6 s", () => {
    for (const c of CLIPS) {
      const info = wavInfo(readFileSync(join(ROOT, ...c.file.split("/"))));
      expect({ key: c.key, channels: info.channels, bits: info.bits }).toEqual({ key: c.key, channels: 1, bits: 16 });
      expect(info.rate).toBeGreaterThanOrEqual(22050);
      expect(info.rate).toBeLessThanOrEqual(48000);
      expect(info.seconds).toBeGreaterThan(0.1);
      expect(info.seconds).toBeLessThan(6);
    }
  });

  it("all clips together stay under 3 MB", () => {
    const total = CLIPS.reduce((n, c) => n + statSync(join(ROOT, ...c.file.split("/"))).size, 0);
    expect(total).toBeLessThan(3 * 1024 * 1024);
  });
});
