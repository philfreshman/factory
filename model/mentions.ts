import { dirname, join, normalize } from "node:path/posix";
import {
    INSTALLED_RULES_FOLDER,
    PLUGIN_FOLDER,
    PLUGIN_NAME,
    toRepositoryPath,
} from "../src/plugin-names.ts";

/** What ends a path in a text. */
const SEPARATORS = "\\s`\"'()\\[\\],;|“”‘’—–…";
/** Group 1 is there for a path in the folder of the plugin, and missing for one in the project. */
const PATH = new RegExp(
    `(?:(\\$\\{?CLAUDE_PLUGIN_ROOT\\}?)|${INSTALLED_RULES_FOLDER.replaceAll(".", "\\.")})/[^${SEPARATORS}]*`,
    "g",
);
const TEXT_BEFORE_PATH = new RegExp(`[^${SEPARATORS}]*$`);
/** Long enough for `${CLAUDE_PROJECT_DIR:-.}/`, and short enough to keep the search fast. */
const MAX_PREFIX_LENGTH = 100;
/** `~/.claude/` and `/home/me/.claude/` are other folders than the one of the project. */
const PROJECT_PREFIX =
    /(?:^|[=:@*_])(?:(?:\.{1,2}\/)*|\$CLAUDE_PROJECT_DIR\/|\$\{CLAUDE_PROJECT_DIR(?::-[^}]*)?\}\/)$/;
/** An anchor, a line number, or a question mark. */
const AFTER_PATH = /[#:?].*$/;
const TRAILING_PUNCTUATION = /[.!*_]+$/;
const PLACEHOLDER = /[<>{}*$\\%]/;
const COMMAND = new RegExp(`\`/${PLUGIN_NAME}:([\\w-]+)(?:[ \\t][^\`\\n]*)?\``, "g");

/**
 * A Markdown link such as `[the list](watch-list.md)` or `[code](../../rules/code.md)`. Without dots
 * in front only for Markdown, because `[x](src/x.ts)` is mostly an example of a link to the project.
 */
const RELATIVE_LINK = /\]\((\.{1,2}\/[^)\s#]+|[\w-][\w./-]*\.md)(?:#[^)\s]*)?\)/g;

/**
 * The files of the plugin that the text of `fromPath` names, as paths from the root of this
 * repository, without globs, placeholders and folders.
 */
export function findPaths(text: string, fromPath?: string): string[] {
    const linked = fromPath === undefined ? [] : findLinkedPaths(text, fromPath);
    return [...new Set([...findFullPaths(text), ...linked])];
}

function findLinkedPaths(text: string, fromPath: string): string[] {
    return (
        [...text.matchAll(RELATIVE_LINK)]
            .flatMap((match) => match[1] ?? [])
            // This is a path from the root of the project.
            .filter(
                (link) => !link.includes(`${INSTALLED_RULES_FOLDER}/`) && !PLACEHOLDER.test(link),
            )
            .map((link) => join(dirname(fromPath), cleanPath(link)))
            .filter((path) => path.startsWith(`${PLUGIN_FOLDER}/`) && !path.endsWith("/"))
    );
}

function findFullPaths(text: string): string[] {
    return [...text.matchAll(PATH)]
        .filter((match) => match[1] !== undefined || isInProject(text, match.index))
        .map((match) => toRepositoryPath(cleanPath(match[0])))
        .filter((path) => !PLACEHOLDER.test(path) && !path.endsWith("/"))
        .map((path) => normalize(path))
        .filter((path) => path.startsWith(`${PLUGIN_FOLDER}/`));
}

/** The names of the commands in backticks, such as `deliver` for `/factory:deliver 12`. */
export function findCommands(text: string): string[] {
    return [...new Set([...text.matchAll(COMMAND)].flatMap((match) => match[1] ?? []))];
}

function isInProject(text: string, pathStart: number): boolean {
    const before = text.slice(Math.max(0, pathStart - MAX_PREFIX_LENGTH), pathStart);
    return PROJECT_PREFIX.test(TEXT_BEFORE_PATH.exec(before)?.[0] ?? "");
}

function cleanPath(path: string): string {
    return path.replace(AFTER_PATH, "").replace(TRAILING_PUNCTUATION, "");
}
