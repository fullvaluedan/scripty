import { WORDS_PER_MINUTE } from "../config";

export interface Brief {
  topic: string;
  format: "long" | "shorts";
  /** Target runtime in seconds. */
  targetDurationSeconds: number;
  goal: string;
  cta: string;
  keyPoints: string[];
  notes?: string;
}

export class BriefError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BriefError";
  }
}

const MAX_SHORTS_SECONDS = 180;
const MAX_LONG_SECONDS = 60 * 60;

export function parseBrief(input: unknown): Brief {
  if (typeof input !== "object" || input === null) throw new BriefError("Missing brief.");
  const raw = input as Record<string, unknown>;

  const topic = text(raw.topic);
  if (!topic) throw new BriefError("A topic is required.");

  const format = raw.format === "shorts" ? "shorts" : raw.format === "long" ? "long" : null;
  if (!format) throw new BriefError('Format must be "long" or "shorts".');

  const duration = Number(raw.targetDurationSeconds);
  if (!Number.isFinite(duration) || duration < 15) {
    throw new BriefError("Target duration must be at least 15 seconds.");
  }
  const maxSeconds = format === "shorts" ? MAX_SHORTS_SECONDS : MAX_LONG_SECONDS;
  if (duration > maxSeconds) {
    throw new BriefError(`Target duration for ${format} must be ${maxSeconds} seconds or less.`);
  }

  const goal = text(raw.goal);
  if (!goal) throw new BriefError("A goal for the video is required.");

  const cta = text(raw.cta);
  if (!cta) throw new BriefError("A call to action is required.");

  const keyPoints = Array.isArray(raw.keyPoints)
    ? raw.keyPoints.map((p) => text(p)).filter(Boolean).slice(0, 15)
    : [];
  if (keyPoints.length === 0) throw new BriefError("At least one key point is required.");

  return {
    topic: topic.slice(0, 300),
    format,
    targetDurationSeconds: Math.round(duration),
    goal: goal.slice(0, 500),
    cta: cta.slice(0, 300),
    keyPoints,
    notes: text(raw.notes).slice(0, 1000) || undefined,
  };
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** Spoken-word budget for a target duration. */
export function targetWordCount(brief: Brief): number {
  return Math.round((brief.targetDurationSeconds / 60) * WORDS_PER_MINUTE);
}
