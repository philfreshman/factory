import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { configDefaults, defineConfig } from "vitest/config";
import { factoryPlugin } from "./model/plugin.ts";
import { changePlugin } from "./server/plugin.ts";

const ROOT = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
    plugins: [react(), tailwindcss(), factoryPlugin(ROOT), changePlugin(ROOT)],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    // Every worktree of an agent has a copy of the tests.
    test: { exclude: [...configDefaults.exclude, ".claude/worktrees/**"] },
});
