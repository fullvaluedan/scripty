import { Auth, type AuthConfig } from "@auth/core";
import Resend from "@auth/core/providers/resend";
import { D1Adapter } from "@auth/d1-adapter";
import type { Env, SessionUser } from "./env";
import { ensureUserProvisioned } from "./db/users";

const SESSION_COOKIE_NAMES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
];

export function authConfig(env: Env): AuthConfig {
  return {
    basePath: "/api/auth",
    secret: env.AUTH_SECRET,
    trustHost: true,
    adapter: D1Adapter(env.DB),
    session: { strategy: "database", maxAge: 60 * 60 * 24 * 30 },
    providers: [
      Resend({
        apiKey: env.RESEND_API_KEY,
        from: env.EMAIL_FROM,
        name: "Email magic link",
      }),
    ],
    pages: {
      signIn: "/signin",
      verifyRequest: "/signin?sent=1",
      error: "/signin",
    },
    events: {
      // A brand-new user gets a free-tier subscription row and quota immediately.
      async createUser({ user }) {
        if (user.id) await ensureUserProvisioned(env, user.id);
      },
    },
  };
}

export function handleAuthRequest(request: Request, env: Env): Promise<Response> {
  return Auth(request, authConfig(env));
}

function readSessionToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const name = part.slice(0, idx).trim();
    if (SESSION_COOKIE_NAMES.includes(name)) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

/**
 * Resolves the signed-in user from the Auth.js database session.
 * Returns null when there is no valid, unexpired session.
 */
export async function getSessionUser(request: Request, env: Env): Promise<SessionUser | null> {
  const token = readSessionToken(request);
  if (!token) return null;

  const row = await env.DB.prepare(
    `SELECT u.id AS id, u.email AS email, u.name AS name, s.expires AS expires
       FROM sessions s
       JOIN users u ON u.id = s.userId
      WHERE s.sessionToken = ?`
  )
    .bind(token)
    .first<{ id: string; email: string | null; name: string | null; expires: string }>();

  if (!row) return null;
  if (new Date(row.expires).getTime() <= Date.now()) return null;
  if (!row.email) return null;

  return { id: row.id, email: row.email, name: row.name };
}
