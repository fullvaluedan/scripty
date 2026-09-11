import { PASS_THRESHOLD } from "../config";
import type { Check, CheckKind } from "./types";
import type { JudgeReport } from "./judge";

/**
 * Quality checks are LLM-judged. They all read from one shared judging pass
 * (see judge.ts) so a verification round costs a single judge call.
 */
function judged(
  id: string,
  name: string,
  dimension: keyof JudgeReport,
  kind: CheckKind = "quality"
): Check {
  return {
    id,
    name,
    kind,
    async run(ctx) {
      const report = await ctx.judge();
      const { score, feedback } = report[dimension];
      return { name, score, passed: score >= PASS_THRESHOLD, feedback };
    },
  };
}

export const hookCheck = judged("quality.hook", "Hook in first 3 seconds", "hook");
export const openLoopsCheck = judged("quality.open_loops", "Open loops opened and closed", "openLoops");
export const curiosityGapCheck = judged("quality.curiosity_gaps", "Curiosity gap placement", "curiosityGaps");
export const retentionBeatCheck = judged("quality.retention_beats", "Retention beat every 30-60s", "retentionBeats");
