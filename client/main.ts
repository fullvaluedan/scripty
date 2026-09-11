import { api, ApiError, sendMagicLink, signOut } from "./api";
import { escapeHtml, formatDate, formatDuration, formatNumber, qs } from "./dom";
import type { Me, ScriptDetail, TierInfo, Verification } from "./types";

const app = document.getElementById("app") as HTMLElement;
const nav = document.getElementById("nav") as HTMLElement;

let cachedMe: Me | null = null;
let meLoaded = false;

async function currentUser(force = false): Promise<Me | null> {
  if (meLoaded && !force) return cachedMe;
  try {
    cachedMe = await api.me();
  } catch {
    cachedMe = null;
  }
  meLoaded = true;
  return cachedMe;
}

/* ------------------------------------------------------------------ router */

function navigate(path: string): void {
  history.pushState({}, "", path);
  void render();
}

document.addEventListener("click", (event) => {
  const target = (event.target as HTMLElement).closest("a[data-link]") as HTMLAnchorElement | null;
  if (!target) return;
  event.preventDefault();
  navigate(new URL(target.href).pathname + new URL(target.href).search);
});

window.addEventListener("popstate", () => void render());

async function render(): Promise<void> {
  const path = location.pathname;
  const me = await currentUser();
  renderNav(me);

  if (path === "/" ) return renderLanding(me);
  if (path === "/pricing") return renderPricing(me);
  if (path === "/signin") return renderSignIn();
  if (path === "/dashboard") return requireUser(me, renderDashboard);
  if (path === "/generator") return requireUser(me, renderGenerator);
  if (path === "/style") return requireUser(me, renderStyle);
  if (path.startsWith("/scripts/")) {
    const id = path.slice("/scripts/".length);
    return requireUser(me, (user) => renderScript(user, id));
  }
  app.innerHTML = `<h1>Page not found</h1><p><a href="/" data-link>Back home</a></p>`;
}

function requireUser(me: Me | null, page: (me: Me) => void | Promise<void>): void {
  if (!me) {
    navigate("/signin");
    return;
  }
  void page(me);
}

function renderNav(me: Me | null): void {
  nav.innerHTML = me
    ? `<a href="/generator" data-link>Generator</a>
       <a href="/dashboard" data-link>Dashboard</a>
       <a href="/style" data-link>Voice</a>
       <a href="/pricing" data-link>Plans</a>
       <button id="signout">Sign out</button>`
    : `<a href="/pricing" data-link>Pricing</a>
       <a href="/signin" data-link>Sign in</a>`;

  qs<HTMLButtonElement>("#signout", nav)?.addEventListener("click", async () => {
    await signOut();
    meLoaded = false;
    navigate("/");
  });
}

/* ------------------------------------------------------------------- pages */

function renderLanding(me: Me | null): void {
  app.innerHTML = `
  <section class="hero stack">
    <h1>YouTube scripts in your voice —<br />verified before you read them.</h1>
    <p class="lede">Upload your own scripts once. Every script after that is written in your voice, with a hook in the first three seconds, open loops that actually close, and a retention beat every 30–60 seconds — then checked against your brief before it reaches you.</p>
    <div class="row" style="max-width:420px">
      <a class="btn" href="${me ? "/generator" : "/signin"}" data-link>${me ? "Open the generator" : "Start free"}</a>
      <a class="btn secondary" href="/pricing" data-link>See plans</a>
    </div>
  </section>

  <section class="grid cols-3" style="margin-top:36px">
    <div class="card"><h3>Your voice, not a generic one</h3><p class="small">10–15 of your own scripts become a voice profile: tone, rhythm, hook archetypes, signature phrases — plus few-shot exemplars used on every generation.</p></div>
    <div class="card"><h3>Verification, not vibes</h3><p class="small">Deterministic goal checks (length, CTA, key points) plus an LLM judge on hook, loops, curiosity gaps and retention beats. Fails get rewritten automatically, up to three rounds.</p></div>
    <div class="card"><h3>AI-flag hygiene</h3><p class="small">Every draft is compared against your own writing. If it reads like a machine wrote it, it gets a humanising pass before delivery.</p></div>
  </section>`;
}

