import { describe, expect, it } from "vitest";
import { generateVerifiedScript } from "../src/generate/pipeline";
import { parseBrief } from "../src/generate/brief";
import type { MeteredLlm, MeteredCall } from "../src/llm/metering";
import type { Env } from "../src/env";

const brief = parseBrief({
  topic: "Why creators quit at 1000 subscribers",
  format: "shorts",
  targetDurationSeconds: 60,
  goal: "Keep new creators posting",
  cta: "Subscribe for the upload challenge",
  keyPoints: ["The subscriber wall", "Consistency beats virality"],
});

/** A draft of the right length that covers the brief. */
function goodDraft(words = 150): string {
  const body =
    "The subscriber wall is where consistency beats virality and everyone quits. ";
  let script = "";
  while (script.split(/\s+/).filter(Boolean).length < words - 8) script += body;
  return `${script} So subscribe for the upload challenge.`;
}

const PERFECT_JUDGE = JSON.stringify({
  hook: { score: 9, feedback: "Strong." },
  openLoops: { score: 8, feedback: "Closed." },
  curiosityGaps: { score: 8, feedback: "Well placed." },
  retentionBeats: { score: 8, feedback: "Every 40s." },
});

/** Env stub: only the style-profile lookup touches the database. */
const env = {
  META_MODEL_JUDGE_NAME: "",
  DB: {
    prepare: () => ({ bind: () => ({ first: async () => null }) }),
  },
} as unknown as Env;

function stubLlm(drafts: string[]): MeteredLlm & { calls: string[] } {
  const queue = [...drafts];
  const calls: string[] = [];
  const stub = {
    totalTokens: 0,
    calls,
    async generate(call: MeteredCall) {
      calls.push(call.purpose);
      stub.totalTokens += 100;
      const text = call.purpose === "judge" ? PERFECT_JUDGE : queue.shift() ?? goodDraft();
      return { text, usage: { promptTokens: 60, completionTokens: 40 }, model: "stub" };
    },
  };
  return stub as unknown as MeteredLlm & { calls: string[] };
}

describe("generation pipeline", () => {
  it("returns after one round when the first draft passes every check", async () => {
    const llm = stubLlm([goodDraft()]);
    const result = await generateVerifiedScript(env, {
      userId: "u1",
      requestId: "r1",
      brief,
      llm,
    });

    expect(result.verification.passed).toBe(true);
    expect(result.rounds).toBe(1);
    expect(llm.calls.filter((c) => c === "generate")).toHaveLength(1);
    expect(llm.calls.filter((c) => c === "rewrite")).toHaveLength(0);
    // One judging pass per round, shared by all four quality checks.
    expect(llm.calls.filter((c) => c === "judge")).toHaveLength(1);
  });

  it("feeds the critique back and rewrites until the script passes", async () => {
    const llm = stubLlm(["Too short to fill a minute.", goodDraft()]);
    const result = await generateVerifiedScript(env, {
      userId: "u1",
      requestId: "r1",
      brief,
      llm,
    });

    expect(result.rounds).toBe(2);
    expect(result.verification.passed).toBe(true);
    expect(llm.calls).toContain("rewrite");
  });

  it("stops after the maximum rewrite rounds and reports the failure", async () => {
    const llm = stubLlm(["short", "short", "short", "short", "short"]);
    const events: string[] = [];
    const result = await generateVerifiedScript(env, {
      userId: "u1",
      requestId: "r1",
      brief,
      llm,
      onEvent: (event) => {
        events.push(event.type);
      },
    });

    expect(result.verification.passed).toBe(false);
    expect(result.rounds).toBe(4); // first draft + 3 rewrite rounds
    expect(result.verification.verdict).toContain("Failed");
    expect(events).toContain("done");
  });

  it("reports the tokens the whole run cost", async () => {
    const llm = stubLlm([goodDraft()]);
    const result = await generateVerifiedScript(env, {
      userId: "u1",
      requestId: "r1",
      brief,
      llm,
    });
    expect(result.tokenCost).toBeGreaterThan(0);
  });
});
