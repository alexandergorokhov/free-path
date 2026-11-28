// Owns: tests for CompanionAnim (pacer state + chat state → one logical anim; suggested Shiba Inu clip table).  Talks to: CompanionAnim, CompanionPacer types.  Must not: touch Lens.
import { describe, expect, it } from "vitest";
import { ALL_ANIMS, CHAT_STATES, LogicalAnim, SHIBA_CLIPS, SHIBA_CLIP_NAMES, chooseAnim } from "../Assets/Scripts/core/CompanionAnim";
import type { PacerState } from "../Assets/Scripts/core/CompanionPacer";

const STANDING: PacerState[] = ["idle", "waitForYou", "waitAtRide", "atDestination"];

describe("chooseAnim", () => {
  it("trick wins over every chat state", () => {
    for (const chat of CHAT_STATES) expect(chooseAnim("trick", chat)).toBe("trick");
  });

  it("walking (or hurrying) wins over chat while it moves", () => {
    for (const chat of CHAT_STATES) {
      expect(chooseAnim("walk", chat)).toBe("walk");
      expect(chooseAnim("hurry", chat)).toBe("walk");
    }
  });

  it("standing still, the chat state picks the anim", () => {
    const want: Record<string, LogicalAnim> = { idle: "idle", listening: "listen", thinking: "think", talking: "talk", happy: "happy" };
    for (const s of STANDING) for (const chat of CHAT_STATES) expect(chooseAnim(s, chat)).toBe(want[chat]);
  });

  it("lists every chat state and logical anim once", () => {
    expect(CHAT_STATES).toEqual(["idle", "listening", "thinking", "talking", "happy"]);
    expect(ALL_ANIMS).toEqual(["idle", "walk", "listen", "think", "talk", "happy", "trick"]);
  });
});

describe("Shiba Inu clip table (suggested)", () => {
  it("covers every logical anim with a real Shiba clip", () => {
    expect(Object.keys(SHIBA_CLIPS).sort()).toEqual([...ALL_ANIMS].sort());
    for (const a of ALL_ANIMS) expect(SHIBA_CLIP_NAMES).toContain(SHIBA_CLIPS[a].clip);
  });

  it("knows the 12 Shiba clips", () => {
    expect(SHIBA_CLIP_NAMES).toEqual([
      "Attack", "Death", "Eating", "Gallop", "Gallop_Jump", "Idle", "Idle_2", "Idle_2_HeadLow", "Idle_HitReact_Left", "Idle_HitReact_Right", "Jump_ToIdle", "Walk",
    ]);
  });

  it("maps to the clips named in the build plan; trick and happy play once, the rest loop", () => {
    expect(SHIBA_CLIPS).toEqual({
      idle: { clip: "Idle", loop: true },
      walk: { clip: "Walk", loop: true },
      listen: { clip: "Idle_2_HeadLow", loop: true },
      think: { clip: "Idle_2", loop: true },
      talk: { clip: "Idle", loop: true },
      happy: { clip: "Gallop_Jump", loop: false },
      trick: { clip: "Jump_ToIdle", loop: false },
    });
  });
});
