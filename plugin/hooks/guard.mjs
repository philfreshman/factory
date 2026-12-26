// Asks the human before a command that only they decide on: merging, releasing, and pushing to a
// protected branch, by force, or with tags. It catches mistakes, and a command can be written so that
// it slips through, so protect the branches on GitHub as well.

import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * @typedef {{ current: string, base: string }} Branches The branch that is checked out, and the
 *     default branch of the repository. Empty if there is none.
 * @typedef {(folder: string) => Branches} BranchesIn
 */

/** Protected in every repository, together with its default branch. */
const PROTECTED_BRANCHES = ["main", "master", "development", "develop", "production"];

const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);
const PUSH_OPTIONS_WITH_VALUE = new Set(["-o", "--push-option", "--receive-pack", "--exec"]);
const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

const SHELLS = new Set(["bash", "sh", "zsh"]);
/** Words that may stand in front of the program. */
const PREFIXES = new Set(
    "env command sudo exec time timeout if then elif else while until do { !".split(" "),
);

/** Words of `gh` commands that a human decides on. */
const GH_GATES = [
    { words: ["pr", "merge"], reason: "It merges a pull request." },
    { words: ["pr", "ready"], reason: "It marks a pull request as ready." },
    { words: ["release", "create"], reason: "It publishes a release." },
    { words: ["release", "edit"], reason: "It changes a release." },
    { words: ["release", "delete"], reason: "It deletes a release." },
    { words: ["workflow", "run"], reason: "It starts a workflow, which may deploy or release." },
    { words: ["repo", "delete"], reason: "It deletes a repository." },
    { words: ["repo", "edit"], reason: "It changes the settings of the repository." },
];

