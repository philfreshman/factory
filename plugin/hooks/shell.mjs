// Takes a shell command apart into its programs and their words, for the hooks that look at commands. It
// knows the usual ways to write one, not all of them.

/** Options of `gh` that can stand in front of its first word, such as in `gh -R owner/repo pr create`. */
export const GH_OPTIONS_WITH_VALUE = new Set(["-R", "--repo", "--hostname"]);

/** Words that may stand in front of the program. */
const PREFIXES = new Set(
    "env command sudo exec time timeout if then elif else while until do { !".split(" "),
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
