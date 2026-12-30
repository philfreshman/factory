// Asks the human before a command that only they decide on: releasing, starting a workflow, and
// deleting a repository, changing its settings or going around them. It catches mistakes, and a command can be written so
// that it slips through, so protect the branches on GitHub as well.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fromProgram, GH_OPTIONS_WITH_VALUE, splitCommands, withoutOptions } from "./shell.mjs";

const SHELLS = new Set(["bash", "sh", "zsh"]);

/** Words of `gh` commands that a human decides on. */
const GH_GATES = [
    { words: ["release", "create"], reason: "It publishes a release." },
    { words: ["release", "edit"], reason: "It changes a release." },
    { words: ["release", "delete"], reason: "It deletes a release." },
    { words: ["workflow", "run"], reason: "It starts a workflow, which may deploy or release." },
    { words: ["repo", "delete"], reason: "It deletes a repository." },
    { words: ["repo", "edit"], reason: "It changes the settings of the repository." },
];

/** Paths of `gh api` that a human decides on when something is written to them. */
const API_GATES = [
    { path: /\/releases(\/|$)/, reason: "It changes a release." },
    { path: /\/(deployments|dispatches)(\/|$)/, reason: "It may deploy or release." },
    { path: /\/(protection|rulesets)(\/|$)/, reason: "It changes the protection of a branch." },
    { path: /^\/?repos\/[^/]+\/[^/]+$/, reason: "It changes or deletes the repository." },
];
/** With one of these, `gh api` sends a POST unless a method is given. */
const API_FIELD = /^(-[fF]|--field|--raw-field|--input)/;
const API_METHOD = /^(?:-X|--method)=?(.*)$/;
const GH_API_OPTIONS_WITH_VALUE = new Set(
    "-X --method -f --raw-field -F --field --input -H --header -q --jq -t --template --hostname --cache -p --preview".split(
        " ",
    ),
);

/** @param {string[]} args words after `gh` */
function reasonForGh(args) {
    if (args.includes("--help")) return undefined;
    if (args[0] === "api") return reasonForApi(args.slice(1));
    const words = withoutOptions(args, GH_OPTIONS_WITH_VALUE);
    if (words[0] === "pr" && words[1] === "merge" && args.includes("--admin"))
        return "It goes around the protection of a branch.";
    return GH_GATES.find((gate) => gate.words.every((word, index) => words[index] === word))
        ?.reason;
}

/** @param {string[]} args words after `gh api` */
function reasonForApi(args) {
    if (!isWrite(args)) return undefined;
    const [path = ""] = withoutOptions(args, GH_API_OPTIONS_WITH_VALUE);
    return API_GATES.find((gate) => gate.path.test(path))?.reason;
}

/** @param {string[]} args words after `gh api` */
function isWrite(args) {
    const option = args.findIndex((word) => API_METHOD.test(word));
    if (option === -1) return args.some((word) => API_FIELD.test(word));
    const method = API_METHOD.exec(args[option] ?? "")?.[1] || args[option + 1];
    return method?.toUpperCase() !== "GET";
}

/**
 * Why a human decides on this command, or undefined if nobody has to.
 * @param {string} command
 * @returns {string | undefined}
 */
export function reasonToAsk(command) {
    for (const words of splitCommands(command)) {
        const [program = "", ...args] = fromProgram(words);
        const reason = program === "gh" ? reasonForGh(args) : reasonForShell(program, args);
        if (reason) return reason;
    }
    return undefined;
}

/**
 * Looks into the script of `bash -c '<script>'`.
 * @param {string} program
 * @param {string[]} args
 * @returns {string | undefined}
 */
function reasonForShell(program, args) {
    if (!SHELLS.has(program)) return undefined;
    const option = args.findIndex((word) => /^-\w*c$/.test(word));
    const script = option === -1 ? undefined : args[option + 1];
    return script && reasonToAsk(script);
}

async function main() {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    const reason = reasonToAsk(JSON.parse(input).tool_input?.command ?? "");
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

/**
 * Whether Node.js was started with this file, and not a test that imports it. Node.js resolves symlinks
 * in the URL of a module but not in `argv`, so without `realpathSync` the guard would do nothing in a
 * linked folder, without an error.
 */
function isStartedDirectly() {
    const script = process.argv[1];
    return (
        script !== undefined &&
        realpathSync(script) === realpathSync(fileURLToPath(import.meta.url))
    );
}

if (isStartedDirectly()) await main();
