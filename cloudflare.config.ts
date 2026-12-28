import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker/index.ts" with { type: "cf-worker" };

export default defineConfig(({ mode }) => ({
	accountId: "95155d869bb27b8b02730f6ee89423de",
	worker: {
		name: "dhk-bricks",
		compatibilityDate: "2026-12-28",
		entrypoint,
		workersDev: true,
		// Attach custom domains once dhakabrick.com zone switches to Cloudflare nameservers:
		// cf deploy --mode domain
		...(mode === "domain" ? { domains: ["dhakabrick.com", "www.dhakabrick.com"] } : {}),
		assets: {
			runWorkerFirst: ["/api/*"],
			notFoundHandling: "none",
		},
		observability: {
			enabled: true,
			headSamplingRate: 1,
			traces: {
				enabled: true,
				headSamplingRate: 1,
			},
		},
		env: {
			DB: bindings.d1({
				id: "2a661f5b-102c-4ecb-9d02-675363f3331e",
				name: "dhk-bricks-db",
			}),
		},
	},
}));
