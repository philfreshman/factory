import type { Definition, DefinitionKind, FactoryFile } from "../src/types.ts";
import type { Report } from "./report.ts";
import { toSetting, toText } from "./values.ts";
import { type MarkdownFile, readMarkdown } from "./yaml.ts";

const AGENT_PATH = /^\.claude\/agents\/(?:.+\/)?([^/]+)\.md$/;
const SKILL_PATH = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/;
const RULE_PATH = /^\.claude\/rules\/(.+)\.md$/;
const FENCED_CODE = /^ {0,3}(```+|~~~+)[\s\S]*?(?:^ {0,3}\1|$(?![\s\S]))/gm;
const HEADING = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/m;

/** The fields that a definition shows on their own, not among its settings. */
const OWN_FIELDS = new Set(["name", "description"]);

export function readDefinitions(files: FactoryFile[], report: Report): Definition[] {
    return files.flatMap((file) => {
        const definition =
            readAgent(file, report) ?? readSkill(file, report) ?? readRule(file, report);
        return definition ? [definition] : [];
    });
}

function readAgent(file: FactoryFile, report: Report): Definition | undefined {
    const fileName = AGENT_PATH.exec(file.path)?.[1];
    if (!fileName) return undefined;
    const markdown = readMarkdown(file, report);
    // Claude Code knows an agent by this field, whatever its file is called.
    const name = toText(markdown.fields.name);
    if (markdown.isReadable && name !== fileName) {
        const mistake = name ? `The agent is named \`${name}\`` : "The agent has no name";
        report(file.path, `${mistake}. Write \`name: ${fileName}\` to match its file name.`);
    }
    reportMissingDescription(file, markdown, report);
    return createDefinition("agent", name || fileName, file, markdown);
}

function readSkill(file: FactoryFile, report: Report): Definition | undefined {
    const folderName = SKILL_PATH.exec(file.path)?.[1];
    if (!folderName) return undefined;
    const markdown = readMarkdown(file, report);
    reportMissingDescription(file, markdown, report);
    return createDefinition("skill", folderName, file, markdown);
}

function readRule(file: FactoryFile, report: Report): Definition | undefined {
    const name = RULE_PATH.exec(file.path)?.[1];
    if (!name) return undefined;
    const markdown = readMarkdown(file, report);
    const rule = createDefinition("rule", name, file, markdown);
    return { ...rule, description: firstHeading(markdown.body) };
}

function createDefinition(
    kind: DefinitionKind,
    name: string,
    file: FactoryFile,
    markdown: MarkdownFile,
): Definition {
    const settings = Object.entries(markdown.fields)
        .filter(([key]) => !OWN_FIELDS.has(key))
        .map(([key, value]) => [key, toSetting(value)] as const);
    return {
        id: `${kind}:${name}`,
        kind,
        name,
        description: toText(markdown.fields.description).trim(),
        path: file.path,
        body: markdown.body,
        settings: Object.fromEntries(settings),
    };
}

function reportMissingDescription(file: FactoryFile, markdown: MarkdownFile, report: Report): void {
    if (!markdown.isReadable || toText(markdown.fields.description).trim()) return;
    report(file.path, "The description is missing. Add `description:` and say when to use this.");
}

function firstHeading(body: string): string {
    return HEADING.exec(body.replace(FENCED_CODE, ""))?.[1] ?? "";
}
