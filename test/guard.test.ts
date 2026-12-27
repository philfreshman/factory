import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { reasonToAsk, splitCommands } from "../plugin/hooks/guard.mjs";

const GUARD = fileURLToPath(new URL("../plugin/hooks/guard.mjs", import.meta.url));

describe("asks a human", () => {
    test.each([
        "gh release create v1.0.0",
        "gh release edit v1 --draft=false",
        "gh release delete v1",
        "gh workflow run deploy.yml",
        "gh repo edit --visibility public",
        "gh repo delete owner/repo",
        "gh -R owner/repo release create v1",
        "bun run check && gh release create v1",
        "gh pr merge 12 --squash --admin",
        "gh api repos/o/r/releases -f tag_name=v1",
        "gh api -X PATCH /repos/o/r/releases/7",
        "gh api --method=PUT repos/o/r/branches/main/protection --input rules.json",
        "gh api -XDELETE repos/o/r/rulesets/3",
        "gh api repos/o/r/actions/workflows/deploy.yml/dispatches -f ref=main",
        "gh api -X DELETE repos/o/r",
        "bun run check\ngh release create v1",
        "gh release \\\n  create v1",
        'GH_DEBUG=1 gh "release" "create" v1',
        "(cd app; gh release create v1)",
        "gh release create v1 2>&1 | tail -5",
        "if bun run check; then gh release create v1; fi",
        "{ gh release create v1; }",
        "for x in 1 2; do gh release create v$x; done",
        "time gh release create v1",
        "timeout 60 gh release create v1",
        "bash -c 'gh release create v1'",
        "bash -e -c 'gh release create v1'",
        "cat > notes.md <<'EOF'\nText\nEOF\ngh release create v1",
    ])("%s", (command) => {
        expect(reasonToAsk(command)).toBeTypeOf("string");
    });
});

describe("lets through", () => {
    test.each([
        "gh pr ready 12",
        "gh pr merge 12 --squash --delete-branch",
        "gh pr review 12 --approve",
        "gh api -X PUT repos/owner/repo/pulls/12/merge",
        "git push -u origin feat/pause",
        "git push --force-with-lease origin feat/pause",
        "git push origin main",
        "gh pr create --draft --title 'release create'",
        "gh release list",
        "gh api repos/o/r/releases",
        "gh api -X GET repos/o/r/deployments -f per_page=5",
        "gh api repos/o/r/collaborators/someone/permission --jq .permission",
        "gh api repos/o/r/issues/7/comments -f body=/releases",
        "gh release create --help",
        "gh workflow list",
        "gh run rerun 7 --failed",
        'git commit -m "docs: say when to gh repo edit; and gh release create"',
        "echo gh release create v1",
        "git commit -F - <<'EOF'\ndocs: gates\n\ngh release create v1\nEOF",
        "bash deploy.sh",
    ])("%s", (command) => {
        expect(reasonToAsk(command)).toBeUndefined();
    });
});

test("quotes keep separators inside a word", () => {
    expect(splitCommands(`a "b; c" 'd && e' | f`)).toEqual([["a", "b; c", "d && e"], ["f"]]);
});

describe("as a hook", () => {
    const run = (command: string, script = GUARD) =>
        execFileSync("node", [script], {
            encoding: "utf8",
            input: JSON.stringify({ cwd: "/", tool_name: "Bash", tool_input: { command } }),
        });

    test("asks in a plugin folder behind a symlink", () => {
        const folder = mkdtempSync(join(tmpdir(), "factory-link-"));
        try {
            const linkedPlugin = join(folder, "plugin");
            symlinkSync(fileURLToPath(new URL("../plugin", import.meta.url)), linkedPlugin);
            const script = join(linkedPlugin, "hooks/guard.mjs");
            expect(run("gh release create v1", script)).toContain('"ask"');
        } finally {
            rmSync(folder, { recursive: true, force: true });
        }
    });

    test("answers with ask and the reason", () => {
        expect(JSON.parse(run("gh release create v1")).hookSpecificOutput).toMatchObject({
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: expect.stringContaining("publishes a release"),
        });
    });

    test("says nothing about other commands", () => {
        expect(run("ls")).toBe("");
    });
});
