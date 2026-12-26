import { parse } from "yaml";
import type { FactoryFile } from "../src/types.ts";
import { errorText, type Report } from "./report.ts";
import { type Fields, isFields } from "./values.ts";

export interface MarkdownFile {
    fields: Fields;
    body: string;
    /** False if the frontmatter is broken. Its fields are then unknown, not missing. */
    isReadable: boolean;
}

const FRONTMATTER = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;
const FRONTMATTER_FIRST_LINE = 2;
const LEADING_BLANK_LINES = /^(?:[ \t]*\r?\n)+/;

export function readMarkdown(file: FactoryFile, report: Report): MarkdownFile {
    const match = FRONTMATTER.exec(file.content);
    if (!match) return { fields: {}, body: file.content, isReadable: true };
    const fields = readYamlFields(file.path, match[1] ?? "", report, FRONTMATTER_FIRST_LINE);
    return {
        fields: fields ?? {},
        body: file.content.slice(match[0].length).replace(LEADING_BLANK_LINES, ""),
        isReadable: fields !== undefined,
    };
}

/** The keys and values of a YAML text, or `undefined` after a report if there are none to read. */
export function readYamlFields(
    path: string,
    text: string,
    report: Report,
    firstLine = 1,
): Fields | undefined {
    try {
        const value: unknown = parse(startAtLine(text, firstLine), { logLevel: "error" });
        if (value === null || value === undefined) return {};
        if (isFields(value)) return value;
        report(path, "The YAML must be a list of keys with values, such as `name: triage`.");
    } catch (error) {
        report(path, `The YAML can't be read. Correct this: ${firstLineOf(errorText(error))}`);
    }
    return undefined;
}

/** Blank lines in front make the line numbers in error messages match the file. */
function startAtLine(text: string, firstLine: number): string {
    return "\n".repeat(firstLine - 1) + text;
}

/** The lines after the first one repeat the source code. */
function firstLineOf(message: string): string {
    return (message.split("\n")[0] ?? "").replace(/:$/, "");
}
