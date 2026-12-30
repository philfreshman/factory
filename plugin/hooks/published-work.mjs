// Finds out what a command has published: a push, a pull request, or both. The hook `record-progress`
// writes it into the logbook.

import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { resolve } from "node:path";
import { DELIVERY } from "./blueprint.mjs";
import { GH_OPTIONS_WITH_VALUE, listPrograms, withoutOptions } from "./shell.mjs";

/** @typedef {import("./progress.mjs").LogLine} LogLine */

/**
 * What a command tries to publish, and the folders whose repository can tell whether a push arrived.
 * @typedef {{ pushFolders: string[], hasPullRequest: boolean }} Attempt
 */

/** Most commands are neither, and need no closer look. */
const MAY_PUBLISH = /\bpush\b|\bpr\b[^]*\b(?:create|new)\b/;
/** `gh` knows both words for it. */
const CREATE_ACTIONS = new Set(["create", "new"]);
const FOLDER_OPTION = "-C";
const GIT_OPTIONS_WITH_VALUE = new Set([FOLDER_OPTION, "-c"]);
const HOME_PREFIX = /^~(?=\/|$)/;
/** What git writes down for a push that arrived. */
const PUSH_MESSAGE = "^update by push";
/** The time of such a record, in seconds. */
const RECORD_TIME = /@\{(\d+)\}$/;
const GIT_TIMEOUT_MS = 5000;
const SECOND_MS = 1000;

/**
 * @param {string} command
 * @param {string | undefined} cwd
 * @returns {Attempt | undefined} Undefined for a command that publishes nothing.
 */
export function findAttempt(command, cwd) {
    if (!MAY_PUBLISH.test(command)) return undefined;
    const programs = listPrograms(command);
    const pushFolders = cwd ? findPushFolders(programs, cwd) : [];
    const hasPullRequest = programs.some(([program, ...args]) => {
        const [topic, action = ""] = withoutOptions(args, GH_OPTIONS_WITH_VALUE);
        return program === "gh" && topic === "pr" && CREATE_ACTIONS.has(action);
    });
    return pushFolders.length > 0 || hasPullRequest ? { pushFolders, hasPullRequest } : undefined;
}

/**
 * The folders that the command pushes from. `cwd` is always one of them, because a `cd` can be in a
 * subshell, name a variable, or be done already in the `cwd` that the hook gets.
 * @param {string[][]} programs
 * @param {string} cwd
 * @returns {string[]} Empty if nothing is pushed.
 */
function findPushFolders(programs, cwd) {
    /** @type {Set<string>} */
    const folders = new Set();
    let folder = cwd;
    for (const [program, ...args] of programs) {
        if (program === "cd") folder = enter(folder, args[0]);
        if (program !== "git") continue;
        if (withoutOptions(args, GIT_OPTIONS_WITH_VALUE)[0] !== "push") continue;
        const options = args.slice(0, args.indexOf("push"));
        const named = options.filter((_, index) => options[index - 1] === FOLDER_OPTION);
        folders.add(cwd).add(named.reduce(enter, folder));
    }
    return [...folders];
}

/**
 * @param {string} folder
 * @param {string} [path]
 */
function enter(folder, path = "") {
    return resolve(folder, path.replace(HOME_PREFIX, homedir()));
}

/**
 * When the work of a delivery was pushed last, if that isn't written down yet. Git itself is asked,
 * because `git push -q` prints nothing, and `git push | tail` is green when it failed.
 * @param {string[]} folders
 * @param {LogLine[]} lines The ones of the issue.
 * @returns {Date | undefined}
 */
export function findPush(folders, lines) {
    const delivery = lines.findLast(({ stage, event }) => stage === DELIVERY && event === "start");
    if (!delivery) return undefined;
    const known = lines.findLast(({ event }) => event === "push")?.pushedAt;
    const latest = Math.max(0, ...folders.flatMap(listPushes));
    const isNew = latest >= Date.parse(delivery.time) && !(known && latest <= Date.parse(known));
    return isNew ? new Date(latest) : undefined;
}

/**
 * The pushes of the commits that the worktree is built on. The last one may no longer be its newest
 * commit, when the same command has gone on after the push. The default branch doesn't count: worktrees
 * share these records, so a push to it can be from somebody else.
 * @param {string} folder
 * @returns {number[]} In milliseconds.
 */
function listPushes(folder) {
    const refs = runGit(
        folder,
        "for-each-ref",
        "--merged=HEAD",
        "--format=%(refname) %(symref)",
        "refs/remotes",
    ).map((line) => line.split(" "));
    // Only `origin/HEAD` leads to another branch, the default one.
    const defaults = new Set(refs.map(([, target]) => target).filter(Boolean));
    const branches = refs.flatMap(([name = "", target]) =>
        target || defaults.has(name) ? [] : [name],
    );
    // Without a branch, git would look at the history of HEAD.
    if (branches.length === 0) return [];
    return runGit(
        folder,
        "log",
        "-g",
        `--grep-reflog=${PUSH_MESSAGE}`,
        "--date=unix",
        "--format=%gd",
        ...branches,
    ).map((record) => Number(RECORD_TIME.exec(record)?.[1] ?? 0) * SECOND_MS);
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
