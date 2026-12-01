CREATE TABLE IF NOT EXISTS artifacts (
	id TEXT PRIMARY KEY,
	title TEXT NOT NULL,
	description TEXT NOT NULL DEFAULT '',
	type TEXT NOT NULL CHECK(type IN ('markdown', 'html', 'image', 'model3d', 'bundle')),
	entry_file TEXT NOT NULL,
	content_type TEXT NOT NULL,
	visibility TEXT NOT NULL DEFAULT 'unlisted' CHECK(visibility IN ('unlisted', 'public')),
	tags TEXT NOT NULL DEFAULT '[]',
	agent TEXT NOT NULL DEFAULT 'default',
	total_bytes INTEGER NOT NULL DEFAULT 0,
	file_count INTEGER NOT NULL DEFAULT 1,
	files_json TEXT NOT NULL DEFAULT '[]',
	created_at TEXT NOT NULL,
	updated_at TEXT NOT NULL,
	expires_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_artifacts_visibility_created
	ON artifacts (visibility, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_artifacts_agent_created
	ON artifacts (agent, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_artifacts_type
	ON artifacts (type);