async function renderPricing(me: Me | null): Promise<void> {
  app.innerHTML = `<h1>Plans</h1><p class="lede">Every plan includes the full verification layer. Tokens cover generation, rewriting and judging.</p><div id="tiers" class="grid cols-3" style="margin-top:24px"><div class="loading">Loading plans…</div></div>`;

  const { tiers } = await api.tiers();
  const container = qs<HTMLElement>("#tiers")!;
  container.innerHTML = tiers.map((tier) => tierCard(tier, me)).join("");

  container.querySelectorAll<HTMLButtonElement>("button[data-tier]").forEach((button) => {
    button.addEventListener("click", async () => {
      if (!me) return navigate("/signin");
      button.disabled = true;
      button.textContent = "Opening checkout…";
      try {
        const { url } = await api.checkout(button.dataset.tier!);
        location.href = url;
      } catch (error) {
        button.disabled = false;
        button.textContent = "Try again";
        showNotice(container, (error as Error).message, "err");
      }
    });
  });
}

function tierCard(tier: TierInfo, me: Me | null): string {
  const current = me?.quota.tier === tier.id;
  const action = current
    ? `<button class="btn secondary block" disabled>Current plan</button>`
    : tier.id === "free"
      ? `<a class="btn secondary block" href="${me ? "/dashboard" : "/signin"}" data-link>${me ? "Included" : "Start free"}</a>`
      : `<button class="btn block" data-tier="${escapeHtml(tier.id)}">Choose ${escapeHtml(tier.name)}</button>`;

  return `<div class="card stack">
    <h2>${escapeHtml(tier.name)}</h2>
    <div class="price">${escapeHtml(tier.priceLabel)}</div>
    <div class="small muted">${formatNumber(tier.monthlyAllowance)} tokens / month</div>
    <ul class="features">${tier.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>
    ${action}
  </div>`;
}

function renderSignIn(): void {
  const sent = new URLSearchParams(location.search).get("sent");
  app.innerHTML = `
  <div class="card stack" style="max-width:440px;margin:32px auto">
    <h1 style="font-size:26px">Sign in</h1>
    <p class="small">We email you a one-time link. No password.</p>
    ${sent ? `<div class="notice ok">Check your inbox for the sign-in link.</div>` : ""}
    <form id="signin-form">
      <label for="email">Email address</label>
      <input id="email" name="email" type="email" required autocomplete="email" placeholder="you@channel.com" />
      <button class="btn block" style="margin-top:16px" type="submit">Email me a link</button>
    </form>
    <div id="signin-msg"></div>
  </div>`;

  qs<HTMLFormElement>("#signin-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = qs<HTMLButtonElement>("#signin-form button")!;
    const email = qs<HTMLInputElement>("#email")!.value.trim();
    const msg = qs<HTMLElement>("#signin-msg")!;
    button.disabled = true;
    button.textContent = "Sending…";
    try {
      await sendMagicLink(email);
      msg.innerHTML = `<div class="notice ok">Link sent to ${escapeHtml(email)}. Check your inbox.</div>`;
      button.textContent = "Link sent";
    } catch (error) {
      msg.innerHTML = `<div class="notice err">${escapeHtml((error as Error).message)}</div>`;
      button.disabled = false;
      button.textContent = "Try again";
    }
  });
}

