import { authenticateRequest, canManageArtifact } from "./auth.ts";
import {
	deleteArtifactRow,
	getArtifactById,
	insertArtifact,
	listArtifacts,
	updateArtifactRow,
} from "./db.ts";
import { DEFAULT_THEME, isValidThemeId, resolveThemeId, THEMES, type ThemeId } from "./themes.ts";
import type {
	ArtifactFile,
	ArtifactRow,
	ArtifactType,
	AuthIdentity,
	UploadFileInput,
	Visibility,
} from "./types.ts";
import {
	base64ToBytes,
	computeExpiresAt,
	generateId,
	guessContentType,
	inferArtifactType,
	isExpired,
	jsonResponse,
	logInfo,
	normalizeTags,
	parseVisibility,
	pickEntryFile,
	r2Key,
	sanitizeRelativePath,
	sanitizeSlug,
	slugifyTitle,
	toArtifactDTO,
} from "./utils.ts";

const MAX_FILES_PER_BUNDLE = 100;

interface ParsedUploadPayload {
	slug?: string;
	title?: string;
	description?: string;
	type?: string;
	entryFile?: string;
	visibility?: Visibility;
	theme?: ThemeId;
	tags?: string[];
	agent?: string;
	ttlHours?: unknown;
	hasTtlField?: boolean;
	files: UploadFileInput[];
	deleteFiles?: string[];
}

function getMaxUploadBytes(env: Env): number {
	const mb = Number(env.MAX_UPLOAD_MB || "25");
	const safeMb = Number.isFinite(mb) && mb > 0 ? Math.min(mb, 100) : 25;
	return safeMb * 1024 * 1024;
}

async function deleteR2Prefix(bucket: R2Bucket, artifactId: string): Promise<void> {
	const prefix = `artifacts/${artifactId}/`;
	let cursor: string | undefined;
	do {
		const listed = await bucket.list({ prefix, cursor });
		if (listed.objects.length > 0) {
			await bucket.delete(listed.objects.map((obj) => obj.key));
		}
		cursor = listed.truncated ? listed.cursor : undefined;
	} while (cursor);
}

async function parseMultipartUpload(
	request: Request,
	maxBytes: number,
): Promise<
	{ ok: true; payload: ParsedUploadPayload } | { ok: false; error: string; status: number }
> {
	let formData: FormData;
	try {
		formData = await request.formData();
	} catch {
		return { ok: false, error: "Invalid multipart/form-data body", status: 400 };
	}

	const rawPaths = formData.getAll("file_paths").filter((v): v is string => typeof v === "string");
	let parsedPathList: string[] = [];
	if (rawPaths.length === 1 && rawPaths[0].trim().startsWith("[")) {
		try {
			const arr = JSON.parse(rawPaths[0]);
			if (Array.isArray(arr)) parsedPathList = arr.map(String);
		} catch {
			parsedPathList = rawPaths;
		}
	} else {
		parsedPathList = rawPaths;
	}

	const fileEntries: File[] = [];
	for (const fieldName of ["file", "files"]) {
		for (const entry of formData.getAll(fieldName)) {
			if (entry instanceof File) {
				fileEntries.push(entry);
			}
		}
	}
	// Also accept any File attached under arbitrary field names if none in file/files
	if (fileEntries.length === 0) {
		for (const [, value] of formData.entries()) {
			if (value instanceof File) {
				fileEntries.push(value);
			}
		}
	}

	if (fileEntries.length > MAX_FILES_PER_BUNDLE) {
		return {
			ok: false,
			error: `Too many files (max ${MAX_FILES_PER_BUNDLE})`,
			status: 400,
		};
	}

	let totalBytes = 0;
	const files: UploadFileInput[] = [];
	const seenPaths = new Set<string>();

	for (let i = 0; i < fileEntries.length; i++) {
		const file = fileEntries[i];
		totalBytes += file.size;
		if (totalBytes > maxBytes) {
			return {
				ok: false,
				error: `Upload exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB`,
				status: 413,
			};
		}
		const candidatePath = parsedPathList[i] || file.name || `file-${i + 1}`;
		const safePath = sanitizeRelativePath(candidatePath);
		if (!safePath) {
			return { ok: false, error: `Invalid file path: ${candidatePath}`, status: 400 };
		}
		if (seenPaths.has(safePath)) {
			return { ok: false, error: `Duplicate file path: ${safePath}`, status: 400 };
		}
		seenPaths.add(safePath);

		const data = new Uint8Array(await file.arrayBuffer());
		files.push({
			path: safePath,
			data,
			contentType: guessContentType(safePath, file.type),
		});
	}

	// Support inline text content field in multipart as well
	const inlineContent = formData.get("content");
	if (files.length === 0 && typeof inlineContent === "string") {
		const rawFilename = formData.get("filename");
		const filename =
			typeof rawFilename === "string" && rawFilename.trim() ? rawFilename : "index.md";
		const safePath = sanitizeRelativePath(filename);
		if (!safePath) {
			return { ok: false, error: `Invalid filename: ${filename}`, status: 400 };
		}
		const data = new TextEncoder().encode(inlineContent);
		if (data.byteLength > maxBytes) {
			return { ok: false, error: "Content exceeds maximum upload size", status: 413 };
		}
		const rawCt = formData.get("content_type");
		files.push({
			path: safePath,
			data,
			contentType: guessContentType(safePath, typeof rawCt === "string" ? rawCt : undefined),
		});
	}

	const getStr = (k: string): string | undefined => {
		const v = formData.get(k);
		return typeof v === "string" ? v : undefined;
	};

	const visibilityRaw = getStr("visibility");
	const themeRaw = getStr("theme");
	const tagsRaw = getStr("tags");
	const ttlRaw = formData.get("ttl_hours");

	return {
		ok: true,
		payload: {
			slug: getStr("slug"),
			title: getStr("title"),
			description: getStr("description"),
			type: getStr("type"),
			entryFile: getStr("entry_file"),
			visibility: visibilityRaw ? parseVisibility(visibilityRaw) : undefined,
			theme: isValidThemeId(themeRaw) ? themeRaw : undefined,
			tags: tagsRaw !== undefined ? normalizeTags(tagsRaw) : undefined,
			agent: getStr("agent"),
			ttlHours: ttlRaw,
			hasTtlField: formData.has("ttl_hours"),
			files,
		},
	};
}

