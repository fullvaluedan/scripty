/**
 * Pulls a JSON object out of a model response that may be wrapped in prose or
 * fenced code. Returns null when nothing parseable is found.
 */
export function extractJson<T>(text: string): T | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [fenced?.[1], text].filter((c): c is string => Boolean(c));

  for (const candidate of candidates) {
    const trimmed = candidate.trim();
    const direct = tryParse<T>(trimmed);
    if (direct !== null) return direct;

    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const sliced = tryParse<T>(trimmed.slice(start, end + 1));
      if (sliced !== null) return sliced;
    }
  }
  return null;
}

function tryParse<T>(text: string): T | null {
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
}
