import { execFileSync } from "node:child_process";
import { chmod, readFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { onTestFinished, vi } from "vitest";
import { createRepository, type Files } from "../model/temporary-factory.ts";
import type { ChangeState, ChangeStatus } from "../src/change-types.ts";
import type { ChangeSession } from "./change-session.ts";

export const SESSION_ID = "session-1";
const ARGUMENTS_FILE = "arguments.json";
/** A run starts a few processes, which takes longer while all tests run at once. */
const WAIT = { timeout: 8000, interval: 20 };
const PERSON = ["-c", "user.name=Test", "-c", "user.email=test@example.com"];
/** Settings of the computer, such as signed commits, stay out of the tests. */
const PLAIN_GIT = { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" };

/** Before the body of each fake: how it speaks, and which files it is asked to change. */
const FAKE_START = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
fs.writeFileSync(__dirname + "/${ARGUMENTS_FILE}", JSON.stringify(args));
const say = (event) => console.log(JSON.stringify({ session_id: "${SESSION_ID}", ...event }));
const answer = (text) => say({ type: "assistant", message: { content: [{ type: "text", text }] } });
const result = (text, isError = false) =>
    say({ type: "result", subtype: "success", is_error: isError, result: text });
`;

export interface FakeClaude {
    /** What the last run was started with. */
    readArguments: () => Promise<string[]>;
}

/** Puts a program with the name `claude` first in the `PATH`. `body` is what it does, in CommonJS. */
export async function installFakeClaude(body: string): Promise<FakeClaude> {
    const folder = await createRepository({ claude: FAKE_START + body });
    await chmod(join(folder, "claude"), 0o755);
    vi.stubEnv("PATH", `${folder}${delimiter}${process.env.PATH}`);
    onTestFinished(() => void vi.unstubAllEnvs());
    return {
        readArguments: async () => JSON.parse(await readFile(join(folder, ARGUMENTS_FILE), "utf8")),
    };
}

/** A repository with these files in its first commit. */
export async function createGitRepository(files: Files): Promise<string> {
    const root = await createRepository(files);
    git(root, "init", "--quiet");
    commitAll(root);
    return root;
}

export function commitAll(root: string): void {
    git(root, "add", "--all");
    git(root, ...PERSON, "commit", "--quiet", "--message", "Test");
}

export function git(root: string, ...args: string[]): string {
    return execFileSync("git", args, {
        cwd: root,
        encoding: "utf8",
        env: { ...process.env, ...PLAIN_GIT },
    });
}

export function stateOf(session: ChangeSession): ChangeState {
    let current: ChangeState | undefined;
    session.watch((state) => {
        current = state;
    })();
    if (!current) throw new Error("A session tells its state at once.");
    return current;
}

export async function untilStatus(
    session: ChangeSession,
    status: ChangeStatus,
): Promise<ChangeState> {
    return vi.waitFor(() => {
        const state = stateOf(session);
        if (state.status !== status) throw new Error(`The status is still ${state.status}.`);
        return state;
    }, WAIT);
}
