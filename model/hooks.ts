import { basename, extname } from "node:path/posix";
import type { Definition, FactoryFile, SettingValue } from "../src/types.ts";
import { leadingComment } from "./leading-comment.ts";
import { findPaths } from "./mentions.ts";
import { HOOKS_FOLDER, SETTINGS_PATH } from "./paths.ts";
import type { FactoryFolder } from "./read-folder.ts";
import { errorText, type Report } from "./report.ts";
import { type Fields, isFields, toOptionalText, toText, toTextList } from "./values.ts";

/** One command in `settings.json`, with the event that runs it. */
interface Registration {
    event: string;
    matcher?: string;
    command: string;
}

export function readHooks(folder: FactoryFolder, report: Report): Definition[] {
    const settingsFile = folder.files.find((file) => file.path === SETTINGS_PATH);
    if (!settingsFile) return [];
    const scripts = groupByScript(findRegistrations(readSettings(settingsFile, report)));
    return [...scripts].flatMap(([path, registrations]) => {
        if (!folder.paths.has(path)) {
            report(
                SETTINGS_PATH,
                `The hook script \`${path}\` doesn't exist. Create it, or remove it from \`hooks\`.`,
            );
            return [];
        }
        const source = folder.files.find((file) => file.path === path)?.content ?? "";
        return [createHook(path, source, registrations)];
    });
}

function readSettings(file: FactoryFile, report: Report): Fields {
    try {
        const settings: unknown = JSON.parse(file.content);
        if (isFields(settings)) return settings;
        report(file.path, "The settings must be a JSON object. Put them between `{` and `}`.");
    } catch (error) {
        report(file.path, `The JSON can't be read. Correct this: ${errorText(error)}`);
    }
    return {};
}

function findRegistrations(settings: Fields): Registration[] {
    if (!isFields(settings.hooks)) return [];
    return Object.entries(settings.hooks).flatMap(([event, groups]) =>
        fieldsIn(groups).flatMap((group) =>
            fieldsIn(group.hooks).map((hook) => ({
                event,
                matcher: toOptionalText(group.matcher),
                command: [toText(hook.command), ...toTextList(hook.args)].join(" "),
            })),
        ),
    );
}

function fieldsIn(value: unknown): Fields[] {
    return Array.isArray(value) ? value.filter(isFields) : [];
}

function groupByScript(registrations: Registration[]): Map<string, Registration[]> {
    const scripts = new Map<string, Registration[]>();
    for (const registration of registrations) {
        for (const path of findScripts(registration.command)) {
            scripts.set(path, [...(scripts.get(path) ?? []), registration]);
        }
    }
    return scripts;
}

function findScripts(command: string): string[] {
    // A shell joins `"$CLAUDE_PROJECT_DIR"/x` to one path, and ends a path at an operator.
    const words = command.replaceAll(/["']/g, "").replaceAll(/[&<>]/g, " ");
    return findPaths(words).filter((path) => path.startsWith(`${HOOKS_FOLDER}/`));
}

function createHook(path: string, source: string, registrations: Registration[]): Definition {
    const name = path.slice(HOOKS_FOLDER.length + 1, path.length - extname(basename(path)).length);
    const settings: Record<string, SettingValue> = {
        event: oneOrAll(registrations.map((registration) => registration.event)),
        command: oneOrAll(registrations.map((registration) => registration.command)),
    };
    const matchers = registrations.flatMap(({ matcher }) => (matcher ? [matcher] : []));
    if (matchers.length > 0) settings.matcher = oneOrAll(matchers);
    return {
        id: `hook:${name}`,
        kind: "hook",
        name,
        description: leadingComment(source),
        path,
        body: source,
        settings,
    };
}

function oneOrAll(values: string[]): SettingValue {
    const [first = "", ...others] = new Set(values);
    return others.length === 0 ? first : [first, ...others];
}
