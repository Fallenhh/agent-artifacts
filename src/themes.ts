export type ThemeId = "tml" | "obsidian" | "swiss";

export interface ThemeDefinition {
	id: ThemeId;
	name: string;
	description: string;
	highlightCss: string;
	mermaidTheme: "neutral" | "dark";
	cssVars: string;
	extraCss?: string;
}

export const DEFAULT_THEME: ThemeId = "tml";

export const THEMES: Record<ThemeId, ThemeDefinition> = {
	tml: {
		id: "tml",
		name: "TML Editorial",
		description:
			"Paper-white canvas with Iowan Old Style serif prose, booktabs tables, and cobalt links.",
		highlightCss: "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github.min.css",
		mermaidTheme: "neutral",
		cssVars: `
			color-scheme: light;
			--bg: #ffffff;
			--surface: #f3f3f2;
			--surface-hover: #eaeae8;
			--ink: #282828;
			--ink-strong: #000000;
			--ink-secondary: #504945;
			--muted: #676767;
			--subtle: #969696;
			--rule: rgba(40, 40, 40, 0.14);
			--rule-light: rgba(40, 40, 40, 0.08);
			--rule-strong: #282828;
			--accent: #0155bf;
			--accent-soft: rgba(1, 85, 191, 0.06);
			--accent-tint: rgba(1, 85, 191, 0.11);
			--math-bg: #fafaf8;
			--math-border: rgba(40, 40, 40, 0.07);
			--katex-ink: #141414;
			--sticky-highlight: #f0f5fb;
			--sticky-highlight-hover: #e5eef9;
			--font-body: var(--font-serif);
			--body-size: 17.5px;
		`,
	},
	obsidian: {
		id: "obsidian",
		name: "Obsidian Slate",
		description: "Low-glare warm dark slate with soft serif prose and muted steel-blue accents.",
		highlightCss: "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github-dark.min.css",
		mermaidTheme: "dark",
		cssVars: `
			color-scheme: dark;
			--bg: #14161a;
			--surface: #1c2026;
			--surface-hover: #242932;
			--ink: #d9dde4;
			--ink-strong: #f3f5f8;
			--ink-secondary: #a8b0bd;
			--muted: #8b94a3;
			--subtle: #667080;
			--rule: rgba(217, 221, 228, 0.14);
			--rule-light: rgba(217, 221, 228, 0.08);
			--rule-strong: rgba(217, 221, 228, 0.45);
			--accent: #7aa2d4;
			--accent-soft: rgba(122, 162, 212, 0.1);
			--accent-tint: rgba(122, 162, 212, 0.18);
			--math-bg: #191d23;
			--math-border: rgba(217, 221, 228, 0.09);
			--katex-ink: #eef1f6;
			--sticky-highlight: #1f2733;
			--sticky-highlight-hover: #273242;
			--font-body: var(--font-serif);
			--body-size: 17.5px;
		`,
		extraCss: `
			::selection { background: rgba(122, 162, 212, 0.25); }
			.markdown-body pre { background: #101216; }
			.markdown-body blockquote { border-left-color: rgba(217, 221, 228, 0.26); }
			.markdown-body img { filter: brightness(0.95); }
		`,
	},
	swiss: {
		id: "swiss",
		name: "Swiss Grid",
		description:
			"Crisp modernist sans-serif typography, tight technical hierarchy, and sage/graphite accents.",
		highlightCss: "https://cdn.jsdelivr.net/npm/highlight.js@11.11.1/styles/github.min.css",
		mermaidTheme: "neutral",
		cssVars: `
			color-scheme: light;
			--bg: #f8f8f6;
			--surface: #efeee9;
			--surface-hover: #e5e4de;
			--ink: #1f2320;
			--ink-strong: #0a0c0a;
			--ink-secondary: #484d49;
			--muted: #656b66;
			--subtle: #8f9590;
			--rule: rgba(31, 35, 32, 0.15);
			--rule-light: rgba(31, 35, 32, 0.09);
			--rule-strong: #1f2320;
			--accent: #3d6b5b;
			--accent-soft: rgba(61, 107, 91, 0.08);
			--accent-tint: rgba(61, 107, 91, 0.14);
			--math-bg: #f1f0eb;
			--math-border: rgba(31, 35, 32, 0.09);
			--katex-ink: #141715;
			--sticky-highlight: #e9f0ed;
			--sticky-highlight-hover: #dde8e3;
			--font-body: var(--font-sans);
			--body-size: 16px;
		`,
		extraCss: `
			.markdown-body > h1:first-child { font-family: var(--font-sans); font-weight: 600; letter-spacing: -0.03em; }
			.markdown-body h1, .markdown-body h2, .markdown-body h3 { font-family: var(--font-sans); font-weight: 600; letter-spacing: -0.015em; }
			.markdown-body h2 { padding-bottom: 0.4rem; border-bottom: 1px solid var(--rule); }
		`,
	},
};

export function resolveThemeId(raw?: string | null): ThemeId {
	if (!raw) return DEFAULT_THEME;
	const norm = raw.trim().toLowerCase();
	if (norm === "tml" || norm === "obsidian" || norm === "swiss") {
		return norm;
	}
	return DEFAULT_THEME;
}

export function isValidThemeId(raw: unknown): raw is ThemeId {
	return raw === "tml" || raw === "obsidian" || raw === "swiss";
}

export function getTheme(id?: string | null): ThemeDefinition {
	return THEMES[resolveThemeId(id)];
}
