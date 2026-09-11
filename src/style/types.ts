export interface ReferenceScript {
  title: string;
  type: "long" | "short";
  duration_seconds: number;
  views: number;
  script: string;
}

export interface VoiceProfile {
  tone: string;
  vocabulary: string;
  sentenceRhythm: string;
  hookArchetypes: string[];
  ctaStyle: string;
  pacing: string;
  signaturePhrases: string[];
  avoid: string[];
  /** Deterministic measurements taken from the reference scripts. */
  metrics: VoiceMetrics;
}

export interface VoiceMetrics {
  scriptsAnalyzed: number;
  avgWordsPerSentence: number;
  avgWordsPerMinute: number;
  contractionRate: number;
  questionRate: number;
  medianSentenceWords: number;
}

export interface Exemplar {
  title: string;
  type: "long" | "short";
  durationSeconds: number;
  views: number;
  script: string;
}
