import type { Check, CheckResult } from "./types";
import { targetWordCount } from "../generate/brief";
import { countWords } from "./text";

/** Deterministic: the script has to fit the requested runtime within ±10%. */
export const wordCountCheck: Check = {
  id: "goal.word_count",
  name: "Length on target",
  kind: "goal",
  async run(ctx): Promise<CheckResult> {
    const target = targetWordCount(ctx.brief);
    const actual = countWords(ctx.script);
    const drift = Math.abs(actual - target) / Math.max(1, target);
    const passed = drift <= 0.1;

    // 10 at zero drift, 1 at 50% drift or worse.
    const score = Math.max(1, Math.min(10, Math.round(10 - (drift / 0.5) * 9)));
    const seconds = ctx.brief.targetDurationSeconds;

    return {
      name: this.name,
      score,
      passed,
      feedback: passed
        ? `${actual} words for a ${seconds}s video (target ${target}, within ±10%).`
        : `${actual} words but the ${seconds}s target needs about ${target} (±${Math.round(target * 0.1)}). ${
            actual > target
              ? `Cut roughly ${actual - target} words.`
              : `Add roughly ${target - actual} words.`
          }`,
    };
  },
};