async function parseJsonUpload(
	request: Request,
	maxBytes: number,
): Promise<
	{ ok: true; payload: ParsedUploadPayload } | { ok: false; error: string; status: number }
> {
	const contentLength = Number(request.headers.get("Content-Length") || "0");
	if (contentLength > maxBytes * 1.5) {
		return {
			ok: false,
			error: `Request body exceeds maximum size`,
			status: 413,
		};
	}

	let body: Record<string, unknown>;
	try {
		body = (await request.json()) as Record<string, unknown>;
	} catch {
		return { ok: false, error: "Invalid JSON body", status: 400 };
	}

	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return { ok: false, error: "JSON body must be an object", status: 400 };
	}

	const files: UploadFileInput[] = [];
	const seenPaths = new Set<string>();
	let totalBytes = 0;

	if (Array.isArray(body.files)) {
		if (body.files.length > MAX_FILES_PER_BUNDLE) {
			return {
				ok: false,
				error: `Too many files (max ${MAX_FILES_PER_BUNDLE})`,
				status: 400,
			};
		}
		for (const item of body.files) {
			if (!item || typeof item !== "object") {
				return { ok: false, error: "Each file entry must be an object", status: 400 };
			}
			const f = item as {
				path?: unknown;
				content?: unknown;
				encoding?: unknown;
				content_type?: unknown;
			};
			if (typeof f.path !== "string" || typeof f.content !== "string") {
				return {
					ok: false,
					error: "Each file must include string 'path' and 'content'",
					status: 400,
				};
			}
			const safePath = sanitizeRelativePath(f.path);
			if (!safePath) {
				return { ok: false, error: `Invalid file path: ${f.path}`, status: 400 };
			}
			if (seenPaths.has(safePath)) {
				return { ok: false, error: `Duplicate file path: ${safePath}`, status: 400 };
			}
			seenPaths.add(safePath);

			let data: Uint8Array;
			if (f.encoding === "base64") {
				try {
					data = base64ToBytes(f.content);
				} catch {
					return { ok: false, error: `Invalid base64 content for ${safePath}`, status: 400 };
				}
			} else {
				data = new TextEncoder().encode(f.content);
			}

			totalBytes += data.byteLength;
			if (totalBytes > maxBytes) {
				return {
					ok: false,
					error: `Upload exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB`,
					status: 413,
				};
			}

			files.push({
				path: safePath,
				data,
				contentType: guessContentType(
					safePath,
					typeof f.content_type === "string" ? f.content_type : undefined,
				),
			});
		}
	} else if (typeof body.content === "string") {
		const defaultExt = body.type === "html" ? "index.html" : "index.md";
		const filename =
			typeof body.filename === "string" && body.filename.trim() ? body.filename : defaultExt;
		const safePath = sanitizeRelativePath(filename);
		if (!safePath) {
			return { ok: false, error: `Invalid filename: ${filename}`, status: 400 };
		}
		let data: Uint8Array;
		if (body.encoding === "base64") {
			try {
				data = base64ToBytes(body.content);
			} catch {
				return { ok: false, error: "Invalid base64 content", status: 400 };
			}
		} else {
			data = new TextEncoder().encode(body.content);
		}
		if (data.byteLength > maxBytes) {
			return {
				ok: false,
				error: `Upload exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB`,
				status: 413,
			};
		}
		files.push({
			path: safePath,
			data,
			contentType: guessContentType(
				safePath,
				typeof body.content_type === "string" ? body.content_type : undefined,
			),
		});
	}

	const deleteFiles = Array.isArray(body.delete_files)
		? body.delete_files
				.map((p) => sanitizeRelativePath(String(p)))
				.filter((p): p is string => p !== null)
		: undefined;

	return {
		ok: true,
		payload: {
			slug: typeof body.slug === "string" ? body.slug : undefined,
			title: typeof body.title === "string" ? body.title : undefined,
			description: typeof body.description === "string" ? body.description : undefined,
			type: typeof body.type === "string" ? body.type : undefined,
			entryFile: typeof body.entry_file === "string" ? body.entry_file : undefined,
			visibility:
				typeof body.visibility === "string" ? parseVisibility(body.visibility) : undefined,
			theme: isValidThemeId(body.theme) ? body.theme : undefined,
			tags: body.tags !== undefined ? normalizeTags(body.tags) : undefined,
			agent: typeof body.agent === "string" ? body.agent : undefined,
			ttlHours: body.ttl_hours,
			hasTtlField: Object.prototype.hasOwnProperty.call(body, "ttl_hours"),
			files,
			deleteFiles,
		},
	};
}

