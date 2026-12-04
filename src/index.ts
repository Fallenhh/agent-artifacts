import { handleApiRequest } from "./api.ts";
import { getArtifactById, listArtifacts } from "./db.ts";
import {
	isExpired,
	isReservedRootSegment,
	jsonResponse,
	logError,
	r2Key,
	sanitizeRelativePath,
	toArtifactDTO,
} from "./utils.ts";
import { renderArtifactPage, renderGalleryPage, renderStatusPage } from "./views.ts";

const FAVICON_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect x="1" y="1" width="62" height="62" rx="7" fill="#F4EFE5" stroke="#A29B8C" stroke-width="2"/><path fill-rule="evenodd" fill="#1D2124" d="M5.03 46 20.03 8 35.03 46 29.43 46 24.89 34.5 15.17 34.5 10.63 46Z M20.03 22.19 22.91 29.5 17.14 29.5Z"/><path fill-rule="evenodd" fill="#4A6B5D" transform="rotate(180 32 32)" d="M5.03 46 20.03 8 35.03 46 29.43 46 24.89 34.5 15.17 34.5 10.63 46Z M20.03 22.19 22.91 29.5 17.14 29.5Z"/></svg>';

function htmlResponse(html: string, status = 200, extraHeaders?: Record<string, string>): Response {
	return new Response(html, {
		status,
		headers: {
			"Content-Type": "text/html; charset=utf-8",
			"X-Content-Type-Options": "nosniff",
			"Referrer-Policy": "no-referrer",
			...extraHeaders,
		},
	});
}

