import type { Env } from "../env";

export interface LedgerEntry {
  id: string;
  request_id: string;
  purpose: string;
  model: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  created_at: string;
}

export async function recentLedger(env: Env, userId: string, limit = 25): Promise<LedgerEntry[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, request_id, purpose, model, prompt_tokens, completion_tokens, created_at
       FROM token_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
  )
    .bind(userId, limit)
    .all<LedgerEntry>();
  return results ?? [];
}
