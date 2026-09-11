import type { Check, CheckResult } from "./types";
import { coverage } from "./text";

const POINT_COVERED = 0.5;

/** Deterministic: every key point from the brief has to be covered. */
export const keyPointsCheck: Check = {
  id: "goal.key_points",
  name: "Key points covered",
  kind: "goal",
  async run(ctx): Promise<CheckResult> {
    const points = ctx.brief.keyPoints;
    const missing = points.filter((point) => coverage(point, ctx.script) < POINT_COVERED);
    const covered = points.length - missing.length;
    const ratio = points.length === 0 ? 1 : covered / points.length;
    const passed = missing.length === 0;
    const score = Math.max(1, Math.round(ratio * 10));

    return {
      name: this.name,
      score,
      passed,
      feedback: passed
        ? `All ${points.length} key points from the brief are covered.`
        : `${covered}/${points.length} key points covered. Missing: ${missing
            .map((p) => `"${p}"`)
            .join(", ")}.`,
    };
  },
};
