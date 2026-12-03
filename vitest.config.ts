import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

const migrations = await readD1Migrations(
	decodeURIComponent(new URL("./migrations", import.meta.url).pathname),
);

export default defineConfig({
	plugins: [
		cloudflareTest({
			config: true,
			miniflare: {
				bindings: {
					API_KEYS: JSON.stringify({
						sk_dev_admin: { agent: "admin", role: "admin" },
						sk_dev_writer: { agent: "writer-bot", role: "agent" },
					}),
					TEST_MIGRATIONS: migrations,
				},
			},
		}),
	],
});
