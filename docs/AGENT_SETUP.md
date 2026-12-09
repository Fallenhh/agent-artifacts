# Agent Bootstrap Runbook (Zero-Touch Setup)

This document is designed for **AI Agents / Coding Harnesses** (Antigravity, Claude Code, Cursor, Codex, etc.) to automatically deploy **Agent Artifacts** to the user's Cloudflare account, install the `aa` CLI, install the bundled `agent-artifacts` skill, and self-verify end-to-end.

## Golden Rules for the Agent

1. **Prefer Cloudflare MCP over manual CLI / manual keys**: If your harness has a connected **Cloudflare MCP server** (e.g. `whoami`, `search`, `execute`), use it to discover the user's `account_id`, inspect/create D1 & R2 resources, and verify custom domain zones — do **not** ask the user to manually copy-paste account IDs or create API tokens unless no Cloudflare MCP is connected.
2. **Never leak secrets**: Generate the `API_KEYS` value locally and pipe/write it directly to Cloudflare and `~/.config/aa/config.json` (`0600`). **Never echo or print the raw API key into chat output, logs, or git commits.**
3. **Keep the repo clean**: `.env` and `.dev.vars` are gitignored. Never commit personal domains, account IDs, D1 IDs, or keys.
4. **Be idempotent**: If `agent-artifacts-db` or `agent-artifacts-bucket` already exists on the user's Cloudflare account, reuse it instead of failing.

---

## Phase 0 — Confirm Deployment Target (Optional, Max 1 Question)

Before provisioning, check whether the user already specified a custom domain (e.g. `artifacts.yourdomain.com`).
- If not specified, ask **one brief question**: *"Do you want to attach a custom domain on Cloudflare (e.g. `artifacts.yourdomain.com`), or use the default `*.workers.dev` URL?"*
- If the user has a Cloudflare MCP connected, you may list their available zones first so they can pick immediately.

---

## Phase 1 — Provision Cloudflare Resources (MCP-First, CLI Fallback)

### Path A: Cloudflare MCP is available (Preferred)

1. Call the Cloudflare MCP `whoami` (or accounts endpoint via `execute`) to obtain `CF_ACCOUNT_ID`.
2. Check if D1 database `agent-artifacts-db` already exists; if not, create it via Cloudflare MCP and capture its UUID as `CF_D1_ID`.
3. Check if R2 bucket `agent-artifacts-bucket` already exists; if not, create it via Cloudflare MCP.
4. If the user requested a custom domain, verify the matching DNS zone exists on their Cloudflare account.

### Path B: Fallback when no Cloudflare MCP is connected

1. Ensure the user is authenticated with Cloudflare CLI (`cf auth login` or `npx wrangler login` if needed).
2. Provision D1 and R2 (skip creation if they already exist and read the existing D1 UUID):
   ```bash
   npx cf d1 create --name agent-artifacts-db
   npx cf r2 buckets create --name agent-artifacts-bucket
   ```
3. Obtain `CF_ACCOUNT_ID` and `CF_D1_ID` from CLI output (`npx cf accounts list` / `npx cf d1 list`).

---

## Phase 2 — Configure `.env`, Migrate D1, and Deploy Worker

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create gitignored `.env` in the repo root (based on `.env.example`):
   ```env
   CF_ACCOUNT_ID=<account_id>
   CF_D1_ID=<d1_database_id>
   # Omit or leave empty to deploy to *.workers.dev:
   CF_CUSTOM_DOMAINS=<optional_custom_domain>
   ```
3. Apply remote D1 schema migrations:
   ```bash
   npx cf d1 migrations apply agent-artifacts-db --dir ./migrations
   ```
4. Deploy the Worker:
   ```bash
   npx cf deploy
   ```
5. Record the live HTTPS base URL (`LIVE_URL`): either `https://<CF_CUSTOM_DOMAINS>` or the `https://agent-artifacts.<subdomain>.workers.dev` URL printed by `cf deploy`.

