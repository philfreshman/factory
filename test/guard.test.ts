import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { reasonToAsk, splitCommands } from "../.claude/hooks/guard.mjs";

const GUARD = fileURLToPath(new URL("../.claude/hooks/guard.mjs", import.meta.url));

const onFeature = () => ({ current: "feat/pause", base: "trunk" });
const onMain = () => ({ current: "main", base: "main" });
/** The folder `other` is on `main`, every other one on a feature branch. */
const onMainInOther = (folder: string) => (folder.endsWith("other") ? onMain() : onFeature());

describe("asks a human", () => {
    test.each([
        "gh pr merge 12 --squash",
        "gh -R owner/repo pr merge 12",
        "gh api -X PUT repos/owner/repo/pulls/12/merge",
        "gh pr ready 12",
        "gh release create v1.0.0",
        "gh repo edit --visibility public",
        "git push --force",
        "git push -f origin feat/pause",
        "git push -uf origin feat/pause",
        "git push --force-with-lease=feat/pause origin feat/pause",
        "git push origin +feat/pause",
        "git push origin main",
        "git push origin HEAD:development",
        "git push origin feat/pause:refs/heads/main",
        "git push origin :main",
        "git push --tags",
        "git push origin v1.2.0",
        "git push origin refs/tags/nightly",
        "git -C ../other push origin main",
        "bun run check && git push origin main",
        "bun run check\ngit push origin main",
        "git push \\\n  origin main",
        'GIT_TRACE=1 git push "origin" "main"',
        "(cd app; git push origin main)",
        "git push origin trunk",
        "git push origin production",
        "git push origin main 2>&1 | tail -5",
        "if bun run check; then git push origin main; fi",
        "{ git push origin main; }",
        "for x in 1 2; do git push origin main; done",
        "time git push origin main",
        "timeout 60 git push origin main",
        "bash -c 'git push origin main'",
        "cat > notes.md <<'EOF'\nText\nEOF\ngit push origin main",
        "git switch main && git push",
        "gh pr review 12 --approve",
        "gh pr review -a 12",
        "gh release edit v1 --draft=false",
        "gh release delete v1",
        "gh workflow run deploy.yml",
    ])("%s", (command) => {
        expect(reasonToAsk(command, onFeature)).toBeTypeOf("string");
    });

    test("a push without a branch, while on a protected one", () => {
        expect(reasonToAsk("git push", onMain)).toContain("main");
        expect(reasonToAsk("git push -u origin HEAD", onMain)).toContain("main");
    });

    test.each(["git push 2>&1", "git push origin 2>&1 | tail -5", "git push origin >/tmp/log"])(
        "%s, while on a protected branch",
        (command) => {
            expect(reasonToAsk(command, onMain)).toContain("main");
        },
    );

    test.each([
        "cd ../other && git push",
        "git -C ../other push",
        "cd .. && git -C other push",
        "cd app && cd /other && git push",
    ])("%s, where a protected branch is checked out", (command) => {
        expect(reasonToAsk(command, onMainInOther)).toContain("main");
    });
});

describe("lets through", () => {
    test.each([
        "git push",
        "git push -u origin feat/pause",
        "git push origin HEAD",
        "git push -o ci.skip origin feat/pause",
        "git push origin main:feat/copy",
        "git fetch origin main",
        "git log origin/main..HEAD",
        "gh pr create --draft --title 'Ready to merge'",
        "gh pr view 12",
        "gh api repos/owner/repo/pulls/12",
        'git commit -m "docs: say when to git push --force; and gh pr merge"',
        "echo git push origin main",
        "git commit -F - <<'EOF'\ndocs: gates\n\ngit push origin main\nEOF",
        "gh pr merge --help",
        "git push --dry-run origin main",
        "gh pr review 12 --comment -b 'Looks good'",
        "gh workflow list",
        "git push origin feat/pause 2>/tmp/main",
    ])("%s", (command) => {
        expect(reasonToAsk(command, onFeature)).toBeUndefined();
    });
});

test("a push of a branch that the same command creates needs nobody", () => {
    const create = "git switch -c feat/pause && git push -u origin HEAD";
    expect(reasonToAsk(create, onMain)).toBeUndefined();
    expect(reasonToAsk(create.replace("switch -c", "checkout -b"), onMain)).toBeUndefined();
});

test("quotes keep separators inside a word", () => {
    expect(splitCommands(`a "b; c" 'd && e' | f`)).toEqual([["a", "b; c", "d && e"], ["f"]]);
});

describe("as a hook", () => {
    const run = (command: string) =>
        execFileSync("node", [GUARD], {
            encoding: "utf8",
            input: JSON.stringify({ cwd: "/", tool_name: "Bash", tool_input: { command } }),
        });

    test("answers with ask and the reason", () => {
        expect(JSON.parse(run("gh pr merge 1")).hookSpecificOutput).toMatchObject({
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: expect.stringContaining("merges a pull request"),
        });
    });

    test("says nothing about other commands", () => {
        expect(run("ls")).toBe("");
    });
});
