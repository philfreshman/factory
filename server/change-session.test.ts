// @vitest-environment node
import { existsSync } from "node:fs";
import { readFile, symlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { createRepository, writeInto } from "../model/temporary-factory.ts";
import type { ChangeRequest } from "../src/change-types.ts";
import { createChangeSession } from "./change-session.ts";
import { DENIED_TOOLS } from "./claude-process.ts";
import {
    commitAll,
    createGitRepository,
    git,
    installFakeClaude,
    SESSION_ID,
    stateOf,
    untilStatus,
} from "./testing.ts";

const RULE = "plugin/rules/a.md";
const OLD_RULE = "plugin/rules/old.md";
const NEW_RULE = "plugin/rules/new/ä *.md";
const PROJECT = {
    [RULE]: "# A\n",
    [OLD_RULE]: "# Old\n",
    "notes.md": "Mine\n",
    ".gitignore": "ignored\n",
};

const CHANGE_FILES = `
fs.writeFileSync("${RULE}", "# Changed\\n");
fs.rmSync("${OLD_RULE}");
fs.mkdirSync("plugin/rules/new");
fs.writeFileSync("${NEW_RULE}", "# New\\n");
answer("Done.");
result("Done.");
`;
const WAIT_FOR_SIGNAL = `
answer("Working");
fs.writeFileSync("${RULE}", "# Half\\n");
setInterval(() => {}, 1000);
`;

const ask = (request: string): ChangeRequest => ({
    request,
    model: "claude-opus-5-6",
    effort: "high",
});
const statusOf = (root: string) => git(root, "status", "--porcelain");
const readRule = (root: string) => readFile(join(root, RULE), "utf8");

async function review(claude: string, files = PROJECT) {
    const fake = await installFakeClaude(claude);
    const root = await createGitRepository(files);
    const session = createChangeSession(root);
    await session.start(ask("Change it"));
    const state = await untilStatus(session, "review");
    return { fake, root, session, state };
}

it("starts Claude Code with the skill, and allows only edits of the factory", async () => {
    const { fake, state } = await review(`result("Done.");`);
    expect(await fake.readArguments()).toEqual([
        "-p",
        "/change-factory Change it",
        "--model",
        "claude-opus-5-6",
        "--effort",
        "high",
        "--output-format",
        "stream-json",
        "--verbose",
        "--permission-mode",
        "dontAsk",
        "--allowedTools",
        "Edit(/plugin/**)",
        "Edit(/test/**)",
        "Bash(bun run check:factory)",
        "--disallowedTools",
        ...DENIED_TOOLS,
        "--append-system-prompt",
        expect.stringContaining("Leave the edits uncommitted"),
    ]);
    expect(state.entries).toEqual([
        { kind: "request", text: "Change it" },
        { kind: "answer", text: "Done." },
    ]);
});

it("shows changed, deleted and new files, and leaves what is staged alone", async () => {
    const { root, state } = await review(CHANGE_FILES);
    expect(state.diff).toContain("+# Changed");
    expect(state.diff).toContain("-# Old");
    expect(state.diff).toContain(`diff --git a/${NEW_RULE} b/${NEW_RULE}\nnew file mode`);
    expect(state.entries.filter(({ kind }) => kind === "answer")).toHaveLength(1);
    expect(git(root, "diff", "--cached")).toBe("");
});

it("goes on with the same session, and compares with the first start", async () => {
    const { fake, session } = await review(`
        fs.appendFileSync("${RULE}", args.includes("--resume") ? "Second\\n" : "First\\n");
        result("Done.");
    `);
    await session.start(ask("--more"));
    const state = await untilStatus(session, "review");

    const args = await fake.readArguments();
    expect(args[1]).toBe("/change-factory --more");
    expect(args.slice(-2)).toEqual(["--resume", SESSION_ID]);
    expect(state.diff).toContain("+First\n+Second");
    expect(state.entries.map(({ kind }) => kind)).toEqual([
        "request",
        "answer",
        "request",
        "answer",
    ]);
});

it("keeps the change without a commit", async () => {
    const { root, session } = await review(CHANGE_FILES);
    session.keep();
    expect(stateOf(session)).toEqual({ status: "idle", entries: [], diff: "", outcome: "kept" });
    expect(await readRule(root)).toBe("# Changed\n");

    await expect(session.start(ask("Next"))).rejects.toThrow("There are uncommitted changes");
    commitAll(root);
    await session.start(ask("Next"));
    expect((await untilStatus(session, "review")).outcome).toBeUndefined();
});

it("discards only what Claude Code changed", async () => {
    const { root, session } = await review(CHANGE_FILES);
    await writeInto(root, "notes.md", "Mine, changed\n");
    await writeInto(root, "plugin/rules/mine.md", "New\n");
    await writeInto(root, "ignored", "Secret\n");
    await session.discard();

    expect(stateOf(session).outcome).toBe("discarded");
    expect(statusOf(root)).toBe(" M notes.md\n?? plugin/rules/mine.md\n");
    expect(existsSync(join(root, "ignored"))).toBe(true);
    expect(existsSync(join(root, "plugin/rules/new"))).toBe(false);
});

it.each([
    ["changed the same file", (root: string) => writeInto(root, RULE, "# Mine\n")],
    [
        "put a folder where a file was",
        (root: string) => writeInto(root, `${OLD_RULE}/b.md`, "Mine\n"),
    ],
])("doesn't discard when the person %s", async (_name, edit) => {
    const { root, session } = await review(CHANGE_FILES);
    await edit(root);
    const statusBefore = statusOf(root);
    await expect(session.discard()).rejects.toThrow("a discard would destroy that");
    expect(statusOf(root)).toBe(statusBefore);
    expect(stateOf(session).status).toBe("review");
});

it("doesn't discard after a commit", async () => {
    const { root, session } = await review(CHANGE_FILES);
    commitAll(root);
    await expect(session.discard()).rejects.toThrow("The commit or the branch changed");
    expect(await readRule(root)).toBe("# Changed\n");
});

it("doesn't discard on another branch, also when its commit is the same", async () => {
    const { root, session } = await review(`
        require("node:child_process").execFileSync("git", ["switch", "--quiet", "--create", "other"]);
        ${CHANGE_FILES}
    `);
    await expect(session.discard()).rejects.toThrow("The commit or the branch changed");
    expect(await readRule(root)).toBe("# Changed\n");
});

it("doesn't go on when the person changed a file since", async () => {
    const { root, session } = await review(CHANGE_FILES);
    await writeInto(root, "notes.md", "Mine, changed\n");
    await expect(session.start(ask("More"))).rejects.toThrow(
        "Files changed after Claude Code stopped",
    );
});

it("doesn't start while files of the person aren't committed", async () => {
    const fake = await installFakeClaude("");
    const root = await createGitRepository(PROJECT);
    await writeInto(root, "new.md", "Mine\n");
    const session = createChangeSession(root);
    await expect(session.start(ask("Change it"))).rejects.toThrow(
        /There are uncommitted changes.*: `new.md`$/,
    );
    expect(stateOf(session).status).toBe("idle");
    await expect(fake.readArguments()).rejects.toThrow("ENOENT");
});

it("allows one run at a time, and shows what a cancelled one left", async () => {
    await installFakeClaude(WAIT_FOR_SIGNAL);
    const root = await createGitRepository(PROJECT);
    const session = createChangeSession(root);
    const first = session.start(ask("Change it"));
    await expect(session.start(ask("Another"))).rejects.toThrow("already works");
    await first;
    await expect(session.start(ask("Another"))).rejects.toThrow("already works");
    expect(() => session.keep()).toThrow("no change to decide");
    await expect(session.discard()).rejects.toThrow("no change to decide");

    await vi.waitFor(async () => expect(await readRule(root)).toBe("# Half\n"), 5000);
    session.cancel();
    const state = await untilStatus(session, "review");
    expect(state.entries.at(-1)).toEqual({ kind: "problem", text: "You cancelled this." });
    expect(state.diff).toContain("+# Half");
    expect(() => session.cancel()).toThrow("doesn't work on a change");
    await session.discard();
    expect(statusOf(root)).toBe("");
});

it("says once what failed, also when the subtype is success", async () => {
    const { state } = await review(`answer("Overloaded"); result("Overloaded", true);`);
    expect(state.entries.slice(1)).toEqual([
        { kind: "problem", text: "Claude Code failed: Overloaded" },
    ]);
});

it("says how to sign in", async () => {
    const text = "Not logged in · Please run /login";
    const { state } = await review(`answer("${text}"); result("${text}", true);`);
    expect(state.entries.slice(1)).toEqual([
        { kind: "problem", text: expect.stringContaining("isn't signed in") },
    ]);
});

it("shows the output for errors when there is no result", async () => {
    const { state } = await review(`console.error("Bad option"); process.exitCode = 1;`);
    expect(state.entries.at(-1)?.text).toBe("Claude Code failed: Bad option");
});

it("says how to get Claude Code when it is missing", async () => {
    const root = await createGitRepository(PROJECT);
    // Only git is left in the PATH.
    const folder = await createRepository({});
    await symlink(join(git(root, "--exec-path").trim(), "git"), join(folder, "git"));
    vi.stubEnv("PATH", folder);
    try {
        const session = createChangeSession(root);
        await session.start(ask("Change it"));
        const state = await untilStatus(session, "review");
        expect(state.entries.at(-1)?.text).toContain("Claude Code wasn't found");
    } finally {
        vi.unstubAllEnvs();
    }
});

it("can go on after a start that failed at once", async () => {
    await installFakeClaude(`result("Done.");`);
    const session = createChangeSession(await createGitRepository(PROJECT));
    // No program can get this character in an argument.
    await session.start(ask("a\0b"));
    const failed = await untilStatus(session, "review");
    expect(failed.entries.at(-1)?.text).toContain("Claude Code didn't start");

    await session.start(ask("Change it"));
    const state = await untilStatus(session, "review");
    expect(state.entries.at(-1)).toEqual({ kind: "answer", text: "Done." });
});

it("reads events that arrive in pieces, with any character", async () => {
    const { state } = await review(`
        const bytes = Buffer.from(JSON.stringify({ type: "result", is_error: false, result: "ä\\u2028b" }) + "\\n");
        const middle = bytes.indexOf(0xc3) + 1;
        process.stdout.write(bytes.subarray(0, middle));
        setTimeout(() => process.stdout.write(bytes.subarray(middle)), 50);
    `);
    expect(state.entries.at(-1)).toEqual({ kind: "answer", text: "ä\u2028b" });
});

it("restores a file that Claude Code replaced by a folder", async () => {
    const { root, session } = await review(`
        fs.rmSync("${RULE}");
        fs.mkdirSync("${RULE}");
        fs.writeFileSync("${RULE}/b.md", "B");
        result("Done.");
    `);
    await session.discard();
    expect(statusOf(root)).toBe("");
    expect(await readRule(root)).toBe("# A\n");
});