async function renderDashboard(me: Me): Promise<void> {
  const usedPct = Math.min(100, (me.quota.usedThisPeriod / Math.max(1, me.quota.monthlyAllowance)) * 100);
  const checkout = new URLSearchParams(location.search).get("checkout");

  app.innerHTML = `
  ${checkout === "success" ? `<div class="notice ok">Subscription active. Your new token allowance is ready.</div>` : ""}
  <h1>Dashboard</h1>
  <div class="grid cols-2" style="margin-top:20px">
    <div class="card stack">
      <h2>Tokens this period</h2>
      <div class="meter"><div style="width:${usedPct}%"></div></div>
      <div class="small muted">${formatNumber(me.quota.remaining)} of ${formatNumber(me.quota.monthlyAllowance)} left · ${escapeHtml(me.quota.tierName)} plan</div>
      ${me.quota.periodEnd ? `<div class="small muted">Resets ${formatDate(me.quota.periodEnd)}</div>` : ""}
      <div class="row">
        <a class="btn" href="/generator" data-link>New script</a>
        ${me.subscription.hasStripeSubscription
          ? `<button class="btn secondary" id="portal">Manage billing</button>`
          : `<a class="btn secondary" href="/pricing" data-link>Upgrade</a>`}
      </div>
    </div>
    <div class="card stack">
      <h2>Your voice</h2>
      ${me.styleProfile
        ? `<p class="small">Built from ${me.styleProfile.sourceCount} reference scripts, ${me.styleProfile.exemplarCount} used as exemplars. Updated ${formatDate(me.styleProfile.updatedAt)}.</p>`
        : `<p class="small">No voice profile yet. Upload 10–15 of your own scripts so every generation sounds like you.</p>`}
      <a class="btn secondary" href="/style" data-link>${me.styleProfile ? "Update voice profile" : "Upload reference scripts"}</a>
    </div>
  </div>

  <div class="card stack" style="margin-top:16px">
    <h2>Past scripts</h2>
    <div id="scripts" class="list"><div class="loading">Loading…</div></div>
  </div>`;

  qs<HTMLButtonElement>("#portal")?.addEventListener("click", async () => {
    try {
      const { url } = await api.portal();
      location.href = url;
    } catch (error) {
      showNotice(app, (error as Error).message, "err");
    }
  });

  const list = qs<HTMLElement>("#scripts")!;
  const { scripts } = await api.scripts();
  list.innerHTML = scripts.length
    ? scripts
        .map(
          (s) => `<a href="/scripts/${escapeHtml(s.id)}" data-link>
            <strong>${escapeHtml(s.title)}</strong>
            <div class="small muted">${s.format === "shorts" ? "Short" : "Long-form"} · ${formatDate(s.createdAt)} ·
              ${s.status === "complete"
                ? `<span class="badge ${s.passed ? "ok" : "bad"}">${s.passed ? "Passed" : "Failed"}${s.averageScore !== null ? ` ${s.averageScore}/10` : ""}</span>`
                : `<span class="badge">${escapeHtml(s.status)}</span>`}
              · ${formatNumber(s.tokenCost)} tokens</div>
          </a>`
        )
        .join("")
    : `<p class="small">Nothing yet. <a href="/generator" data-link>Write your first script.</a></p>`;
}

async function renderStyle(me: Me): Promise<void> {
  app.innerHTML = `
  <h1>Your voice profile</h1>
  <p class="lede">Upload 10–15 of your own scripts as JSONL — one JSON object per line. They become your voice profile plus the few-shot exemplars used on every generation.</p>
  ${me.styleProfile ? `<div class="notice ok">Current profile: ${me.styleProfile.sourceCount} scripts, updated ${formatDate(me.styleProfile.updatedAt)}. Uploading again replaces it.</div>` : ""}
  <div class="card stack" style="margin-top:16px">
    <h2>JSONL format</h2>
    <pre class="script small" style="overflow-x:auto">{"title": "I quit my job", "type": "long", "duration_seconds": 612, "views": 48000, "script": "full text..."}
{"title": "3 second hook", "type": "short", "duration_seconds": 41, "views": 120000, "script": "full text..."}</pre>
    <form id="style-form">
      <label for="file">Upload a .jsonl file</label>
      <input id="file" type="file" accept=".jsonl,.txt,application/json" />
      <label for="jsonl">…or paste the JSONL here</label>
      <textarea id="jsonl" spellcheck="false" placeholder='{"title": "...", "type": "long", "duration_seconds": 600, "views": 1000, "script": "..."}'></textarea>
      <button class="btn" style="margin-top:16px" type="submit">Analyse my voice</button>
    </form>
    <div id="style-msg"></div>
  </div>`;

  const textarea = qs<HTMLTextAreaElement>("#jsonl")!;
  qs<HTMLInputElement>("#file")!.addEventListener("change", async (event) => {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file) textarea.value = await file.text();
  });

  qs<HTMLFormElement>("#style-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = qs<HTMLButtonElement>("#style-form button")!;
    const msg = qs<HTMLElement>("#style-msg")!;
    button.disabled = true;
    button.textContent = "Analysing…";
    msg.innerHTML = "";
    try {
      const result = await api.uploadStyle(textarea.value);
      meLoaded = false;
      msg.innerHTML = `<div class="notice ok">Voice profile built from ${result.sourceCount} scripts (${result.exemplarCount} exemplars). <a href="/generator" data-link>Write a script</a>.</div>`;
      button.textContent = "Done";
    } catch (error) {
      msg.innerHTML = `<div class="notice err">${escapeHtml((error as Error).message)}</div>`;
      button.disabled = false;
      button.textContent = "Try again";
    }
  });
}

