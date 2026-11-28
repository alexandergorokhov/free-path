// Owns: Pip's canned replies for when the LLM is off, slow or broken (simple topic detection, several variants, deterministic pick).  Talks to: nothing.  Must not: claim store, price, stock, hours or route facts, use AI, or touch Lens.

export type Topic = "greeting" | "who" | "joke" | "favourite" | "thanks" | "help" | "how" | "compliment" | "default";

/** Picks a variant index for `count` lines. Out-of-range values wrap. */
export type Picker = (count: number) => number;

export const OFFLINE_LINES: Record<Topic, string[]> = {
  greeting: [
    "Woof, hi there! I'm Pip, your guide dog for today.",
    "Hello, hello! My tail is already wagging.",
    "Hey friend! Ready when you are.",
  ],
  who: [
    "I'm Pip, a little guide dog who knows this place by nose.",
    "Pip's the name, walking you around is my game.",
  ],
  joke: [
    "Why did the dog sit in the shade? He didn't want to be a hot dog!",
    "What do you call a dog magician? A labracadabrador!",
    "I tried to catch fog this morning. I mist.",
  ],
  favourite: [
    "I'm not allowed favourites, but anywhere that drops crumbs gets my vote!",
    "My favourite shop is whichever one you're walking to. I'm easy to please.",
  ],
  thanks: [
    "Any time! That's what good dogs are for.",
    "You're welcome! A pat would be nice too.",
  ],
  help: [
    "Say 'take me to' and a place, and I'll lead the way. You can also ask who sells something.",
    "I can walk you to places here and check what shops sell. Just ask!",
  ],
  how: [
    "Pawsome, thanks! Ready for a walk?",
    "Tail wagging at full speed. How about you?",
  ],
  compliment: [
    "Aww, stop it, you'll make my tail fall off!",
    "You're pretty great yourself!",
  ],
  default: [
    "Hmm, my ears can't fetch that one right now. Want me to take you somewhere?",
    "Good question! I'm better at walking than knowing, though.",
    "Woof, that one's beyond me. Ask me to take you somewhere instead?",
  ],
};

const TOPICS: [RegExp, Topic][] = [
  [/\b(?:jokes?|funny|make me laugh|pun)\b/, "joke"],
  [/\bfavou?rite\b/, "favourite"],
  [/\b(?:who are you|your name|what are you)\b/, "who"],
  [/\b(?:help|what can you do|how does (?:this|it) work)\b/, "help"],
  [/\b(?:how are you|hows it going|how are things)\b/, "how"],
  [/\b(?:good (?:dog|boy|girl|pup)|cute|love you)\b/, "compliment"],
  [/\b(?:thanks|thank you|cheers)\b/, "thanks"],
  [/^(?:hi|hello|hey|good (?:morning|afternoon|evening))\b/, "greeting"],
];

/** Lowercase, drop apostrophes, punctuation to spaces. */
function clean(s: string): string {
  return s.toLowerCase().replace(/'/g, "").replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

export function detectTopic(text: string): Topic {
  const t = clean(text);
  for (const [re, topic] of TOPICS) if (re.test(t)) return topic;
  return "default";
}

export function offlineAnswer(text: string, pick: Picker = () => 0): { topic: Topic; text: string } {
  const topic = detectTopic(text);
  const lines = OFFLINE_LINES[topic];
  const n = lines.length;
  return { topic, text: lines[((Math.floor(pick(n)) % n) + n) % n] ?? lines[0] };
}

/** 0, 1, 2, ... on each call, so repeated questions get the next variant. */
export function rotatingPicker(): Picker {
  let n = 0;
  return () => n++;
}
