import type { ArtifactRow, ArtifactType, Visibility } from "./types.ts";

export interface ListArtifactsFilter {
	visibility?: Visibility | "all";
	type?: ArtifactType;
	agent?: string;
	tag?: string;
	q?: string;
	includeExpired?: boolean;
	limit: number;
	offset: number;
}

export interface ListArtifactsResult {
	items: ArtifactRow[];
	total: number;
}

export async function insertArtifact(db: D1Database, row: ArtifactRow): Promise<void> {
	await db
		.prepare(
			`INSERT INTO artifacts (
				id, title, description, type, entry_file, content_type,
				visibility, theme, tags, agent, total_bytes, file_count, files_json,
				created_at, updated_at, expires_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		)
		.bind(
			row.id,
			row.title,
			row.description,
			row.type,
			row.entry_file,
			row.content_type,
			row.visibility,
			row.theme,
			row.tags,
			row.agent,
			row.total_bytes,
			row.file_count,
			row.files_json,
			row.created_at,
			row.updated_at,
			row.expires_at,
		)
		.run();
}

export async function getArtifactById(db: D1Database, id: string): Promise<ArtifactRow | null> {
	const row = await db
		.prepare("SELECT * FROM artifacts WHERE id = ?")
		.bind(id)
		.first<ArtifactRow>();
	return row ?? null;
}

export async function updateArtifactRow(db: D1Database, row: ArtifactRow): Promise<void> {
	await db
		.prepare(
			`UPDATE artifacts SET
				title = ?,
				description = ?,
				type = ?,
				entry_file = ?,
				content_type = ?,
				visibility = ?,
				theme = ?,
				tags = ?,
				total_bytes = ?,
				file_count = ?,
				files_json = ?,
				updated_at = ?,
				expires_at = ?
			WHERE id = ?`,
		)
		.bind(
			row.title,
			row.description,
			row.type,
			row.entry_file,
			row.content_type,
			row.visibility,
			row.theme,
			row.tags,
			row.total_bytes,
			row.file_count,
			row.files_json,
			row.updated_at,
			row.expires_at,
			row.id,
		)
		.run();
}

export async function deleteArtifactRow(db: D1Database, id: string): Promise<boolean> {
	const res = await db.prepare("DELETE FROM artifacts WHERE id = ?").bind(id).run();
	return (res.meta.changes ?? 0) > 0;
}

export async function listArtifacts(
	db: D1Database,
	filter: ListArtifactsFilter,
): Promise<ListArtifactsResult> {
	const conditions: string[] = [];
	const params: unknown[] = [];

	if (filter.visibility && filter.visibility !== "all") {
		conditions.push("visibility = ?");
		params.push(filter.visibility);
	}
	if (filter.type) {
		conditions.push("type = ?");
		params.push(filter.type);
	}
	if (filter.agent) {
		conditions.push("agent = ?");
		params.push(filter.agent);
	}
	if (filter.tag) {
		// Match exact JSON string entry inside tags JSON array
		conditions.push("tags LIKE ?");
		params.push(`%"${filter.tag.toLowerCase().replaceAll('"', "")}"%`);
	}
	if (filter.q) {
		const pattern = `%${filter.q}%`;
		conditions.push("(title LIKE ? OR description LIKE ? OR tags LIKE ? OR agent LIKE ?)");
		params.push(pattern, pattern, pattern, pattern);
	}
	if (!filter.includeExpired) {
		conditions.push("(expires_at IS NULL OR expires_at > ?)");
		params.push(new Date().toISOString());
	}

	const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

	const countQuery = `SELECT COUNT(*) AS total FROM artifacts ${whereClause}`;
	const countRow = await db
		.prepare(countQuery)
		.bind(...params)
		.first<{ total: number }>();

	const dataQuery = `SELECT * FROM artifacts ${whereClause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`;
	const rows = await db
		.prepare(dataQuery)
		.bind(...params, filter.limit, filter.offset)
		.all<ArtifactRow>();

	return {
		items: rows.results ?? [],
		total: Number(countRow?.total ?? 0),
	};
}
