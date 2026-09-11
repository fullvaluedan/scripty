/** Bindings and variables available to the Worker. Secrets are set with `wrangler secret put`. */
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;

  // vars (wrangler.jsonc)
  APP_NAME: string;
  APP_URL: string;
  EMAIL_FROM: string;
  META_MODEL_BASE_URL: string;
  META_MODEL_NAME: string;
  META_MODEL_JUDGE_NAME: string;

  // secrets
  AUTH_SECRET: string;
  RESEND_API_KEY: string;
  META_MODEL_API_KEY: string;
  STRIPE_SECRET_KEY: string;
  STRIPE_WEBHOOK_SECRET: string;
  STRIPE_PRICE_CREATOR?: string;
  STRIPE_PRICE_PRO?: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
}

/** Per-request context carried by Hono. */
export type AppBindings = {
  Bindings: Env;
  Variables: {
    user: SessionUser;
    requestId: string;
  };
};