async function parseUploadBody(
	request: Request,
	maxBytes: number,
): Promise<
	{ ok: true; payload: ParsedUploadPayload } | { ok: false; error: string; status: number }
> {
	const ct = (request.headers.get("Content-Type") || "").toLowerCase();
	if (ct.includes("multipart/form-data")) {
		return parseMultipartUpload(request, maxBytes);
	}
	if (ct.includes("application/json")) {
		return parseJsonUpload(request, maxBytes);
	}
	return {
		ok: false,
		error: "Unsupported Content-Type. Use multipart/form-data or application/json",
		status: 415,
	};
}

function resolveAgentName(identity: AuthIdentity, requestedAgent?: string): string {
	// Admin keys may tag artifacts with an explicit agent name; agent-scoped keys always use their own identity
	if (identity.role === "admin" && requestedAgent && requestedAgent.trim()) {
		return requestedAgent.trim().slice(0, 64);
	}
	return identity.agent;
}

export async function handleApiRequest(request: Request, env: Env, url: URL): Promise<Response> {
	const method = request.method.toUpperCase();

	// CORS preflight
	if (method === "OPTIONS") {
		return new Response(null, {
			status: 204,
			headers: {
				"Access-Control-Allow-Origin": "*",
				"Access-Control-Allow-Headers": "Authorization, Content-Type, X-API-Key",
				"Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
				"Access-Control-Max-Age": "86400",
			},
		});
	}

	const path = url.pathname.replace(/\/+$/, "");

	// GET /api/themes — list built-in viewer themes
	if (path === "/api/themes" && method === "GET") {
		return jsonResponse({
			default: DEFAULT_THEME,
			themes: Object.values(THEMES).map(({ id, name, description }) => ({
				id,
				name,
				description,
			})),
		});
	}

	// GET /api/me — verify API key & identity
	if (path === "/api/me" && method === "GET") {
		const identity = await authenticateRequest(request, env.API_KEYS);
		if (!identity) {
			return jsonResponse({ error: "Unauthorized: valid Bearer token or X-API-Key required" }, 401);
		}
		return jsonResponse({
			authenticated: true,
			agent: identity.agent,
			role: identity.role,
			permissions: {
				publish: true,
				list: identity.role === "admin" ? "all" : "own",
				edit: identity.role === "admin" ? "all" : "own",
				delete: identity.role === "admin" ? "all" : "own",
			},
		});
	}

	// /api/artifacts
	if (path === "/api/artifacts") {
		if (method === "GET") {
			return handleListArtifacts(request, env, url);
		}
		if (method === "POST") {
			return handleCreateArtifact(request, env, url);
		}
		return jsonResponse({ error: "Method not allowed" }, 405);
	}

	// /api/artifacts/:id
	const itemMatch = /^\/api\/artifacts\/([A-Za-z0-9_-]{2,64})$/.exec(path);
	if (itemMatch) {
		const id = itemMatch[1];
		if (method === "GET") {
			return handleGetArtifact(env, url, id);
		}
		if (method === "PATCH") {
			return handlePatchArtifact(request, env, url, id);
		}
		if (method === "PUT") {
			return handlePutArtifact(request, env, url, id);
		}
		if (method === "DELETE") {
			return handleDeleteArtifact(request, env, id);
		}
		return jsonResponse({ error: "Method not allowed" }, 405);
	}

	return jsonResponse({ error: "API endpoint not found" }, 404);
}

