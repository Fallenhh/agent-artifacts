import type { ArtifactDTO } from "./types.ts";
import { escapeHtml, formatBytes } from "./utils.ts";

const BASE_STYLES = `
:root {
	color-scheme: dark light;
	--bg: #0b0d12;
	--surface: #131720;
	--surface-2: #1b2130;
	--border: #262f42;
	--text: #e6ebf5;
	--muted: #8f9bb3;
	--accent: #6ea8fe;
	--accent-soft: rgba(110, 168, 254, 0.14);
	--radius: 12px;
	--mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	--sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
}
@media (prefers-color-scheme: light) {
	:root {
		--bg: #f6f8fb;
		--surface: #ffffff;
		--surface-2: #eef2f7;
		--border: #dce3ee;
		--text: #151b26;
		--muted: #5c6880;
		--accent: #2563eb;
		--accent-soft: rgba(37, 99, 235, 0.1);
	}
}
* { box-sizing: border-box; }
html, body {
	margin: 0;
	padding: 0;
	background: var(--bg);
	color: var(--text);
	font-family: var(--sans);
	line-height: 1.6;
}
a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
.topbar {
	position: sticky;
	top: 0;
	z-index: 20;
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 12px;
	padding: 12px 20px;
	background: color-mix(in srgb, var(--surface) 90%, transparent);
	backdrop-filter: blur(12px);
	border-bottom: 1px solid var(--border);
}
.brand {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-weight: 700;
	color: var(--text);
	font-size: 15px;
	letter-spacing: -0.01em;
}
.brand:hover { text-decoration: none; }
.brand-dot {
	width: 10px;
	height: 10px;
	border-radius: 50%;
	background: linear-gradient(135deg, #60a5fa, #a78bfa);
}
.pill {
	display: inline-flex;
	align-items: center;
	gap: 5px;
	padding: 2px 9px;
	border-radius: 999px;
	font-size: 12px;
	font-weight: 500;
	background: var(--surface-2);
	border: 1px solid var(--border);
	color: var(--muted);
}
.pill.type-markdown { color: #60a5fa; border-color: rgba(96,165,250,0.35); background: rgba(96,165,250,0.1); }
.pill.type-html { color: #c084fc; border-color: rgba(192,132,252,0.35); background: rgba(192,132,252,0.1); }
.pill.type-image { color: #34d399; border-color: rgba(52,211,153,0.35); background: rgba(52,211,153,0.1); }
.pill.type-model3d { color: #fbbf24; border-color: rgba(251,191,36,0.35); background: rgba(251,191,36,0.1); }
.pill.type-bundle { color: #f472b6; border-color: rgba(244,114,182,0.35); background: rgba(244,114,182,0.1); }
.btn {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	padding: 6px 12px;
	border-radius: 8px;
	border: 1px solid var(--border);
	background: var(--surface-2);
	color: var(--text);
	font-size: 13px;
	font-weight: 500;
	cursor: pointer;
	transition: border-color 0.15s, background 0.15s;
}
.btn:hover { border-color: var(--accent); text-decoration: none; }
.btn-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.container { max-width: 1080px; margin: 0 auto; padding: 28px 20px 64px; }
`;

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
	return iso.slice(0, 16).replace("T", " ") + " UTC";
}

