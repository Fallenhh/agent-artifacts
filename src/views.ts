import { getTheme, type ThemeDefinition } from "./themes.ts";
import type { ArtifactDTO } from "./types.ts";
import { escapeHtml, formatBytes } from "./utils.ts";

const REPO_URL = "https://github.com/Fallenhh/agent-artifacts";

const FAVICON_LINK = '<link rel="icon" type="image/svg+xml" href="/favicon.svg">';
const FOOTER_ICON = '<img class="footer-icon" src="/favicon.svg" alt="" width="15" height="15">';

const GOOGLE_FONTS = `
	<link rel="preconnect" href="https://fonts.googleapis.com">
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
	<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=Noto+Serif+SC:wght@400;500;600&display=swap">
`;

function buildBaseStyles(theme: ThemeDefinition): string {
	return `
:root {
	--font-serif: "Iowan Old Style", "Iowan Old Style BT", "Newsreader", "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
	--font-sans: "IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", sans-serif;
	--font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	${theme.cssVars}
}
* { box-sizing: border-box; }
html {
	scroll-behavior: smooth;
	scrollbar-width: thin;
	scrollbar-color: var(--subtle) var(--bg);
}
html, body {
	margin: 0;
	padding: 0;
	background: var(--bg);
	color: var(--ink);
	font-family: var(--font-serif);
	font-size: 17px;
	line-height: 1.72;
	-webkit-font-smoothing: antialiased;
	text-rendering: optimizeLegibility;
}
::selection { background: rgba(0, 0, 0, 0.12); }
a {
	color: var(--accent);
	text-decoration: underline;
	text-decoration-color: color-mix(in srgb, var(--accent) 32%, transparent);
	text-underline-offset: 3px;
	text-decoration-thickness: 1px;
	transition: color 0.18s ease, text-decoration-color 0.18s ease;
}
a:hover {
	color: var(--ink-strong);
	text-decoration-color: color-mix(in srgb, var(--ink-strong) 45%, transparent);
}
.btn {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 6px 13px;
	border-radius: 6px;
	border: 1px solid var(--rule);
	background: var(--bg);
	color: var(--ink);
	font-family: var(--font-sans);
	font-size: 13px;
	font-weight: 500;
	text-decoration: none;
	cursor: pointer;
	transition: border-color 0.15s, background 0.15s;
}
.btn:hover { background: var(--surface); border-color: var(--muted); color: var(--ink-strong); }
.muted { color: var(--muted); }
.footer-icon {
	width: 15px;
	height: 15px;
	vertical-align: -3px;
	margin-right: 6px;
	border-radius: 3px;
	display: inline-block;
}
`;
}

function typeLabel(type: ArtifactDTO["type"]): string {
	switch (type) {
		case "markdown":
			return "Writing";
		case "html":
			return "3D / Interactive";
		case "image":
			return "Image";
		case "model3d":
			return "3D Model";
		case "bundle":
			return "Bundle";
	}
}

function formatDate(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
	return d.toLocaleDateString("en-US", {
		year: "numeric",
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	});
}

