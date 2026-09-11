import { describe, expect, it } from "vitest";
import { parseBrief, targetWordCount, BriefError } from "../src/generate/brief";
import { wordCountCheck } from "../src/checks/goal-word-count";
import { ctaCheck } from "../src/checks/goal-cta";
import { keyPointsCheck } from "../src/checks/goal-key-points";
import { summarize, critique } from "../src/checks";
import { extractJson } from "../src/lib/json";
import { parseJsonl, selectExemplars, IngestError } from "../src/style/ingest";
import { computeMetrics } from "../src/style/metrics";
import type { CheckContext } from "../src/checks/types";

const brief = parseBrief({
  topic: "Why creators quit at 1000 subscribers",
  format: "long",
  targetDurationSeconds: 60,
  goal: "Convince creators to stay consistent",
  cta: "Subscribe for the upload challenge",
  keyPoints: ["The subscriber wall", "Consistency beats virality"],
});

function context(script: string): CheckContext {
  return {
    env: {} as never,
    userId: "u1",
    requestId: "r1",
    brief,
    script,
    profile: null,
    llm: {} as never,
    judge: async () => {
      throw new Error("deterministic checks must not call the judge");
    },
  };
}

describe("brief parsing", () => {
  it("rejects a missing topic", () => {
    expect(() => parseBrief({ format: "long" })).toThrow(BriefError);
  });

  it("rejects a Short longer than three minutes", () => {
    expect(() =>
      parseBrief({ ...brief, format: "shorts", targetDurationSeconds: 600 })
    ).toThrow(BriefError);
  });

  it("turns duration into a word budget", () => {
    expect(targetWordCount(brief)).toBe(150);
  });
});

describe("goal checks", () => {
  it("passes when the length is within 10% of target", async () => {
    const result = await wordCountCheck.run(context("word ".repeat(150)));
    expect(result.passed).toBe(true);
    expect(result.score).toBe(10);
  });

  it("fails and says how much to cut when too long", async () => {
    const result = await wordCountCheck.run(context("word ".repeat(300)));
    expect(result.passed).toBe(false);
    expect(result.feedback).toContain("Cut roughly");
  });

  it("passes the CTA check when the ask is delivered near the end", async () => {
    const script = `${"filler ".repeat(100)} So subscribe for the upload challenge.`;
    const result = await ctaCheck.run(context(script));
    expect(result.passed).toBe(true);
  });

  it("fails the CTA check when the ask is missing", async () => {
    const result = await ctaCheck.run(context("filler ".repeat(120)));
    expect(result.passed).toBe(false);
  });

  it("names the key points that are missing", async () => {
    const result = await keyPointsCheck.run(
      context("Everyone hits the subscriber wall around a thousand subs.")
    );
    expect(result.passed).toBe(false);
    expect(result.feedback).toContain("Consistency beats virality");
  });

  it("passes when every key point is covered", async () => {
    const result = await keyPointsCheck.run(
      context("The subscriber wall is real, and consistency beats virality every time.")
    );
    expect(result.passed).toBe(true);
  });
});

describe("verdict", () => {
  const results = [
    { name: "A", score: 9, passed: true, feedback: "good" },
    { name: "B", score: 4, passed: false, feedback: "fix the hook" },
  ];

  it("fails overall when one check fails", () => {
    const summary = summarize(results, 2);
    expect(summary.passed).toBe(false);
    expect(summary.averageScore).toBe(6.5);
    expect(summary.verdict).toContain("Failed 1 of 2");
  });

  it("only feeds failed checks back into the rewrite", () => {
    expect(critique(results)).toBe("- B (4/10): fix the hook");
  });
});

describe("json extraction", () => {
  it("reads JSON out of a fenced block", () => {
    expect(extractJson<{ score: number }>('```json\n{"score": 8}\n```')).toEqual({ score: 8 });
  });

  it("reads JSON surrounded by prose", () => {
    expect(extractJson<{ a: number }>('Sure! {"a": 1} Hope that helps.')).toEqual({ a: 1 });
  });

  it("returns null when there is nothing parseable", () => {
    expect(extractJson("no json here")).toBeNull();
  });
});

describe("style ingestion", () => {
  const line = (title: string, type: "long" | "short", views: number) =>
    JSON.stringify({
      title,
      type,
      duration_seconds: type === "short" ? 45 : 600,
      views,
      script: `This is a reference script about growth. ${"It has real sentences. ".repeat(10)}`,
    });

  it("rejects fewer than three reference scripts", () => {
    expect(() => parseJsonl(line("a", "long", 10))).toThrow(IngestError);
  });

  it("parses a valid library", () => {
    const raw = [line("a", "long", 10), line("b", "short", 99), line("c", "long", 50)].join("\n");
    expect(parseJsonl(raw)).toHaveLength(3);
  });

  it("reports the offending line number", () => {
    const raw = [line("a", "long", 10), "{not json", line("c", "long", 50)].join("\n");
    expect(() => parseJsonl(raw)).toThrow(/Line 2/);
  });

  it("picks exemplars from both formats, best performers first", () => {
    const scripts = parseJsonl(
      [line("a", "long", 10), line("b", "short", 99), line("c", "long", 5000)].join("\n")
    );
    const exemplars = selectExemplars(scripts);
    expect(exemplars[0]?.title).toBe("c");
    expect(exemplars.map((e) => e.type)).toContain("short");
  });
});

describe("voice metrics", () => {
  it("measures rhythm from the reference scripts", () => {
    const metrics = computeMetrics([
      {
        title: "t",
        type: "long",
        duration_seconds: 60,
        views: 0,
        script: "I can't stop. Why does this work? Because it does.",
      },
    ]);
    expect(metrics.scriptsAnalyzed).toBe(1);
    expect(metrics.avgWordsPerMinute).toBe(10);
    expect(metrics.questionRate).toBeGreaterThan(0);
    expect(metrics.contractionRate).toBeGreaterThan(0);
  });
});