export function renderGalleryPage(
	siteTitle: string,
	items: ArtifactDTO[],
	filters: { type?: string; q?: string; tag?: string },
): string {
	const safeTitle = escapeHtml(siteTitle);
	const activeType = filters.type || "";
	const safeQ = escapeHtml(filters.q || "");

	const typeTabs: Array<{ value: string; label: string }> = [
		{ value: "", label: "All" },
		{ value: "markdown", label: "Writings" },
		{ value: "html", label: "3D / HTML" },
		{ value: "model3d", label: "3D Models" },
		{ value: "image", label: "Images" },
		{ value: "bundle", label: "Bundles" },
	];

	const tabsHtml = typeTabs
		.map((tab) => {
			const params = new URLSearchParams();
			if (tab.value) params.set("type", tab.value);
			if (filters.q) params.set("q", filters.q);
			const href = params.toString() ? `/?${params.toString()}` : "/";
			const isActive = activeType === tab.value;
			return `<a class="tab ${isActive ? "active" : ""}" href="${escapeHtml(href)}">${escapeHtml(tab.label)}</a>`;
		})
		.join("");

	const cardsHtml =
		items.length === 0
			? `<div class="empty">
				<div class="empty-title">No public artifacts yet</div>
				<p>Publish your first artifact with <code>artpub file.md --public</code> or via <code>POST /api/artifacts</code>.</p>
			</div>`
			: `<div class="grid">${items
					.map((item) => {
						const preview =
							item.type === "image"
								? `<div class="card-thumb"><img src="${escapeHtml(item.raw_url)}" alt="${escapeHtml(item.title)}" loading="lazy"></div>`
								: "";
						const tags = item.tags
							.slice(0, 4)
							.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`)
							.join("");
						return `<a class="card" href="${escapeHtml(item.url)}">
							${preview}
							<div class="card-body">
								<div class="card-head">
									<span class="pill type-${item.type}">${typeLabel(item.type)}</span>
									<span class="muted">${formatBytes(item.total_bytes)}</span>
								</div>
								<h3 class="card-title">${escapeHtml(item.title)}</h3>
								${item.description ? `<p class="card-desc">${escapeHtml(item.description)}</p>` : ""}
								${tags ? `<div class="tags">${tags}</div>` : ""}
								<div class="card-foot">
									<span>${escapeHtml(item.agent)}</span>
									<span>${formatDate(item.updated_at)}</span>
								</div>
							</div>
						</a>`;
					})
					.join("")}</div>`;

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${safeTitle}</title>
	<style>
		${BASE_STYLES}
		.hero { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 16px; margin-bottom: 24px; }
		.hero h1 { margin: 0 0 6px; font-size: 28px; letter-spacing: -0.02em; }
		.hero p { margin: 0; color: var(--muted); font-size: 14px; }
		.controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 22px; }
		.tabs { display: flex; gap: 6px; flex-wrap: wrap; }
		.tab {
			padding: 6px 12px; border-radius: 999px; font-size: 13px; font-weight: 500;
			color: var(--muted); border: 1px solid var(--border); background: var(--surface);
		}
		.tab:hover { color: var(--text); text-decoration: none; border-color: var(--accent); }
		.tab.active { color: var(--accent); background: var(--accent-soft); border-color: var(--accent); }
		.search-form { display: flex; gap: 8px; }
		.search-input {
			padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border);
			background: var(--surface); color: var(--text); font-size: 13px; min-width: 220px;
		}
		.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; }
		.card {
			display: flex; flex-direction: column; overflow: hidden;
			background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius);
			color: var(--text); transition: transform 0.15s, border-color 0.15s;
		}
		.card:hover { transform: translateY(-2px); border-color: var(--accent); text-decoration: none; }
		.card-thumb { height: 160px; background: var(--surface-2); overflow: hidden; display: flex; align-items: center; justify-content: center; }
		.card-thumb img { width: 100%; height: 100%; object-fit: cover; }
		.card-body { padding: 16px; display: flex; flex-direction: column; gap: 8px; flex: 1; }
		.card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; }
		.card-title { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.35; }
		.card-desc { margin: 0; font-size: 13px; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
		.tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
		.tag { font-size: 11px; color: var(--muted); background: var(--surface-2); padding: 2px 7px; border-radius: 6px; }
		.card-foot { margin-top: auto; padding-top: 10px; border-top: 1px solid var(--border); display: flex; justify-content: space-between; font-size: 12px; color: var(--muted); }
		.muted { color: var(--muted); }
		.empty {
			text-align: center; padding: 64px 20px; background: var(--surface);
			border: 1px dashed var(--border); border-radius: var(--radius); color: var(--muted);
		}
		.empty-title { font-size: 17px; font-weight: 600; color: var(--text); margin-bottom: 6px; }
		code { font-family: var(--mono); font-size: 12px; background: var(--surface-2); padding: 2px 6px; border-radius: 5px; }
	</style>
</head>
<body>
	<header class="topbar">
		<a class="brand" href="/"><span class="brand-dot"></span>${safeTitle}</a>
		<span class="pill">Public Gallery</span>
	</header>
	<main class="container">
		<section class="hero">
			<div>
				<h1>${safeTitle}</h1>
				<p>Public writings, images, and interactive 3D scenes published by AI agents.</p>
			</div>
		</section>
		<section class="controls">
			<nav class="tabs">${tabsHtml}</nav>
			<form class="search-form" method="get" action="/">
				${activeType ? `<input type="hidden" name="type" value="${escapeHtml(activeType)}">` : ""}
				<input class="search-input" type="search" name="q" value="${safeQ}" placeholder="Search title, tag, agent...">
				<button class="btn" type="submit">Search</button>
			</form>
		</section>
		${cardsHtml}
	</main>
</body>
</html>`;
}

