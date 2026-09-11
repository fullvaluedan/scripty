import { extractJson } from "../lib/json";
import type { MeteredLlm } from "../llm/metering";
import type { Brief } from "../generate/brief";

export interface JudgeDimension {
  score: number;
  feedback: string;
}

export interface JudgeReport {
  hook: JudgeDimension;
  openLoops: JudgeDimension;
  curiosityGaps: JudgeDimension;
  retentionBeats: JudgeDimension;
}

const JUDGE_SYSTEM = `You are a ruthless YouTube retention editor.
You score scripts on how well they hold attention, not on whether they are pleasant.
A 10 means it would outperform the creator's best work; a 5 is competent but forgettable; a 1 is unwatchable.
Be specific: every piece of feedback must name the line or section at fault and say what to do instead.
Reply with JSON only — no prose, no code fences.`;

function judgePrompt(brief: Brief, script: string): string {
  return `Brief:
- Topic: ${brief.topic}
- Format: ${brief.format === "shorts" ? "YouTube Short (vertical, fast)" : "Long-form YouTube video"}
- Target duration: ${brief.targetDurationSeconds} seconds
- Goal: ${brief.goal}

Script to judge:
"""
${script}
"""

Score these four dimensions from 1 to 10:
1. hook — do the first 3 seconds (roughly the first 10 words) stop the scroll?
2. openLoops — are loops opened early, and is every one of them actually closed before the end?
3. curiosityGaps — are curiosity gaps placed where attention would otherwise drop?
4. retentionBeats — is there a genuine beat change (new idea, turn, reveal, tension) every 30-60 seconds of runtime?

Return exactly:
{
  "hook": { "score": 0, "feedback": "" },
  "openLoops": { "score": 0, "feedback": "" },
  "curiosityGaps": { "score": 0, "feedback": "" },
  "retentionBeats": { "score": 0, "feedback": "" }
}`;
}

/**
 * Runs the single shared judging pass. Callers memoise this per round so the
 * four quality checks cost one model call between them.
 */
export async function runJudge(args: {
  llm: MeteredLlm;
  userId: string;
  requestId: string;
  brief: Brief;
  script: string;
  model?: string;
}): Promise<JudgeReport> {
  const result = await args.llm.generate({
    userId: args.userId,
    requestId: args.requestId,
    purpose: "judge",
    systemPrompt: JUDGE_SYSTEM,
    userPrompt: judgePrompt(args.brief, args.script),
    options: { temperature: 0.2, maxTokens: 1200, model: args.model },
  });

  const parsed = extractJson<Partial<Record<keyof JudgeReport, Partial<JudgeDimension>>>>(
    result.text
  );

  return {
    hook: dimension(parsed?.hook),
    openLoops: dimension(parsed?.openLoops),
    curiosityGaps: dimension(parsed?.curiosityGaps),
    retentionBeats: dimension(parsed?.retentionBeats),
  };
}

function dimension(value: Partial<JudgeDimension> | undefined): JudgeDimension {
  const score = Number(value?.score);
  return {
    score: Number.isFinite(score) ? Math.min(10, Math.max(0, Math.round(score))) : 0,
    feedback:
      typeof value?.feedback === "string" && value.feedback.trim()
        ? value.feedback.trim()
        : "The judge returned no feedback for this dimension.",
  };
}
