// Asks the human before a command that only they decide on: releasing, starting a workflow, and
// deleting a repository, changing its settings or going around them. It catches mistakes, and a
// command can be written so that it slips through, so protect the branches on GitHub as well. If Jev
// is turned on, it takes a second look at commands that these rules let through.

import { answer, isStartedDirectly, readInput } from "./io.mjs";
import { askJev, jevMode, logAnswer } from "./jev.mjs";

const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

const SHELLS = new Set(["bash", "sh", "zsh"]);
/** Words that may stand in front of the program. */
const PREFIXES = new Set(
    "env command sudo exec time timeout if then elif else while until do { !".split(" "),
);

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

/** The whole run waits at a prompt, so Jev has to be sure. A first guess, to be tuned with the log. */
const ASK_FROM = 0.9;
/** Most commands have none of these words, so they stay on this computer and cost no time. */
const LIVE_HINT =
    /deploy|release|publish|\bdocker (?:\w+ )?push\b|\bgit push\b[^\n;&|]*(?:--tags|--follow-tags|refs\/tags\/| tag | v?\d+\.\d)|\b(?:curl|kubectl|helm|terraform|pulumi|wrangler|vercel|netlify|heroku|flyctl|firebase|gcloud|aws)\b/i;

/**
 * Whether the heredoc after this text holds commands, as in `bash <<EOF` or `ssh host <<EOF`.
 * @param {string} before
 */
function isReadByShell(before) {
    const [program = ""] = fromProgram(splitCommands(before).at(-1) ?? []);
    return program === "ssh" || SHELLS.has(program);
}

/**
 * What Jev gets to see of a command, or undefined if nothing in it hints at something going live.
 * @param {string} command
 */
export function textForSecondLook(command) {
    const text = command.replaceAll(HEREDOC, (heredoc, _quote, _end, restOfLine, start) =>
        isReadByShell(command.slice(0, start)) ? heredoc : restOfLine,
    );
    return LIVE_HINT.test(text) ? text : undefined;
}

/**
 * Asks Jev about a command that the fixed rules let through. It can only add a question to the human.
 * @param {string} command
 * @param {import("./io.mjs").HookInput} input
 * @returns {Promise<string | undefined>}
 */
async function secondLook(command, input) {
    const mode = jevMode();
    const text = mode === "off" ? undefined : textForSecondLook(command);
    if (!text) return undefined;
    const probabilities = await askJev(text, {
        live: {
            instructions:
                "Does running this command publish, release or deploy something, or change a live system?",
            criteria: {
                true: "It publishes a package or a release, deploys, or changes something that runs in production.",
                false: "It only reads, searches, builds or tests, or changes files on this computer.",
            },
        },
    });
    const probability = probabilities?.live ?? 0;
    const isLive = probability >= ASK_FROM;
    logAnswer({
        check: "command",
        input,
        probabilities,
        action: isLive ? "ask the human" : "let through",
    });
    return mode === "on" && isLive
        ? `Jev thinks that it releases, deploys or changes a live system (probability ${probability.toFixed(2)}).`
        : undefined;
}

async function main() {
    const input = await readInput();
    const command = input.tool_input?.command ?? "";
    const reason = reasonToAsk(command) ?? (await secondLook(command, input));
    if (!reason) return;
    answer("PreToolUse", {
        permissionDecision: "ask",
        permissionDecisionReason: `${reason} A human decides on this (.claude/rules/factory/human-gates.md).`,
    });
}

if (isStartedDirectly(import.meta.url)) await main();
