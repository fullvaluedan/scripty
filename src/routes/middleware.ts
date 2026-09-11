import type { MiddlewareHandler } from "hono";
import type { AppBindings } from "../env";
import { getSessionUser } from "../auth";
import { newId } from "../lib/ids";

export const withRequestId: MiddlewareHandler<AppBindings> = async (c, next) => {
  c.set("requestId", c.req.header("cf-ray") ?? newId("req"));
  await next();
};

/** Rejects anonymous requests. Everything under /api (except auth and the
 *  Stripe webhook) goes through this. */
export const requireAuth: MiddlewareHandler<AppBindings> = async (c, next) => {
  const user = await getSessionUser(c.req.raw, c.env);
  if (!user) return c.json({ error: "Not signed in." }, 401);
  c.set("user", user);
  await next();
};