export function renderGalleryPage(
	siteTitle: string,
	items: ArtifactDTO[],
	filters: { q?: string; tag?: string; theme?: string; basePath?: string },
): string {
	const theme = getTheme(filters.theme);
	const safeTitle = escapeHtml(siteTitle);
	const safeQ = escapeHtml(filters.q || "");
	const basePath = filters.basePath === "/gallery" ? "/gallery" : "/";

	const listHtml =
		items.length === 0
			? `<div class="empty">
				<div class="empty-title">No published artifacts yet</div>
				<p>Publish your first artifact with <code>aa publish file.md --published --slug my-post</code>.</p>
			</div>`
			: `<div class="entries">${items
					.map((item) => {
						const thumb =
							item.type === "image"
								? `<div class="entry-thumb"><img src="${escapeHtml(item.raw_url)}" alt="${escapeHtml(item.title)}" loading="lazy"></div>`
								: "";
						return `<a class="entry" href="${escapeHtml(item.url)}">
							<div class="entry-meta">
								<time>${formatDate(item.updated_at)}</time>
								<span class="entry-type">${typeLabel(item.type)}</span>
								<span class="entry-size">${formatBytes(item.total_bytes)}</span>
							</div>
							<div class="entry-main">
								<h2 class="entry-title">${escapeHtml(item.title)}</h2>
								${thumb}
							</div>
						</a>`;
					})
					.join("")}</div>`;

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
	<title>${safeTitle}</title>
	${FAVICON_LINK}
	${GOOGLE_FONTS}
	<style>
		${buildBaseStyles(theme)}
		.container { max-width: 780px; margin: 0 auto; padding: 64px 24px 96px; }
		.hero { margin-bottom: 32px; }
		.hero h1 {
			margin: 0;
			font-family: var(--font-serif);
			font-size: clamp(2rem, 4vw, 2.5rem);
			font-weight: 400;
			letter-spacing: -0.02em;
			color: var(--ink-strong);
		}
		.controls {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 14px;
			padding-bottom: 14px;
			margin-bottom: 8px;
			border-bottom: 1px solid var(--rule-strong);
			font-family: var(--font-sans);
		}
		.gallery-count {
			font-size: 13px;
			color: var(--muted);
		}
		.search-form { display: flex; gap: 8px; align-items: center; }
		.search-input {
			padding: 6px 11px;
			border-radius: 6px;
			border: 1px solid var(--rule);
			background: var(--surface);
			color: var(--ink);
			font-family: var(--font-sans);
			font-size: 13px;
			min-width: 190px;
			outline: none;
		}
		.search-input:focus { background: var(--bg); border-color: var(--muted); }
		.entries { display: flex; flex-direction: column; }
		.entry {
			display: grid;
			grid-template-columns: 150px 1fr;
			gap: 16px 24px;
			padding: 22px 6px;
			border-bottom: 1px solid var(--rule);
			text-decoration: none;
			color: inherit;
			transition: background 0.15s ease;
		}
		.entry:hover { background: var(--surface); color: inherit; }
		@media (max-width: 640px) {
			.container { padding: 40px 18px 72px; }
			.entry { grid-template-columns: 1fr; gap: 6px; }
		}
		.entry-meta {
			display: flex;
			flex-direction: column;
			gap: 3px;
			font-family: var(--font-sans);
			font-size: 13px;
			color: var(--muted);
			padding-top: 3px;
		}
		.entry-type { color: var(--accent); font-weight: 500; font-size: 12px; }
		.entry-size { color: var(--subtle); font-size: 12px; font-variant-numeric: tabular-nums; }
		.entry-title {
			margin: 0;
			font-family: var(--font-serif);
			font-size: 20px;
			font-weight: 400;
			line-height: 1.35;
			color: var(--ink-strong);
		}
		.entry:hover .entry-title { color: var(--accent); }
		.entry-thumb { margin-top: 12px; max-width: 320px; border-radius: 6px; overflow: hidden; border: 1px solid var(--rule); }
		.entry-thumb img { display: block; width: 100%; height: auto; }
		.empty {
			text-align: center;
			padding: 64px 20px;
			color: var(--muted);
			font-family: var(--font-sans);
			font-size: 14px;
		}
		.empty-title { font-family: var(--font-serif); font-size: 20px; color: var(--ink-strong); margin-bottom: 8px; }
		code { font-family: var(--font-mono); font-size: 12.5px; background: var(--surface); padding: 2px 6px; border-radius: 4px; }
		.site-footer {
			margin-top: 4rem;
			padding-top: 1.25rem;
			border-top: 1px solid var(--rule);
			display: flex;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 8px 16px;
			font-family: var(--font-sans);
			font-size: 12.5px;
			color: var(--subtle);
		}
		.site-footer a { color: var(--muted); text-decoration-color: var(--rule); }
		.site-footer a:hover { color: var(--ink-strong); }
	</style>
</head>
<body>
	<main class="container">
		<section class="hero">
			<h1>${safeTitle}</h1>
		</section>
		<section class="controls">
			<span class="gallery-count">${items.length} ${items.length === 1 ? "item" : "items"}</span>
			<form class="search-form" method="get" action="${escapeHtml(basePath)}">
				<input class="search-input" type="search" name="q" value="${safeQ}" placeholder="Search...">
				<button class="btn" type="submit">Search</button>
			</form>
		</section>
		${listHtml}
		<footer class="site-footer">
			<span>${FOOTER_ICON}Agent Artifacts</span>
			<span>AI-generated writings, figures &amp; 3D scenes</span>
		</footer>
	</main>
</body>
</html>`;
}

export function renderArtifactPage(
	siteTitle: string,
	artifact: ArtifactDTO,
	themeOverride?: string | null,
): string {
	const theme = getTheme(themeOverride || artifact.theme);
	const safeSiteTitle = escapeHtml(siteTitle);
	const safeTitle = escapeHtml(artifact.title);
	const safeDesc = escapeHtml(
		artifact.description || `${typeLabel(artifact.type)} artifact published by ${artifact.agent}`,
	);
	const isUnlisted = artifact.visibility === "unlisted";
	const ogImage =
		artifact.type === "image"
			? `<meta property="og:image" content="${escapeHtml(artifact.raw_url)}">`
			: "";

	let mainBody = "";
	let extraHead = "";
	let extraScript = "";

	const effectiveMode =
		artifact.type === "bundle"
			? /\.html?$/i.test(artifact.entry_file)
				? "html"
				: /\.(md|markdown)$/i.test(artifact.entry_file)
					? "markdown"
					: "bundle"
			: artifact.type;

	if (effectiveMode === "markdown") {
		const publishedDate = formatDate(artifact.created_at);
		const updatedDate = formatDate(artifact.updated_at);
		const dateText =
			updatedDate !== publishedDate
				? `Published ${publishedDate} · Updated ${updatedDate}`
				: `Published ${publishedDate}`;
		extraHead = `
			<link rel="stylesheet" href="${theme.highlightCss}">
			<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css">
		`;
		mainBody = `
			<div class="post-shell">
				<aside id="left-toc" class="left-toc" aria-label="Table of contents" hidden></aside>
				<article class="prose-wrap">
					<div id="md-view" class="markdown-body">Loading...</div>
					<footer class="article-colophon">
						<div class="colophon-row">
							<div class="colophon-meta">
								<time datetime="${escapeHtml(artifact.updated_at)}">${escapeHtml(dateText)}</time>
							</div>
							<div class="colophon-actions">
								<button type="button" class="link-btn" id="copy-link">Copy link</button>
								<span class="sep">·</span>
								<a href="${escapeHtml(artifact.raw_url)}" target="_blank" rel="noopener">Raw</a>
								<span class="sep">·</span>
								<a href="#top" id="back-top">Top ↑</a>
							</div>
						</div>
						<p class="colophon-note">
							${FOOTER_ICON}Hosted on <a href="${REPO_URL}" target="_blank" rel="noopener">Agent Artifacts</a>
						</p>
					</footer>
				</article>
			</div>
		`;
		extraScript = `
			<script type="module">
				import { marked } from "https://cdn.jsdelivr.net/npm/marked@15.0.7/lib/marked.esm.js";
				import DOMPurify from "https://cdn.jsdelivr.net/npm/dompurify@3.2.4/dist/purify.es.mjs";
				import hljs from "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/+esm";
				import katex from "https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.mjs";
				import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs";

				const rawUrl = ${JSON.stringify(artifact.raw_url)};
				const baseRaw = ${JSON.stringify(`/raw/${artifact.id}/`)};

				// Extract LaTeX math BEFORE Markdown parsing so underscores (_), angle brackets (<),
				// and backslashes (\\) inside formulas are never mangled by marked or DOMPurify.
				function protectMath(src) {
					const math = [];
					const token = (expr, display) => {
						const id = math.length;
						math.push({ expr: expr.trim(), display });
						return "@@MATHBLOCK" + id + "@@";
					};
					let out = "";
					let i = 0;
					const n = src.length;
					while (i < n) {
						if ((i === 0 || src[i - 1] === "\\n") && (src.startsWith("\`\`\`", i) || src.startsWith("~~~", i))) {
							const ch = src[i];
							let fLen = 0;
							while (i + fLen < n && src[i + fLen] === ch) fLen++;
							const fence = ch.repeat(fLen);
							const lineEnd = src.indexOf("\\n", i + fLen);
							const closeIdx = lineEnd === -1 ? -1 : src.indexOf("\\n" + fence, lineEnd);
							if (closeIdx === -1) { out += src.slice(i); break; }
							const afterClose = src.indexOf("\\n", closeIdx + 1 + fLen);
							const end = afterClose === -1 ? n : afterClose + 1;
							out += src.slice(i, end);
							i = end;
							continue;
						}
						if (src[i] === "\`") {
							let ticks = 0;
							while (i + ticks < n && src[i + ticks] === "\`") ticks++;
							const delim = "\`".repeat(ticks);
							const close = src.indexOf(delim, i + ticks);
							if (close !== -1) {
								out += src.slice(i, close + ticks);
								i = close + ticks;
								continue;
							}
						}
						if (src[i] === "\\\\" && i + 1 < n && src[i + 1] === "$") {
							out += "\\\\$";
							i += 2;
							continue;
						}
						if (src[i] === "$" && src[i + 1] === "$") {
							let j = i + 2;
							while (j < n - 1) {
								if (src[j] === "\\\\" && j + 1 < n) { j += 2; continue; }
								if (src[j] === "$" && src[j + 1] === "$") break;
								j++;
							}
							if (j < n - 1 && src[j] === "$" && src[j + 1] === "$") {
								out += token(src.slice(i + 2, j), true);
								i = j + 2;
								continue;
							}
						}
						if (src[i] === "\\\\" && src[i + 1] === "[") {
							const close = src.indexOf("\\\\]", i + 2);
							if (close !== -1) {
								out += token(src.slice(i + 2, close), true);
								i = close + 2;
								continue;
							}
						}
						if (src[i] === "\\\\" && src[i + 1] === "(") {
							const close = src.indexOf("\\\\)", i + 2);
							if (close !== -1 && !src.slice(i + 2, close).includes("\\n")) {
								out += token(src.slice(i + 2, close), false);
								i = close + 2;
								continue;
							}
						}
						if (src[i] === "$" && src[i + 1] !== "$" && src[i + 1] !== " " && src[i + 1] !== "\\t" && src[i + 1] !== "\\n") {
							let j = i + 1;
							let found = -1;
							while (j < n && src[j] !== "\\n") {
								if (src[j] === "\\\\") { j += 2; continue; }
								if (src[j] === "$") {
									if (src[j - 1] !== " " && src[j - 1] !== "\\t" && !/[0-9]/.test(src[j + 1] || "")) {
										found = j;
									}
									// Abort on any unescaped '$' (e.g. currency like $1-$2) so we never steal a later math '$'
									break;
								}
								j++;
							}
							if (found !== -1) {
								out += token(src.slice(i + 1, found), false);
								i = found + 1;
								continue;
							}
						}
						out += src[i++];
					}
					return { text: out, math };
				}

				const renderer = new marked.Renderer();
				const origImage = renderer.image.bind(renderer);
				renderer.image = function(token) {
					if (token && token.href && !/^(https?:|data:|\\/)/i.test(token.href)) {
						token = { ...token, href: baseRaw + token.href.replace(/^\\.\\//, "") };
					}
					return origImage(token);
				};
				marked.setOptions({ gfm: true, breaks: false, renderer });
				// Require double tildes (~~...~~) for GFM strikethrough so single '~' (e.g. ~32 KB ... ~125 KB) never strikes through prose
				marked.use({
					tokenizer: {
						del(src) {
							const cap = /^~~(?=\\S)([\\s\\S]*?\\S)~~(?!~)/.exec(src);
							if (cap) {
								return {
									type: "del",
									raw: cap[0],
									text: cap[1],
									tokens: this.lexer.inlineTokens(cap[1]),
								};
							}
							return undefined;
						},
					},
				});

				const res = await fetch(rawUrl);
				const mdText = await res.text();

				const classifyIframeSrc = (rawSrc) => {
					if (!rawSrc) return null;
					try {
						const parsed = new URL(rawSrc, window.location.origin);
						if (parsed.origin === window.location.origin) {
							return parsed.pathname.startsWith("/sandbox/") ? "sandbox" : null;
						}
						if (parsed.protocol !== "https:") return null;
						const host = parsed.hostname.toLowerCase();
						if (
							host === "www.youtube.com" ||
							host === "youtube.com" ||
							host === "www.youtube-nocookie.com" ||
							host === "player.vimeo.com"
						) {
							return "embed";
						}
						return null;
					} catch {
						return null;
					}
				};
				DOMPurify.addHook("afterSanitizeAttributes", (node) => {
					if (node.tagName !== "IFRAME") return;
					const kind = classifyIframeSrc(node.getAttribute("src") || "");
					if (!kind) {
						node.remove();
						return;
					}
					node.removeAttribute("srcdoc");
					node.setAttribute(
						"sandbox",
						kind === "sandbox"
							? "allow-scripts allow-pointer-lock allow-downloads"
							: "allow-scripts allow-same-origin allow-presentation",
					);
					node.setAttribute("referrerpolicy", "no-referrer");
					node.setAttribute("loading", "lazy");
				});

				const { text: protectedMd, math } = protectMath(mdText);
				const cleanHtml = DOMPurify.sanitize(await marked.parse(protectedMd), {
					ADD_TAGS: ["iframe"],
					ADD_ATTR: ["allowfullscreen", "frameborder", "sandbox", "title"],
				});
				const renderedHtml = cleanHtml.replace(/@@MATHBLOCK(\\d+)@@/g, (_, idx) => {
					const item = math[Number(idx)];
					if (!item) return "";
					try {
						return katex.renderToString(item.expr, {
							displayMode: item.display,
							throwOnError: false,
							strict: "ignore",
						});
					} catch {
						return item.expr;
					}
				});

				const container = document.getElementById("md-view");
				container.innerHTML = renderedHtml;

				// Unwrap display math blocks from <p> into clean .math-block containers
				// and gently fit slightly-wide equations so they don't show awkward scrollbars
				container.querySelectorAll("p").forEach((p) => {
					const onlyChild = p.children.length === 1 && p.children[0].classList.contains("katex-display");
					const hasOnlyMathText = p.textContent.trim() === p.children[0]?.textContent.trim();
					if (onlyChild && hasOnlyMathText) {
						const block = document.createElement("div");
						block.className = "math-block";
						block.appendChild(p.children[0]);
						p.replaceWith(block);
					}
				});

				const fitMathBlocks = () => {
					container.querySelectorAll(".math-block").forEach((block) => {
						const kd = block.querySelector(".katex-display > .katex");
						if (!kd) return;
						kd.style.fontSize = "";
						const avail = block.clientWidth - 36;
						const needed = kd.scrollWidth;
						if (avail > 0 && needed > avail) {
							const ratio = Math.max(0.76, avail / needed);
							kd.style.fontSize = (1.1 * ratio).toFixed(3) + "em";
						}
					});
				};
				requestAnimationFrame(fitMathBlocks);
				if (document.fonts && document.fonts.ready) {
					document.fonts.ready.then(fitMathBlocks);
				}
				window.addEventListener("resize", fitMathBlocks);

				// Promote figure paragraphs (img + optional caption) into wide breakout figures
				container.querySelectorAll("p").forEach((p) => {
					const img = p.querySelector(":scope > img");
					if (img && p.children.length <= 3) {
						p.classList.add("figure-block");
					}
				});

				// Build TML-style quiet left-margin Table of Contents on desktop when >= 3 headings
				const headings = Array.from(container.querySelectorAll("h2, h3"));
				const tocEl = document.getElementById("left-toc");
				if (tocEl && headings.length >= 3) {
					const nav = document.createElement("nav");
					const links = [];
					headings.forEach((h, i) => {
						if (!h.id) h.id = "sec-" + (i + 1);
						const a = document.createElement("a");
						a.href = "#" + h.id;
						a.textContent = h.textContent.trim();
						if (h.tagName === "H3") a.className = "toc-sub";
						nav.appendChild(a);
						links.push({ id: h.id, a });
					});
					tocEl.appendChild(nav);
					tocEl.hidden = false;

					const observer = new IntersectionObserver(
						(entries) => {
							for (const entry of entries) {
								if (entry.isIntersecting) {
									links.forEach((l) => l.a.classList.toggle("active", l.id === entry.target.id));
									break;
								}
							}
						},
						{ rootMargin: "-10% 0px -75% 0px", threshold: 0 },
					);
					headings.forEach((h) => observer.observe(h));
				}

				// Enhance tables: TML wide breakout booktabs, group dividers, highlight rows, sticky lead columns
				container.querySelectorAll("table").forEach((tbl) => {
					const wrap = document.createElement("div");
					wrap.className = "table-wrap";
					tbl.parentNode.insertBefore(wrap, tbl);
					wrap.appendChild(tbl);

					const rows = Array.from(tbl.querySelectorAll("tbody tr"));
					const colCount = tbl.querySelectorAll("thead th").length;
					let hasBlankLead = false;
					let boldMethodCount = 0;

					rows.forEach((tr, idx) => {
						const cells = tr.querySelectorAll("td");
						if (!cells.length) return;
						const c0 = cells[0].textContent.trim();
						if (!c0) hasBlankLead = true;
						if (idx > 0 && c0 && cells[0].querySelector("strong")) {
							const prevC0 = rows[idx - 1].querySelector("td")?.textContent.trim();
							if (!prevC0) tr.classList.add("group-start");
						}
						const leadCell = !c0 && cells[1] ? cells[1] : cells[0];
						const strongEl = leadCell.querySelector("strong");
						if (strongEl && strongEl.textContent.trim() === leadCell.textContent.trim()) {
							boldMethodCount++;
							tr.dataset.boldLead = "1";
						}
						cells.forEach((td, ci) => {
							const txt = td.textContent.trim();
							if (ci > 0 && txt.length > 0 && txt.length <= 18) {
								td.classList.add("nowrap");
							}
						});
					});

					if (hasBlankLead) {
						tbl.classList.add("grouped-table");
						rows.forEach((tr, idx) => {
							const c0 = tr.querySelector("td")?.textContent.trim();
							if (idx > 0 && c0) tr.classList.add("group-start");
						});
					}
					if (boldMethodCount > 0 && boldMethodCount <= Math.max(2, rows.length * 0.35)) {
						rows.forEach((tr) => {
							if (tr.dataset.boldLead === "1") tr.classList.add("highlight-row");
						});
					}

					const applyScrollState = () => {
						const isOverflow = tbl.scrollWidth > wrap.clientWidth + 2;
						wrap.classList.toggle("is-scrollable", isOverflow);
						tbl.classList.toggle("is-wide", isOverflow || colCount >= 7);
						// Only pin column 1 (pure left: 0, zero pixel-offset gap) on non-grouped wide tables
						const firstHeader = tbl.querySelector("thead th:first-child");
						const w1 = firstHeader ? firstHeader.getBoundingClientRect().width : 0;
						const pinFirst = isOverflow && !hasBlankLead && w1 > 0 && w1 < wrap.clientWidth * 0.36;
						tbl.classList.toggle("pin-first", pinFirst);
					};
					requestAnimationFrame(applyScrollState);
					if (document.fonts && document.fonts.ready) {
						document.fonts.ready.then(applyScrollState);
					}
					if (typeof ResizeObserver !== "undefined") {
						new ResizeObserver(applyScrollState).observe(wrap);
					}
				});

				// Render Mermaid diagrams in active theme
				const mermaidBlocks = container.querySelectorAll("pre code.language-mermaid");
				if (mermaidBlocks.length > 0) {
					mermaid.initialize({ startOnLoad: false, theme: ${JSON.stringify(theme.mermaidTheme)} });
					let idx = 0;
					for (const codeEl of mermaidBlocks) {
						const pre = codeEl.parentElement;
						const div = document.createElement("div");
						div.className = "mermaid-box";
						try {
							const { svg } = await mermaid.render("mmd-" + (++idx), codeEl.textContent || "");
							div.innerHTML = svg;
							pre.replaceWith(div);
						} catch (e) {
							console.error(e);
						}
					}
				}

				// Syntax highlight code blocks
				container.querySelectorAll("pre code").forEach((el) => hljs.highlightElement(el));

				// Colophon interactive links
				document.getElementById("copy-link")?.addEventListener("click", async (e) => {
					try {
						await navigator.clipboard.writeText(window.location.href);
						const btn = e.currentTarget;
						btn.textContent = "Copied";
						setTimeout(() => { btn.textContent = "Copy link"; }, 1600);
					} catch {}
				});
				document.getElementById("back-top")?.addEventListener("click", (e) => {
					e.preventDefault();
					window.scrollTo({ top: 0, behavior: "smooth" });
				});
			</script>
		`;
	} else if (effectiveMode === "image") {
		const publishedDate = formatDate(artifact.updated_at);
		mainBody = `
			<section class="media-wrap">
				<div class="media-stage" id="img-stage">
					<img id="artifact-img" src="${escapeHtml(artifact.raw_url)}" alt="${safeTitle}">
				</div>
				<footer class="article-colophon" style="margin-top:2rem">
					<div class="colophon-row">
						<div class="colophon-meta">
							<time datetime="${escapeHtml(artifact.updated_at)}">${escapeHtml(publishedDate)}</time>
						</div>
						<div class="colophon-actions">
							<a href="${escapeHtml(artifact.raw_url)}" target="_blank" rel="noopener">Raw</a>
							<span class="sep">·</span>
							<span>${FOOTER_ICON}Hosted on <a href="${REPO_URL}" target="_blank" rel="noopener">Agent Artifacts</a></span>
						</div>
					</div>
				</footer>
			</section>
		`;
		extraScript = `
			<script>
				const img = document.getElementById("artifact-img");
				img.addEventListener("click", () => img.classList.toggle("zoomed"));
			</script>
		`;
	} else if (effectiveMode === "html") {
		const sandboxUrl = artifact.sandbox_url || `/sandbox/${artifact.id}/${artifact.entry_file}`;
		mainBody = `
			<iframe
				id="sandbox-frame"
				class="fullscreen-frame"
				src="${escapeHtml(sandboxUrl)}"
				sandbox="allow-scripts allow-pointer-lock allow-downloads"
				allow="fullscreen; xr-spatial-tracking"
				loading="eager"
			></iframe>
		`;
		extraScript = `
			<script>
				(function () {
					const frame = document.getElementById("sandbox-frame");
					if (!frame) return;
					const focusFrame = () => {
						try { frame.focus({ preventScroll: true }); } catch {}
						try { frame.contentWindow?.focus(); } catch {}
					};
					frame.addEventListener("load", focusFrame);
					requestAnimationFrame(focusFrame);
					const FORWARD_KEYS = new Set([
						"ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown",
						" ", "PageDown", "PageUp", "Home", "End",
						"g", "G", "n", "N", "p", "P", "f", "F", "Escape"
					]);
					window.addEventListener("keydown", (e) => {
						if (e.metaKey || e.ctrlKey || e.altKey) return;
						const t = e.target;
						if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
						if (!FORWARD_KEYS.has(e.key)) return;
						e.preventDefault();
						focusFrame();
						try {
							frame.contentWindow?.postMessage({ __aaKey: true, key: e.key, shiftKey: e.shiftKey }, "*");
						} catch {}
					});
				})();
			</script>
		`;
	} else if (effectiveMode === "model3d") {
		extraHead = `<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>`;
		mainBody = `
			<div class="fullscreen-stage">
				<model-viewer
					id="mv"
					src="${escapeHtml(artifact.raw_url)}"
					alt="${safeTitle}"
					camera-controls
					auto-rotate
					autoplay
					shadow-intensity="1"
					environment-image="neutral"
					style="width:100%;height:100%;background:radial-gradient(circle at 50% 40%, #f5f5f4, #e7e5e4);"
				></model-viewer>
				<div class="floating-controls">
					<button class="btn" id="mv-rotate">Auto-Rotate</button>
					<button class="btn" id="mv-anim">Play/Pause</button>
					<select class="btn" id="mv-clip" style="display:none"></select>
				</div>
			</div>
		`;
		extraScript = `
			<script>
				const mv = document.getElementById("mv");
				const clipSelect = document.getElementById("mv-clip");
				clipSelect.addEventListener("change", () => {
					mv.animationName = clipSelect.value;
					mv.play();
				});
				mv.addEventListener("load", () => {
					const anims = mv.availableAnimations || [];
					if (anims.length > 1) {
						clipSelect.style.display = "inline-flex";
						clipSelect.replaceChildren(...anims.map((a) => new Option(String(a), String(a))));
					} else {
						clipSelect.style.display = "none";
						clipSelect.replaceChildren();
					}
				});
				document.getElementById("mv-rotate")?.addEventListener("click", () => {
					mv.autoRotate = !mv.autoRotate;
				});
				document.getElementById("mv-anim")?.addEventListener("click", () => {
					if (mv.paused) mv.play(); else mv.pause();
				});
			</script>
		`;
	} else {
		mainBody = `
			<section class="prose-wrap">
				<h1 style="margin-top:0">${safeTitle}</h1>
				<ul class="file-list" style="margin-top:20px">
					${artifact.files
						.map((f) => {
							const encoded = f.path
								.split("/")
								.map((s) => encodeURIComponent(s))
								.join("/");
							return `<li>
								<a href="/raw/${escapeHtml(artifact.id)}/${encoded}" target="_blank" rel="noopener">${escapeHtml(f.path)}</a>
								<span class="muted">${formatBytes(f.size)} · ${escapeHtml(f.content_type)}</span>
							</li>`;
						})
						.join("")}
				</ul>
			</section>
		`;
	}

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
	<title>${safeTitle} — ${safeSiteTitle}</title>
	<meta name="description" content="${safeDesc}">
	<meta property="og:title" content="${safeTitle}">
	<meta property="og:description" content="${safeDesc}">
	<meta property="og:type" content="article">
	<meta property="og:url" content="${escapeHtml(artifact.url)}">
	${ogImage}
	${isUnlisted ? `<meta name="robots" content="noindex, nofollow">` : ""}
	${FAVICON_LINK}
	${GOOGLE_FONTS}
	${extraHead}
	<style>
		${buildBaseStyles(theme)}
		.post-shell {
			position: relative;
			width: 100%;
			overflow-x: clip;
		}
		.left-toc {
			position: fixed;
			top: 72px;
			left: max(24px, calc(50% - 615px));
			width: 190px;
			max-height: calc(100vh - 112px);
			overflow-y: auto;
			scrollbar-width: none;
			font-family: var(--font-sans);
			font-size: 12.5px;
			line-height: 1.45;
		}
		.left-toc::-webkit-scrollbar { display: none; }
		.left-toc nav { display: flex; flex-direction: column; gap: 6px; }
		.left-toc a {
			color: var(--subtle);
			text-decoration: none;
			display: block;
			padding: 2px 0;
			transition: color 0.15s ease;
		}
		.left-toc a:hover { color: var(--ink); text-decoration: none; }
		.left-toc a.active { color: var(--ink-strong); font-weight: 500; }
		.left-toc a.toc-sub { padding-left: 12px; font-size: 12px; }
		@media (max-width: 1300px) { .left-toc { display: none; } }

		.prose-wrap {
			max-width: 740px;
			margin: 0 auto;
			padding: 64px 24px 112px;
		}
		@media (max-width: 640px) {
			.prose-wrap { padding: 36px 18px 80px; }
		}

		.markdown-body {
			font-family: var(--font-body);
			font-size: var(--body-size);
			line-height: 1.72;
			color: var(--ink);
			overflow-wrap: break-word;
		}
		.markdown-body p {
			margin: 0 0 1.4rem;
		}
		.markdown-body > h1:first-child {
			margin: 0 0 1.6rem;
			font-size: clamp(1.95rem, 3.8vw, 2.5rem);
			font-weight: 400;
			line-height: 1.2;
			letter-spacing: -0.02em;
			color: var(--ink-strong);
			text-wrap: balance;
		}
		.markdown-body h1 {
			margin: 3rem 0 1rem;
			font-size: 1.9rem;
			font-weight: 400;
			line-height: 1.25;
			color: var(--ink-strong);
		}
		.markdown-body h2 {
			margin: 3.1rem 0 1.05rem;
			font-size: 1.48rem;
			font-weight: 500;
			line-height: 1.3;
			letter-spacing: -0.012em;
			color: var(--ink-strong);
		}
		.markdown-body h3 {
			margin: 2.4rem 0 0.85rem;
			font-size: 1.2rem;
			font-weight: 500;
			line-height: 1.35;
			color: var(--ink-strong);
		}
		.markdown-body h4 {
			margin: 1.9rem 0 0.65rem;
			font-family: var(--font-sans);
			font-size: 0.95rem;
			font-weight: 600;
			letter-spacing: 0.005em;
			color: var(--ink-strong);
		}
		.markdown-body h2 + h3 { margin-top: 0.9rem; }
		.markdown-body strong { font-weight: 600; color: var(--ink-strong); }
		.markdown-body ul, .markdown-body ol {
			margin: 0 0 1.4rem;
			padding-left: 1.5rem;
		}
		.markdown-body li { margin-bottom: 0.45rem; }
		.markdown-body li > p { margin-bottom: 0.5rem; }
		.markdown-body hr {
			border: 0;
			height: 1px;
			background: var(--rule);
			margin: 2.5rem 0;
		}
		.markdown-body blockquote {
			margin: 1.5rem 0;
			padding: 2px 0 2px 18px;
			border-left: 2px solid rgba(40, 40, 40, 0.22);
			color: var(--ink-secondary);
			font-size: 15.5px;
			line-height: 1.65;
		}
		.markdown-body blockquote p:last-child { margin-bottom: 0; }
		.markdown-body pre {
			background: var(--surface);
			border: 1px solid var(--rule-light);
			border-radius: 6px;
			padding: 16px 18px;
			margin: 1.5rem 0;
			overflow-x: auto;
			line-height: 1.55;
		}
		.markdown-body pre code {
			font-family: var(--font-mono);
			font-size: 13px;
			background: transparent;
			padding: 0;
			color: var(--ink);
		}
		.markdown-body :not(pre) > code {
			font-family: var(--font-mono);
			font-size: 0.84em;
			background: var(--surface);
			color: var(--ink-strong);
			padding: 2px 5px;
			border-radius: 4px;
		}
		.markdown-body img {
			display: block;
			max-width: 100%;
			width: auto;
			height: auto;
			margin: 0 auto 10px;
		}
		.markdown-body p.figure-block {
			width: 100%;
			max-width: 100%;
			margin: 2rem 0;
			text-align: center;
		}
		.markdown-body p.figure-block em {
			display: block;
			margin: 10px auto 0;
			font-family: var(--font-sans);
			font-style: normal;
			font-size: 13.5px;
			line-height: 1.55;
			color: var(--muted);
			text-align: left;
		}

		/* TML-inspired academic booktabs tables aligned to the prose column */
		.markdown-body .table-wrap {
			position: relative;
			width: 100%;
			max-width: 100%;
			margin: 1.5rem 0 2rem;
			overflow-x: auto;
			background: var(--bg);
			scrollbar-width: thin;
			scrollbar-color: var(--subtle) var(--bg);
		}
		.markdown-body table {
			width: 100%;
			border-collapse: separate;
			border-spacing: 0;
			margin: 0;
			font-family: var(--font-sans);
			font-size: 13px;
			line-height: 1.45;
			font-variant-numeric: tabular-nums;
			overflow-wrap: normal;
			border-top: 1.5px solid var(--rule-strong);
			border-bottom: 1.5px solid var(--rule-strong);
		}
		.markdown-body th, .markdown-body td {
			padding: 9px 12px;
			border-bottom: 1px solid var(--rule-light);
			vertical-align: middle;
		}
		.markdown-body th:not([align]):not([style*="text-align"]),
		.markdown-body td:not([align]):not([style*="text-align"]) {
			text-align: left;
		}
		.markdown-body thead th {
			background: var(--bg);
			color: var(--ink-strong);
			font-size: 12px;
			font-weight: 600;
			letter-spacing: 0.01em;
			white-space: nowrap;
			border-bottom: 1px solid rgba(40, 40, 40, 0.28);
			padding-top: 10px;
			padding-bottom: 10px;
		}
		.markdown-body tbody tr:last-child td { border-bottom: 0; }
		.markdown-body tbody tr.group-start td {
			border-top: 1px solid rgba(40, 40, 40, 0.22);
		}
		.markdown-body tbody tr.highlight-row td {
			background: var(--accent-soft);
			color: var(--ink-strong);
		}
		.markdown-body tbody tr:hover td {
			background: var(--surface);
		}
		.markdown-body tbody tr.highlight-row:hover td {
			background: var(--accent-tint);
		}
		.markdown-body table.is-wide th,
		.markdown-body table.is-wide td,
		.markdown-body td.nowrap {
			white-space: nowrap;
		}
		.markdown-body table.is-wide th,
		.markdown-body table.is-wide td {
			padding: 8px 10px;
			font-size: 12.5px;
		}
		.markdown-body table.pin-first th:first-child,
		.markdown-body table.pin-first td:first-child {
			position: sticky;
			left: 0;
			z-index: 2;
			background: var(--bg);
			box-shadow: 1px 0 0 var(--rule), 6px 0 10px -6px rgba(0, 0, 0, 0.1);
		}
		.markdown-body table.pin-first thead th:first-child {
			z-index: 3;
			background: var(--bg);
		}
		.markdown-body table.pin-first tbody tr.highlight-row td:first-child {
			background: var(--sticky-highlight);
		}
		.markdown-body table.pin-first tbody tr:hover td:first-child {
			background: var(--surface);
		}
		.markdown-body table.pin-first tbody tr.highlight-row:hover td:first-child {
			background: var(--sticky-highlight-hover);
		}
		.markdown-body table u {
			text-decoration: underline;
			text-decoration-color: color-mix(in srgb, var(--accent) 55%, transparent);
			text-underline-offset: 3px;
			text-decoration-thickness: 1.25px;
		}
		/* Refined KaTeX typography matched optically to Iowan Old Style */
		.markdown-body .katex {
			font-size: 1.03em;
			color: var(--katex-ink);
			-webkit-font-smoothing: auto;
			font-variant-numeric: normal;
		}
		.markdown-body .katex .mord.text,
		.markdown-body .katex .cjk_fallback {
			font-family: var(--font-body);
			font-size: 0.94em;
		}
		.markdown-body table .katex {
			font-size: 0.98em;
		}
		.markdown-body .math-block {
			margin: 1.65rem 0;
			padding: 18px 20px;
			background: var(--math-bg);
			border: 1px solid var(--math-border);
			border-radius: 8px;
			overflow-x: auto;
			overflow-y: visible;
			text-align: center;
			scrollbar-width: thin;
		}
		.markdown-body .math-block .katex-display {
			margin: 0;
			padding: 2px 0;
			overflow: visible;
		}
		.markdown-body .math-block .katex-display > .katex {
			font-size: 1.1em;
		}
		.markdown-body .katex-display {
			overflow-x: auto;
			overflow-y: visible;
			padding: 8px 0;
			margin: 1.4rem 0;
		}
		.mermaid-box { display: flex; justify-content: center; margin: 1.8rem 0; overflow-x: auto; }
		.article-colophon {
			margin-top: 4.5rem;
			padding-top: 1.5rem;
			border-top: 1px solid var(--rule);
			font-family: var(--font-sans);
			color: var(--muted);
		}
		.colophon-row {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 10px 20px;
			font-size: 13px;
		}
		.colophon-meta, .colophon-actions {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 8px;
		}
		.colophon-row a, .colophon-row .link-btn {
			color: var(--muted);
			text-decoration: none;
			transition: color 0.15s ease;
		}
		.colophon-row a:hover, .colophon-row .link-btn:hover {
			color: var(--ink-strong);
			text-decoration: underline;
			text-decoration-color: var(--rule);
			text-underline-offset: 3px;
		}
		.link-btn {
			background: none;
			border: 0;
			padding: 0;
			font: inherit;
			cursor: pointer;
		}
		.article-colophon .sep { color: var(--rule); user-select: none; }
		.colophon-note {
			margin: 1rem 0 0;
			font-size: 12.5px;
			line-height: 1.65;
			color: var(--subtle);
		}
		.colophon-note a {
			color: var(--muted);
			font-weight: 500;
			text-decoration: underline;
			text-decoration-color: var(--rule);
			text-underline-offset: 2px;
		}
		.colophon-note a:hover {
			color: var(--accent);
			text-decoration-color: color-mix(in srgb, var(--accent) 45%, transparent);
		}
		.fullscreen-frame { width: 100%; height: 100vh; height: 100dvh; border: 0; display: block; background: #000; }
		.fullscreen-stage { position: relative; width: 100%; height: 100vh; height: 100dvh; overflow: hidden; background: var(--surface); }
		.floating-controls { position: fixed; bottom: 16px; left: 16px; display: flex; gap: 8px; z-index: 10; }
		.media-wrap { max-width: 1080px; margin: 36px auto 64px; padding: 0 24px; }
		.media-stage {
			background: var(--surface);
			border: 1px solid var(--rule);
			border-radius: 6px;
			padding: 20px;
			display: flex;
			justify-content: center;
			align-items: center;
			min-height: 360px;
			overflow: auto;
		}
		.media-stage img { max-width: 100%; max-height: 85vh; cursor: zoom-in; }
		.media-stage img.zoomed { max-width: none; max-height: none; cursor: zoom-out; }
		.file-list { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 6px; }
		.file-list li { display: flex; justify-content: space-between; gap: 12px; font-family: var(--font-mono); font-size: 12.5px; padding: 8px 10px; background: var(--surface); border-radius: 4px; }
		${theme.extraCss || ""}
	</style>
</head>
<body>
	<main>${mainBody}</main>
	${extraScript}
</body>
</html>`;
}

export function renderStatusPage(
	siteTitle: string,
	code: number,
	heading: string,
	detail: string,
): string {
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
	<meta name="robots" content="noindex, nofollow">
	<title>${code} — ${escapeHtml(siteTitle)}</title>
	${FAVICON_LINK}
	${GOOGLE_FONTS}
	<style>
		${buildBaseStyles(getTheme())}
		.box { max-width: 460px; margin: 112px auto; padding: 36px 24px; text-align: center; }
		.code { font-family: var(--font-sans); font-size: 42px; font-weight: 600; color: var(--ink-strong); margin: 0; }
		h1 { margin: 8px 0; font-size: 22px; font-weight: 400; color: var(--ink-strong); }
		p { color: var(--muted); margin: 0 0 22px; font-family: var(--font-sans); font-size: 14px; }
	</style>
</head>
<body>
	<div class="box">
		<div class="code">${code}</div>
		<h1>${escapeHtml(heading)}</h1>
		<p>${escapeHtml(detail)}</p>
		<a class="btn" href="/">Back to Gallery</a>
	</div>
</body>
</html>`;
}
