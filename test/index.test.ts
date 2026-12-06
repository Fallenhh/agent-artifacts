import { applyD1Migrations, type D1Migration, env, SELF } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { authenticateRequest } from "../src/auth.ts";

const ADMIN_HEADERS = { Authorization: "Bearer sk_dev_admin" };
const WRITER_HEADERS = { Authorization: "Bearer sk_dev_writer" };

beforeAll(async () => {
	const testEnv = env as Env & { TEST_MIGRATIONS: D1Migration[] };
	await applyD1Migrations(env.DB, testEnv.TEST_MIGRATIONS);
});

describe("Agent Artifacts Worker", () => {
	it("responds on /health and public gallery /", async () => {
		const health = await SELF.fetch("https://artifacts.example.com/health");
		expect(health.status).toBe(200);
		expect(await health.json()).toEqual({ ok: true, service: "agent-artifacts" });

		const home = await SELF.fetch("https://artifacts.example.com/");
		expect(home.status).toBe(200);
		expect(await home.text()).toContain("Agent Artifacts");
	});

	it("authenticates API keys and reports permissions via /api/me", async () => {
		const unauth = await SELF.fetch("https://artifacts.example.com/api/me");
		expect(unauth.status).toBe(401);

		const bad = await SELF.fetch("https://artifacts.example.com/api/me", {
			headers: { Authorization: "Bearer wrong_key" },
		});
		expect(bad.status).toBe(401);

		const adminMe = await SELF.fetch("https://artifacts.example.com/api/me", { headers: ADMIN_HEADERS });
		expect(adminMe.status).toBe(200);
		expect(await adminMe.json()).toMatchObject({
			authenticated: true,
			agent: "admin",
			role: "admin",
			permissions: { publish: true, list: "all", edit: "all", delete: "all" },
		});

		const writerMe = await SELF.fetch("https://artifacts.example.com/api/me", { headers: WRITER_HEADERS });
		expect(writerMe.status).toBe(200);
		expect(await writerMe.json()).toMatchObject({
			authenticated: true,
			agent: "writer-bot",
			role: "agent",
			permissions: { publish: true, list: "own", edit: "own", delete: "own" },
		});
	});

	it("supports full publish -> list -> edit -> replace -> delete lifecycle and visibility rules", async () => {
		// 1. Writer publishes an UNLISTED markdown writing
		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Draft Note",
				description: "Secret draft",
				visibility: "unlisted",
				tags: ["writing", "notes"],
				filename: "note.md",
				content: "# Hello\n\nThis is a draft.",
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as {
			id: string;
			slug: string;
			url: string;
			raw_url: string;
		};
		expect(created.id).toBe("draft-note");
		expect(created.slug).toBe("draft-note");
		expect(created.url).toBe(`https://artifacts.example.com/${created.id}`);

		// 2. Unlisted artifact is accessible via direct URL with noindex headers
		const viewRes = await SELF.fetch(created.url);
		expect(viewRes.status).toBe(200);
		expect(viewRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
		const viewHtml = await viewRes.text();
		expect(viewHtml).toContain("noindex, nofollow");
		expect(viewHtml).toContain("Draft Note");

		// 3. Unauthenticated list does NOT include unlisted artifact
		const anonList = (await (await SELF.fetch("https://artifacts.example.com/api/artifacts")).json()) as {
			items: Array<{ id: string }>;
		};
		expect(anonList.items.some((i) => i.id === created.id)).toBe(false);

		// 4. Authenticated writer list DOES include its unlisted artifact
		const writerList = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts", { headers: WRITER_HEADERS })
		).json()) as { items: Array<{ id: string; visibility: string }> };
		expect(writerList.items.some((i) => i.id === created.id && i.visibility === "unlisted")).toBe(
			true,
		);

		// 5. PATCH metadata to promote to published + rename
		const patchRes = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PATCH",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Published Report",
				visibility: "published",
				tags: ["featured"],
			}),
		});
		expect(patchRes.status).toBe(200);
		const patched = (await patchRes.json()) as {
			artifact: { title: string; visibility: string; tags: string[] };
		};
		expect(patched.artifact.title).toBe("Published Report");
		expect(patched.artifact.visibility).toBe("published");
		expect(patched.artifact.tags).toEqual(["featured"]);

		// Now visible in gallery (/ and /gallery) & anonymous list
		const anonListAfter = (await (await SELF.fetch("https://artifacts.example.com/api/artifacts")).json()) as {
			items: Array<{ id: string }>;
		};
		expect(anonListAfter.items.some((i) => i.id === created.id)).toBe(true);
		const galleryRes = await SELF.fetch("https://artifacts.example.com/gallery");
		expect(galleryRes.status).toBe(200);
		expect(await galleryRes.text()).toContain("Published Report");

		// 6. PUT replaces content in-place keeping the same ID and cleans up old R2 key
		const putRes = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PUT",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				filename: "v2.md",
				content: "# Version 2\nUpdated body.",
			}),
		});
		expect(putRes.status).toBe(200);
		const rawV2 = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/v2.md`);
		expect(rawV2.status).toBe(200);
		expect(await rawV2.text()).toContain("Version 2");
		const oldKeyRes = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/note.md`);
		expect(oldKeyRes.status).toBe(404);

		// 7. DELETE removes artifact from D1 and R2
		const delRes = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: WRITER_HEADERS,
		});
		expect(delRes.status).toBe(200);
		expect((await SELF.fetch(`https://artifacts.example.com/${created.id}`)).status).toBe(404);
		expect((await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/v2.md`)).status).toBe(404);
	});

	it("enforces agent ownership boundaries and admin override", async () => {
		// Admin creates an artifact owned by admin
		const adminCreated = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts", {
				method: "POST",
				headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
				body: JSON.stringify({
					title: "Admin Only",
					visibility: "unlisted",
					filename: "admin.md",
					content: "admin doc",
				}),
			})
		).json()) as { id: string };

		// Writer-bot cannot edit or delete admin's artifact
		const writerEdit = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${adminCreated.id}`, {
			method: "PATCH",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({ title: "Hijacked" }),
		});
		expect(writerEdit.status).toBe(403);

		const writerDel = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${adminCreated.id}`, {
			method: "DELETE",
			headers: WRITER_HEADERS,
		});
		expect(writerDel.status).toBe(403);

		// Writer-bot's list does not include admin's unlisted artifact
		const writerList = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts", { headers: WRITER_HEADERS })
		).json()) as { items: Array<{ id: string }> };
		expect(writerList.items.some((i) => i.id === adminCreated.id)).toBe(false);

		// Admin cleans it up
		const adminDel = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${adminCreated.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
		expect(adminDel.status).toBe(200);
	});

	it("sandboxes HTML/3D scenes strictly and blocks path traversal", async () => {
		const htmlRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "3D Torus",
				files: [
					{
						path: "index.html",
						content: "<!doctype html><html><body><canvas></canvas></body></html>",
					},
					{
						path: "textures/grid.json",
						content: '{"ok":true}',
					},
				],
			}),
		});
		expect(htmlRes.status).toBe(201);
		const created = (await htmlRes.json()) as {
			id: string;
			sandbox_url: string;
			artifact: { type: string; file_count: number };
		};
		expect(created.artifact.type).toBe("html");
		expect(created.artifact.file_count).toBe(2);

		// /sandbox/:id/ serves HTML with strict sandbox CSP + CORS
		const sandboxResp = await SELF.fetch(created.sandbox_url);
		expect(sandboxResp.status).toBe(200);
		expect(sandboxResp.headers.get("Content-Security-Policy")).toContain("sandbox allow-scripts");
		expect(sandboxResp.headers.get("Access-Control-Allow-Origin")).toBe("*");

		// Sibling asset works in sandbox with CORS and sandbox CSP
		const assetResp = await SELF.fetch(`https://artifacts.example.com/sandbox/${created.id}/textures/grid.json`);
		expect(assetResp.status).toBe(200);
		expect(assetResp.headers.get("Content-Security-Policy")).toContain("sandbox allow-scripts");
		expect(await assetResp.json()).toEqual({ ok: true });

		// /raw/ forces attachment & strict sandbox CSP on HTML so it never executes on main origin
		const rawHtmlResp = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/index.html`);
		expect(rawHtmlResp.status).toBe(200);
		expect(rawHtmlResp.headers.get("Content-Disposition")).toContain("attachment");
		expect(rawHtmlResp.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");

		// SVG and unallowlisted client MIME types (e.g. XHTML) are sandboxed and cannot execute on main origin
		const svgXhtmlRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "SVG and XHTML",
				files: [
					{
						path: "icon.svg",
						content: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
					},
					{
						path: "page.xhtml",
						content_type: "application/xhtml+xml",
						content: '<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></html>',
					},
				],
			}),
		});
		expect(svgXhtmlRes.status).toBe(201);
		const svgXhtml = (await svgXhtmlRes.json()) as { id: string };

		const rawSvgResp = await SELF.fetch(`https://artifacts.example.com/raw/${svgXhtml.id}/icon.svg`);
		expect(rawSvgResp.status).toBe(200);
		expect(rawSvgResp.headers.get("Content-Type")).toBe("image/svg+xml");
		expect(rawSvgResp.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");

		const rawXhtmlResp = await SELF.fetch(`https://artifacts.example.com/raw/${svgXhtml.id}/page.xhtml`);
		expect(rawXhtmlResp.status).toBe(200);
		expect(rawXhtmlResp.headers.get("Content-Type")).toBe("application/octet-stream");
		expect(rawXhtmlResp.headers.get("Content-Security-Policy")).toBe("sandbox; default-src 'none'");

		const sandboxXhtmlResp = await SELF.fetch(`https://artifacts.example.com/sandbox/${svgXhtml.id}/page.xhtml`);
		expect(sandboxXhtmlResp.status).toBe(200);
		expect(sandboxXhtmlResp.headers.get("Content-Security-Policy")).toContain(
			"sandbox allow-scripts",
		);

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${svgXhtml.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});

		// Path traversal in upload rejected
		const badUpload = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				files: [{ path: "../escape.txt", content: "bad" }],
			}),
		});
		expect(badUpload.status).toBe(400);

		// Cleanup
		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("supports listing, persisting, and previewing decoupled themes", async () => {
		const themesRes = await SELF.fetch("https://artifacts.example.com/api/themes");
		expect(themesRes.status).toBe(200);
		const themesData = (await themesRes.json()) as {
			default: string;
			themes: Array<{ id: string }>;
		};
		expect(themesData.default).toBe("tml");
		expect(themesData.themes.map((t) => t.id)).toEqual(["tml", "obsidian", "swiss"]);

		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Themed Note",
				theme: "obsidian",
				filename: "note.md",
				content: "# Dark Note",
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as {
			id: string;
			url: string;
			artifact: { theme: string };
		};
		expect(created.artifact.theme).toBe("obsidian");

		// Saved theme renders dark obsidian vars
		const obsidianHtml = await (await SELF.fetch(created.url)).text();
		expect(obsidianHtml).toContain("--bg: #14161a;");

		// ?theme=swiss overrides live preview without modifying DB
		const swissHtml = await (await SELF.fetch(`${created.url}?theme=swiss`)).text();
		expect(swissHtml).toContain("--bg: #f8f8f6;");

		// PATCH switches persisted theme to swiss
		const patchRes = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PATCH",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({ theme: "swiss" }),
		});
		expect(patchRes.status).toBe(200);
		expect(((await patchRes.json()) as { artifact: { theme: string } }).artifact.theme).toBe(
			"swiss",
		);

		// Cleanup
		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("renders 3D model viewer animation options without innerHTML injection", async () => {
		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Animated Mesh",
				filename: "scene.gltf",
				content: JSON.stringify({
					asset: { version: "2.0" },
					animations: [{ name: '<img src=x onerror="alert(1)">' }],
				}),
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as { id: string; url: string };

		const viewRes = await SELF.fetch(created.url);
		expect(viewRes.status).toBe(200);
		const html = await viewRes.text();
		expect(html).not.toContain("clipSelect.innerHTML");
		expect(html).toContain("new Option(");

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("validates PATCH file constraints before mutating R2", async () => {
		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Single File",
				filename: "only.md",
				content: "keep me safe",
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as { id: string };

		// Deleting the last remaining file fails with 400 without removing R2 object
		const badDelete = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PATCH",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({ delete_files: ["only.md"] }),
		});
		expect(badDelete.status).toBe(400);

		const stillThere = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/only.md`);
		expect(stillThere.status).toBe(200);
		expect(await stillThere.text()).toBe("keep me safe");

		// Exceeding MAX_FILES_PER_BUNDLE (100) fails with 400 without writing orphaned R2 objects
		const tooManyFiles = Array.from({ length: 100 }, (_, i) => ({
			path: `extra-${i}.txt`,
			content: `file ${i}`,
		}));
		const badAdd = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PATCH",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({ files: tooManyFiles }),
		});
		expect(badAdd.status).toBe(400);

		const orphaned = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/extra-0.txt`);
		expect(orphaned.status).toBe(404);

		// Valid PATCH replacing old file while deleting it succeeds and cleans up the old R2 object
		const goodPatch = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PATCH",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				delete_files: ["only.md"],
				files: [{ path: "next.md", content: "new content" }],
			}),
		});
		expect(goodPatch.status).toBe(200);
		expect((await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/only.md`)).status).toBe(404);
		const nextRaw = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/next.md`);
		expect(nextRaw.status).toBe(200);
		expect(await nextRaw.text()).toBe("new content");

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("encodes non-ASCII and quote-containing HTML filenames safely in Content-Disposition", async () => {
		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Unicode HTML",
				files: [
					{ path: "报告.html", content: "<!doctype html><html><body>你好</body></html>" },
					{ path: 'quote"name.html', content: "<!doctype html><html><body>q</body></html>" },
				],
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as { id: string };

		const unicodeRes = await SELF.fetch(
			`https://artifacts.example.com/raw/${created.id}/${encodeURIComponent("报告.html")}`,
		);
		expect(unicodeRes.status).toBe(200);
		const unicodeDisp = unicodeRes.headers.get("Content-Disposition") ?? "";
		expect(unicodeDisp).toContain("attachment;");
		expect(unicodeDisp).toContain(`filename*=UTF-8''${encodeURIComponent("报告.html")}`);

		const quoteRes = await SELF.fetch(
			`https://artifacts.example.com/raw/${created.id}/${encodeURIComponent('quote"name.html')}`,
		);
		expect(quoteRes.status).toBe(200);
		const quoteDisp = quoteRes.headers.get("Content-Disposition") ?? "";
		expect(quoteDisp).toContain('filename="quote_name.html"');
		expect(quoteDisp).toContain("filename*=UTF-8''quote%22name.html");

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("enforces DOMPurify iframe src allowlist and sandbox hook on markdown viewer", async () => {
		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...ADMIN_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Iframe Markdown",
				filename: "doc.md",
				content: '<iframe src="/raw/evil/x.svg"></iframe>',
			}),
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as { id: string; url: string };

		const viewRes = await SELF.fetch(created.url);
		expect(viewRes.status).toBe(200);
		const html = await viewRes.text();
		expect(html).toContain('DOMPurify.addHook("afterSanitizeAttributes"');
		expect(html).toContain('parsed.pathname.startsWith("/sandbox/")');
		expect(html).toContain('node.removeAttribute("srcdoc")');
		expect(html).toContain("allow-scripts allow-pointer-lock allow-downloads");

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: ADMIN_HEADERS,
		});
	});

	it("fails closed when API_KEYS contains malformed JSON", async () => {
		const malformed = '{"sk_a":{"agent":"x","role":"agent"}';
		const fragmentReq = new Request("https://artifacts.example.com/api/me", {
			headers: { Authorization: 'Bearer "role":"agent"}' },
		});
		const keyReq = new Request("https://artifacts.example.com/api/me", {
			headers: { Authorization: "Bearer sk_a" },
		});

		expect(await authenticateRequest(fragmentReq, malformed)).toBeNull();
		expect(await authenticateRequest(keyReq, malformed)).toBeNull();
	});

	it("supports multipart POST and PUT uploads used by the CLI", async () => {
		const form = new FormData();
		form.set("title", "Multipart Bundle");
		form.set("visibility", "published");
		form.set("tags", JSON.stringify(["cli", "multipart"]));
		form.set("theme", "swiss");
		form.append("files", new File(["# From Multipart\n"], "index.md", { type: "text/markdown" }));
		form.append("files", new File(['{"v":1}'], "data/meta.json", { type: "application/json" }));

		const createRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: WRITER_HEADERS,
			body: form,
		});
		expect(createRes.status).toBe(201);
		const created = (await createRes.json()) as {
			id: string;
			artifact: {
				title: string;
				visibility: string;
				theme: string;
				tags: string[];
				file_count: number;
			};
		};
		expect(created.artifact.title).toBe("Multipart Bundle");
		expect(created.artifact.visibility).toBe("published");
		expect(created.artifact.theme).toBe("swiss");
		expect(created.artifact.tags).toEqual(["cli", "multipart"]);
		expect(created.artifact.file_count).toBe(2);

		const rawMeta = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/data/meta.json`);
		expect(rawMeta.status).toBe(200);
		expect(await rawMeta.json()).toEqual({ v: 1 });

		// Replace via multipart PUT
		const putForm = new FormData();
		putForm.set("title", "Multipart Replaced");
		putForm.append("files", new File(["# Replaced\n"], "readme.md", { type: "text/markdown" }));

		const putRes = await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "PUT",
			headers: WRITER_HEADERS,
			body: putForm,
		});
		expect(putRes.status).toBe(200);
		expect((await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/data/meta.json`)).status).toBe(
			404,
		);
		const replacedRaw = await SELF.fetch(`https://artifacts.example.com/raw/${created.id}/readme.md`);
		expect(replacedRaw.status).toBe(200);
		expect(await replacedRaw.text()).toContain("Replaced");

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${created.id}`, {
			method: "DELETE",
			headers: WRITER_HEADERS,
		});
	});

	it("returns 410 on viewer and 404 on raw/API for expired artifacts, escapes hostile titles, and scopes unauth agent listing", async () => {
		const hostileTitle = '</title><script>alert("xss")</script>';
		const publicRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: hostileTitle,
				visibility: "published",
				ttl_hours: 1,
				filename: "pub.md",
				content: "published body",
			}),
		});
		expect(publicRes.status).toBe(201);
		const pub = (await publicRes.json()) as { id: string; url: string };

		const unlistedRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				title: "Writer Secret",
				visibility: "unlisted",
				filename: "secret.md",
				content: "unlisted body",
			}),
		});
		expect(unlistedRes.status).toBe(201);
		const unlisted = (await unlistedRes.json()) as { id: string };

		// Hostile title is escaped on viewer and gallery pages
		const viewHtml = await (await SELF.fetch(pub.url)).text();
		expect(viewHtml).not.toContain(hostileTitle);
		expect(viewHtml).toContain("&lt;/title&gt;&lt;script&gt;");

		const homeHtml = await (await SELF.fetch("https://artifacts.example.com/")).text();
		expect(homeHtml).not.toContain(hostileTitle);

		// Unauthenticated agent-filtered list only returns published artifacts
		const scopedList = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts?agent=writer-bot")
		).json()) as { items: Array<{ id: string }> };
		expect(scopedList.items.some((i) => i.id === pub.id)).toBe(true);
		expect(scopedList.items.some((i) => i.id === unlisted.id)).toBe(false);

		// Expire the published artifact in D1 and verify 410/404 behavior
		await env.DB.prepare("UPDATE artifacts SET expires_at = ? WHERE id = ?")
			.bind("2000-01-01T00:00:00.000Z", pub.id)
			.run();
		expect((await SELF.fetch(pub.url)).status).toBe(410);
		expect((await SELF.fetch(`https://artifacts.example.com/raw/${pub.id}/pub.md`)).status).toBe(404);
		expect((await SELF.fetch(`https://artifacts.example.com/api/artifacts/${pub.id}`)).status).toBe(404);

		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${pub.id}`, {
			method: "DELETE",
			headers: WRITER_HEADERS,
		});
		await SELF.fetch(`https://artifacts.example.com/api/artifacts/${unlisted.id}`, {
			method: "DELETE",
			headers: WRITER_HEADERS,
		});
	});

	it("serves the SVG favicon and links it in HTML pages", async () => {
		const svgRes = await SELF.fetch("https://artifacts.example.com/favicon.svg");
		expect(svgRes.status).toBe(200);
		expect(svgRes.headers.get("Content-Type")).toContain("image/svg+xml");
		const svgBody = await svgRes.text();
		expect(svgBody).toContain('viewBox="0 0 64 64"');
		expect(svgBody).toContain('fill="#4A6B5D"');

		const icoRes = await SELF.fetch("https://artifacts.example.com/favicon.ico", { redirect: "manual" });
		expect(icoRes.status).toBe(302);
		expect(icoRes.headers.get("Location")).toBe("https://artifacts.example.com/favicon.svg");

		const homeHtml = await (await SELF.fetch("https://artifacts.example.com/")).text();
		expect(homeHtml).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg">');
		expect(homeHtml).toContain('<img class="footer-icon" src="/favicon.svg"');

		const notFoundHtml = await (await SELF.fetch("https://artifacts.example.com/nonexistent-page")).text();
		expect(notFoundHtml).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg">');
	});

	it("supports custom readable slugs, auto-slug collision suffixes, validation, and legacy /a/:id redirects", async () => {
		// 1. Explicit custom slug
		const customRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				slug: "my-custom-post",
				title: "Ignored For Slug",
				visibility: "published",
				filename: "post.md",
				content: "# Custom Slug",
			}),
		});
		expect(customRes.status).toBe(201);
		const custom = (await customRes.json()) as { id: string; slug: string; url: string };
		expect(custom.id).toBe("my-custom-post");
		expect(custom.slug).toBe("my-custom-post");
		expect(custom.url).toBe("https://artifacts.example.com/my-custom-post");

		// Direct root URL and legacy /a/:id redirect
		expect((await SELF.fetch("https://artifacts.example.com/my-custom-post")).status).toBe(200);
		const legacyRedir = await SELF.fetch("https://artifacts.example.com/a/my-custom-post", {
			redirect: "manual",
		});
		expect(legacyRedir.status).toBe(301);
		expect(legacyRedir.headers.get("Location")).toBe("https://artifacts.example.com/my-custom-post");

		// 2. Duplicate explicit slug returns 409
		const dupRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
			method: "POST",
			headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
			body: JSON.stringify({
				slug: "my-custom-post",
				title: "Dup",
				filename: "dup.md",
				content: "dup",
			}),
		});
		expect(dupRes.status).toBe(409);

		// 3. Invalid or reserved slugs return 400
		for (const badSlug of ["api", "gallery", "raw", "sandbox", "bad slug!", "x"]) {
			const badRes = await SELF.fetch("https://artifacts.example.com/api/artifacts", {
				method: "POST",
				headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
				body: JSON.stringify({
					slug: badSlug,
					title: "Bad",
					filename: "bad.md",
					content: "bad",
				}),
			});
			expect(badRes.status).toBe(400);
		}

		// 4. Auto-slug collision appends -2
		const auto1 = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts", {
				method: "POST",
				headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
				body: JSON.stringify({
					title: "Weekly Analysis",
					filename: "a1.md",
					content: "one",
				}),
			})
		).json()) as { id: string };
		const auto2 = (await (
			await SELF.fetch("https://artifacts.example.com/api/artifacts", {
				method: "POST",
				headers: { ...WRITER_HEADERS, "Content-Type": "application/json" },
				body: JSON.stringify({
					title: "Weekly Analysis",
					filename: "a2.md",
					content: "two",
				}),
			})
		).json()) as { id: string };
		expect(auto1.id).toBe("weekly-analysis");
		expect(auto2.id).toBe("weekly-analysis-2");

		// Cleanup
		for (const id of ["my-custom-post", auto1.id, auto2.id]) {
			await SELF.fetch(`https://artifacts.example.com/api/artifacts/${id}`, {
				method: "DELETE",
				headers: WRITER_HEADERS,
			});
		}
	});
});
