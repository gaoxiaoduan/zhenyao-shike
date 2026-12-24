import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "zhenyao-33338888",
		compatibilityDate: "2026-08-17",
		entrypoint: "./src/index.ts",
		workersDev: false,
		observability: {
			logs: {
				enabled: false,
			},
		},
		assets: {
			notFoundHandling: "single-page-application",
		},
		domains: [
			"zhenyao.33338888.xyz",
		],
		env: {
			ASSETS: bindings.assets(),
		},
	},
});
