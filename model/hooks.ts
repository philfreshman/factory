import { basename, extname } from "node:path/posix";
import { HOOKS_CONFIG_PATH } from "../src/plugin-names.ts";
import type { Definition, FactoryFile, SettingValue } from "../src/types.ts";
import { leadingComment } from "./leading-comment.ts";
import { findPaths } from "./mentions.ts";
import { HOOKS_FOLDER } from "./paths.ts";
import type { FactoryFolder } from "./read-folder.ts";
import { errorText, type Report } from "./report.ts";
import { type Fields, isFields, toOptionalText, toText, toTextList } from "./values.ts";

/** One command in `hooks.json`, with the event that runs it. */
interface Registration {
    event: string;
    matcher?: string;
    command: string;
}

export function readHooks(folder: FactoryFolder, report: Report): Definition[] {
    const configFile = folder.files.find((file) => file.path === HOOKS_CONFIG_PATH);
    if (!configFile) return [];
    const registrations = findRegistrations(readConfig(configFile, report));
    return [
        ...readScripts(folder, registrations, report),
        ...readCommands(registrations.filter(({ command }) => findScripts(command).length === 0)),
    ];
}

function readScripts(
    folder: FactoryFolder,
    allRegistrations: Registration[],
    report: Report,
): Definition[] {
    return [...groupByScript(allRegistrations)].flatMap(([path, registrations]) => {
        if (!folder.paths.has(path)) {
            report(
                HOOKS_CONFIG_PATH,
                `The hook script \`${path}\` doesn't exist. Create it, or remove it from \`hooks\`.`,
            );
            return [];
        }
        const source = folder.files.find((file) => file.path === path)?.content ?? "";
        return [createHook(path, source, registrations)];
    });
}

/** A command without a script in the factory, such as `npx prettier --check .`. */
function readCommands(registrations: Registration[]): Definition[] {
    const commands = new Set(registrations.map(({ command }) => command).filter(Boolean));
    return [...commands].map((command) => ({
        id: `hook:${command}`,
        kind: "hook",
        name: command,
        description: "",
        path: HOOKS_CONFIG_PATH,
        body: command,
        settings: settingsOf(registrations.filter((other) => other.command === command)),
    }));
}

function readConfig(file: FactoryFile, report: Report): Fields {
    try {
        const config: unknown = JSON.parse(file.content);
        if (isFields(config)) return config;
        report(file.path, "The file must be a JSON object. Put them between `{` and `}`.");
    } catch (error) {
        report(file.path, `The JSON can't be read. Correct this: ${errorText(error)}`);
    }
    return {};
}

function findRegistrations(config: Fields): Registration[] {
    if (!isFields(config.hooks)) return [];
    return Object.entries(config.hooks).flatMap(([event, groups]) =>
        fieldsIn(groups).flatMap((group) =>
            fieldsIn(group.hooks).map((hook) => ({
                event,
                matcher: toOptionalText(group.matcher),
                command: [toText(hook.command ?? hook.prompt), ...toTextList(hook.args)].join(" "),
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
    // A shell joins `"$CLAUDE_PLUGIN_ROOT"/x` to one path, and ends a path at an operator.
    const words = command.replaceAll(/["']/g, "").replaceAll(/[&<>]/g, " ");
    return findPaths(words).filter((path) => path.startsWith(`${HOOKS_FOLDER}/`));
}

function createHook(path: string, source: string, registrations: Registration[]): Definition {
    const name = path.slice(HOOKS_FOLDER.length + 1, path.length - extname(basename(path)).length);
    return {
        id: `hook:${name}`,
        kind: "hook",
        name,
        description: leadingComment(source),
        path,
        body: source,
        settings: settingsOf(registrations),
    };
}

function settingsOf(registrations: Registration[]): Record<string, SettingValue> {
    const settings: Record<string, SettingValue> = {
        event: oneOrAll(registrations.map((registration) => registration.event)),
        command: oneOrAll(registrations.map((registration) => registration.command)),
    };
    const matchers = registrations.flatMap(({ matcher }) => (matcher ? [matcher] : []));
    if (matchers.length > 0) settings.matcher = oneOrAll(matchers);
    return settings;
}

function oneOrAll(values: string[]): SettingValue {
    const [first = "", ...others] = new Set(values);
    return others.length === 0 ? first : [first, ...others];
}
