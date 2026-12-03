import type { AuthIdentity, AuthRole } from "./types.ts";
import { logError } from "./utils.ts";

interface KeyEntry {
	secret: string;
	agent: string;
	role: AuthRole;
}

function parseConfiguredKeys(raw: string | undefined): KeyEntry[] {
	if (!raw) return [];
	const trimmed = raw.trim();
	if (!trimmed) return [];

	// Format 1: JSON object:
	//   {"sk_admin":{"agent":"admin","role":"admin"},"sk_bot":"writer-bot"}
	if (trimmed.startsWith("{")) {
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
				logError("auth.api_keys_parse_failed", "API_KEYS JSON must be a plain object");
				return [];
			}
			const entries: KeyEntry[] = [];
			for (const [secret, value] of Object.entries(parsed as Record<string, unknown>)) {
				if (!secret) continue;
				if (typeof value === "string") {
					entries.push({ secret, agent: value || "default", role: "admin" });
				} else if (value && typeof value === "object") {
					const obj = value as { agent?: unknown; role?: unknown };
					const agent =
						typeof obj.agent === "string" && obj.agent.trim() ? obj.agent.trim() : "default";
					const role: AuthRole = obj.role === "agent" ? "agent" : "admin";
					entries.push({ secret, agent, role });
				}
			}
			return entries;
		} catch {
			// Fail closed: never fall back to comma-splitting malformed JSON into keys
			logError("auth.api_keys_parse_failed", "Malformed API_KEYS JSON configuration");
			return [];
		}
	}

	// Format 2: Comma-separated "agent=key" or single plain key "sk_..."
	const parts = trimmed
		.split(",")
		.map((s) => s.trim())
		.filter(Boolean);

	return parts.map((part) => {
		const eqIdx = part.indexOf("=");
		if (eqIdx > 0 && eqIdx < part.length - 1) {
			const agent = part.slice(0, eqIdx).trim();
			const secret = part.slice(eqIdx + 1).trim();
			return { secret, agent, role: "admin" as const };
		}
		return { secret: part, agent: "default", role: "admin" as const };
	});
}

/**
 * Constant-time string comparison by hashing both inputs with SHA-256 first
 * (avoids leaking secret length via timing).
 */
async function timingSafeEquals(provided: string, expected: string): Promise<boolean> {
	const encoder = new TextEncoder();
	const [providedHash, expectedHash] = await Promise.all([
		crypto.subtle.digest("SHA-256", encoder.encode(provided)),
		crypto.subtle.digest("SHA-256", encoder.encode(expected)),
	]);
	return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
}

export function extractBearerToken(request: Request): string | null {
	const authHeader = request.headers.get("Authorization");
	if (authHeader) {
		const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
		if (match?.[1]) return match[1].trim();
	}
	const apiKeyHeader = request.headers.get("X-API-Key");
	if (apiKeyHeader?.trim()) {
		return apiKeyHeader.trim();
	}
	return null;
}

export async function authenticateRequest(
	request: Request,
	configuredKeysRaw: string | undefined,
): Promise<AuthIdentity | null> {
	const token = extractBearerToken(request);
	if (!token) return null;

	const entries = parseConfiguredKeys(configuredKeysRaw);
	if (entries.length === 0) return null;

	// Check every entry without short-circuiting to reduce timing signals across keys
	let matched: AuthIdentity | null = null;
	for (const entry of entries) {
		const ok = await timingSafeEquals(token, entry.secret);
		if (ok && !matched) {
			matched = { agent: entry.agent, role: entry.role };
		}
	}
	return matched;
}

export function canManageArtifact(identity: AuthIdentity, artifactAgent: string): boolean {
	if (identity.role === "admin") return true;
	return identity.agent === artifactAgent;
}
