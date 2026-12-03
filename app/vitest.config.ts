import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    resolve: { tsconfigPaths: true }, // makes `~/...` imports work (Vite 8+)
    test: {
        // Loads .env, .env.local, .env.test, .env.test.local (later files win) into process.env for test workers.
        env: loadEnv("test", process.cwd(), ""),
        projects: [
            {
                extends: true,
                test: {
                    name: "unit",
                    include: ["src/**/*.test.ts"],
                    exclude: [...configDefaults.exclude, "src/**/*.int.test.ts"],
                    environment: "node",
                },
            },
            {
                extends: true,
                test: {
                    name: "component",
                    include: ["src/**/*.test.tsx"],
                    environment: "jsdom",
                    setupFiles: ["./src/test/setup-dom.ts"],
                },
            },
            {
                extends: true,
                test: {
                    name: "integration",
                    include: ["src/**/*.int.test.ts"],
                    environment: "node",
                    globalSetup: ["./src/test/global-setup.ts"],
                    setupFiles: ["./src/test/setup-db.ts", "./src/test/setup-storage.ts"],
                    fileParallelism: false, // one shared database => one file at a time
                },
            },
        ],
    },
});