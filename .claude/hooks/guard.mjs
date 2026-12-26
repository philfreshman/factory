// Asks the human before a command that only they decide on: merging, releasing, and pushing to a
// protected branch, by force, or with tags. It catches mistakes, and a command can be written so that
// it slips through, so protect the branches on GitHub as well.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const PROTECTED_BRANCHES = new Set(["main", "master", "development", "develop"]);

const GIT_OPTIONS_WITH_VALUE = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace"]);
const PUSH_OPTIONS_WITH_VALUE = new Set(["-o", "--push-option", "--receive-pack", "--exec"]);
const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

/** Words of `gh` commands that a human decides on. */
const GH_GATES = [
    { words: ["pr", "merge"], reason: "It merges a pull request." },
    { words: ["pr", "ready"], reason: "It marks a pull request as ready." },
    { words: ["release", "create"], reason: "It publishes a release." },
    { words: ["repo", "delete"], reason: "It deletes a repository." },
    { words: ["repo", "edit"], reason: "It changes the settings of the repository." },
];

/**
 * Splits a shell command into simple commands, each a list of words. Quotes keep words together.
 * @param {string} command
 * @returns {string[][]}
 */
export function splitCommands(command) {
    /** @type {string[][]} */
    const commands = [[]];
    const joined = command.replaceAll("\\\n", " ");
    const pattern = /((?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;&|()"'\\])+)|([;&|()\n])/gs;
    for (const [, word, separator] of joined.matchAll(pattern)) {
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
 * The words from the program on, without `FOO=bar`, `env`, `command` and `sudo` in front.
 * @param {string[]} words
 */
function fromProgram(words) {
    const start = words.findIndex(
        (word) => !/^\w+=/.test(word) && !["env", "command", "sudo", "exec"].includes(word),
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
 * @param {() => string} currentBranch
 */
function targetOf(refspec, currentBranch) {
    const target = refspec.replace(/^\+/, "").split(":").at(-1) ?? "";
    return target === "HEAD" || target === "@"
        ? currentBranch()
        : target.replace(/^refs\/heads\//, "");
}

/**
 * @param {string[]} args words after `git push`
 * @param {() => string} currentBranch
 */
function reasonForPush(args, currentBranch) {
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

    const targets =
        refspecs.length > 0
            ? refspecs.map((refspec) => targetOf(refspec, currentBranch))
            : [currentBranch()];
    const protectedTarget = targets.find((target) => PROTECTED_BRANCHES.has(target));
    return protectedTarget && `It pushes to the protected branch ${protectedTarget}.`;
}

/**
 * @param {string[]} args words after `git`
 * @param {() => string} currentBranch
 */
function reasonForGit(args, currentBranch) {
    const push = args.findIndex(
        (word, index) =>
            !word.startsWith("-") && !GIT_OPTIONS_WITH_VALUE.has(args[index - 1] ?? ""),
    );
    return args[push] === "push" ? reasonForPush(args.slice(push + 1), currentBranch) : undefined;
}

/** @param {string[]} args words after `gh` */
function reasonForGh(args) {
    const words = withoutOptions(args, GH_OPTIONS_WITH_VALUE);
    if (words[0] === "api" && args.some((word) => /\/pulls\/\d+\/merge$/.test(word)))
        return "It merges a pull request.";
    return GH_GATES.find((gate) => gate.words.every((word, index) => words[index] === word))
        ?.reason;
}

/**
 * Why a human decides on this command, or undefined if nobody has to.
 * @param {string} command
 * @param {() => string} currentBranch
 * @returns {string | undefined}
 */
export function reasonToAsk(command, currentBranch) {
    for (const words of splitCommands(command)) {
        const [program, ...args] = fromProgram(words);
        const reason =
            (program === "git" && reasonForGit(args, currentBranch)) ||
            (program === "gh" && reasonForGh(args));
        if (reason) return reason;
    }
    return undefined;
}

/** @param {string} cwd */
function branchIn(cwd) {
    try {
        return execFileSync("git", ["branch", "--show-current"], { cwd, encoding: "utf8" }).trim();
    } catch {
        return "";
    }
}

async function main() {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    const { tool_input: toolInput, cwd } = JSON.parse(input);
    const reason = reasonToAsk(toolInput?.command ?? "", () => branchIn(cwd ?? process.cwd()));
    if (!reason) return;
    const answer = {
        hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "ask",
            permissionDecisionReason: `${reason} A human decides on this (.claude/rules/human-gates.md).`,
        },
    };
    process.stdout.write(JSON.stringify(answer));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