/* --------------------------------------------------------------- generator */

async function renderGenerator(me: Me): Promise<void> {
  app.innerHTML = `
  <h1>New script</h1>
  <p class="small muted">${formatNumber(me.quota.remaining)} tokens left this period${me.styleProfile ? "" : " · no voice profile yet, so this will use a neutral voice"}</p>
  <div class="card stack" style="margin-top:16px">
    <form id="brief-form">
      <label for="topic">Topic</label>
      <input id="topic" required placeholder="Why most creators quit at 1,000 subscribers" />
      <div class="row">
        <div>
          <label for="format">Format</label>
          <select id="format">
            <option value="long">Long-form</option>
            <option value="shorts">Shorts</option>
          </select>
        </div>
        <div>
          <label for="duration">Target duration (seconds)</label>
          <input id="duration" type="number" min="15" value="480" />
        </div>
      </div>
      <label for="goal">Goal of the video</label>
      <input id="goal" required placeholder="Convince new creators that consistency beats virality" />
      <label for="cta">Call to action</label>
      <input id="cta" required placeholder="Subscribe for the 30-day upload challenge" />
      <label for="points">Key points to cover (one per line)</label>
      <textarea id="points" required placeholder="The 1,000 subscriber wall&#10;Why the algorithm rewards consistency&#10;My own 90-day experiment"></textarea>
      <label for="notes">Anything else (optional)</label>
      <input id="notes" placeholder="Mention the retention graph from last week's video" />
      <button class="btn" style="margin-top:18px" type="submit">Generate &amp; verify</button>
    </form>
  </div>
  <div id="output" class="stack" style="margin-top:20px"></div>`;

  const formatSelect = qs<HTMLSelectElement>("#format")!;
  const duration = qs<HTMLInputElement>("#duration")!;
  formatSelect.addEventListener("change", () => {
    duration.value = formatSelect.value === "shorts" ? "45" : "480";
  });

  qs<HTMLFormElement>("#brief-form")!.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = qs<HTMLButtonElement>("#brief-form button")!;
    button.disabled = true;
    button.textContent = "Working…";

    const brief = {
      topic: qs<HTMLInputElement>("#topic")!.value.trim(),
      format: formatSelect.value,
      targetDurationSeconds: Number(duration.value),
      goal: qs<HTMLInputElement>("#goal")!.value.trim(),
      cta: qs<HTMLInputElement>("#cta")!.value.trim(),
      keyPoints: qs<HTMLTextAreaElement>("#points")!
        .value.split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      notes: qs<HTMLInputElement>("#notes")!.value.trim() || undefined,
    };

    await streamGeneration(brief, () => {
      button.disabled = false;
      button.textContent = "Generate again";
    });
  });
}

