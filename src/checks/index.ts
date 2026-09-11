import type { Check, CheckContext, CheckResult, VerificationResult } from "./types";
import { wordCountCheck } from "./goal-word-count";
import { ctaCheck } from "./goal-cta";
import { keyPointsCheck } from "./goal-key-points";
import { hookCheck, openLoopsCheck, curiosityGapCheck, retentionBeatCheck } from "./quality";
import { styleMatchCheck } from "./hygiene-style-match";

/**
 * The verification registry.
 *
 * EXTENSION POINT — to add a check, drop a module in this directory that
 * exports a `Check` ({ id, name, kind, run(ctx) => CheckResult }) and add it to
 * this array. Nothing else in the pipeline needs to change: checks run in
 * parallel, their feedback is fed back into the rewrite loop automatically, and
 * their scores appear in the UI. Additional verification packages (e.g. the
 * owner's separate check repos) plug in the same way — import their `Check`
 * objects here, or push them in via `registerCheck` at startup.
 */
export const CHECKS: Check[] = [
  // Deterministic goal checks — no LLM call.
  wordCountCheck,
  ctaCheck,
  keyPointsCheck,
  // LLM-judged quality checks — share one judging pass per round.
  hookCheck,
  openLoopsCheck,
  curiosityGapCheck,
  retentionBeatCheck,
  // AI-flag hygiene.
  styleMatchCheck,
];

export function registerCheck(check: Check): void {
  if (CHECKS.some((c) => c.id === check.id)) return;
  CHECKS.push(check);
}

/** Runs every registered check against one draft. */
export async function runChecks(ctx: CheckContext, checks: Check[] = CHECKS): Promise<CheckResult[]> {
  return Promise.all(
    checks.map(async (check) => {
      try {
        return await check.run(ctx);
      } catch (error) {
        return {
          name: check.name,
          score: 0,
          passed: false,
          feedback: `Check could not run: ${(error as Error).message}`,
        } satisfies CheckResult;
      }
    })
  );
}

export function summarize(results: CheckResult[], rounds: number): VerificationResult {
  const failed = results.filter((r) => !r.passed);
  const total = results.reduce((sum, r) => sum + r.score, 0);
  const averageScore = results.length ? Math.round((total / results.length) * 10) / 10 : 0;

  return {
    passed: failed.length === 0,
    rounds,
    averageScore,
    checks: results,
    verdict: failed.length
      ? `Failed ${failed.length} of ${results.length} checks after ${rounds} round${rounds === 1 ? "" : "s"}: ${failed
          .map((f) => f.name)
          .join(", ")}.`
      : `Passed all ${results.length} checks (average ${averageScore}/10) after ${rounds} round${rounds === 1 ? "" : "s"}.`,
  };
}

/** Feedback from failed checks, formatted for the rewrite prompt. */
export function critique(results: CheckResult[]): string {
  return results
    .filter((r) => !r.passed)
    .map((r) => `- ${r.name} (${r.score}/10): ${r.feedback}`)
    .join("\n");
}

export type { Check, CheckContext, CheckResult, VerificationResult } from "./types";
