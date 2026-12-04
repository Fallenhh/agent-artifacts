import type { ThemeId } from "./themes.ts";

export type ArtifactType = "markdown" | "html" | "image" | "model3d" | "bundle";

export type Visibility = "unlisted" | "published";

export type AuthRole = "admin" | "agent";

export interface AuthIdentity {
	agent: string;
	role: AuthRole;
}

export interface ArtifactFile {
	path: string;
	size: number;
	content_type: string;
}

export interface ArtifactRow {
	id: string;
	title: string;
	description: string;
	type: ArtifactType;
	entry_file: string;
	content_type: string;
	visibility: Visibility;
	theme: ThemeId;
	tags: string;
	agent: string;
	total_bytes: number;
	file_count: number;
	files_json: string;
	created_at: string;
	updated_at: string;
	expires_at: string | null;
}

export interface ArtifactDTO {
	id: string;
	slug: string;
	title: string;
	description: string;
	type: ArtifactType;
	entry_file: string;
	content_type: string;
	visibility: Visibility;
	theme: ThemeId;
	tags: string[];
	agent: string;
	total_bytes: number;
	file_count: number;
	files: ArtifactFile[];
	created_at: string;
	updated_at: string;
	expires_at: string | null;
	url: string;
	raw_url: string;
	sandbox_url: string | null;
}

export interface UploadFileInput {
	path: string;
	data: Uint8Array;
	contentType: string;
}
