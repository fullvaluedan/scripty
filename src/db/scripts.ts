import type { Env } from "../env";
import type { VerificationResult } from "../checks/types";
import type { Brief } from "../generate/brief";
import { newId, nowIso } from "../lib/ids";

export interface ScriptRow {
  id: string;
  user_id: string;
  title: string;
  format: "long" | "shorts";
  brief_json: string;
  content: string;
  verification_json: string | null;
  passed: number;
  rounds: number;
  token_cost: number;
  status: string;
  created_at: string;
}

export interface ScriptRecord {
  id: string;
  title: string;
  format: "long" | "shorts";
  brief: Brief;
  content: string;
  verification: VerificationResult | null;
  passed: boolean;
  rounds: number;
  tokenCost: number;
  status: string;
  createdAt: string;
}

export function hydrate(row: ScriptRow): ScriptRecord {
  return {
    id: row.id,
    title: row.title,
    format: row.format,
    brief: JSON.parse(row.brief_json) as Brief,
    content: row.content,
    verification: row.verification_json
      ? (JSON.parse(row.verification_json) as VerificationResult)
      : null,
    passed: row.passed === 1,
    rounds: row.rounds,
    tokenCost: row.token_cost,
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function createScript(
  env: Env,
  userId: string,
  brief: Brief
): Promise<string> {
  const id = newId("scr");
  await env.DB.prepare(
    `INSERT INTO scripts (id, user_id, title, format, brief_json, content, status, created_at)
     VALUES (?, ?, ?, ?, ?, '', 'generating', ?)`
  )
    .bind(id, userId, brief.topic.slice(0, 120), brief.format, JSON.stringify(brief), nowIso())
    .run();
  return id;
}

export async function finishScript(
  env: Env,
  id: string,
  args: {
    title: string;
    content: string;
    verification: VerificationResult;
    rounds: number;
    tokenCost: number;
  }
): Promise<void> {
  await env.DB.prepare(
    `UPDATE scripts
        SET title = ?, content = ?, verification_json = ?, passed = ?, rounds = ?, token_cost = ?, status = 'complete'
      WHERE id = ?`
  )
    .bind(
      args.title.slice(0, 200),
      args.content,
      JSON.stringify(args.verification),
      args.verification.passed ? 1 : 0,
      args.rounds,
      args.tokenCost,
      id
    )
    .run();
}

export async function failScript(env: Env, id: string, message: string): Promise<void> {
  await env.DB.prepare(`UPDATE scripts SET status = 'failed', content = ? WHERE id = ?`)
    .bind(message, id)
    .run();
}

export async function listScripts(env: Env, userId: string, limit = 50): Promise<ScriptRecord[]> {
  const { results } = await env.DB.prepare(
    `SELECT * FROM scripts WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`
  )
    .bind(userId, limit)
    .all<ScriptRow>();
  return (results ?? []).map(hydrate);
}

export async function getScript(
  env: Env,
  userId: string,
  id: string
): Promise<ScriptRecord | null> {
  const row = await env.DB.prepare(`SELECT * FROM scripts WHERE id = ? AND user_id = ?`)
    .bind(id, userId)
    .first<ScriptRow>();
  return row ? hydrate(row) : null;
}
