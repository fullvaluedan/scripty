import { Hono } from "hono";
import type { AppBindings } from "../env";
import { getScript, listScripts } from "../db/scripts";
import { requireAuth } from "./middleware";

export const scriptRoutes = new Hono<AppBindings>();

scriptRoutes.use("*", requireAuth);

scriptRoutes.get("/", async (c) => {
  const scripts = await listScripts(c.env, c.get("user").id);
  return c.json({
    scripts: scripts.map((s) => ({
      id: s.id,
      title: s.title,
      format: s.format,
      passed: s.passed,
      rounds: s.rounds,
      tokenCost: s.tokenCost,
      status: s.status,
      averageScore: s.verification?.averageScore ?? null,
      createdAt: s.createdAt,
    })),
  });
});

scriptRoutes.get("/:id", async (c) => {
  const script = await getScript(c.env, c.get("user").id, c.req.param("id"));
  if (!script) return c.json({ error: "Script not found." }, 404);
  return c.json({ script });
});
