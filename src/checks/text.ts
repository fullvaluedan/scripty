const STOP_WORDS = new Set([
  "a","an","and","are","as","at","be","but","by","for","from","how","i","in","is","it","its",
  "of","on","or","that","the","their","them","then","there","these","they","this","to","was",
  "what","when","where","which","who","why","will","with","you","your","we","our","us","do",
  "does","did","can","could","should","would","if","about","into","over","than","too","very",
]);

export function normalize(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu, " ").replace(/\s+/g, " ").trim();
}

export function tokens(text: string): string[] {
  return normalize(text).split(" ").filter(Boolean);
}

export function contentTokens(text: string): string[] {
  return tokens(text).filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

export function countWords(text: string): number {
  return tokens(text).length;
}

/** Share of `needle`'s meaningful words that appear in `haystack`. 0-1. */
export function coverage(needle: string, haystack: string): number {
  const wanted = new Set(contentTokens(needle));
  if (wanted.size === 0) return 1;
  const present = new Set(contentTokens(haystack));
  let hits = 0;
  for (const word of wanted) {
    if (present.has(word) || stemHit(word, present)) hits += 1;
  }
  return hits / wanted.size;
}

/** Tolerates simple inflections (plurals, -ing, -ed) without a full stemmer. */
function stemHit(word: string, present: Set<string>): boolean {
  const stem = word.replace(/(ing|ed|es|s)$/u, "");
  if (stem.length < 4) return false;
  for (const candidate of present) {
    if (candidate.startsWith(stem)) return true;
  }
  return false;
}

/** The opening words a viewer hears in the first ~3 seconds. */
export function firstWords(text: string, count = 12): string {
  return tokens(text).slice(0, count).join(" ");
}
