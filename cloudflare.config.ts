import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const nodeProcess = (
	globalThis as {
		process?: {
			env: Record<string, string | undefined>;
			loadEnvFile?: (path?: string) => void;
		};
	}
).process;

try {
	nodeProcess?.loadEnvFile?.(".env");
} catch {
	// No local .env file; fall back to existing environment variables / defaults.
}

const env = nodeProcess?.env ?? {};
const accountId = env.CF_ACCOUNT_ID?.trim() || undefined;
const domains = (env.CF_CUSTOM_DOMAINS ?? env.CF_CUSTOM_DOMAIN ?? "")
	.split(",")
	.map((d) => d.trim())
	.filter(Boolean);
const d1Id = env.CF_D1_ID?.trim() || undefined;
const d1Name = env.CF_D1_NAME?.trim() || "agent-artifacts-db";
const r2Bucket = env.CF_R2_BUCKET?.trim() || "agent-artifacts-bucket";
const workerName = env.CF_WORKER_NAME?.trim() || "agent-artifacts";
const siteTitle = env.SITE_TITLE?.trim() || "Agent Artifacts";
const maxUploadMb = env.MAX_UPLOAD_MB?.trim() || "25";

export default defineConfig({
	...(accountId ? { accountId } : {}),
	worker: {
		name: workerName,
		compatibilityDate: "2026-11-30",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		...(domains.length > 0 ? { domains } : {}),
		observability: {
			enabled: true,
			logs: {
				enabled: true,
				headSamplingRate: 1,
			},
			traces: {
				enabled: true,
				headSamplingRate: 0.1,
			},
		},
		env: {
			DB: bindings.d1({
				...(d1Id ? { id: d1Id } : {}),
				name: d1Name,
			}),
			BUCKET: bindings.r2({ name: r2Bucket }),
			API_KEYS: bindings.secret(),
			SITE_TITLE: bindings.text(siteTitle),
			MAX_UPLOAD_MB: bindings.text(maxUploadMb),
		},
	},
});