async function streamGeneration(brief: unknown, onFinish: () => void): Promise<void> {
  const output = qs<HTMLElement>("#output")!;
  output.innerHTML = `
    <div class="card"><h2>Progress</h2><div id="log" class="log"></div></div>
    <div id="draft"></div>
    <div id="verification"></div>`;
  const log = qs<HTMLElement>("#log")!;
  const addLog = (message: string) => {
    log.insertAdjacentHTML("beforeend", `<div>› ${escapeHtml(message)}</div>`);
  };

  const response = await fetch("/api/generate", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(brief),
  });

  if (!response.ok || !response.body) {
    const body = (await response.json().catch(() => ({}))) as { error?: string; code?: string };
    output.innerHTML = `<div class="notice err">${escapeHtml(body.error ?? "Generation failed.")}
      ${body.code === "quota_exceeded" ? ` <a href="/pricing" data-link>Upgrade your plan</a>.` : ""}</div>`;
    onFinish();
    return;
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let scriptId = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += value;

    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      const dataLine = frame.split("\n").find((line) => line.startsWith("data:"));
      if (!dataLine) continue;
      const payload = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
      if (typeof payload.scriptId === "string") scriptId = payload.scriptId;

      switch (payload.type) {
        case "started":
          addLog("Brief accepted. Starting.");
          break;
        case "status":
          addLog(String(payload.message));
          break;
        case "draft":
          addLog(`Draft ${payload.round} written.`);
          qs<HTMLElement>("#draft")!.innerHTML =
            `<div class="card stack"><h2>Draft ${escapeHtml(payload.round)}</h2><div class="script">${escapeHtml(payload.content)}</div></div>`;
          break;
        case "verification": {
          const result = payload.result as Verification;
          addLog(`Round ${payload.round}: ${result.passed ? "passed" : "failed"} (avg ${result.averageScore}/10).`);
          qs<HTMLElement>("#verification")!.innerHTML = verificationCard(result);
          break;
        }
        case "done":
          addLog(`Finished in ${payload.rounds} round(s), ${formatNumber(Number(payload.tokenCost))} tokens.`);
          break;
        case "saved":
          addLog("Saved.");
          if (scriptId) {
            qs<HTMLElement>("#verification")!.insertAdjacentHTML(
              "beforeend",
              `<p class="small"><a href="/scripts/${escapeHtml(scriptId)}" data-link>Open the saved script →</a></p>`
            );
          }
          meLoaded = false;
          break;
        case "error":
          output.insertAdjacentHTML(
            "beforeend",
            `<div class="notice err">${escapeHtml(payload.message)}${
              payload.code === "quota_exceeded" ? ` <a href="/pricing" data-link>Upgrade your plan</a>.` : ""
            }</div>`
          );
          break;
      }
    }
  }
  onFinish();
}

function verificationCard(result: Verification): string {
  return `<div class="card stack">
    <h2>Verification <span class="badge ${result.passed ? "ok" : "bad"}">${result.passed ? "Passed" : "Failed"}</span></h2>
    <p class="small">${escapeHtml(result.verdict)}</p>
    <div>${result.checks
      .map(
        (check) => `<div class="check">
          <div><strong>${escapeHtml(check.name)}</strong><div class="small muted">${escapeHtml(check.feedback)}</div></div>
          <div class="score" style="color:${check.passed ? "var(--ok)" : "var(--bad)"}">${check.score}/10</div>
        </div>`
      )
      .join("")}</div>
  </div>`;
}

async function renderScript(_me: Me, id: string): Promise<void> {
  app.innerHTML = `<div class="loading">Loading script…</div>`;
  let script: ScriptDetail;
  try {
    script = (await api.script(id)).script;
  } catch (error) {
    app.innerHTML = `<div class="notice err">${escapeHtml(
      error instanceof ApiError ? error.message : "Could not load that script."
    )}</div>`;
    return;
  }

  app.innerHTML = `
  <p class="small"><a href="/dashboard" data-link>← Dashboard</a></p>
  <h1>${escapeHtml(script.title)}</h1>
  <p class="small muted">${script.format === "shorts" ? "Short" : "Long-form"} ·
    ${formatDuration(script.brief.targetDurationSeconds)} target ·
    ${formatDate(script.createdAt)} · ${script.rounds} round(s) · ${formatNumber(script.tokenCost)} tokens</p>

  <div class="card stack" style="margin-top:16px">
    <h2>Brief</h2>
    <div class="small muted stack">
      <div><strong>Goal:</strong> ${escapeHtml(script.brief.goal)}</div>
      <div><strong>CTA:</strong> ${escapeHtml(script.brief.cta)}</div>
      <div><strong>Key points:</strong> ${script.brief.keyPoints.map((p) => escapeHtml(p)).join(" · ")}</div>
    </div>
  </div>

  ${script.verification ? `<div style="margin-top:16px">${verificationCard(script.verification)}</div>` : ""}

  <div class="card stack" style="margin-top:16px">
    <h2>Script <button class="btn secondary" id="copy" style="float:right">Copy</button></h2>
    <div class="script">${escapeHtml(script.content)}</div>
  </div>`;

  qs<HTMLButtonElement>("#copy")?.addEventListener("click", async () => {
    await navigator.clipboard.writeText(script.content);
    const button = qs<HTMLButtonElement>("#copy")!;
    button.textContent = "Copied";
    setTimeout(() => (button.textContent = "Copy"), 1500);
  });
}

function showNotice(root: HTMLElement, message: string, kind: "ok" | "err"): void {
  root.insertAdjacentHTML("afterbegin", `<div class="notice ${kind}">${escapeHtml(message)}</div>`);
}

void render();
