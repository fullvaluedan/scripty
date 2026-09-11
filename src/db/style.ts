import type { Env } from "../env";
import type { Exemplar, VoiceProfile } from "../style/types";
import { nowIso } from "../lib/ids";

export interface StyleProfile {
  voiceProfile: VoiceProfile;
  exemplars: Exemplar[];
  sourceCount: number;
  updatedAt: string;
}

export async function getStyleProfile(env: Env, userId: string): Promise<StyleProfile | null> {
  const row = await env.DB.prepare(
    `SELECT voice_profile_json, exemplars_json, source_count, updated_at
       FROM style_profiles WHERE user_id = ?`
  )
    .bind(userId)
    .first<{
      voice_profile_json: string;
      exemplars_json: string;
      source_count: number;
      updated_at: string;
    }>();
  if (!row) return null;
  return {
    voiceProfile: JSON.parse(row.voice_profile_json) as VoiceProfile,
    exemplars: JSON.parse(row.exemplars_json) as Exemplar[],
    sourceCount: row.source_count,
    updatedAt: row.updated_at,
  };
}

export async function saveStyleProfile(
  env: Env,
  userId: string,
  voiceProfile: VoiceProfile,
  exemplars: Exemplar[],
  sourceCount: number
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO style_profiles (user_id, voice_profile_json, exemplars_json, source_count, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       voice_profile_json = excluded.voice_profile_json,
       exemplars_json = excluded.exemplars_json,
       source_count = excluded.source_count,
       updated_at = excluded.updated_at`
  )
    .bind(userId, JSON.stringify(voiceProfile), JSON.stringify(exemplars), sourceCount, nowIso())
    .run();
}
