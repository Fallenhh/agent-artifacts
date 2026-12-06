---
name: agent-artifacts
description: >-
  Publish, list, edit, and delete published or unlisted artifacts (Markdown writings,
  images, multi-file bundles, Three.js/WebGL 3D animations, and .glb/.gltf 3D models)
  on the user's configured Agent Artifacts service via the `aa` CLI,
  and author/switch decoupled visual themes (`tml`, `obsidian`, `swiss`) across
  Markdown articles and interactive 3D visualizations. Use whenever the user asks to
  export, upload, share, publish, list, update, or delete content on Agent Artifacts,
  or asks to apply or switch themes for an article or 3D visualization.
---

# Agent Artifacts & Decoupled Theme System

Publish and manage published/unlisted web artifacts on the user's configured Agent Artifacts instance (Cloudflare Workers + R2 + D1; repo https://github.com/Fallenhh/agent-artifacts).

## Environment & Safety

- **CLI binary**: `aa` on `PATH` (typically symlinked to `~/.local/bin/aa` or `/opt/homebrew/bin/aa` from `cli/aa`). If `aa` is not found in a non-interactive shell, check `~/.local/bin` and `/opt/homebrew/bin`.
- **Auth & domain config**: Stored at `~/.config/aa/config.json` (`0600`) with `url` (the active `<BASE_URL>`, or override via `ARTIFACTS_URL`) and `key`. **Never hardcode a personal domain in templates or print/echo the raw API key into chat output or commit it to git.**
- **Verify connection** if unsure: `aa whoami`.

## Core CLI Commands

```bash
# List available viewer themes
aa themes

# Publish a single file (default: unlisted, default theme: tml; --slug optional)
aa publish report.md --title "Title" --slug my-report --theme tml --tags tag1,tag2 --published --json

# Publish a multi-file directory bundle (e.g., Markdown + figures/ or Three.js + textures/)
aa publish ./bundle-dir --entry index.md --title "Title" --slug my-bundle --theme obsidian --published --json

# List artifacts (includes both unlisted and published when authenticated)
aa list --json
aa list --visibility unlisted --type html --q "keyword" --json

# Switch an existing artifact's theme in-place (keeps the exact same URL!)
aa edit <slug> --theme swiss

# Edit metadata or replace content in-place
aa edit <slug> --title "New Title" --visibility published --tags a,b
aa edit <slug> --file ./updated-file-or-dir

# Delete permanently (removes from both D1 and R2)
aa delete <slug> --yes
```

## Decoupled Theme Switching

Themes are decoupled from content so you can switch themes cleanly at publish time, edit time, or via URL preview (`?theme=<id>`):

| Theme ID | Name | Best For | Config / Tokens |
| :--- | :--- | :--- | :--- |
| **`tml`** *(default)* | TML Editorial | Research posts, paper translations, serif long-form (`#FFFFFF` paper + `Iowan Old Style` + low-saturation Morandi 3D) | [themes/tml/theme.json](./themes/tml/theme.json) |
| **`obsidian`** | Obsidian Slate | Night reading, dark-mode engineering notes (`#14161A` slate + `github-dark` code + muted steel/sage 3D) | [themes/obsidian/theme.json](./themes/obsidian/theme.json) |
| **`swiss`** | Swiss Grid | Technical specs, architecture briefs, modernist sans-serif (`#F8F8F6` + `IBM Plex Sans` + sage/graphite 3D) | [themes/swiss/theme.json](./themes/swiss/theme.json) |

### How to Switch Themes

1. **For Markdown / Article / Gallery artifacts on Agent Artifacts**:
   - Pass `--theme tml|obsidian|swiss` to `aa publish` or `aa edit <slug> --theme <id>`.
   - Any artifact can also be previewed temporarily with `?theme=<id>` in the URL (e.g. `<BASE_URL>/<slug>?theme=obsidian`).
2. **For Interactive 3D / HTML artifacts**:
   - Read the chosen theme's `palette3d` tokens from `themes/<id>/theme.json` and apply them to `COLORS` and CSS variables in [resources/interactive-3d-template.html](./resources/interactive-3d-template.html).
3. **For Standalone HTML outside Agent Artifacts**:
   - Use [resources/tml-editorial-theme.css](./resources/tml-editorial-theme.css) (or swap its `:root` variables using `themes/<id>/theme.json`).

