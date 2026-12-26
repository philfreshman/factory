import { dirname, join, normalize } from "node:path/posix";
import { CLAUDE_FOLDER } from "./paths.ts";

/** What ends a path in a text. */
const SEPARATORS = "\\s`\"'()\\[\\],;|“”‘’—–…";
const PATH = new RegExp(`\\.claude/[^${SEPARATORS}]*`, "g");
const TEXT_BEFORE_PATH = new RegExp(`[^${SEPARATORS}]*$`);
/** Long enough for `${CLAUDE_PROJECT_DIR:-.}/`, and short enough to keep the search fast. */
const MAX_PREFIX_LENGTH = 100;
/** `~/.claude/` and `/home/me/.claude/` are other folders than the one of this repository. */
const REPOSITORY_PREFIX =
    /(?:^|[=:@*_])(?:(?:\.{1,2}\/)*|\$CLAUDE_PROJECT_DIR\/|\$\{CLAUDE_PROJECT_DIR(?::-[^}]*)?\}\/)$/;
/** An anchor, a line number, or a question mark. */
const AFTER_PATH = /[#:?].*$/;
const TRAILING_PUNCTUATION = /[.!*_]+$/;
const PLACEHOLDER = /[<>{}*$\\%]/;
const COMMAND = /`\/([\w-]+)(?:[ \t][^`\n]*)?`/g;

/**
 * A Markdown link such as `[the list](watch-list.md)` or `[code](../../rules/code.md)`. Without dots
 * in front only for Markdown, because `[x](src/x.ts)` is mostly an example of a link to the project.
 */
const RELATIVE_LINK = /\]\((\.{1,2}\/[^)\s#]+|[\w-][\w./-]*\.md)(?:#[^)\s]*)?\)/g;

/**
 * The paths below `.claude/` that the text of `fromPath` names, without globs, placeholders and
 * folders.
 */
export function findPaths(text: string, fromPath?: string): string[] {
    const linked = fromPath === undefined ? [] : findLinkedPaths(text, fromPath);
    return [...new Set([...findFullPaths(text), ...linked])];
}

function findLinkedPaths(text: string, fromPath: string): string[] {
    return (
        [...text.matchAll(RELATIVE_LINK)]
            .flatMap((match) => match[1] ?? [])
            // A path with `.claude/` in it is one from the root.
            .filter((link) => !link.includes(`${CLAUDE_FOLDER}/`) && !PLACEHOLDER.test(link))
            .map((link) => join(dirname(fromPath), cleanPath(link)))
            .filter((path) => path.startsWith(`${CLAUDE_FOLDER}/`) && !path.endsWith("/"))
    );
}

function findFullPaths(text: string): string[] {
    return [...text.matchAll(PATH)]
        .filter((match) => isInRepository(text, match.index))
        .map((match) => cleanPath(match[0]))
        .filter((path) => !PLACEHOLDER.test(path) && !path.endsWith("/"))
        .map((path) => normalize(path))
        .filter((path) => path.startsWith(`${CLAUDE_FOLDER}/`));
}

/** The names of the commands in backticks, such as `deliver` for `/deliver 12`. */
export function findCommands(text: string): string[] {
    return [...new Set([...text.matchAll(COMMAND)].flatMap((match) => match[1] ?? []))];
}

function isInRepository(text: string, pathStart: number): boolean {
    const before = text.slice(Math.max(0, pathStart - MAX_PREFIX_LENGTH), pathStart);
    return REPOSITORY_PREFIX.test(TEXT_BEFORE_PATH.exec(before)?.[0] ?? "");
}

function cleanPath(path: string): string {
    return path.replace(AFTER_PATH, "").replace(TRAILING_PUNCTUATION, "");
}
