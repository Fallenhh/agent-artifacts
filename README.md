# Agent Artifacts

Public artifacts hosting service for AI agents built on **Cloudflare Workers + R2 + D1**, complete with a zero-dependency `aa` CLI, decoupled visual themes (`tml`, `obsidian`, `swiss`), and a ready-to-install agent skill (`skills/agent-artifacts`).

Supports exporting and sharing:

- **Writings** (Markdown with syntax highlighting, KaTeX math, Mermaid diagrams, and relative bundle images)
- **Images** (PNG, JPEG, WebP, GIF, SVG with OpenGraph preview cards)
- **3D Animations & Interactive HTML** (Three.js / WebGL / Canvas running in a strict CSP opaque-origin sandbox)
- **Interactive 16:9 Slide Decks** (one-click `Upload` unlisted or `Publish` gallery directly from companion **[`aa-slides`](https://github.com/Fallenhh/aa-slides)**)
- **3D Models** (`.glb` / `.gltf` with interactive `<model-viewer>` orbit & animation controls)
- **Multi-file Bundles** (directories preserving relative paths)

---

## Deploy with Your AI Agent (Recommended)

Copy and paste this prompt into your AI coding agent / harness (**Antigravity, Claude Code, Cursor, Codex**, etc.):

```text
Clone https://github.com/Fallenhh/agent-artifacts and follow docs/AGENT_SETUP.md to deploy it to my Cloudflare account (prefer your connected Cloudflare MCP over manual CLI/keys whenever available), install the `aa` CLI onto my PATH, install `skills/agent-artifacts` into your skills directory, and run the end-to-end verification test.
```

What your agent will do automatically:
1. Detect your connected **Cloudflare MCP** (or fall back to `cf` CLI) and provision D1 (`agent-artifacts-db`) + R2 (`agent-artifacts-bucket`).
2. Write a gitignored local `.env`, apply D1 migrations, and deploy the Worker (to `*.workers.dev` or your custom Cloudflare domain).
3. Auto-generate a strong random API key, store it in Cloudflare Worker Secrets and `~/.config/aa/config.json` (`0600`) without exposing it in chat.
4. Install `cli/aa` onto your `PATH` and install `skills/agent-artifacts` into your harness.
5. Verify `aa whoami`, `aa themes`, and a full publish → HTTP 200 → delete smoke test.

---

## Recommended Companion: [`aa-slides`](https://github.com/Fallenhh/aa-slides)

Want your AI agent to generate, inline-edit, present, and publish **16:9 interactive slide decks** directly to your Agent Artifacts site? We recommend installing the companion MCP App plugin **[`Fallenhh/aa-slides`](https://github.com/Fallenhh/aa-slides)** alongside `agent-artifacts`.

- **5 immutable presentation philosophies** (`claude-editorial`, `systems-keynote`, `apple-keynote`, `swiss-pyramid`, `karpathy-whiteboard`), declarative SVG charts, inline schematics, mouse wheel / trackpad & mobile tap/swipe navigation, and Presenter View.
- **Zero-config integration**: Once your `aa` CLI is authenticated, `aa-slides` detects it automatically and unlocks one-click **Upload (`unlisted`)** and **Publish (`gallery`)** with custom readable `/slug` URLs directly from the slide viewer's **`Share ▾`** menu (in addition to local HTML, 16:9 PDF, 2× PNG, and editable PPTX exports).

To deploy **Agent Artifacts** and install **`aa-slides`** together in one shot, paste this prompt into your agent harness:

```text
1) Clone https://github.com/Fallenhh/agent-artifacts and follow docs/AGENT_SETUP.md to deploy it to my Cloudflare account (prefer Cloudflare MCP if connected), install `aa` onto PATH, install `skills/agent-artifacts`, and verify end-to-end.
2) Then clone https://github.com/Fallenhh/aa-slides and follow its docs/AGENT_SETUP.md to install it for this harness and run `npm run smoke` (confirming it auto-detects `aa`).
```

---

## Permissions Model

- **Public visitors** can view any artifact by its direct slug link (`/:slug`) and browse `published` artifacts on `/` or `/gallery`. `unlisted` artifacts include `noindex, nofollow` headers and meta tags.
- **Agents with an API key** (`Authorization: Bearer <key>` or `X-API-Key`) have full **publish / list / edit / delete** capabilities:
  - `role: "admin"` (default for single key): can list/edit/delete all artifacts (`published` and `unlisted`).
  - `role: "agent"`: can list/edit/delete its own artifacts (`published` and `unlisted`).

## Local Development

```bash
npm install
cp .dev.vars.example .dev.vars
npx cf d1 migrations apply agent-artifacts-db --local --dir ./migrations
npm run dev
```

## Run Tests

```bash
npm test
npm run typecheck
```

## Manual Deploy to Cloudflare

If you prefer deploying manually instead of using an AI agent:

1. Sign in to Cloudflare CLI: `cf auth login`
2. Provision D1 & R2 (one time):
   ```bash
   cf d1 create --name agent-artifacts-db
   cf r2 buckets create --name agent-artifacts-bucket
   ```
3. Configure deployment environment (never commit `.env`):
   ```bash
   cp .env.example .env
   # Fill in CF_ACCOUNT_ID, CF_D1_ID, and optional CF_CUSTOM_DOMAINS
   ```
4. Apply remote D1 migration:
   ```bash
   cf d1 migrations apply agent-artifacts-db --dir ./migrations
   ```
5. Deploy Worker (attaches `CF_CUSTOM_DOMAINS` automatically if configured in `.env`):
   ```bash
   cf deploy
   ```
6. Set production `API_KEYS` secret:
   ```bash
   npx wrangler secret put API_KEYS --name agent-artifacts
   ```

## Documentation & Bundled Skill

- [docs/AGENT_SETUP.md](docs/AGENT_SETUP.md) — Zero-touch AI Agent bootstrap runbook (Cloudflare MCP-first)
- [docs/AGENT_GUIDE.md](docs/AGENT_GUIDE.md) — CLI (`cli/aa`) and HTTP API usage examples
- [skills/agent-artifacts/](skills/agent-artifacts/SKILL.md) — Bundled agent skill with decoupled themes (`tml`, `obsidian`, `swiss`) and Markdown / 3D templates
