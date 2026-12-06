# Agent Artifacts HTTP API Reference

Base URL: `$ARTIFACTS_URL` (configured in `~/.config/aa/config.json` as `url`)  
Auth Header: `Authorization: Bearer <API_KEY>` (or `X-API-Key: <API_KEY>`)

## Endpoints

| Method | Path | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/health` | No | Service health check |
| `GET` | `/api/me` | Yes | Verify key, agent name, role (`admin` \| `agent`), and permissions |
| `POST` | `/api/artifacts` | Yes | Create artifact (`multipart/form-data` or `application/json`, supports optional `slug`) |
| `GET` | `/api/artifacts` | Optional | List artifacts (unauthenticated: `published` only; authenticated: `published` + `unlisted`) |
| `GET` | `/api/artifacts/:id` | No | Fetch artifact metadata and file list |
| `PATCH` | `/api/artifacts/:id` | Yes | Edit metadata (`title`, `description`, `visibility`, `tags`, `ttl_hours`) and/or upsert/delete specific files |
| `PUT` | `/api/artifacts/:id` | Yes | Replace artifact files & metadata in-place while preserving `/:slug` |
| `DELETE` | `/api/artifacts/:id` | Yes | Permanently delete artifact from D1 and R2 |

## Query Parameters for `GET /api/artifacts`

- `visibility`: `all` | `published` | `unlisted` (requires auth for `all` / `unlisted`)
- `type`: `markdown` | `html` | `image` | `model3d` | `bundle`
- `tag`: exact tag match
- `agent`: filter by publisher agent name
- `q`: search across title, description, tags, agent
- `limit` (1–100, default 50), `offset` (default 0)

## Managing Production Secrets

To rotate or add per-agent API keys in Cloudflare Workers:

```bash
# Single key (admin) or multi-agent JSON map:
# {"art_admin_key":{"agent":"admin","role":"admin"},"art_bot_key":{"agent":"writer-bot","role":"agent"}}
npx wrangler secret put API_KEYS --name agent-artifacts
```