async function handleListArtifacts(request: Request, env: Env, url: URL): Promise<Response> {
	const identity = await authenticateRequest(request, env.API_KEYS);
	const rawLimit = Number(url.searchParams.get("limit") || "50");
	const rawOffset = Number(url.searchParams.get("offset") || "0");
	const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, Math.floor(rawLimit))) : 50;
	const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

	const typeParam = url.searchParams.get("type");
	const type =
		typeParam === "markdown" ||
		typeParam === "html" ||
		typeParam === "image" ||
		typeParam === "model3d" ||
		typeParam === "bundle"
			? typeParam
			: undefined;

	const tag = url.searchParams.get("tag")?.trim() || undefined;
	const q = url.searchParams.get("q")?.trim() || undefined;
	const requestedVisibility = url.searchParams.get("visibility");
	const requestedAgent = url.searchParams.get("agent")?.trim() || undefined;

	let visibility: Visibility | "all" = "published";
	let agentFilter: string | undefined = requestedAgent;

	if (identity) {
		if (
			requestedVisibility === "published" ||
			requestedVisibility === "unlisted" ||
			requestedVisibility === "all"
		) {
			visibility = requestedVisibility;
		} else {
			visibility = "all";
		}

		// Agent-scoped keys can list all of their own artifacts (published + unlisted),
		// or list everyone's published artifacts when visibility=published & scope=published
		if (identity.role === "agent") {
			const scope = url.searchParams.get("scope");
			if (scope === "published" && visibility === "published") {
				agentFilter = requestedAgent;
			} else {
				agentFilter = identity.agent;
			}
		}
	} else {
		// Unauthenticated callers can only ever browse published artifacts
		visibility = "published";
	}

	const result = await listArtifacts(env.DB, {
		visibility,
		type,
		agent: agentFilter,
		tag,
		q,
		limit,
		offset,
	});

	return jsonResponse({
		items: result.items.map((row) => toArtifactDTO(row, url.origin)),
		total: result.total,
		limit,
		offset,
		authenticated: Boolean(identity),
	});
}

async function handleGetArtifact(env: Env, url: URL, id: string): Promise<Response> {
	const row = await getArtifactById(env.DB, id);
	if (!row || isExpired(row.expires_at)) {
		return jsonResponse({ error: "Artifact not found" }, 404);
	}
	return jsonResponse({ artifact: toArtifactDTO(row, url.origin) });
}

async function resolveUniqueSlug(
	db: D1Database,
	requestedSlug: string | undefined,
	title: string,
	entryPath: string,
): Promise<{ ok: true; slug: string } | { ok: false; error: string; status: number }> {
	if (requestedSlug !== undefined && requestedSlug.trim() !== "") {
		const clean = sanitizeSlug(requestedSlug);
		if (!clean) {
			return {
				ok: false,
				error:
					"Invalid slug. Use 2-64 lowercase letters, digits, '-' or '_', and avoid reserved names.",
				status: 400,
			};
		}
		const existing = await getArtifactById(db, clean);
		if (existing) {
			return { ok: false, error: `Slug already exists: ${clean}`, status: 409 };
		}
		return { ok: true, slug: clean };
	}

	const base = slugifyTitle(title, entryPath);
	if (!(await getArtifactById(db, base))) {
		return { ok: true, slug: base };
	}
	for (let n = 2; n <= 10; n++) {
		const candidate = `${base}-${n}`;
		if (!(await getArtifactById(db, candidate))) {
			return { ok: true, slug: candidate };
		}
	}
	return { ok: true, slug: `${base}-${generateId(4).toLowerCase()}` };
}

