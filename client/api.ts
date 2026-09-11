import type { Me, ScriptDetail, ScriptSummary, TierInfo } from "./types";

export class ApiError extends Error {
  constructor(message: string, public readonly status: number, public readonly code?: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: "same-origin", ...init });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!response.ok) {
    throw new ApiError(
      typeof body.error === "string" ? body.error : `Request failed (${response.status})`,
      response.status,
      typeof body.code === "string" ? body.code : undefined
    );
  }
  return body as T;
}

export const api = {
  me: () => request<Me>("/api/account/me"),
  tiers: () => request<{ tiers: TierInfo[] }>("/api/billing/tiers"),
  scripts: () => request<{ scripts: ScriptSummary[] }>("/api/scripts"),
  script: (id: string) => request<{ script: ScriptDetail }>(`/api/scripts/${id}`),
  styleProfile: () => request<{ profile: unknown }>("/api/style/profile"),
  uploadStyle: (jsonl: string) =>
    request<{ ok: boolean; sourceCount: number; exemplarCount: number }>("/api/style/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonl }),
    }),
  checkout: (tier: string) =>
    request<{ url: string }>("/api/billing/checkout", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ tier }),
    }),
  portal: () => request<{ url: string }>("/api/billing/portal", { method: "POST" }),
};

async function csrfToken(): Promise<string> {
  const response = await fetch("/api/auth/csrf", { credentials: "same-origin" });
  const body = (await response.json()) as { csrfToken?: string };
  return body.csrfToken ?? "";
}

/** Auth.js magic-link sign-in via the Resend provider. */
export async function sendMagicLink(email: string): Promise<void> {
  const body = new URLSearchParams({
    csrfToken: await csrfToken(),
    email,
    callbackUrl: `${location.origin}/dashboard`,
  });
  const response = await fetch("/api/auth/signin/resend", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
    },
    body,
  });
  if (!response.ok) {
    throw new ApiError("Could not send the sign-in link. Check the email address.", response.status);
  }
  const result = (await response.json().catch(() => ({}))) as { url?: string };
  if (result.url && result.url.includes("error")) {
    throw new ApiError("Could not send the sign-in link.", 400);
  }
}

export async function signOut(): Promise<void> {
  await fetch("/api/auth/signout", {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      "X-Auth-Return-Redirect": "1",
    },
    body: new URLSearchParams({ csrfToken: await csrfToken() }),
  });
}
