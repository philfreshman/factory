import { normalize } from "node:path/posix";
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

/** The paths below `.claude/` that a text names, without globs, placeholders and folders. */
export function findPaths(text: string): string[] {
    const paths = [...text.matchAll(PATH)]
        .filter((match) => isInRepository(text, match.index))
        .map((match) => cleanPath(match[0]))
        .filter((path) => !PLACEHOLDER.test(path) && !path.endsWith("/"))
        .map((path) => normalize(path))
        .filter((path) => path.startsWith(`${CLAUDE_FOLDER}/`));
    return [...new Set(paths)];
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