## Authoring Guidelines

### 1. Technical Articles & Paper Translations ([resources/article-template.md](./resources/article-template.md))

- **Opening**: Start directly with `# Title`, a 2–3 sentence `> blockquote` executive lead, and `---`. Never add redundant metadata headers, hashtags, or manual footers (the viewer renders the quiet left TOC and bottom colophon automatically).
- **Structure**: Use `>= 3` numbered `##` / `###` sections so the quiet left-margin TOC activates automatically on desktop.
- **Math (KaTeX)**:
  - Use `$...$` and `$$...$$` with KaTeX-compatible LaTeX (`\mathbf{x}`, `\operatorname*{argmax}`, `\text{...}`; avoid `\bm` and raw `{\bf ...}`).
  - Stack wide multi-fraction equations vertically using `\begin{aligned} ... \\[8pt] ... \end{aligned}` instead of putting two wide fractions side-by-side on one line with `\qquad`.
- **Figures & Tables**: Place `index.md` and `figures/*.png` in one bundle directory, reference with relative paths (`![](figures/fig1.png)`), and publish with `--entry index.md`. Bold the featured row label (`**Our Method**`) in tables to trigger the viewer's subtle row tint.

### 2. Interactive 3D & HTML Animations ([resources/interactive-3d-template.html](./resources/interactive-3d-template.html))

- **Smooth, non-colliding motion**: Route perpendicular data flows on separate spatial lanes/heights so objects never clip/collide or abruptly jump elevation; use smooth quintic easing and opacity fade ramps at entry/exit.
- **Self-contained & sandbox-safe**: Pin CDN `importmap` (e.g., `https://esm.sh/three@0.172.0`). HTML runs in `/sandbox/<id>/` with `CSP: sandbox allow-scripts allow-pointer-lock allow-downloads`.
- **Embed mode (`?embed=1`)**: Always support `?embed=1` in URL query parameters to hide `.hud` panels and apply gentle showcase camera motion so the animation can be embedded cleanly inside Markdown articles using domain-independent root-relative paths:

```html
<a href="/<ANIM_SLUG>" style="display:block;position:relative;border-radius:8px;overflow:hidden;border:1px solid rgba(40,40,40,0.14);margin:1.8rem 0 0.7rem;text-decoration:none;background:#f4f3ef;cursor:pointer;">
  <iframe
    src="/sandbox/<ANIM_SLUG>/<ENTRY_FILE>?embed=1"
    sandbox="allow-scripts allow-pointer-lock"
    loading="lazy"
    style="display:block;width:100%;height:420px;border:0;pointer-events:none;"
  ></iframe>
  <span style="position:absolute;inset:0;display:block;"></span>
  <span style="position:absolute;right:14px;bottom:14px;padding:6px 12px;border-radius:6px;background:rgba(255,255,255,0.92);color:#4a6b8a;font-family:'IBM Plex Sans',sans-serif;font-size:12.5px;font-weight:500;border:1px solid rgba(74,107,138,0.25);box-shadow:0 2px 10px rgba(0,0,0,0.08);">Open Full Interactive 3D View ↗</span>
</a>
```

## Validation

After publishing or editing (use the `url` returned by `aa publish --json` / `aa edit --json`, or `url` from `~/.config/aa/config.json`):
1. For HTML/3D artifacts, syntax-check the embedded `<script type="module">` with `node --check`.
2. Verify `curl -s -o /dev/null -w "%{http_code}" <ARTIFACT_URL>` returns `200`.
3. Return the clickable `<ARTIFACT_URL>` to the user.

## References & Templates

- [themes/tml/theme.json](./themes/tml/theme.json) — TML Editorial + Morandi 3D tokens
- [themes/obsidian/theme.json](./themes/obsidian/theme.json) — Obsidian Slate dark tokens
- [themes/swiss/theme.json](./themes/swiss/theme.json) — Swiss Grid modernist tokens
- [resources/article-template.md](./resources/article-template.md) — Editorial Markdown article starter
- [resources/interactive-3d-template.html](./resources/interactive-3d-template.html) — Three.js 3D starter with `?embed=1` mode
- [resources/tml-editorial-theme.css](./resources/tml-editorial-theme.css) — Standalone TML CSS theme
- [references/api.md](./references/api.md) — Direct HTTP API & secret rotation reference
