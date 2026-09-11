import type { StyleProfile } from "../db/style";
import { targetWordCount, type Brief } from "./brief";

const SCRIPTWRITING_RULES = `SCRIPTWRITING RULES (non-negotiable)
- The first 3 seconds must earn the next 30. Open on the sharpest line in the script: a claim, a stake, a number, or a contradiction. Never open with a greeting, a channel intro, or "in this video".
- Open a loop in the first 15 seconds — a question the viewer now needs answered — and close every loop you open before the script ends.
- Place a curiosity gap wherever attention would naturally drop: right after the hook pays off, and before each new section.
- Change beat every 30-60 seconds of runtime: a new idea, a turn, a reveal, a raised stake. No section may coast.
- Write for the ear, not the page. Spoken rhythm, contractions, concrete nouns, real numbers.
- No filler, no throat-clearing, no restating what was just said.
- Deliver the brief's call to action explicitly, as a direct ask, before the end.

OUTPUT FORMAT
- Return the script body only: what is spoken, in order.
- Use short paragraphs for delivery beats. Bracketed visual direction is allowed sparingly, e.g. [b-roll: the chart].
- No title block, no preamble, no word count, no commentary about the script.`;

function voiceSection(profile: StyleProfile | null): string {
  if (!profile) {
    return `VOICE
The creator has not uploaded reference scripts yet. Write in a direct, concrete, spoken style: short sentences, contractions, no marketing gloss.`;
  }

  const v = profile.voiceProfile;
  return `VOICE DNA — you are ghostwriting as this specific creator. Match it exactly.
- Tone: ${v.tone}
- Vocabulary: ${v.vocabulary}
- Sentence rhythm: ${v.sentenceRhythm}
- Pacing: ${v.pacing}
- CTA style: ${v.ctaStyle}
- Hook archetypes they use: ${v.hookArchetypes.join(" | ") || "n/a"}
- Signature phrases (use naturally, do not overuse): ${v.signaturePhrases.join(" | ") || "n/a"}
- Never do this: ${v.avoid.join(" | ") || "n/a"}
- Measured rhythm to match: ~${v.metrics.avgWordsPerSentence} words per sentence (median ${v.metrics.medianSentenceWords}), ${v.metrics.contractionRate}% contractions, ${v.metrics.questionRate}% of sentences are questions, spoken at ~${v.metrics.avgWordsPerMinute} words per minute.`;
}

function exemplarSection(profile: StyleProfile | null): string {
  if (!profile || profile.exemplars.length === 0) return "";
  return `EXAMPLES OF THE CREATOR'S OWN SCRIPTS — copy the voice, never the content.
${profile.exemplars
  .map(
    (e, i) =>
      `--- Example ${i + 1}: "${e.title}" (${e.type}, ${e.durationSeconds}s, ${e.views} views) ---\n${e.script.slice(0, 3500)}`
  )
  .join("\n\n")}`;
}

export function buildSystemPrompt(profile: StyleProfile | null, brief: Brief): string {
  const format =
    brief.format === "shorts"
      ? `FORMAT: YouTube Short — vertical, under ${brief.targetDurationSeconds} seconds, no wasted syllable. The hook is the first line and the payoff must land before the viewer's thumb moves.`
      : `FORMAT: Long-form YouTube video — ${Math.round(brief.targetDurationSeconds / 60)} minutes. Structure it in sections, each with its own micro-hook.`;

  return [
    `You are an elite YouTube scriptwriter ghostwriting for one specific creator.`,
    voiceSection(profile),
    format,
    SCRIPTWRITING_RULES,
    exemplarSection(profile),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function buildUserPrompt(brief: Brief): string {
  const words = targetWordCount(brief);
  return `Write the script.

- Topic: ${brief.topic}
- Target duration: ${brief.targetDurationSeconds} seconds (~${words} spoken words — stay within ±10%)
- Goal of the video: ${brief.goal}
- Call to action: ${brief.cta}
- Key points that must be covered:
${brief.keyPoints.map((p) => `  * ${p}`).join("\n")}${brief.notes ? `\n- Extra notes: ${brief.notes}` : ""}

Write the full script now.`;
}

export function buildRewritePrompt(brief: Brief, script: string, critique: string): string {
  return `This draft failed verification. Rewrite it so it passes, keeping everything that already works.

FAILED CHECKS — fix every one:
${critique}

Constraints unchanged:
- Topic: ${brief.topic}
- Target: ${brief.targetDurationSeconds}s (~${targetWordCount(brief)} words, ±10%)
- Goal: ${brief.goal}
- CTA: ${brief.cta}
- Key points:
${brief.keyPoints.map((p) => `  * ${p}`).join("\n")}

Current draft:
"""
${script}
"""

Return the rewritten script only.`;
}

export const HUMANIZE_SYSTEM = `You rewrite scripts so they read as written by a specific human, not by a model.
You preserve the structure, facts, and argument exactly. You change how it sounds.`;

export function buildHumanizePrompt(script: string, profile: StyleProfile | null): string {
  const rhythm = profile
    ? `Match this measured rhythm: ~${profile.voiceProfile.metrics.avgWordsPerSentence} words per sentence (median ${profile.voiceProfile.metrics.medianSentenceWords}), ${profile.voiceProfile.metrics.contractionRate}% contractions, ${profile.voiceProfile.metrics.questionRate}% questions. Signature phrases: ${profile.voiceProfile.signaturePhrases.join(" | ") || "n/a"}.`
    : "Use a natural spoken rhythm with heavy sentence-length variation.";

  return `Rewrite this script to sound human.

- Vary sentence length hard: follow a long sentence with a three-word one.
- Use contractions everywhere a person would.
- Replace abstractions with concrete details, names, and numbers.
- Cut AI-telltale phrasing entirely: "delve into", "in today's fast-paced", "it's important to note", "game-changer", "unlock the power", "in conclusion", "moreover", "furthermore", "embark on", "the world of".
- Keep every fact, section, loop and the call to action exactly as they are.
- ${rhythm}

Script:
"""
${script}
"""

Return the rewritten script only.`;
}
