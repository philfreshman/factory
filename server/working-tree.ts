import { execFile } from "node:child_process";
import { mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { Refusal } from "./refusal.ts";

const execute = promisify(execFile);
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const MAX_LISTED_FILES = 5;
/** Two letters and a space stand in front of each path. */
const STATUS_LENGTH = 3;
/** Settings of the person could change what the app has to read. */
const PLAIN_DIFF = ["--no-ext-diff", "--no-textconv", "--no-color", "--no-renames"];

/** The files of the repository at one moment, new ones too. Files that git ignores are left out. */
export interface Snapshot {
    /** The commit that was checked out. */
    head: string;
    /** Empty when no branch is checked out. */
    branch: string;
    /** The name that git gives to exactly this content. */
    tree: string;
}

type Git = (args: string[], env?: NodeJS.ProcessEnv) => Promise<string>;

function gitIn(root: string): Git {
    return async (args, env = {}) => {
        const { stdout } = await execute("git", args, {
            cwd: root,
            env: { ...process.env, ...env },
            maxBuffer: MAX_OUTPUT_BYTES,
        });
        return stdout;
    };
}

/** The snapshot to compare with later. Refuses if a discard could destroy work of the person. */
export async function takeCleanSnapshot(root: string): Promise<Snapshot> {
    const paths = await uncommittedPaths(root);
    if (paths.length > 0) {
        throw new Refusal(
            `There are uncommitted changes. Commit or stash them first, so that a discard can't destroy them: ${listPaths(paths)}`,
        );
    }
    return takeSnapshot(root);
}

async function uncommittedPaths(root: string): Promise<string[]> {
    const options = ["--porcelain", "-z", "--untracked-files=all", "--no-renames"];
    const lines = (await gitIn(root)(["status", ...options])).split("\0").slice(0, -1);
    return lines.map((line) => line.slice(STATUS_LENGTH));
}

/** Git collects the files in an index of its own, so what the person has staged stays as it is. */
export async function takeSnapshot(root: string): Promise<Snapshot> {
    const git = gitIn(root);
    const folder = await mkdtemp(join(tmpdir(), "factory-index-"));
    const ownIndex = { GIT_INDEX_FILE: join(folder, "index") };
    try {
        const head = (await git(["rev-parse", "HEAD"])).trim();
        const branch = (await git(["branch", "--show-current"])).trim();
        // Starts with the commit, because it can hold files that are ignored by now.
        await git(["read-tree", head], ownIndex);
        await git(["add", "--all", "."], ownIndex);
        return { head, branch, tree: (await git(["write-tree"], ownIndex)).trim() };
    } finally {
        await rm(folder, { recursive: true, force: true });
    }
}

export async function diffBetween(root: string, from: Snapshot, to: Snapshot): Promise<string> {
    const prefixes = ["--src-prefix=a/", "--dst-prefix=b/"];
    return gitIn(root)([
        "-c",
        "core.quotePath=false",
        "diff",
        ...PLAIN_DIFF,
        ...prefixes,
        from.tree,
        to.tree,
    ]);
}

/** Refuses if anything changed after `snapshot`, because that is the work of the person. */
export async function requireUnchanged(root: string, snapshot: Snapshot): Promise<void> {
    const now = await takeSnapshot(root);
    if (!isSamePlace(now, snapshot) || now.tree !== snapshot.tree) {
        throw new Refusal(
            "Files changed after Claude Code stopped. Keep or discard this change before you ask for more.",
        );
    }
}

/** A new branch starts at the same commit, so the commit alone doesn't tell. */
function isSamePlace(a: Snapshot, b: Snapshot): boolean {
    return a.head === b.head && a.branch === b.branch;
}

/**
 * Takes back what changed between the snapshots. Files that only the person changed since then stay.
 * Refuses if the person changed one of the same files, because their edit would be lost.
 */
export async function revert(root: string, from: Snapshot, to: Snapshot): Promise<void> {
    const now = await takeSnapshot(root);
    if (!isSamePlace(now, from)) {
        throw new Refusal(
            "The commit or the branch changed since the start, so the app can't discard this. Undo it with git.",
        );
    }
    const changed = await changedPaths(root, from, to);
    const changedSince = await changedPaths(root, to, now);
    const conflicts = changed
        .map(({ path }) => path)
        .filter((path) => changedSince.some((other) => sharePlace(path, other.path)));
    if (conflicts.length > 0) {
        throw new Refusal(
            `You changed files after Claude Code did, and a discard would destroy that: ${listPaths(conflicts)}. Undo this one with git.`,
        );
    }
    // New files go first: a new folder can stand where a file was.
    for (const { path, isNew } of changed) if (isNew) await deleteFile(root, path);
    await restoreFiles(
        root,
        from,
        changed.filter(({ isNew }) => !isNew).map(({ path }) => path),
    );
}

/** Also true for a file and a folder of the same name, because only one of them can exist. */
function sharePlace(a: string, b: string): boolean {
    return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

interface ChangedPath {
    path: string;
    isNew: boolean;
}

async function changedPaths(root: string, from: Snapshot, to: Snapshot): Promise<ChangedPath[]> {
    const args = ["diff", ...PLAIN_DIFF, "--name-status", "-z", from.tree, to.tree];
    // A letter and a path in turn, each with a zero byte at its end.
    const fields = (await gitIn(root)(args)).split("\0").slice(0, -1);
    return fields.flatMap((status, index) => {
        const path = fields[index + 1];
        return index % 2 === 0 && path !== undefined ? [{ path, isNew: status === "A" }] : [];
    });
}

async function restoreFiles(root: string, from: Snapshot, paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    // Without `--literal-pathspecs`, a `*` in a name would also match other files.
    const restore = ["--literal-pathspecs", "restore", `--source=${from.tree}`, "--worktree"];
    await gitIn(root)([...restore, "--", ...paths]);
}

async function deleteFile(root: string, path: string): Promise<void> {
    await rm(join(root, path), { force: true });
    await deleteEmptyFolders(root, dirname(path));
}

/** Git doesn't know empty folders, so a folder that is empty now came with the new file. */
async function deleteEmptyFolders(root: string, folder: string): Promise<void> {
    if (folder === ".") return;
    try {
        await rmdir(join(root, folder));
    } catch {
        // It holds other files.
        return;
    }
    await deleteEmptyFolders(root, dirname(folder));
}

function listPaths(paths: string[]): string {
    const rest = paths.length - MAX_LISTED_FILES;
    const listed = paths
        .slice(0, MAX_LISTED_FILES)
        .map((path) => `\`${path}\``)
        .join(", ");
    return rest > 0 ? `${listed} and ${rest} more` : listed;
}