async function handleCreateArtifact(request: Request, env: Env, url: URL): Promise<Response> {
	const identity = await authenticateRequest(request, env.API_KEYS);
	if (!identity) {
		return jsonResponse({ error: "Unauthorized: valid Bearer token or X-API-Key required" }, 401);
	}

	const maxBytes = getMaxUploadBytes(env);
	const parsed = await parseUploadBody(request, maxBytes);
	if (!parsed.ok) {
		return jsonResponse({ error: parsed.error }, parsed.status);
	}

	const { payload } = parsed;
	if (payload.files.length === 0) {
		return jsonResponse({ error: "At least one file or inline 'content' is required" }, 400);
	}

	const entryFile = pickEntryFile(payload.files, payload.entryFile);
	const entryObj = payload.files.find((f) => f.path === entryFile) ?? payload.files[0];
	const type = inferArtifactType(
		entryObj.path,
		entryObj.contentType,
		payload.files.length,
		payload.type,
	);
	const title = (payload.title?.trim() || entryObj.path).slice(0, 200);
	const slugRes = await resolveUniqueSlug(env.DB, payload.slug, title, entryObj.path);
	if (!slugRes.ok) {
		return jsonResponse({ error: slugRes.error }, slugRes.status);
	}
	const id = slugRes.slug;
	const description = (payload.description?.trim() || "").slice(0, 2000);
	const visibility = payload.visibility ?? "unlisted";
	const tags = payload.tags ?? [];
	const agent = resolveAgentName(identity, payload.agent);
	const expiresAt = computeExpiresAt(payload.ttlHours);
	const now = new Date().toISOString();

	// Upload all files to R2
	const fileMeta: ArtifactFile[] = [];
	let totalBytes = 0;

	try {
		for (const file of payload.files) {
			await env.BUCKET.put(r2Key(id, file.path), file.data, {
				httpMetadata: { contentType: file.contentType },
			});
			totalBytes += file.data.byteLength;
			fileMeta.push({
				path: file.path,
				size: file.data.byteLength,
				content_type: file.contentType,
			});
		}

		const row: ArtifactRow = {
			id,
			title,
			description,
			type,
			entry_file: entryObj.path,
			content_type: entryObj.contentType,
			visibility,
			theme: payload.theme ?? DEFAULT_THEME,
			tags: JSON.stringify(tags),
			agent,
			total_bytes: totalBytes,
			file_count: fileMeta.length,
			files_json: JSON.stringify(fileMeta),
			created_at: now,
			updated_at: now,
			expires_at: expiresAt,
		};

		await insertArtifact(env.DB, row);

		logInfo("artifact.created", {
			id,
			type,
			visibility,
			agent,
			file_count: fileMeta.length,
			total_bytes: totalBytes,
		});

		const dto = toArtifactDTO(row, url.origin);
		return jsonResponse(
			{
				id: dto.id,
				slug: dto.slug,
				url: dto.url,
				raw_url: dto.raw_url,
				sandbox_url: dto.sandbox_url,
				artifact: dto,
			},
			201,
		);
	} catch (err) {
		// Best-effort cleanup of R2 objects if D1 insert failed
		await deleteR2Prefix(env.BUCKET, id).catch(() => undefined);
		throw err;
	}
}

