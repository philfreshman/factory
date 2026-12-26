import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { createRepository, type Files, MINIMAL_BLUEPRINT } from "./temporary-factory.ts";

const SCRIPT = fileURLToPath(new URL("./check.ts", import.meta.url));

interface Result {
    exitCode: number | string | null | undefined;
    output: string;
}

async function runCheck(files: Files): Promise<Result> {
    const root = await createRepository(files);
    return new Promise((resolve) => {
        execFile("bun", [SCRIPT, root], (error, output) => {
            resolve({ exitCode: error ? error.code : 0, output });
        });
    });
}

it("prints a summary of a factory without problems", async () => {
    const files = { ".claude/factory.yaml": MINIMAL_BLUEPRINT, ".claude/rules/a.md": "# A\n" };

    expect(await runCheck(files)).toEqual({
        exitCode: 0,
        output: "sample: 2 stages, 0 agents, 0 skills, 1 rule, 0 hooks, no problems\n",
    });
});

it("prints the problems and fails", async () => {
    expect(await runCheck({})).toEqual({
        exitCode: 1,
        output: ".claude/factory.yaml: The blueprint is missing. Create this file with `stages`.\n",
    });
});
