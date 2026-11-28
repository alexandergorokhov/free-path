// Owns: the manifest of pre-rendered voice clips (key -> spoken text -> Assets/Audio/voice/<key>.wav).  Talks to: nothing.  Must not: build phrases, play audio or touch Lens.

/** Folder the clips live in (Lens project path). */
export const VOICE_DIR = "Assets/Audio/voice";

/** Distances that have a number clip (see CuePhrases.roundDistanceM). */
export const DISTANCE_CLIPS_M = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 90, 100] as const;
/** Floors that have a "to floor N" clip. */
export const FLOOR_CLIPS = [0, 1, 2, 3, 4, 5] as const;

/** Every fixed line. Text is what Kokoro reads (numbers as words); captions are built in CuePhrases. */
export const CLIP_TEXT = {
  // numbers
  n1: "one",
  n2: "two",
  n3: "three",
  n4: "four",
  n5: "five",
  n6: "six",
  n7: "seven",
  n8: "eight",
  n9: "nine",
  n10: "ten",
  n15: "fifteen",
  n20: "twenty",
  n25: "twenty five",
  n30: "thirty",
  n40: "forty",
  n50: "fifty",
  n60: "sixty",
  n70: "seventy",
  n80: "eighty",
  n90: "ninety",
  n100: "one hundred",
  // distance pieces
  in: "in",
  metre: "metre",
  metres: "metres",
  more_than: "more than",
  // turns
  turn_left: "turn left",
  turn_right: "turn right",
  now: "now",
  // rides
  lift_ahead: "lift ahead",
  escalator_ahead: "escalator ahead",
  stairs_ahead: "stairs ahead",
  ramp_ahead: "ramp ahead",
  on_your_left: "on your left",
  on_your_right: "on your right",
  to_floor_0: "to floor zero",
  to_floor_1: "to floor one",
  to_floor_2: "to floor two",
  to_floor_3: "to floor three",
  to_floor_4: "to floor four",
  to_floor_5: "to floor five",
  // arrival
  destination: "destination",
  arrived: "Arrived.",
  door_on_your_left: "door on your left",
  door_on_your_right: "door on your right",
  // clock face
  your_path_is_at: "Your path is at",
  oclock_1: "one o'clock",
  oclock_2: "two o'clock",
  oclock_3: "three o'clock",
  oclock_4: "four o'clock",
  oclock_5: "five o'clock",
  oclock_6: "six o'clock",
  oclock_7: "seven o'clock",
  oclock_8: "eight o'clock",
  oclock_9: "nine o'clock",
  oclock_10: "ten o'clock",
  oclock_11: "eleven o'clock",
  oclock_12: "twelve o'clock",
  // events
  something_ahead: "Something ahead.",
  rerouting: "Re-routing.",
  lift_out_of_service: "Lift out of service.",
  no_route: "No route there.",
  ask_staff: "Please ask staff.",
  // system lines (played as is)
  heads_up_only: "Heads-up only. Keep your cane or guide dog.",
  voice_guide_on: "Voice guide on.",
  voice_guide_off: "Voice guide off.",
  step_free_on: "Step-free routes on.",
  step_free_off: "Step-free routes off.",
  // companion (B9)
  pip_hi: "Hi, I'm Pip! Where shall we go?",
  pip_scan_sign: "Scan a You Are Here sign to start.",
  pip_found_you: "Found you! Now, where to?",
  pip_lets_go: "Let's go!",
  pip_this_way: "This way!",
  pip_follow_me: "Follow me.",
  pip_wait_lift: "I'll wait for you at the lift.",
  pip_take_your_time: "Take your time, I'll wait.",
  pip_new_way: "Hmm, let's try another way.",
  pip_almost_there: "Almost there!",
  pip_here: "We're here!",
  pip_didnt_catch: "Sorry, I didn't catch that.",
  pip_bye: "Bye for now!",
} as const;

export type ClipKey = keyof typeof CLIP_TEXT;
export interface Clip {
  key: ClipKey;
  text: string;
  file: string;
}

/** Whole lines the companion says (B9), played on their own. */
export const COMPANION_LINES: readonly ClipKey[] = [
  "pip_hi",
  "pip_scan_sign",
  "pip_found_you",
  "pip_lets_go",
  "pip_this_way",
  "pip_follow_me",
  "pip_wait_lift",
  "pip_take_your_time",
  "pip_new_way",
  "pip_almost_there",
  "pip_here",
  "pip_didnt_catch",
  "pip_bye",
];
/** Whole system lines (labels, toggles), played on their own. */
export const SYSTEM_LINES: readonly ClipKey[] = ["heads_up_only", "voice_guide_on", "voice_guide_off", "step_free_on", "step_free_off"];

export function clipFile(key: ClipKey): string {
  return `${VOICE_DIR}/${key}.wav`;
}

export function hasClip(key: string): key is ClipKey {
  return Object.prototype.hasOwnProperty.call(CLIP_TEXT, key);
}

/** Every clip, in manifest order (what tools/render_voice.py renders). */
export const CLIPS: readonly Clip[] = (Object.keys(CLIP_TEXT) as ClipKey[]).map((key) => ({ key, text: CLIP_TEXT[key], file: clipFile(key) }));