async function handlePutArtifact(
	request: Request,
	env: Env,
	url: URL,
	id: string,
): Promise<Response> {
	const identity = await authenticateRequest(request, env.API_KEYS);
	if (!identity) {
		return jsonResponse({ error: "Unauthorized: valid Bearer token or X-API-Key required" }, 401);
	}

	const existing = await getArtifactById(env.DB, id);
	if (!existing) {
		return jsonResponse({ error: "Artifact not found" }, 404);
	}
	if (!canManageArtifact(identity, existing.agent)) {
		return jsonResponse({ error: "Forbidden: you do not own this artifact" }, 403);
	}

	const maxBytes = getMaxUploadBytes(env);
	const parsed = await parseUploadBody(request, maxBytes);
	if (!parsed.ok) {
		return jsonResponse({ error: parsed.error }, parsed.status);
	}

	const { payload } = parsed;
	if (payload.files.length === 0) {
		return jsonResponse(
			{
				error:
					"PUT requires at least one file or inline 'content'. Use PATCH for metadata-only edits.",
			},
			400,
		);
	}

	// Upload new files first, then remove orphaned old files
	let oldFiles: ArtifactFile[] = [];
	try {
		oldFiles = JSON.parse(existing.files_json) as ArtifactFile[];
	} catch {
		oldFiles = [];
	}

	const newPaths = new Set(payload.files.map((f) => f.path));
	const fileMeta: ArtifactFile[] = [];
	let totalBytes = 0;

	for (const file of payload.files) {
		await env.BUCKET.put(r2Key(id, file.path), file.data, {
			httpMetadata: { contentType: file.contentType },
		});
		totalBytes += file.data.byteLength;
		fileMeta.push({
			path: file.path,
			size: file.data.byteLength,
			content_type: file.contentType,
		});
	}

	const entryFile = pickEntryFile(payload.files, payload.entryFile ?? existing.entry_file);
	const entryObj = payload.files.find((f) => f.path === entryFile) ?? payload.files[0];
	const type: ArtifactType = inferArtifactType(
		entryObj.path,
		entryObj.contentType,
		payload.files.length,
		payload.type,
	);

	const updatedRow: ArtifactRow = {
		...existing,
		title: (payload.title?.trim() || existing.title).slice(0, 200),
		description:
			payload.description !== undefined
				? payload.description.trim().slice(0, 2000)
				: existing.description,
		type,
		entry_file: entryObj.path,
		content_type: entryObj.contentType,
		visibility: payload.visibility ?? existing.visibility,
		theme: payload.theme ?? resolveThemeId(existing.theme),
		tags: payload.tags !== undefined ? JSON.stringify(payload.tags) : existing.tags,
		total_bytes: totalBytes,
		file_count: fileMeta.length,
		files_json: JSON.stringify(fileMeta),
		updated_at: new Date().toISOString(),
		expires_at: payload.hasTtlField ? computeExpiresAt(payload.ttlHours) : existing.expires_at,
	};

	await updateArtifactRow(env.DB, updatedRow);

	// Delete old R2 files that were not overwritten
	const keysToRemove = oldFiles.filter((f) => !newPaths.has(f.path)).map((f) => r2Key(id, f.path));
	if (keysToRemove.length > 0) {
		await env.BUCKET.delete(keysToRemove);
	}

	logInfo("artifact.replaced", { id, agent: identity.agent, file_count: fileMeta.length });

	const dto = toArtifactDTO(updatedRow, url.origin);
	return jsonResponse({
		id: dto.id,
		slug: dto.slug,
		url: dto.url,
		raw_url: dto.raw_url,
		sandbox_url: dto.sandbox_url,
		artifact: dto,
	});
}

