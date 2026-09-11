import type { Check, CheckResult } from "./types";
import { coverage, tokens } from "./text";

const CTA_VERBS = [
  "subscribe","comment","like","click","download","watch","follow","join","grab","check out",
  "sign up","link in","description","below","share","save","tap","swipe","hit the",
];

/** Deterministic: the brief's CTA has to actually appear, near the end. */
export const ctaCheck: Check = {
  id: "goal.cta",
  name: "CTA present",
  kind: "goal",
  async run(ctx): Promise<CheckResult> {
    const lower = ctx.script.toLowerCase();
    const ctaCoverage = coverage(ctx.brief.cta, ctx.script);
    const hasVerb = CTA_VERBS.some((verb) => lower.includes(verb));

    const all = tokens(ctx.script);
    const lastQuarter = all.slice(Math.floor(all.length * 0.75)).join(" ");
    const inClosing = coverage(ctx.brief.cta, lastQuarter) >= 0.4 || CTA_VERBS.some((v) => lastQuarter.includes(v));

    const passed = ctaCoverage >= 0.5 && hasVerb;
    let score = 1;
    if (ctaCoverage >= 0.5) score += 5;
    else if (ctaCoverage >= 0.25) score += 2;
    if (hasVerb) score += 2;
    if (inClosing) score += 2;
    score = Math.min(10, score);

    return {
      name: this.name,
      score,
      passed,
      feedback: passed
        ? `The CTA "${ctx.brief.cta}" is delivered${inClosing ? " in the closing section" : ", though not near the end"}.`
        : `The brief asked for this CTA: "${ctx.brief.cta}". It is missing or only hinted at. State it explicitly as a direct ask before the script ends.`,
    };
  },
};
