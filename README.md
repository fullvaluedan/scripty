# Scripty

A subscription web app where YouTube creators generate long-form and Shorts scripts **in their own voice**. Every script is written with a 3-second hook, open loops and curiosity gaps, then has to pass an automated verification layer before it is delivered.

- **Runtime:** Cloudflare Workers (API + static frontend)
- **Database:** Cloudflare D1 (`DB` binding)
- **Auth:** Auth.js + D1 adapter, magic links via Resend
- **Billing:** Stripe Checkout + webhooks, monthly token quotas
- **LLM:** Meta Model API (`https://dev.meta.ai`), behind one `generateText()` interface

---

## Setup — step by step

Run these in order. Each block is safe to copy-paste.

### 1. Install and log in

```bash
npm install
npx wrangler login
```

### 2. Create the database

```bash
npx wrangler d1 create app-db
```

Copy the `database_id` it prints into `wrangler.jsonc`, replacing `REPLACE_WITH_YOUR_D1_DATABASE_ID`.

### 3. Create the tables

```bash
npx wrangler d1 migrations apply DB --local    # for local dev
npx wrangler d1 migrations apply DB --remote   # for production
```

### 4. Set your secrets

Never put these in code. For production:

```bash
npx wrangler secret put AUTH_SECRET            # openssl rand -base64 32
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put META_MODEL_API_KEY
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put STRIPE_PRICE_CREATOR   # price_... from Stripe
npx wrangler secret put STRIPE_PRICE_PRO       # price_... from Stripe
```

For local dev, copy `.dev.vars.example` to `.dev.vars` and fill it in. `.dev.vars` is git-ignored.

### 5. Set your app URL and sender

In `wrangler.jsonc` → `vars`:

- `APP_URL` — your deployed URL (used for Stripe redirects and magic links)
- `EMAIL_FROM` — a sender on a domain you verified in Resend
- `META_MODEL_NAME` / `META_MODEL_JUDGE_NAME` — the Muse models to use

### 6. Run it locally

```bash
npm run dev
```

Open http://localhost:8787.

### 7. Deploy

```bash
npm run deploy
```

### 8. Wire up Stripe

1. In the Stripe dashboard create two recurring products: **Creator** ($19/mo) and **Pro** ($49/mo). Copy each price id into the secrets above.
2. Add a webhook endpoint pointing at `https://<your-worker>/api/stripe/webhook`.
3. Subscribe it to: `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`.
4. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.

### 9. Custom domain (optional)

Cloudflare dashboard → Workers & Pages → your Worker → Settings → Domains & Routes → Add Custom Domain. Then update `APP_URL` and redeploy.

---

## Using it

1. **Sign in** with your email — you get a one-time link, no password.
2. **Upload your voice** (`/style`): 10–15 of your own scripts as JSONL, one per line:
   ```json
   {"title": "I quit my job", "type": "long", "duration_seconds": 612, "views": 48000, "script": "full text..."}
   ```
   See `examples/reference-scripts.jsonl` for a working sample.
3. **Generate** (`/generator`): fill in the brief — topic, format, duration, goal, CTA, key points. The script streams in with its verification scores.

---

## How generation works

```
brief → auth → quota check → reserve → build prompt from your voice profile
      → Meta Model API → verification layer → (rewrite with critique, up to 3 rounds)
      → count tokens → ledger row → quota decrement → script + scores
```

Every model call goes through `MeteredLlm` (`src/llm/metering.ts`). There is no unmetered path.

## The verification layer

Each check is a module in `src/checks/` returning `{ name, score (1–10), passed, feedback }`.

| Check | Kind | What it does |
| --- | --- | --- |
| `goal.word_count` | deterministic | Word count within ±10% of the target duration |
| `goal.cta` | deterministic | The brief's CTA is actually delivered, near the end |
| `goal.key_points` | deterministic | Every key point from the brief is covered |
| `quality.hook` | LLM judge | Do the first 3 seconds stop the scroll? |
| `quality.open_loops` | LLM judge | Loops opened early and all closed |
| `quality.curiosity_gaps` | LLM judge | Gaps placed where attention drops |
| `quality.retention_beats` | LLM judge | A beat change every 30–60 seconds |
| `hygiene.style_match` | LLM + rules | Reads as the creator, not as a machine |

Pass threshold is 7/10 per check (`PASS_THRESHOLD` in `src/config.ts`). A failed script is rewritten with the critique fed back, up to 3 rounds. When only the hygiene check fails, a humanising rewrite runs instead.

The four LLM-judged checks share **one** judging call per round.

### Adding a check

1. Create `src/checks/my-check.ts` exporting a `Check`:
   ```ts
   export const myCheck: Check = {
     id: "custom.my_check",
     name: "My check",
     kind: "quality",
     async run(ctx) {
       return { name: this.name, score: 9, passed: true, feedback: "…" };
     },
   };
   ```
2. Add it to the `CHECKS` array in `src/checks/index.ts` (or call `registerCheck()` at startup).

Nothing else changes: it runs in parallel with the others, its feedback is fed into the rewrite loop, and its score shows up in the UI. External verification packages plug in the same way.

## Swapping the LLM

Implement the `LlmClient` interface in `src/llm/client.ts` and return it from `MeteredLlm`'s constructor. Everything upstream calls `generateText(systemPrompt, userPrompt)` and nothing else.

## Tiers

Configured in `src/config.ts`:

| Tier | Price | Tokens / month |
| --- | --- | --- |
| Free | $0 | 10,000 |
| Creator | $19/mo | 500,000 |
| Pro | $49/mo | 2,000,000 |

Quotas reset from Stripe webhooks. An hourly Worker cron sweeps up any period that elapsed without one.

## Commands

```bash
npm run dev        # local dev on :8787
npm run deploy     # build the frontend and deploy
npm test           # unit tests
npm run typecheck  # worker + client
npm run db:local   # apply migrations locally
npm run db:remote  # apply migrations to production
```

## Layout

```
migrations/   D1 schema
src/
  index.ts    Worker entry, routes, cron
  auth.ts     Auth.js config + session lookup
  config.ts   tiers, thresholds
  checks/     the verification layer (one module per check)
  db/         D1 queries
  generate/   brief parsing, prompts, the generate→verify→rewrite pipeline
  llm/        Meta Model client + token metering
  billing/    Stripe checkout, portal, webhooks
  routes/     API routes
  style/      JSONL ingestion, voice metrics
client/       frontend (TypeScript, bundled to public/app.js)
public/       static assets
```
