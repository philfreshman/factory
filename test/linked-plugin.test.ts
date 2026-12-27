import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const PLUGIN = fileURLToPath(new URL("../plugin", import.meta.url));
const REGISTERED = readFileSync(join(PLUGIN, "hooks/hooks.json"), "utf8");
const HOOKS = [...new Set(REGISTERED.match(/[\w-]+\.mjs/g))];

describe("a plugin folder behind a symlink", () => {
    let folder: string;
    beforeAll(() => {
        folder = mkdtempSync(join(tmpdir(), "factory-link-"));
        symlinkSync(PLUGIN, join(folder, "plugin"));
    });
    afterAll(() => rmSync(folder, { recursive: true, force: true }));

    const run = (hook: string, input: string) =>
        spawnSync("node", [join(folder, "plugin/hooks", hook)], {
            encoding: "utf8",
            input,
            env: { PATH: process.env.PATH },
        });

    // A hook that doesn't run ends without an error, so give each one an input that it must fail on.
    test.each(HOOKS)("%s reads its input", (hook) => {
        const { status, stderr } = run(hook, "not JSON");
        expect(stderr).toContain("SyntaxError");
        expect(status).not.toBe(0);
    });

    test("the guard still asks before a release", () => {
        const { stdout } = run(
            "guard.mjs",
            JSON.stringify({ tool_input: { command: "gh release create v1" } }),
        );
        expect(JSON.parse(stdout).hookSpecificOutput.permissionDecision).toBe("ask");
    });
});
