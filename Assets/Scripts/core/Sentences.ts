// Owns: splitting a reply into sentences for captions shown one at a time.  Talks to: nothing.  Must not: change words or touch Lens.
//
// Adapted from theBlackfish01/roomscript (MIT), Assets/Scripts/Engine/ai/Speech.ts (splitSentences).
// Original header (roomscript splitSentences):
// /** Preserve titles, initials, decimal times and a.m./p.m. inside sentences. */

const END = /[.!?…]/;
const CLOSERS = /["'”’)\]]/;
const TITLE = /\b(?:Dr|Mrs|Mr|Ms|Prof|St|Sr|Jr)\.$/i;
const SHORT = /\b(?:[ap]\.m|e\.g|i\.e)\.$/i;
const ELLIPSIS = /(?:\.\.\.|…)$/;

function tidy(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Keeps "Dr. Paws", "$12.50", "e.g. a", "9 a.m. and", "Hmm... let me"; splits after "!?", "Wow!!!", "Okay... Then". */
export function splitSentences(text: string): string[] {
  if (typeof text !== "string") return [];
  const out: string[] = [];
  let start = 0;
  let i = 0;
  while (i < text.length) {
    if (!END.test(text[i])) {
      i++;
      continue;
    }
    let j = i;
    while (END.test(text.charAt(j))) j++;
    while (CLOSERS.test(text.charAt(j))) j++;
    const rest = text.slice(j);
    const next = rest.trimStart();
    // A dot inside a word or number ("12.50", "e.g") is not an end; at the very end the tail takes it.
    if (rest === next) {
      i = j;
      continue;
    }
    const head = text.slice(start, j);
    // Titles always run on; "e.g." / "p.m." / "..." run on only into a lowercase word or a number.
    const keep = (TITLE.test(head) || ((SHORT.test(head) || ELLIPSIS.test(head)) && /^[a-z0-9]/.test(next)));
    if (!keep) {
      out.push(tidy(head));
      start = j;
    }
    i = j;
  }
  const tail = tidy(text.slice(start));
  if (tail) out.push(tail);
  return out;
}