/** The text of a heredoc is data. Keeps the rest of the line that starts it. */
const HEREDOC = /(?<!<)<<-?\s*(["']?)(\w+)\1([^\n]*)\n(?:.*?\n)?\s*\2(?=\n|$)/gs;
const WORD = /(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;&|()<>"'\\])+/s;
const REDIRECT = new RegExp(`(?:\\d+|&)?(?:>>|>\\||>|<)(?:&[\\d-]+|\\s*${WORD.source})`, "s");
const TOKENS = new RegExp(`${REDIRECT.source}|(${WORD.source})|([;&|()\\n])`, "gs");

/**
 * Splits a shell command into simple commands, each a list of words, without redirects and the text
 * of heredocs. Quotes keep words together.
 * @param {string} command
 * @returns {string[][]}
 */
export function splitCommands(command) {
    /** @type {string[][]} */
    const commands = [[]];
    const joined = command.replaceAll(HEREDOC, "$3").replaceAll("\\\n", " ");
    for (const [, word, separator] of joined.matchAll(TOKENS)) {
        if (separator) commands.push([]);
        else if (word) commands.at(-1)?.push(withoutQuotes(word));
    }
    return commands.filter((words) => words.length > 0);
}

/** @param {string} word */
function withoutQuotes(word) {
    return word.replaceAll(/"((?:\\.|[^"\\])*)"|'([^']*)'|\\(.)/gs, (_, double, single, escaped) =>
        double === undefined ? (single ?? escaped) : double.replaceAll(/\\(["\\$`])/g, "$1"),
    );
}

/**
 * The words from the program on, without what may stand in front: `FOO=bar`, `then`, `timeout 60`.
 * @param {string[]} words
 */
function fromProgram(words) {
    const start = words.findIndex(
        (word) => !/^(\w+=|-|\d+[smhd]?$)/.test(word) && !PREFIXES.has(word),
    );
    return start === -1 ? [] : words.slice(start);
}

/**
 * Takes the options out, together with the values of those that have one.
 * @param {string[]} words
 * @param {Set<string>} optionsWithValue
 */
function withoutOptions(words, optionsWithValue) {
    return words.filter(
        (word, index) => !word.startsWith("-") && !optionsWithValue.has(words[index - 1] ?? ""),
    );
}

/** @param {string[]} words */
function isForced(words) {
    return words.some(
        (word) => word.startsWith("--force") || word === "--mirror" || /^-[a-zA-Z]*f/.test(word),
    );
}

/**
 * The branch or tag that a refspec such as `HEAD:main` or `+feat/x` writes to.
 * @param {string} refspec
 * @param {Branches} branches
 */
function targetOf(refspec, branches) {
    const target = refspec.replace(/^\+/, "").split(":").at(-1) ?? "";
    return target === "HEAD" || target === "@"
        ? branches.current
        : target.replace(/^refs\/heads\//, "");
}

/**
 * @param {string[]} args words after `git push`
 * @param {() => Branches} getBranches
 */
function reasonForPush(args, getBranches) {
    if (args.includes("--dry-run") || args.includes("-n")) return undefined;
    if (isForced(args)) return "It pushes by force, which can remove commits of others.";
    if (args.some((word) => word === "--tags" || word === "--follow-tags"))
        return "It pushes tags.";
    if (args.some((word) => word === "--all" || word === "--branches"))
        return "It pushes all branches.";

    const [, ...refspecs] = withoutOptions(args, PUSH_OPTIONS_WITH_VALUE);
    if (refspecs.some((refspec) => refspec.startsWith("+"))) return "It pushes by force.";
    if (refspecs.some((refspec) => refspec === "tag" || refspec.includes("refs/tags/")))
        return "It pushes a tag.";
    if (refspecs.some((refspec) => /^v\d/.test(refspec))) return "It pushes a version tag.";

    const branches = getBranches();
    const targets =
        refspecs.length > 0
            ? refspecs.map((refspec) => targetOf(refspec, branches))
            : [branches.current];
    const isProtected = (/** @type {string} */ target) =>
        target !== "" && [...PROTECTED_BRANCHES, branches.base].includes(target);
    const protectedTarget = targets.find(isProtected);
    return protectedTarget && `It pushes to the protected branch ${protectedTarget}.`;
}

/**
 * Finds the subcommand of `git`, what follows it, and the folder of `-C`.
 * @param {string[]} args words after `git`
 */
function parseGit(args) {
    const start = args.findIndex(
        (word, index) =>
            !word.startsWith("-") && !GIT_OPTIONS_WITH_VALUE.has(args[index - 1] ?? ""),
    );
    if (start === -1) return { subcommand: "", rest: [], folder: "" };
    const folderOption = args.slice(0, start).lastIndexOf("-C");
    return {
        subcommand: args[start],
        rest: args.slice(start + 1),
        folder: folderOption === -1 ? "" : (args[folderOption + 1] ?? ""),
    };
}

/**
 * The branch that `git switch` or `git checkout -b` changes to.
 * @param {string | undefined} subcommand
 * @param {string[]} rest
 */
function branchAfter(subcommand, rest) {
    if (subcommand !== "switch" && subcommand !== "checkout") return undefined;
    const create = rest.findIndex((word) => /^-[cCbB]$/.test(word));
    if (create !== -1) return rest[create + 1];
    // `git checkout <word>` may also name a file.
    return subcommand === "switch" ? rest.find((word) => !word.startsWith("-")) : undefined;
}

/** @param {string[]} args words after `gh` */
function reasonForGh(args) {
    if (args.includes("--help")) return undefined;
    const words = withoutOptions(args, GH_OPTIONS_WITH_VALUE);
    if (words[0] === "api" && args.some((word) => /\/pulls\/\d+\/merge$/.test(word)))
        return "It merges a pull request.";
    const isReview = words[0] === "pr" && words[1] === "review";
    if (isReview && args.some((word) => word === "--approve" || word === "-a"))
        return "It approves a pull request.";
    return GH_GATES.find((gate) => gate.words.every((word, index) => words[index] === word))
        ?.reason;
}

/**
 * Why a human decides on this command, or undefined if nobody has to.
 * @param {string} command
 * @param {BranchesIn} branchesIn
 * @param {string} [startFolder]
 * @returns {string | undefined}
 */
export function reasonToAsk(command, branchesIn, startFolder = "") {
    let folder = startFolder;
    /** @type {string | undefined} */
    let switchedTo;
    for (const words of splitCommands(command)) {
        const [program = "", ...args] = fromProgram(words);
        /** @type {string | undefined} */
        let reason;
        if (program === "cd") {
            folder = enter(folder, args[0] ?? "~");
            switchedTo = undefined;
        } else if (program === "git") {
            const git = parseGit(args);
            const branches = () => {
                const found = branchesIn(enter(folder, git.folder));
                return git.folder ? found : { ...found, current: switchedTo ?? found.current };
            };
            if (git.subcommand === "push") reason = reasonForPush(git.rest, branches);
            else if (!git.folder) switchedTo = branchAfter(git.subcommand, git.rest) ?? switchedTo;
        } else if (program === "gh") {
            reason = reasonForGh(args);
        } else if (SHELLS.has(program)) {
            const script = args[args.findIndex((word) => /^-\w*c$/.test(word)) + 1];
            if (script && script !== args[0]) reason = reasonToAsk(script, branchesIn, folder);
        }
        if (reason) return reason;
    }
    return undefined;
}

/**
 * @param {string} from
 * @param {string} folder
 */
function enter(from, folder) {
    if (folder.startsWith("~")) return join(homedir(), folder.slice(1));
    return isAbsolute(folder) ? folder : join(from, folder);
}

/**
 * @param {string} cwd
 * @param {string[]} args
 */
function readGit(cwd, args) {
    try {
        const options = /** @type {const} */ ({ cwd, encoding: "utf8", stdio: "pipe" });
        return execFileSync("git", args, options).trim();
    } catch {
        return "";
    }
}

/** @type {BranchesIn} */
function readBranches(folder) {
    const base = readGit(folder, ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]);
    return {
        current: readGit(folder, ["branch", "--show-current"]),
        base: base.replace(/^origin\//, ""),
    };
}

async function main() {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    const { tool_input: toolInput, cwd } = JSON.parse(input);
    const start = cwd ?? process.cwd();
    const reason = reasonToAsk(toolInput?.command ?? "", (folder) =>
        readBranches(resolve(start, folder)),
    );
    if (!reason) return;
    const answer = {
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: `${reason} A human decides on this (.claude/rules/factory/human-gates.md).`,
        },
    };
    process.stdout.write(JSON.stringify(answer));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
