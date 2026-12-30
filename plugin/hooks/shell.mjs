// Takes a shell command apart into its programs and their words, for the hooks that look at commands. It
// knows the usual ways to write one, not all of them.

/** Options of `gh` that can stand in front of its first word, such as in `gh -R owner/repo pr create`. */
export const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

const SHELLS = new Set(["bash", "sh", "zsh"]);
/** Words that may stand in front of the program. */
const PREFIXES = new Set(
    "env command sudo exec time timeout if then elif else while until do { !".split(" "),
);

/** The text of a heredoc is data. Keeps the rest of the line that starts it. */
const HEREDOC = /(?<!<)<<-?\s*(["']?)(\w+)\1([^\n]*)\n(?:.*?\n)?\s*\2(?=\n|$)/gs;
const WORD = /(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s;&|()<>"'\\])+/s;
const REDIRECT = new RegExp(`(?:\\d+|&)?(?:>>|>\\||>|<)(?:&[\\d-]+|\\s*${WORD.source})`, "s");
const TOKENS = new RegExp(`${REDIRECT.source}|(${WORD.source})|([;&|()\\n])`, "gs");
/** Single quotes and a backslash keep the shell from running a `$(…)`, double quotes don't. */
const QUOTED = /'[^']*'|\\.|"((?:\\.|[^"\\])*)"/gs;
/** Up to the next bracket, which is enough to see the program and its first words. */
const SUBSTITUTION = /\\.|\$\(((?:(?!\$\()[^()])*)/gs;

/**
 * The programs that a shell command runs, each with its words, also the ones in the script of
 * `bash -c '<script>'`.
 * @param {string} command
 * @returns {string[][]}
 */
export function listPrograms(command) {
    return splitCommands(command).flatMap((words) => {
        const program = fromProgram(words);
        const script = findScript(program);
        return script ? listPrograms(script) : [program];
    });
}

/**
 * @param {string[]} words
 * @returns {string | undefined}
 */
function findScript([program = "", ...args]) {
    if (!SHELLS.has(program)) return undefined;
    const option = args.findIndex((word) => /^-\w*c$/.test(word));
    return option === -1 ? undefined : args[option + 1];
}

/**
 * Splits a shell command into simple commands, each a list of words, without redirects and the text
 * of heredocs. Quotes keep words together. What a `$(…)` in double quotes runs comes before its command.
 * @param {string} command
 * @returns {string[][]}
 */
export function splitCommands(command) {
    /** @type {string[][]} */
    const commands = [[]];
    const joined = command.replaceAll(HEREDOC, "$3").replaceAll("\\\n", " ");
    for (const [, word, separator] of joined.matchAll(TOKENS)) {
        if (separator) commands.push([]);
        else if (word) {
            commands.splice(-1, 0, ...findSubstitutions(word).flatMap(splitCommands));
            commands.at(-1)?.push(withoutQuotes(word));
        }
    }
    return commands.filter((words) => words.length > 0);
}

/**
 * @param {string} word
 * @returns {string[]} The commands of each `$(…)` in double quotes. Without quotes, the brackets split them.
 */
function findSubstitutions(word) {
    return [...word.matchAll(QUOTED)]
        .flatMap(([, text = ""]) => [...text.matchAll(SUBSTITUTION)])
        .flatMap(([, script]) => script ?? []);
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
export function fromProgram(words) {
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
export function withoutOptions(words, optionsWithValue) {
    return words.filter(
        (word, index) => !word.startsWith("-") && !optionsWithValue.has(words[index - 1] ?? ""),
    );
}
