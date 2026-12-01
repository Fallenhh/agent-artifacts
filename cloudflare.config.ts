import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	accountId: "90ec813766b123db0b1f25c043c1cbfe",
	worker: {
		name: "agent-artifacts",
		compatibilityDate: "2026-11-30",
		compatibilityFlags: ["nodejs_compat"],
		entrypoint,
		domains: ["art.hh.sb"],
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
				id: "e97553af-56a3-4b8c-a9aa-134837ce52af",
				name: "agent-artifacts-db",
			}),
			BUCKET: bindings.r2({ name: "agent-artifacts-bucket" }),
			API_KEYS: bindings.secret(),
			SITE_TITLE: bindings.text("Agent Artifacts"),
			MAX_UPLOAD_MB: bindings.text("25"),
		},
	},
});
