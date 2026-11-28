// Owns: which logical anim the companion plays (pacer state + chat state), and a suggested Shiba Inu clip table.  Talks to: CompanionPacer (types only).  Must not: play clips, read a clock, use AI, or touch Lens.
import { PacerState } from "./CompanionPacer";

export type ChatState = "idle" | "listening" | "thinking" | "talking" | "happy";
export type LogicalAnim = "idle" | "walk" | "listen" | "think" | "talk" | "happy" | "trick";

export const CHAT_STATES: readonly ChatState[] = ["idle", "listening", "thinking", "talking", "happy"];
export const ALL_ANIMS: readonly LogicalAnim[] = ["idle", "walk", "listen", "think", "talk", "happy", "trick"];

const BY_CHAT: Record<ChatState, LogicalAnim> = { idle: "idle", listening: "listen", thinking: "think", talking: "talk", happy: "happy" };

/** Trick (arrival) wins; moving wins over chat; standing still, the chat state decides. */
export function chooseAnim(pacer: PacerState, chat: ChatState): LogicalAnim {
  if (pacer === "trick") return "trick";
  if (pacer === "walk" || pacer === "hurry") return "walk";
  return BY_CHAT[chat];
}

/** Clips in the Quaternius Shiba Inu GLB (short names; the `AnimalArmature|…` copies are dropped on import). */
export const SHIBA_CLIP_NAMES: readonly string[] = [
  "Attack",
  "Death",
  "Eating",
  "Gallop",
  "Gallop_Jump",
  "Idle",
  "Idle_2",
  "Idle_2_HeadLow",
  "Idle_HitReact_Left",
  "Idle_HitReact_Right",
  "Jump_ToIdle",
  "Walk",
];

/** Suggested logical anim → Shiba clip. One-shots (loop false) go back to idle when done. */
export const SHIBA_CLIPS: Record<LogicalAnim, { clip: string; loop: boolean }> = {
  idle: { clip: "Idle", loop: true },
  walk: { clip: "Walk", loop: true },
  listen: { clip: "Idle_2_HeadLow", loop: true },
  think: { clip: "Idle_2", loop: true },
  talk: { clip: "Idle", loop: true },
  happy: { clip: "Gallop_Jump", loop: false },
  trick: { clip: "Jump_ToIdle", loop: false },
};
