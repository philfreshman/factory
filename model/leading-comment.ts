const SHEBANG = /^#!.*(?:\r?\n|$)/;
const BLOCK_COMMENT = /^\/\*+([\s\S]*?)\*+\//;
const LINE_COMMENTS = /^(?:(?:\/\/|#).*(?:\r?\n|$))+/;
const BLOCK_LINE_PREFIX = /^\s*\*?\s?/;
const LINE_PREFIX = /^(?:\/\/+|#+)/;
/** Notes for a tool, not for a person. */
const TOOL_NOTE = /^(?:@ts-|eslint-|oxlint-|shellcheck )/;

/** The comment at the top of a script as one line of text. */
export function leadingComment(source: string): string {
    const code = source.replace(SHEBANG, "").trimStart();
    const block = BLOCK_COMMENT.exec(code)?.[1];
    if (block !== undefined) return joinLines(block, BLOCK_LINE_PREFIX);
    return joinLines(LINE_COMMENTS.exec(code)?.[0] ?? "", LINE_PREFIX);
}

function joinLines(comment: string, prefix: RegExp): string {
    return comment
        .split("\n")
        .map((line) => line.replace(prefix, "").trim())
        .filter((line) => line && !TOOL_NOTE.test(line))
        .join(" ");
}