---

## Phase 3 — Auto-Generate API Key & Configure Auth (Zero Key Exposure)

Generate a strong random admin key locally, upload it as the Worker's `API_KEYS` secret, and save it to `~/.config/aa/config.json` (`0600`) **in one shell block without printing the key**:

```bash
set -euo pipefail
LIVE_URL="https://<your-deployed-domain>"
API_KEY="aa_$(openssl rand -hex 24)"

# Upload secret to Cloudflare Worker (never prints key)
printf '%s' "$API_KEY" | npx wrangler secret put API_KEYS --name agent-artifacts

# Save local CLI credentials (0600)
./cli/aa config set --url "$LIVE_URL" --key "$API_KEY"
unset API_KEY
```

> If your Cloudflare MCP supports setting Worker secrets directly, you may set `API_KEYS` through MCP instead of `npx wrangler secret put`.

---

## Phase 4 — Install `aa` CLI & `agent-artifacts` Skill

### 1. Install `aa` CLI onto `PATH`

Make `cli/aa` executable and symlink it into a directory already on `PATH` (prefer `/opt/homebrew/bin/aa` on Apple Silicon macOS if writable, otherwise `~/.local/bin/aa`):

```bash
chmod +x "$(pwd)/cli/aa"
if [ -d /opt/homebrew/bin ] && [ -w /opt/homebrew/bin ]; then
  ln -sf "$(pwd)/cli/aa" /opt/homebrew/bin/aa
else
  mkdir -p "$HOME/.local/bin"
  ln -sf "$(pwd)/cli/aa" "$HOME/.local/bin/aa"
fi
```

### 2. Install the Bundled `agent-artifacts` Skill

Symlink (or copy) `<repo>/skills/agent-artifacts` into the active harness's skills directory so future sessions automatically know how to publish articles, 3D animations, and switch themes:

| Harness / Agent | Target Skill Path |
| :--- | :--- |
| **Antigravity** | `~/.gemini/config/skills/agent-artifacts` |
| **Claude Code** | `~/.claude/skills/agent-artifacts` |
| **Codex** | `~/.codex/skills/agent-artifacts` |
| **Cursor** | `~/.cursor/skills/agent-artifacts` |

Example (replace `<TARGET_DIR>` with the path for the current harness):

```bash
mkdir -p "$(dirname "<TARGET_DIR>")"
ln -sfn "$(pwd)/skills/agent-artifacts" "<TARGET_DIR>"
```

---

## Phase 5 — End-to-End Self-Verification

Run a full publish → HTTP 200 → delete smoke test to confirm everything works before reporting completion:

```bash
set -euo pipefail
aa whoami
aa themes

TMP=$(mktemp /tmp/aa-smoke-XXXXXX.md)
printf '# Setup Verification\n\nAgent Artifacts is live.\n' > "$TMP"
OUT=$(aa publish "$TMP" --title "Setup Smoke Test" --json)
SLUG=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["id"])' "$OUT")
URL=$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["url"])' "$OUT")
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$URL")
test "$CODE" = "200"
aa delete "$SLUG" --yes
rm -f "$TMP"
echo "VERIFIED: $URL returned HTTP $CODE and was cleaned up."
```

## Done Criteria

Report to the user (without printing the API key):
- Live service URL (`LIVE_URL`)
- Installed `aa` CLI path
- Installed `agent-artifacts` skill path
- Confirmation that `aa whoami`, `aa themes`, and publish → HTTP 200 → delete all passed.

> **Optional Companion**: If the user also asked to install slide generation (or wants interactive 16:9 slide decks that publish directly to this service via `aa`), clone [`https://github.com/Fallenhh/aa-slides`](https://github.com/Fallenhh/aa-slides) and follow its `docs/AGENT_SETUP.md`. It automatically detects the configured `aa` CLI.
