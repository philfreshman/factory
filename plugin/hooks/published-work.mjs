// Finds out what a command has published: a push, a pull request, or both. The hook `record-progress`
// writes it into the logbook.

import { execFileSync } from "node:child_process";
import { DELIVERY } from "./blueprint.mjs";
import { fromProgram, GH_OPTIONS_WITH_VALUE, splitCommands, withoutOptions } from "./shell.mjs";

/** @typedef {import("./progress.mjs").LogLine} LogLine */

/**
 * What a command tries to publish.
 * @typedef {{ hasPush: boolean, hasPullRequest: boolean }} Attempt
 */

/** Most commands are neither, and need no closer look. */
const MAY_PUBLISH = /\bpush\b|\bpr\b[^]*\bcreate\b/;
const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c"]);
/** How git writes down a push that arrived, with its time in seconds. */
const PUSH_RECORD = /@\{(\d+)\} update by push/;
const GIT_TIMEOUT_MS = 5000;
const SECOND_MS = 1000;

/**
 * @param {string} command
 * @returns {Attempt | undefined} Undefined for a command that publishes nothing.
 */
export function findAttempt(command) {
    if (!MAY_PUBLISH.test(command)) return undefined;
    const programs = splitCommands(command).map(fromProgram);
    const hasPush = programs.some(
        ([program, ...args]) =>
            program === "git" && withoutOptions(args, GIT_OPTIONS_WITH_VALUE)[0] === "push",
    );
    const hasPullRequest = programs.some(([program, ...args]) => {
        const [topic, action] = withoutOptions(args, GH_OPTIONS_WITH_VALUE);
        return program === "gh" && topic === "pr" && action === "create";
    });
    return hasPush || hasPullRequest ? { hasPush, hasPullRequest } : undefined;
}

/**
 * When the commit of the worktree was pushed, if this delivery did it and it isn't written down yet. Git
 * itself is asked, because `git push -q` prints nothing, and `git push | tail` is green when it failed.
 * @param {string | undefined} cwd
 * @param {LogLine[]} lines The ones of the issue.
 * @returns {Date | undefined}
 */
export function findPush(cwd, lines) {
    const delivery = lines.findLast(({ stage, event }) => stage === DELIVERY && event === "start");
    if (!cwd || !delivery) return undefined;
    const known = lines.findLast(({ event }) => event === "push")?.pushedAt;
    const branches = runGit(
        cwd,
        "for-each-ref",
        "--points-at=HEAD",
        "--format=%(refname)",
        "refs/remotes",
    );
    const pushes = branches
        .flatMap((branch) =>
            runGit(cwd, "log", "-g", "-1", "--date=unix", "--format=%gd %gs", branch),
        )
        .map((entry) => Number(PUSH_RECORD.exec(entry)?.[1] ?? 0) * SECOND_MS);
    const latest = Math.max(0, ...pushes);
    const isNew = latest >= Date.parse(delivery.time) && !(known && latest <= Date.parse(known));
    return isNew ? new Date(latest) : undefined;
}

/**
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string[]} The lines of the answer. None if git can't answer, such as in a folder without a
 * repository.
 */
function runGit(cwd, ...args) {
    try {
        return execFileSync("git", args, {
            cwd,
            encoding: "utf8",
            stdio: ["ignore", "pipe", "ignore"],
            timeout: GIT_TIMEOUT_MS,
        })
            .split("\n")
            .filter(Boolean);
    } catch {
        return [];
    }
}

/**
 * `gh pr create` prints the address on a line of its own. The command as a whole can still be red, when
 * it also looks at checks that aren't done.
 * @param {string} output
 * @param {{ url: string, owner: string, repo: string }} issue
 * @param {LogLine[]} lines The ones of the issue.
 * @returns {string | undefined} Undefined if it is written down already.
 */
export function findNewPullRequest(output, issue, lines) {
    const pr = output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find((line) => line && findPullRequest(line, issue) === line);
    return lines.some((line) => line.pr === pr) ? undefined : pr;
}

/**
 * The first pull request in the repository of the issue that a text names.
 * @param {string} text
 * @param {{ url: string, owner: string, repo: string }} issue
 * @returns {string | undefined}
 */
export function findPullRequest(text, { url, owner, repo }) {
    const start = `${new URL(url).origin}/${owner}/${repo}/pull/`;
    const [, rest] = text.split(start, 2);
    const number = /^\d+/.exec(rest ?? "")?.[0];
    return number && start + number;
}