async function handlePatchArtifact(
	request: Request,
	env: Env,
	url: URL,
	id: string,
): Promise<Response> {
	const identity = await authenticateRequest(request, env.API_KEYS);
	if (!identity) {
		return jsonResponse({ error: "Unauthorized: valid Bearer token or X-API-Key required" }, 401);
	}

	const existing = await getArtifactById(env.DB, id);
	if (!existing) {
		return jsonResponse({ error: "Artifact not found" }, 404);
	}
	if (!canManageArtifact(identity, existing.agent)) {
		return jsonResponse({ error: "Forbidden: you do not own this artifact" }, 403);
	}

	const maxBytes = getMaxUploadBytes(env);
	const parsed = await parseUploadBody(request, maxBytes);
	if (!parsed.ok) {
		return jsonResponse({ error: parsed.error }, parsed.status);
	}
	const { payload } = parsed;

	let currentFiles: ArtifactFile[] = [];
	try {
		currentFiles = JSON.parse(existing.files_json) as ArtifactFile[];
	} catch {
		currentFiles = [];
	}

	const existingPaths = new Set(currentFiles.map((f) => f.path));
	const fileMap = new Map<string, ArtifactFile>(currentFiles.map((f) => [f.path, f]));
	const deletedPaths = new Set<string>();

	// Compute the resulting file list in memory and validate BEFORE mutating R2 or D1
	if (payload.deleteFiles && payload.deleteFiles.length > 0) {
		for (const p of payload.deleteFiles) {
			if (fileMap.has(p)) {
				fileMap.delete(p);
				deletedPaths.add(p);
			}
		}
	}

	for (const file of payload.files) {
		deletedPaths.delete(file.path);
		fileMap.set(file.path, {
			path: file.path,
			size: file.data.byteLength,
			content_type: file.contentType,
		});
	}

	const nextFiles = Array.from(fileMap.values());
	if (nextFiles.length === 0) {
		return jsonResponse({ error: "Artifact must retain at least one file" }, 400);
	}
	if (nextFiles.length > MAX_FILES_PER_BUNDLE) {
		return jsonResponse({ error: `Too many files (max ${MAX_FILES_PER_BUNDLE})` }, 400);
	}

	const totalBytes = nextFiles.reduce((acc, f) => acc + f.size, 0);
	if (totalBytes > maxBytes) {
		return jsonResponse(
			{ error: `Artifact exceeds maximum size of ${Math.round(maxBytes / (1024 * 1024))} MB` },
			413,
		);
	}

	const entryFile = pickEntryFile(nextFiles, payload.entryFile ?? existing.entry_file);
	const entryObj = nextFiles.find((f) => f.path === entryFile) ?? nextFiles[0];

	const nextType: ArtifactType = payload.type
		? inferArtifactType(entryObj.path, entryObj.content_type, nextFiles.length, payload.type)
		: existing.type;

	const updatedRow: ArtifactRow = {
		...existing,
		title:
			payload.title !== undefined
				? payload.title.trim().slice(0, 200) || existing.title
				: existing.title,
		description:
			payload.description !== undefined
				? payload.description.trim().slice(0, 2000)
				: existing.description,
		type: nextType,
		entry_file: entryObj.path,
		content_type: entryObj.content_type,
		visibility: payload.visibility ?? existing.visibility,
		theme: payload.theme ?? resolveThemeId(existing.theme),
		tags: payload.tags !== undefined ? JSON.stringify(payload.tags) : existing.tags,
		total_bytes: totalBytes,
		file_count: nextFiles.length,
		files_json: JSON.stringify(nextFiles),
		updated_at: new Date().toISOString(),
		expires_at: payload.hasTtlField ? computeExpiresAt(payload.ttlHours) : existing.expires_at,
	};

	// Upload new/updated files only after validation succeeds
	const uploadedNewKeys: string[] = [];
	try {
		for (const file of payload.files) {
			const key = r2Key(id, file.path);
			await env.BUCKET.put(key, file.data, {
				httpMetadata: { contentType: file.contentType },
			});
			if (!existingPaths.has(file.path)) {
				uploadedNewKeys.push(key);
			}
		}

		await updateArtifactRow(env.DB, updatedRow);
	} catch (err) {
		if (uploadedNewKeys.length > 0) {
			await env.BUCKET.delete(uploadedNewKeys);
		}
		throw err;
	}

	// Delete removed files from R2 only after D1 reflects the updated file list
	if (deletedPaths.size > 0) {
		await env.BUCKET.delete(Array.from(deletedPaths, (p) => r2Key(id, p)));
	}

	logInfo("artifact.patched", { id, agent: identity.agent });

	const dto = toArtifactDTO(updatedRow, url.origin);
	return jsonResponse({
		id: dto.id,
		slug: dto.slug,
		url: dto.url,
		raw_url: dto.raw_url,
		sandbox_url: dto.sandbox_url,
		artifact: dto,
	});
}

async function handleDeleteArtifact(request: Request, env: Env, id: string): Promise<Response> {
	const identity = await authenticateRequest(request, env.API_KEYS);
	if (!identity) {
		return jsonResponse({ error: "Unauthorized: valid Bearer token or X-API-Key required" }, 401);
	}

	const existing = await getArtifactById(env.DB, id);
	if (!existing) {
		return jsonResponse({ error: "Artifact not found" }, 404);
	}
	if (!canManageArtifact(identity, existing.agent)) {
		return jsonResponse({ error: "Forbidden: you do not own this artifact" }, 403);
	}

	await deleteR2Prefix(env.BUCKET, id);
	await deleteArtifactRow(env.DB, id);

	logInfo("artifact.deleted", { id, agent: identity.agent });

	return jsonResponse({ deleted: true, id });
}
