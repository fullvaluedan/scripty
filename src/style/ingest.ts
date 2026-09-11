import type { Env } from "../env";
import { MeteredLlm } from "../llm/metering";
import { extractJson } from "../lib/json";
import { computeMetrics } from "./metrics";
import type { Exemplar, ReferenceScript, VoiceProfile } from "./types";

export const MIN_REFERENCE_SCRIPTS = 3;
export const MAX_REFERENCE_SCRIPTS = 25;
const MAX_EXEMPLARS = 5;
const MIN_EXEMPLARS = 3;
/** Characters of each reference script sent to the analyser, to bound prompt size. */
const ANALYSIS_SAMPLE_CHARS = 4000;
const EXEMPLAR_MAX_CHARS = 6000;

export class IngestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IngestError";
  }
}

/** Parses the JSONL upload, one reference script per line. */
export function parseJsonl(raw: string): ReferenceScript[] {
  const lines = raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length === 0) throw new IngestError("The upload was empty.");

  const scripts: ReferenceScript[] = [];
  lines.forEach((line, index) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new IngestError(`Line ${index + 1} is not valid JSON.`);
    }
    scripts.push(validateReference(parsed, index + 1));
  });

  if (scripts.length < MIN_REFERENCE_SCRIPTS) {
    throw new IngestError(
      `At least ${MIN_REFERENCE_SCRIPTS} reference scripts are needed (10-15 is ideal); got ${scripts.length}.`
    );
  }
  return scripts.slice(0, MAX_REFERENCE_SCRIPTS);
}

function validateReference(value: unknown, line: number): ReferenceScript {
  if (typeof value !== "object" || value === null) {
    throw new IngestError(`Line ${line} is not a JSON object.`);
  }
  const row = value as Record<string, unknown>;
  const title = typeof row.title === "string" ? row.title.trim() : "";
  const type = row.type === "short" ? "short" : row.type === "long" ? "long" : null;
  const script = typeof row.script === "string" ? row.script.trim() : "";

  if (!title) throw new IngestError(`Line ${line}: "title" is required.`);
  if (!type) throw new IngestError(`Line ${line}: "type" must be "long" or "short".`);
  if (script.length < 100) {
    throw new IngestError(`Line ${line}: "script" is missing or too short to analyse.`);
  }

  return {
    title,
    type,
    duration_seconds: toPositiveNumber(row.duration_seconds, type === "short" ? 45 : 480),
    views: toPositiveNumber(row.views, 0),
    script,
  };
}

function toPositiveNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * Picks the few-shot exemplars: the best-performing scripts, with both formats
 * represented when the library has both.
 */
export function selectExemplars(scripts: ReferenceScript[]): Exemplar[] {
  const byViews = [...scripts].sort((a, b) => b.views - a.views);
  const picked: ReferenceScript[] = [];

  for (const type of ["long", "short"] as const) {
    const best = byViews.find((s) => s.type === type);
    if (best) picked.push(best);
  }
  for (const script of byViews) {
    if (picked.length >= MAX_EXEMPLARS) break;
    if (!picked.includes(script)) picked.push(script);
  }

  return picked.slice(0, Math.max(MIN_EXEMPLARS, Math.min(MAX_EXEMPLARS, picked.length))).map(
    (s): Exemplar => ({
      title: s.title,
      type: s.type,
      durationSeconds: s.duration_seconds,
      views: s.views,
      script: s.script.slice(0, EXEMPLAR_MAX_CHARS),
    })
  );
}

const ANALYSIS_SYSTEM = `You are a voice analyst for YouTube scriptwriters.
You read a creator's own scripts and describe, precisely and concretely, how they write.
You never flatter and never generalise: every claim must be something a ghostwriter could act on.
Reply with JSON only — no prose, no code fences.`;

function analysisPrompt(scripts: ReferenceScript[]): string {
  const samples = scripts
    .map(
      (s, i) =>
        `### Script ${i + 1} — "${s.title}" (${s.type}, ${s.duration_seconds}s, ${s.views} views)\n${s.script.slice(0, ANALYSIS_SAMPLE_CHARS)}`
    )
    .join("\n\n");

  return `Analyse the voice in these ${scripts.length} scripts by one creator.

${samples}

Return exactly this JSON shape:
{
  "tone": "2-3 sentences on attitude, energy and stance toward the viewer",
  "vocabulary": "the actual word choices, jargon level, slang and register this creator uses",
  "sentenceRhythm": "how sentences are built and varied: length, fragments, lists, rhetorical questions",
  "hookArchetypes": ["3-6 hook patterns this creator actually uses, phrased as reusable templates"],
  "ctaStyle": "how they ask for the like/sub/click, including typical placement and wording",
  "pacing": "how they move through a video: setup length, how often they change beat, transitions",
  "signaturePhrases": ["exact recurring phrases, verbal tics and transitions lifted from the scripts"],
  "avoid": ["things this creator never does, which a ghostwriter must not introduce"]
}`;
}

export interface IngestResult {
  voiceProfile: VoiceProfile;
  exemplars: Exemplar[];
  sourceCount: number;
}

/** Reference scripts in, a usable voice profile and few-shot exemplars out. */
export async function buildStyleProfile(
  env: Env,
  args: { userId: string; requestId: string; scripts: ReferenceScript[]; llm?: MeteredLlm }
): Promise<IngestResult> {
  const llm = args.llm ?? new MeteredLlm(env);
  const metrics = computeMetrics(args.scripts);

  const result = await llm.generate({
    userId: args.userId,
    requestId: args.requestId,
    purpose: "style-analysis",
    systemPrompt: ANALYSIS_SYSTEM,
    userPrompt: analysisPrompt(args.scripts),
    options: { temperature: 0.3, maxTokens: 2000 },
  });

  const parsed = extractJson<Partial<VoiceProfile>>(result.text);
  if (!parsed) {
    throw new IngestError("The analyser did not return usable JSON. Try the upload again.");
  }

  const voiceProfile: VoiceProfile = {
    tone: str(parsed.tone, "Direct, conversational, high-energy."),
    vocabulary: str(parsed.vocabulary, "Plain spoken English with occasional technical terms."),
    sentenceRhythm: str(parsed.sentenceRhythm, "Short sentences mixed with longer explanatory ones."),
    hookArchetypes: list(parsed.hookArchetypes),
    ctaStyle: str(parsed.ctaStyle, "A single direct ask near the end."),
    pacing: str(parsed.pacing, "Fast setup, frequent beat changes."),
    signaturePhrases: list(parsed.signaturePhrases),
    avoid: list(parsed.avoid),
    metrics,
  };

  return {
    voiceProfile,
    exemplars: selectExemplars(args.scripts),
    sourceCount: args.scripts.length,
  };
}

function str(value: unknown, fallback: string): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function list(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((v): v is string => typeof v === "string" && v.trim().length > 0).slice(0, 12);
}