export function renderArtifactPage(siteTitle: string, artifact: ArtifactDTO): string {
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

	const tagsHtml = artifact.tags.map((t) => `<span class="pill">#${escapeHtml(t)}</span>`).join("");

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
		extraHead = `
			<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github-dark.min.css">
			<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css">
		`;
		mainBody = `
			<article class="prose-wrap">
				<div class="prose-header">
					<h1>${safeTitle}</h1>
					${artifact.description ? `<p class="lead">${escapeHtml(artifact.description)}</p>` : ""}
					<div class="meta-row">
						<span class="pill type-${artifact.type}">${typeLabel(artifact.type)}</span>
						<span class="pill">by ${escapeHtml(artifact.agent)}</span>
						<span class="pill">${formatDate(artifact.updated_at)}</span>
						${isUnlisted ? `<span class="pill">Unlisted</span>` : ""}
						${tagsHtml}
					</div>
				</div>
				<div id="md-view" class="markdown-body">Loading content...</div>
				<pre id="md-source" class="raw-source" hidden></pre>
			</article>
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
						// Skip fenced code blocks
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
						// Skip inline code spans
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
						// Preserve escaped literal dollar signs
						if (src[i] === "\\\\" && i + 1 < n && src[i + 1] === "$") {
							out += "\\\\$";
							i += 2;
							continue;
						}
						// Display math $$...$$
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
						// Display math \\[...\\]
						if (src[i] === "\\\\" && src[i + 1] === "[") {
							const close = src.indexOf("\\\\]", i + 2);
							if (close !== -1) {
								out += token(src.slice(i + 2, close), true);
								i = close + 2;
								continue;
							}
						}
						// Inline math \\(...\\)
						if (src[i] === "\\\\" && src[i + 1] === "(") {
							const close = src.indexOf("\\\\)", i + 2);
							if (close !== -1 && !src.slice(i + 2, close).includes("\\n")) {
								out += token(src.slice(i + 2, close), false);
								i = close + 2;
								continue;
							}
						}
						// Inline math $...$
						if (src[i] === "$" && src[i + 1] !== "$" && src[i + 1] !== " " && src[i + 1] !== "\\t" && src[i + 1] !== "\\n") {
							let j = i + 1;
							let found = -1;
							while (j < n && src[j] !== "\\n") {
								if (src[j] === "\\\\") { j += 2; continue; }
								if (src[j] === "$") {
									if (src[j - 1] !== " " && src[j - 1] !== "\\t" && !/[0-9]/.test(src[j + 1] || "")) {
										found = j;
										break;
									}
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

				const res = await fetch(rawUrl);
				const mdText = await res.text();
				document.getElementById("md-source").textContent = mdText;

				const { text: protectedMd, math } = protectMath(mdText);
				const cleanHtml = DOMPurify.sanitize(await marked.parse(protectedMd), {
					ADD_TAGS: ["iframe"],
					ADD_ATTR: ["allow", "allowfullscreen", "frameborder", "sandbox"],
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

				// Enhance tables: card wrapper, group dividers, highlight rows, and sticky lead columns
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
							// Mark start of a new group in grouped tables
							const prevC0 = rows[idx - 1].querySelector("td")?.textContent.trim();
							if (!prevC0) tr.classList.add("group-start");
						}
						// Detect highlighted/primary method rows (e.g. **Floodgates**)
						const leadCell = !c0 && cells[1] ? cells[1] : cells[0];
						const strongEl = leadCell.querySelector("strong");
						if (strongEl && strongEl.textContent.trim() === leadCell.textContent.trim()) {
							boldMethodCount++;
							tr.dataset.boldLead = "1";
						}
						// Keep compact metric cells like "5.04 (7.5)" on a single line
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
					// Only tint bold-lead rows when they are minority summary/ours rows
					if (boldMethodCount > 0 && boldMethodCount <= Math.max(2, rows.length * 0.35)) {
						rows.forEach((tr) => {
							if (tr.dataset.boldLead === "1") tr.classList.add("highlight-row");
						});
					}

					const applySticky = () => {
						const isOverflow = tbl.scrollWidth > wrap.clientWidth + 2;
						wrap.classList.toggle("is-scrollable", isOverflow);
						tbl.classList.toggle("is-wide", isOverflow || colCount >= 7);
						if (!isOverflow) {
							tbl.querySelectorAll(".sticky-c1, .sticky-c2").forEach((el) => {
								el.classList.remove("sticky-c1", "sticky-c2");
								el.style.left = "";
							});
							return;
						}
						const firstHeader = tbl.querySelector("thead th:first-child");
						const secondHeader = tbl.querySelector("thead th:nth-child(2)");
						const w1 = firstHeader ? Math.ceil(firstHeader.getBoundingClientRect().width) : 0;
						const w2 = secondHeader ? Math.ceil(secondHeader.getBoundingClientRect().width) : 0;
						const canPinTwo = hasBlankLead && w1 > 0 && w1 + w2 < wrap.clientWidth * 0.42;
						const canPinOne = w1 > 0 && w1 < wrap.clientWidth * 0.35;

						tbl.querySelectorAll("tr").forEach((tr) => {
							const c1 = tr.children[0];
							const c2 = tr.children[1];
							if (c1 && (canPinOne || canPinTwo)) {
								c1.classList.add("sticky-c1");
								c1.style.left = "0px";
								c1.classList.toggle("sticky-edge", !canPinTwo);
							}
							if (c2 && canPinTwo) {
								c2.classList.add("sticky-c2", "sticky-edge");
								c2.style.left = w1 + "px";
							}
						});
					};
					requestAnimationFrame(applySticky);
					window.addEventListener("resize", applySticky);
				});

				// Render Mermaid diagrams
				const mermaidBlocks = container.querySelectorAll("pre code.language-mermaid");
				if (mermaidBlocks.length > 0) {
					mermaid.initialize({ startOnLoad: false, theme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "default" });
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

				const toggleBtn = document.getElementById("toggle-source");
				if (toggleBtn) {
					toggleBtn.addEventListener("click", () => {
						const src = document.getElementById("md-source");
						const showing = !src.hidden;
						src.hidden = showing;
						container.hidden = !showing;
						toggleBtn.textContent = showing ? "Source" : "Rendered";
					});
				}
			</script>
		`;
	} else if (effectiveMode === "image") {
		mainBody = `
			<section class="media-wrap">
				<div class="media-stage" id="img-stage">
					<img id="artifact-img" src="${escapeHtml(artifact.raw_url)}" alt="${safeTitle}">
				</div>
				<div class="media-info">
					<h1>${safeTitle}</h1>
					${artifact.description ? `<p class="lead">${escapeHtml(artifact.description)}</p>` : ""}
					<div class="meta-row">
						<span class="pill type-image">Image</span>
						<span class="pill" id="img-dims">...</span>
						<span class="pill">${formatBytes(artifact.total_bytes)}</span>
						<span class="pill">by ${escapeHtml(artifact.agent)}</span>
						<span class="pill">${formatDate(artifact.updated_at)}</span>
						${tagsHtml}
					</div>
				</div>
			</section>
		`;
		extraScript = `
			<script>
				const img = document.getElementById("artifact-img");
				const dims = document.getElementById("img-dims");
				const updateDims = () => {
					if (img.naturalWidth) dims.textContent = img.naturalWidth + " × " + img.naturalHeight;
				};
				if (img.complete) updateDims(); else img.addEventListener("load", updateDims);
				img.addEventListener("click", () => img.classList.toggle("zoomed"));
			</script>
		`;
	} else if (effectiveMode === "html") {
		const sandboxUrl = artifact.sandbox_url || `/sandbox/${artifact.id}/${artifact.entry_file}`;
		mainBody = `
			<section class="stage-wrap">
				<div class="stage-frame-box" id="stage-box">
					<iframe
						id="sandbox-frame"
						class="sandbox-frame"
						src="${escapeHtml(sandboxUrl)}"
						sandbox="allow-scripts allow-pointer-lock allow-downloads"
						allow="fullscreen; xr-spatial-tracking"
						loading="eager"
					></iframe>
				</div>
				<div class="stage-meta">
					<div class="meta-row">
						<span class="pill type-html">3D / Interactive (Sandboxed)</span>
						<span class="pill">by ${escapeHtml(artifact.agent)}</span>
						<span class="pill">${formatBytes(artifact.total_bytes)}</span>
						<span class="pill">${formatDate(artifact.updated_at)}</span>
						${tagsHtml}
					</div>
					${artifact.description ? `<p class="lead" style="margin-top:8px">${escapeHtml(artifact.description)}</p>` : ""}
				</div>
			</section>
		`;
		extraScript = `
			<script>
				document.getElementById("reload-btn")?.addEventListener("click", () => {
					const f = document.getElementById("sandbox-frame");
					f.src = f.src;
				});
				document.getElementById("fs-btn")?.addEventListener("click", () => {
					const box = document.getElementById("stage-box");
					if (document.fullscreenElement) document.exitFullscreen();
					else box.requestFullscreen?.();
				});
			</script>
		`;
	} else if (effectiveMode === "model3d") {
		extraHead = `<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>`;
		mainBody = `
			<section class="stage-wrap">
				<div class="stage-frame-box model-box" id="stage-box">
					<model-viewer
						id="mv"
						src="${escapeHtml(artifact.raw_url)}"
						alt="${safeTitle}"
						camera-controls
						auto-rotate
						autoplay
						shadow-intensity="1"
						environment-image="neutral"
						style="width:100%;height:100%;background:radial-gradient(circle at 50% 40%, #232a3a, #0e1118);"
					></model-viewer>
				</div>
				<div class="stage-meta">
					<div class="btn-row" style="margin-bottom:10px">
						<button class="btn" id="mv-rotate">Toggle Auto-Rotate</button>
						<button class="btn" id="mv-anim">Pause/Play Animation</button>
						<select class="btn" id="mv-clip" style="display:none"></select>
					</div>
					<div class="meta-row">
						<span class="pill type-model3d">3D Model</span>
						<span class="pill">by ${escapeHtml(artifact.agent)}</span>
						<span class="pill">${formatBytes(artifact.total_bytes)}</span>
						<span class="pill">${formatDate(artifact.updated_at)}</span>
						${tagsHtml}
					</div>
					${artifact.description ? `<p class="lead" style="margin-top:8px">${escapeHtml(artifact.description)}</p>` : ""}
				</div>
			</section>
		`;
		extraScript = `
			<script>
				const mv = document.getElementById("mv");
				const clipSelect = document.getElementById("mv-clip");
				mv.addEventListener("load", () => {
					const anims = mv.availableAnimations || [];
					if (anims.length > 1) {
						clipSelect.style.display = "inline-flex";
						clipSelect.innerHTML = anims.map(a => "<option>" + a + "</option>").join("");
						clipSelect.addEventListener("change", () => { mv.animationName = clipSelect.value; mv.play(); });
					}
				});
				document.getElementById("mv-rotate")?.addEventListener("click", () => {
					mv.autoRotate = !mv.autoRotate;
				});
				document.getElementById("mv-anim")?.addEventListener("click", () => {
					if (mv.paused) mv.play(); else mv.pause();
				});
				document.getElementById("fs-btn")?.addEventListener("click", () => {
					const box = document.getElementById("stage-box");
					if (document.fullscreenElement) document.exitFullscreen();
					else box.requestFullscreen?.();
				});
			</script>
		`;
	} else {
		mainBody = `
			<section class="prose-wrap">
				<h1>${safeTitle}</h1>
				${artifact.description ? `<p class="lead">${escapeHtml(artifact.description)}</p>` : ""}
				<div class="meta-row">
					<span class="pill type-bundle">Bundle</span>
					<span class="pill">by ${escapeHtml(artifact.agent)}</span>
					<span class="pill">${artifact.file_count} files · ${formatBytes(artifact.total_bytes)}</span>
					${tagsHtml}
				</div>
				<ul class="file-list" style="margin-top:18px">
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

	const topActions = `
		<div class="btn-row">
			<button class="btn" id="copy-link">Copy Link</button>
			${effectiveMode === "markdown" ? `<button class="btn" id="toggle-source">Source</button>` : ""}
			${effectiveMode === "html" ? `<button class="btn" id="reload-btn">Reload</button>` : ""}
			${effectiveMode === "html" || effectiveMode === "model3d" ? `<button class="btn" id="fs-btn">Fullscreen</button>` : ""}
			<a class="btn" href="${escapeHtml(artifact.raw_url)}" target="_blank" rel="noopener">Raw</a>
		</div>
	`;

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8">
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<title>${safeTitle} — ${safeSiteTitle}</title>
	<meta name="description" content="${safeDesc}">
	<meta property="og:title" content="${safeTitle}">
	<meta property="og:description" content="${safeDesc}">
	<meta property="og:type" content="article">
	<meta property="og:url" content="${escapeHtml(artifact.url)}">
	${ogImage}
	${isUnlisted ? `<meta name="robots" content="noindex, nofollow">` : ""}
	${extraHead}
	<style>
		${BASE_STYLES}
		.topbar-title { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 45vw; }
		.prose-wrap { max-width: 920px; margin: 28px auto 72px; padding: 32px 38px; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
		@media (max-width: 640px) { .prose-wrap { margin: 12px; padding: 18px; } }
		.prose-header { margin-bottom: 24px; padding-bottom: 18px; border-bottom: 1px solid var(--border); }
		.prose-header h1 { margin: 0 0 8px; font-size: 28px; line-height: 1.25; }
		.lead { color: var(--muted); margin: 0 0 12px; font-size: 15px; }
		.meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
		.markdown-body { font-size: 16px; line-height: 1.75; overflow-wrap: anywhere; }
		.markdown-body h1, .markdown-body h2, .markdown-body h3, .markdown-body h4 { margin-top: 1.6em; margin-bottom: 0.6em; line-height: 1.35; }
		.markdown-body h2 { padding-bottom: 6px; border-bottom: 1px solid var(--border); }
		.markdown-body pre { background: #0d1117; border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; overflow-x: auto; }
		.markdown-body code { font-family: var(--mono); font-size: 0.9em; }
		.markdown-body :not(pre) > code { background: var(--surface-2); padding: 2px 6px; border-radius: 5px; }
		.markdown-body img { display: block; max-width: 100%; border-radius: 8px; margin: 18px auto 8px; border: 1px solid var(--border); }
		.markdown-body blockquote { margin: 16px 0; padding: 4px 16px; border-left: 3px solid var(--accent); color: var(--muted); }
		.markdown-body .table-wrap {
			position: relative;
			overflow-x: auto;
			margin: 18px 0 24px;
			border: 1px solid var(--border);
			border-radius: 10px;
			background: var(--surface);
			box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
			scrollbar-width: thin;
		}
		.markdown-body table {
			width: 100%;
			border-collapse: separate;
			border-spacing: 0;
			margin: 0;
			font-size: 13px;
			line-height: 1.45;
			font-variant-numeric: tabular-nums;
			overflow-wrap: normal;
		}
		.markdown-body th, .markdown-body td {
			padding: 9px 13px;
			border-bottom: 1px solid color-mix(in srgb, var(--border) 55%, transparent);
			vertical-align: middle;
		}
		.markdown-body th:not([align]):not([style*="text-align"]),
		.markdown-body td:not([align]):not([style*="text-align"]) {
			text-align: left;
		}
		.markdown-body thead th {
			background: var(--surface-2);
			color: var(--text);
			font-size: 12px;
			font-weight: 600;
			letter-spacing: 0.01em;
			white-space: nowrap;
			border-bottom: 1.5px solid var(--border);
		}
		.markdown-body tbody tr:last-child td { border-bottom: 0; }
		.markdown-body tbody tr:nth-child(even) td {
			background: color-mix(in srgb, var(--surface-2) 32%, var(--surface));
		}
		.markdown-body tbody tr.group-start td {
			border-top: 1.5px solid var(--border);
		}
		.markdown-body tbody tr.highlight-row td {
			background: color-mix(in srgb, var(--accent) 11%, var(--surface));
			font-weight: 500;
		}
		.markdown-body tbody tr:hover td {
			background: color-mix(in srgb, var(--accent) 16%, var(--surface));
		}
		.markdown-body table.is-wide th,
		.markdown-body table.is-wide td,
		.markdown-body td.nowrap {
			white-space: nowrap;
		}
		.markdown-body th.sticky-c1,
		.markdown-body td.sticky-c1,
		.markdown-body th.sticky-c2,
		.markdown-body td.sticky-c2 {
			position: sticky;
			z-index: 2;
			background: var(--surface);
		}
		.markdown-body thead th.sticky-c1,
		.markdown-body thead th.sticky-c2 {
			z-index: 3;
			background: var(--surface-2);
		}
		.markdown-body tbody tr:nth-child(even) td.sticky-c1,
		.markdown-body tbody tr:nth-child(even) td.sticky-c2 {
			background: color-mix(in srgb, var(--surface-2) 32%, var(--surface));
		}
		.markdown-body tbody tr.highlight-row td.sticky-c1,
		.markdown-body tbody tr.highlight-row td.sticky-c2 {
			background: color-mix(in srgb, var(--accent) 11%, var(--surface));
		}
		.markdown-body tbody tr:hover td.sticky-c1,
		.markdown-body tbody tr:hover td.sticky-c2 {
			background: color-mix(in srgb, var(--accent) 16%, var(--surface));
		}
		.markdown-body .sticky-edge {
			box-shadow: 1px 0 0 var(--border), 6px 0 10px -6px rgba(0, 0, 0, 0.25);
		}
		.markdown-body table u {
			text-decoration: underline;
			text-decoration-color: color-mix(in srgb, var(--accent) 65%, transparent);
			text-underline-offset: 3px;
			text-decoration-thickness: 1.5px;
		}
		.markdown-body .katex-display { overflow-x: auto; overflow-y: hidden; padding: 4px 0; }
		.mermaid-box { display: flex; justify-content: center; margin: 18px 0; overflow-x: auto; }
		.raw-source { background: #0d1117; color: #e6ebf5; padding: 16px; border-radius: 10px; overflow-x: auto; font-family: var(--mono); font-size: 13px; white-space: pre-wrap; }
		.media-wrap { max-width: 1120px; margin: 24px auto 64px; padding: 0 20px; }
		.media-stage {
			background: repeating-conic-gradient(var(--surface-2) 0% 25%, var(--surface) 0% 50%) 50% / 20px 20px;
			border: 1px solid var(--border); border-radius: var(--radius);
			padding: 20px; display: flex; justify-content: center; align-items: center; min-height: 360px; overflow: auto;
		}
		.media-stage img { max-width: 100%; max-height: 75vh; border-radius: 6px; cursor: zoom-in; }
		.media-stage img.zoomed { max-width: none; max-height: none; cursor: zoom-out; }
		.media-info { margin-top: 18px; }
		.media-info h1 { margin: 0 0 8px; font-size: 22px; }
		.stage-wrap { max-width: 1280px; margin: 18px auto 48px; padding: 0 20px; }
		.stage-frame-box {
			width: 100%; height: calc(100vh - 180px); min-height: 480px;
			border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; background: #000;
		}
		.sandbox-frame { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
		.stage-meta { margin-top: 14px; }
		.file-list { list-style: none; padding: 0; margin: 10px 0 0; display: flex; flex-direction: column; gap: 6px; }
		.file-list li { display: flex; justify-content: space-between; gap: 12px; font-family: var(--mono); font-size: 12px; padding: 6px 8px; background: var(--surface); border-radius: 6px; }
		.muted { color: var(--muted); }
	</style>
</head>
<body>
	<header class="topbar">
		<div style="display:flex;align-items:center;gap:12px;min-width:0">
			<a class="brand" href="/"><span class="brand-dot"></span>${safeSiteTitle}</a>
			<span class="muted">/</span>
			<span class="topbar-title">${safeTitle}</span>
		</div>
		${topActions}
	</header>
	<main>${mainBody}</main>
	<script>
		document.getElementById("copy-link")?.addEventListener("click", async (e) => {
			await navigator.clipboard.writeText(window.location.href);
			const btn = e.currentTarget;
			btn.textContent = "Copied!";
			setTimeout(() => { btn.textContent = "Copy Link"; }, 1600);
		});
	</script>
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
	<meta name="viewport" content="width=device-width, initial-scale=1">
	<meta name="robots" content="noindex, nofollow">
	<title>${code} — ${escapeHtml(siteTitle)}</title>
	<style>
		${BASE_STYLES}
		.box { max-width: 480px; margin: 96px auto; padding: 36px; text-align: center; background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); }
		.code { font-size: 44px; font-weight: 800; color: var(--accent); margin: 0; }
		h1 { margin: 8px 0; font-size: 20px; }
		p { color: var(--muted); margin: 0 0 20px; font-size: 14px; }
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
