import { resolveThemeId } from "./themes.ts";
import type { ArtifactDTO, ArtifactFile, ArtifactRow, ArtifactType, Visibility } from "./types.ts";

const ID_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/**
 * Generate a cryptographically secure random URL-safe ID (~59.5 bits of entropy at length 10).
 */
export function generateId(length = 10): string {
	const bytes = new Uint8Array(length * 2);
	crypto.getRandomValues(bytes);
	let result = "";
	for (let i = 0; i < bytes.length && result.length < length; i++) {
		// Rejection sampling to avoid modulo bias (62 * 4 = 248)
		const b = bytes[i];
		if (b < 248) {
			result += ID_ALPHABET[b % ID_ALPHABET.length];
		}
	}
	while (result.length < length) {
		const extra = new Uint8Array(4);
		crypto.getRandomValues(extra);
		for (const b of extra) {
			if (b < 248 && result.length < length) {
				result += ID_ALPHABET[b % ID_ALPHABET.length];
			}
		}
	}
	return result;
}

const RESERVED_SLUGS = new Set(["health", "api", "raw", "sandbox", "gallery", "a"]);

/**
 * Validate and normalize an explicit URL slug (2-64 chars, lowercase alphanumeric with - or _).
 */
export function sanitizeSlug(raw: string): string | null {
	const normalized = raw.trim().toLowerCase();
	if (!/^[a-z0-9][a-z0-9_-]{0,62}[a-z0-9]$/.test(normalized)) {
		return null;
	}
	if (RESERVED_SLUGS.has(normalized)) {
		return null;
	}
	return normalized;
}

function toSlugPart(input: string): string {
	return input
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 48)
		.replace(/-+$/g, "");
}

/**
 * Derive a clean, human-readable slug from a title or fallback filename.
 */
export function slugifyTitle(title: string, fallbackFilename?: string): string {
	const fromTitle = toSlugPart(title);
	if (fromTitle.length >= 2 && !RESERVED_SLUGS.has(fromTitle)) {
		return fromTitle;
	}
	if (fallbackFilename) {
		const baseName =
			fallbackFilename
				.split("/")
				.pop()
				?.replace(/\.[^.]+$/, "") || "";
		const fromFile = toSlugPart(baseName);
		if (fromFile.length >= 2 && fromFile !== "index" && !RESERVED_SLUGS.has(fromFile)) {
			return fromFile;
		}
	}
	return `post-${generateId(6).toLowerCase()}`;
}

export function isReservedRootSegment(segment: string): boolean {
	return RESERVED_SLUGS.has(segment.toLowerCase());
}

/**
 * Sanitize a relative file path inside an artifact bundle.
 * Rejects traversal (".."), leading slashes, null bytes, and empty segments.
 */
export function sanitizeRelativePath(raw: string): string | null {
	const normalized = raw.replaceAll("\\", "/").trim().replace(/^\/+/, "");
	if (!normalized || normalized.includes("\0") || normalized.length > 512) {
		return null;
	}
	const segments = normalized.split("/");
	const clean: string[] = [];
	for (const seg of segments) {
		if (!seg || seg === "." || seg === "..") {
			return null;
		}
		clean.push(seg);
	}
	return clean.join("/");
}

const MIME_MAP: Record<string, string> = {
	".md": "text/markdown; charset=utf-8",
	".markdown": "text/markdown; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".html": "text/html; charset=utf-8",
	".htm": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".webp": "image/webp",
	".gif": "image/gif",
	".avif": "image/avif",
	".ico": "image/x-icon",
	".glb": "model/gltf-binary",
	".gltf": "model/gltf+json",
	".bin": "application/octet-stream",
	".obj": "text/plain; charset=utf-8",
	".mtl": "text/plain; charset=utf-8",
	".hdr": "application/octet-stream",
	".exr": "application/octet-stream",
	".wasm": "application/wasm",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".mp3": "audio/mpeg",
	".wav": "audio/wav",
	".pdf": "application/pdf",
	".csv": "text/csv; charset=utf-8",
};

const ALLOWED_PROVIDED_MIME: Record<string, string> = {};
for (const mime of Object.values(MIME_MAP)) {
	const base = mime.split(";")[0].trim().toLowerCase();
	if (base !== "text/html" && base !== "image/svg+xml" && !(base in ALLOWED_PROVIDED_MIME)) {
		ALLOWED_PROVIDED_MIME[base] = mime;
	}
}

export function getExtension(filename: string): string {
	const idx = filename.lastIndexOf(".");
	if (idx < 0) return "";
	return filename.slice(idx).toLowerCase();
}

export function guessContentType(filename: string, provided?: string | null): string {
	const ext = getExtension(filename);
	if (ext && MIME_MAP[ext]) {
		return MIME_MAP[ext];
	}
	if (provided) {
		const base = provided.split(";")[0].trim().toLowerCase();
		if (base && ALLOWED_PROVIDED_MIME[base]) {
			return ALLOWED_PROVIDED_MIME[base];
		}
	}
	return "application/octet-stream";
}

