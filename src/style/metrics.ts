import type { ReferenceScript, VoiceMetrics } from "./types";

const CONTRACTION = /\b\w+['’](?:s|t|re|ve|ll|d|m)\b/gi;

export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function countWords(text: string): number {
  const matches = text.trim().match(/[\w'’-]+/g);
  return matches ? matches.length : 0;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function round(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** Measurable parts of a voice — computed, never guessed by the model. */
export function computeMetrics(scripts: ReferenceScript[]): VoiceMetrics {
  const sentenceLengths: number[] = [];
  let totalWords = 0;
  let totalSeconds = 0;
  let contractions = 0;
  let questions = 0;

  for (const s of scripts) {
    const sentences = splitSentences(s.script);
    for (const sentence of sentences) {
      sentenceLengths.push(countWords(sentence));
      if (sentence.trimEnd().endsWith("?")) questions += 1;
    }
    totalWords += countWords(s.script);
    totalSeconds += Math.max(1, s.duration_seconds);
    contractions += (s.script.match(CONTRACTION) ?? []).length;
  }

  const sentenceCount = Math.max(1, sentenceLengths.length);
  const words = Math.max(1, totalWords);

  return {
    scriptsAnalyzed: scripts.length,
    avgWordsPerSentence: round(totalWords / sentenceCount, 1),
    avgWordsPerMinute: round(totalWords / (totalSeconds / 60), 0),
    contractionRate: round((contractions / words) * 100, 2),
    questionRate: round((questions / sentenceCount) * 100, 1),
    medianSentenceWords: round(median(sentenceLengths), 1),
  };
}
