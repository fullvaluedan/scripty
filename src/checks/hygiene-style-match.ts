import { PASS_THRESHOLD } from "../config";
import { extractJson } from "../lib/json";
import { computeMetrics } from "../style/metrics";
import type { Check, CheckResult } from "./types";

/** Phrasings that mark text as machine-written to most viewers. */
const AI_TELLTALES = [
  "delve into","in today's fast-paced","it's important to note","in conclusion","furthermore",
  "moreover","navigate the complexities","unlock the power","game-changer","tapestry",
  "a testament to","when it comes to","at the end of the day, it's about","embark on",
  "let's dive in","in this video, we will explore","the world of","revolutionize",
];

const STYLE_SYSTEM = `You compare a draft script against a creator's own writing.
You are judging whether the draft sounds like the same human wrote it — not whether it is good.
Generic, even, over-polished writing scores low. Reply with JSON only.`;

/**
 * AI-flag hygiene: how close the draft sits to the owner's own writing, plus a
 * deterministic sweep for telltale machine phrasing. A low score triggers the
 * humanising rewrite pass in the pipeline.
 */
export const styleMatchCheck: Check = {
  id: "hygiene.style_match",
  name: "Sounds human / on-voice",
  kind: "hygiene",
  async run(ctx): Promise<CheckResult> {
    const lower = ctx.script.toLowerCase();
    const telltales = AI_TELLTALES.filter((phrase) => lower.includes(phrase));

    if (!ctx.profile) {
      // No style profile yet: fall back to the deterministic sweep alone.
      const score = Math.max(1, 9 - telltales.length * 2);
      return {
        name: this.name,
        score,
        passed: score >= PASS_THRESHOLD,
        feedback: telltales.length
          ? `No style profile uploaded yet, and the draft uses AI-telltale phrasing: ${telltales.join(", ")}.`
          : "No style profile uploaded yet. Upload reference scripts so this check can compare against your own voice.",
      };
    }

    const draftMetrics = computeMetrics([
      { title: "draft", type: ctx.brief.format === "shorts" ? "short" : "long", duration_seconds: ctx.brief.targetDurationSeconds, views: 0, script: ctx.script },
    ]);
    const owner = ctx.profile.voiceProfile.metrics;

    const result = await ctx.llm.generate({
      userId: ctx.userId,
      requestId: ctx.requestId,
      purpose: "style-match",
      systemPrompt: STYLE_SYSTEM,
      userPrompt: `The creator's voice profile:
${JSON.stringify(ctx.profile.voiceProfile, null, 2)}

One of the creator's own scripts:
"""
${(ctx.profile.exemplars[0]?.script ?? "").slice(0, 3000)}
"""

The draft to compare:
"""
${ctx.script}
"""

Measured rhythm — creator: ${owner.avgWordsPerSentence} words/sentence (median ${owner.medianSentenceWords}), ${owner.contractionRate}% contractions, ${owner.questionRate}% questions.
Measured rhythm — draft: ${draftMetrics.avgWordsPerSentence} words/sentence (median ${draftMetrics.medianSentenceWords}), ${draftMetrics.contractionRate}% contractions, ${draftMetrics.questionRate}% questions.

Return exactly: { "score": 0, "feedback": "what specifically reads as generic AI writing and how to fix it" }`,
      options: { temperature: 0.2, maxTokens: 800 },
    });

    const parsed = extractJson<{ score?: number; feedback?: string }>(result.text);
    const rawScore = Number(parsed?.score);
    let score = Number.isFinite(rawScore) ? Math.min(10, Math.max(1, Math.round(rawScore))) : 5;

    // Telltale phrases are objective; they cap the score regardless of the judge.
    if (telltales.length > 0) score = Math.min(score, PASS_THRESHOLD - 1);

    const feedback = [
      parsed?.feedback?.trim() || "No style feedback returned.",
      telltales.length ? `AI-telltale phrasing found: ${telltales.join(", ")}.` : "",
    ]
      .filter(Boolean)
      .join(" ");

    return { name: this.name, score, passed: score >= PASS_THRESHOLD, feedback };
  },
};