export function inferArtifactType(
	entryFile: string,
	contentType: string,
	fileCount: number,
	explicit?: string | null,
): ArtifactType {
	if (
		explicit === "markdown" ||
		explicit === "html" ||
		explicit === "image" ||
		explicit === "model3d" ||
		explicit === "bundle"
	) {
		return explicit;
	}

	const ext = getExtension(entryFile);
	if (ext === ".md" || ext === ".markdown" || contentType.startsWith("text/markdown")) {
		return "markdown";
	}
	if (ext === ".html" || ext === ".htm" || contentType.startsWith("text/html")) {
		return "html";
	}
	if (ext === ".glb" || ext === ".gltf" || contentType.startsWith("model/gltf")) {
		return "model3d";
	}
	if (
		contentType.startsWith("image/") ||
		[".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"].includes(ext)
	) {
		return "image";
	}
	if (fileCount > 1) {
		return "bundle";
	}
	return "markdown";
}

export function pickEntryFile(files: Array<{ path: string }>, explicit?: string | null): string {
	if (explicit) {
		const cleaned = sanitizeRelativePath(explicit);
		if (cleaned && files.some((f) => f.path === cleaned)) {
			return cleaned;
		}
	}
	const priorities = ["index.html", "index.htm", "index.md", "README.md", "readme.md"];
	for (const candidate of priorities) {
		const match = files.find((f) => f.path === candidate);
		if (match) return match.path;
	}
	const firstHtml = files.find((f) => /\.html?$/i.test(f.path));
	if (firstHtml) return firstHtml.path;
	const firstMd = files.find((f) => /\.(md|markdown)$/i.test(f.path));
	if (firstMd) return firstMd.path;
	const firstGlb = files.find((f) => /\.(glb|gltf)$/i.test(f.path));
	if (firstGlb) return firstGlb.path;
	return files[0].path;
}

export function normalizeTags(raw: unknown): string[] {
	if (Array.isArray(raw)) {
		return [
			...new Set(
				raw
					.map((t) => String(t).trim().toLowerCase())
					.filter((t) => t.length > 0 && t.length <= 40),
			),
		].slice(0, 20);
	}
	if (typeof raw === "string") {
		const trimmed = raw.trim();
		if (!trimmed) return [];
		if (trimmed.startsWith("[")) {
			try {
				return normalizeTags(JSON.parse(trimmed));
			} catch {
				// fallback to comma split
			}
		}
		return normalizeTags(trimmed.split(","));
	}
	return [];
}

export function parseVisibility(raw: unknown, fallback: Visibility = "unlisted"): Visibility {
	if (raw === "published" || raw === "unlisted") return raw;
	return fallback;
}

export function computeExpiresAt(ttlHours: unknown): string | null {
	if (ttlHours === null || ttlHours === undefined || ttlHours === "") return null;
	const hours = Number(ttlHours);
	if (!Number.isFinite(hours) || hours <= 0) return null;
	const cappedHours = Math.min(hours, 24 * 365 * 5); // cap at 5 years
	return new Date(Date.now() + cappedHours * 3600 * 1000).toISOString();
}

export function isExpired(expiresAt: string | null): boolean {
	if (!expiresAt) return false;
	return Date.parse(expiresAt) <= Date.now();
}

export function r2Key(artifactId: string, relativePath: string): string {
	return `artifacts/${artifactId}/${relativePath}`;
}

export function toArtifactDTO(row: ArtifactRow, origin: string): ArtifactDTO {
	let tags: string[] = [];
	let files: ArtifactFile[] = [];
	try {
		const parsedTags = JSON.parse(row.tags);
		if (Array.isArray(parsedTags)) tags = parsedTags.map(String);
	} catch {
		tags = [];
	}
	try {
		const parsedFiles = JSON.parse(row.files_json);
		if (Array.isArray(parsedFiles)) files = parsedFiles as ArtifactFile[];
	} catch {
		files = [];
	}

	const encodedEntry = row.entry_file
		.split("/")
		.map((s) => encodeURIComponent(s))
		.join("/");

	const isHtmlLike =
		row.type === "html" || (row.type === "bundle" && /\.html?$/i.test(row.entry_file));

	return {
		id: row.id,
		slug: row.id,
		title: row.title,
		description: row.description,
		type: row.type,
		entry_file: row.entry_file,
		content_type: row.content_type,
		visibility: row.visibility,
		theme: resolveThemeId(row.theme),
		tags,
		agent: row.agent,
		total_bytes: row.total_bytes,
		file_count: row.file_count,
		files,
		created_at: row.created_at,
		updated_at: row.updated_at,
		expires_at: row.expires_at,
		url: `${origin}/${row.id}`,
		raw_url: `${origin}/raw/${row.id}/${encodedEntry}`,
		sandbox_url: isHtmlLike ? `${origin}/sandbox/${row.id}/${encodedEntry}` : null,
	};
}

export function escapeHtml(input: string): string {
	return input
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&#39;");
}

export function formatBytes(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function base64ToBytes(b64: string): Uint8Array {
	const cleaned = b64.replace(/\s+/g, "");
	const binary = atob(cleaned);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
}

export function jsonResponse(
	body: unknown,
	status = 200,
	extraHeaders?: Record<string, string>,
): Response {
	return new Response(JSON.stringify(body), {
		status,
		headers: {
			"Content-Type": "application/json; charset=utf-8",
			"Access-Control-Allow-Origin": "*",
			"Access-Control-Allow-Headers": "Authorization, Content-Type, X-API-Key",
			"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
			...extraHeaders,
		},
	});
}

export function logInfo(event: string, data?: Record<string, unknown>): void {
	console.log(JSON.stringify({ level: "info", event, ...data }));
}

export function logError(event: string, error: unknown, data?: Record<string, unknown>): void {
	console.error(
		JSON.stringify({
			level: "error",
			event,
			error: error instanceof Error ? error.message : String(error),
			...data,
		}),
	);
}
