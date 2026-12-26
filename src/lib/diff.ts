export type DiffLineKind = "added" | "removed" | "same" | "place";

export interface DiffLine {
    kind: DiffLineKind;
    /** With the sign in front, as git writes it. */
    text: string;
}

export interface DiffFile {
    path: string;
    change: "new" | "deleted" | "changed";
    lines: DiffLine[];
}

const FILE_START = "diff --git ";
const KINDS_BY_SIGN: Record<string, DiffLineKind> = { "+": "added", "-": "removed", "@": "place" };

/** Reads the output of `git diff` without renames. */
export function parseDiff(diff: string): DiffFile[] {
    const files: DiffFile[] = [];
    let isInHeader = false;
    for (const line of diff.replace(/\n$/, "").split("\n")) {
        const file = files.at(-1);
        // Every line of a file starts with a sign or a space, so this can't come from its content.
        if (line.startsWith(FILE_START)) {
            files.push({ path: pathIn(line), change: "changed", lines: [] });
            isInHeader = true;
        } else if (file && isInHeader && !line.startsWith("@@")) {
            readHeader(file, line);
        } else if (file) {
            isInHeader = false;
            file.lines.push({ kind: KINDS_BY_SIGN[line.charAt(0)] ?? "same", text: line });
        }
    }
    return files;
}

/** Without renames, the line is `diff --git a/<path> b/<path>`, so the path is half of it. */
function pathIn(line: string): string {
    const paths = line.slice(FILE_START.length);
    return paths.slice("a/".length, (paths.length - 1) / 2);
}

function readHeader(file: DiffFile, line: string): void {
    if (line.startsWith("new file")) file.change = "new";
    else if (line.startsWith("deleted file")) file.change = "deleted";
    else if (line.startsWith("Binary files")) file.lines.push({ kind: "place", text: line });
}