function buildAttachmentDisposition(filePath: string): string {
	const rawName = filePath.split("/").pop() || "index.html";
	const asciiFallback =
		rawName
			.replace(/[^\x20-\x7e]/g, "_")
			.replace(/["\\;\r\n]/g, "_")
			.trim() || "index.html";
	const encodedUtf8 = encodeURIComponent(rawName).replace(
		/[!'()*]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
	);
	return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodedUtf8}`;
}

async function serveArtifactObject(
	env: Env,
	id: string,
	requestedSubpath: string | undefined,
	mode: "raw" | "sandbox",
): Promise<Response> {
	const row = await getArtifactById(env.DB, id);
	if (!row || isExpired(row.expires_at)) {
		return new Response("Not found", { status: 404 });
	}

	let targetPath = row.entry_file;
	if (requestedSubpath && requestedSubpath.length > 0) {
		let decoded: string;
		try {
			decoded = requestedSubpath
				.split("/")
				.map((seg) => decodeURIComponent(seg))
				.join("/");
		} catch {
			return new Response("Bad path encoding", { status: 400 });
		}
		const clean = sanitizeRelativePath(decoded);
		if (!clean) {
			return new Response("Invalid file path", { status: 400 });
		}
		targetPath = clean;
	}

	const object = await env.BUCKET.get(r2Key(id, targetPath));
	if (!object) {
		return new Response("File not found", { status: 404 });
	}

	const contentType = object.httpMetadata?.contentType || "application/octet-stream";
	const normalizedMime = contentType.split(";")[0].trim().toLowerCase();
	const isActiveHtmlOrXml =
		normalizedMime === "text/html" ||
		normalizedMime === "application/xhtml+xml" ||
		normalizedMime === "text/xml" ||
		normalizedMime === "application/xml";

	const headers = new Headers();
	headers.set("Content-Type", contentType);
	headers.set("ETag", object.httpEtag);
	headers.set("Cache-Control", "public, max-age=60");
	headers.set("X-Content-Type-Options", "nosniff");
	headers.set("Access-Control-Allow-Origin", "*");
	headers.set("Cross-Origin-Resource-Policy", "cross-origin");

	if (row.visibility === "unlisted") {
		headers.set("X-Robots-Tag", "noindex, nofollow");
	}

	if (mode === "sandbox") {
		// Force opaque null origin on every /sandbox/ response — blocks XSS against main origin
		headers.set(
			"Content-Security-Policy",
			"sandbox allow-scripts allow-pointer-lock allow-downloads",
		);
	} else {
		// Sandbox every /raw/ response so SVGs and any active documents cannot run scripts on main origin
		headers.set("Content-Security-Policy", "sandbox; default-src 'none'");
		if (isActiveHtmlOrXml) {
			headers.set("Content-Disposition", buildAttachmentDisposition(targetPath));
		}
	}

	// Stream body directly from R2 without buffering in Worker memory
	return new Response(object.body, { status: 200, headers });
}

export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		const url = new URL(request.url);
		const siteTitle = env.SITE_TITLE || "Agent Artifacts";

		try {
			// Health check
			if (url.pathname === "/health") {
				return jsonResponse({ ok: true, service: "agent-artifacts" });
			}

			// REST API
			if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
				return await handleApiRequest(request, env, url);
			}

			// robots.txt — keep unlisted/raw/sandbox paths out of crawlers
			if (url.pathname === "/robots.txt") {
				return new Response(
					"User-agent: *\nDisallow: /raw/\nDisallow: /sandbox/\nDisallow: /api/\n",
					{ headers: { "Content-Type": "text/plain; charset=utf-8" } },
				);
			}

			// Favicon
			if (
				url.pathname === "/favicon.svg" &&
				(request.method === "GET" || request.method === "HEAD")
			) {
				return new Response(request.method === "HEAD" ? null : FAVICON_SVG, {
					headers: {
						"Content-Type": "image/svg+xml; charset=utf-8",
						"Cache-Control": "public, max-age=86400",
						"X-Content-Type-Options": "nosniff",
					},
				});
			}
			if (
				url.pathname === "/favicon.ico" &&
				(request.method === "GET" || request.method === "HEAD")
			) {
				return Response.redirect(`${url.origin}/favicon.svg`, 302);
			}

			// Published Gallery Homepage (/ and /gallery)
			if ((url.pathname === "/" || url.pathname === "/gallery") && request.method === "GET") {
				const typeParam = url.searchParams.get("type");
				const type =
					typeParam === "markdown" ||
					typeParam === "html" ||
					typeParam === "image" ||
					typeParam === "model3d" ||
					typeParam === "bundle"
						? typeParam
						: undefined;
				const q = url.searchParams.get("q")?.trim() || undefined;
				const tag = url.searchParams.get("tag")?.trim() || undefined;

				const { items } = await listArtifacts(env.DB, {
					visibility: "published",
					type,
					q,
					tag,
					limit: 60,
					offset: 0,
				});

				const dtos = items.map((r) => toArtifactDTO(r, url.origin));
				const themeOverride = url.searchParams.get("theme");
				return htmlResponse(
					renderGalleryPage(siteTitle, dtos, {
						q,
						tag,
						theme: themeOverride ?? undefined,
						basePath: url.pathname === "/gallery" ? "/gallery" : "/",
					}),
				);
			}

			// Legacy /a/:id redirect to direct /:slug URL
			const legacyViewMatch = /^\/a\/([A-Za-z0-9_-]{2,64})\/?$/.exec(url.pathname);
			if (legacyViewMatch && request.method === "GET") {
				return Response.redirect(`${url.origin}/${legacyViewMatch[1]}${url.search}`, 301);
			}

			// Raw file streaming: /raw/:id or /raw/:id/*
			const rawMatch = /^\/raw\/([A-Za-z0-9_-]{2,64})(?:\/(.*))?$/.exec(url.pathname);
			if (rawMatch && (request.method === "GET" || request.method === "HEAD")) {
				return await serveArtifactObject(env, rawMatch[1], rawMatch[2], "raw");
			}

			// Sandboxed bundle execution: /sandbox/:id or /sandbox/:id/*
			const sandboxMatch = /^\/sandbox\/([A-Za-z0-9_-]{2,64})(?:\/(.*))?$/.exec(url.pathname);
			if (sandboxMatch && (request.method === "GET" || request.method === "HEAD")) {
				// Redirect /sandbox/:id (without trailing slash) to /sandbox/:id/ so relative asset paths resolve properly
				if (sandboxMatch[2] === undefined && !url.pathname.endsWith("/")) {
					return Response.redirect(`${url.origin}/sandbox/${sandboxMatch[1]}/`, 302);
				}
				return await serveArtifactObject(env, sandboxMatch[1], sandboxMatch[2], "sandbox");
			}

			// Direct Artifact Viewer: /:slug
			const viewMatch = /^\/([A-Za-z0-9_-]{2,64})\/?$/.exec(url.pathname);
			if (viewMatch && !isReservedRootSegment(viewMatch[1]) && request.method === "GET") {
				const row = await getArtifactById(env.DB, viewMatch[1]);
				if (!row) {
					return htmlResponse(
						renderStatusPage(
							siteTitle,
							404,
							"Artifact Not Found",
							"This link does not exist or has been deleted.",
						),
						404,
					);
				}
				if (isExpired(row.expires_at)) {
					return htmlResponse(
						renderStatusPage(
							siteTitle,
							410,
							"Artifact Expired",
							"This temporary artifact has expired.",
						),
						410,
					);
				}

				const dto = toArtifactDTO(row, url.origin);
				const themeOverride = url.searchParams.get("theme");
				const extraHeaders: Record<string, string> = {};
				if (row.visibility === "unlisted") {
					extraHeaders["X-Robots-Tag"] = "noindex, nofollow";
				}
				return htmlResponse(renderArtifactPage(siteTitle, dto, themeOverride), 200, extraHeaders);
			}

			return htmlResponse(
				renderStatusPage(siteTitle, 404, "Page Not Found", "The requested path does not exist."),
				404,
			);
		} catch (error) {
			logError("worker.unhandled_error", error, {
				method: request.method,
				path: url.pathname,
			});
			if (url.pathname.startsWith("/api/")) {
				return jsonResponse({ error: "Internal server error" }, 500);
			}
			return htmlResponse(
				renderStatusPage(
					siteTitle,
					500,
					"Internal Server Error",
					"Something went wrong while serving this request.",
				),
				500,
			);
		}
	},
} satisfies ExportedHandler<Env>;
