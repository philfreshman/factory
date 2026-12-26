import { commandOf } from "@/plugin-names";
import type { Definition, SettingValue } from "@/types";

/** A map, because a key in a file can have a meaning for an object, such as `__proto__`. */
const LABELS = new Map([
    ["model", "Model"],
    ["tools", "Tools"],
    ["allowed-tools", "Tools allowed without asking"],
    ["disallowedTools", "Tools it can't use"],
    ["isolation", "Isolation"],
    ["permissionMode", "Permission mode"],
    ["maxTurns", "Most turns"],
    ["skills", "Skills"],
    ["memory", "Memory"],
    ["color", "Color"],
    ["argument-hint", "Argument"],
    ["disable-model-invocation", "Only a person can start it"],
    ["user-invocable", "A person can start it"],
    ["context", "Context"],
    ["agent", "Agent"],
    ["paths", "Loaded for"],
    ["event", "Event"],
    ["matcher", "Matcher"],
    ["command", "Command"],
    ["timeout", "Timeout in seconds"],
]);

/** Settings that Claude Code reads as a list, and that may be written as `Read, Grep`. */
const LIST_SETTINGS = new Set(["tools", "allowed-tools", "disallowedTools", "skills", "paths"]);

export interface ShownSetting {
    key: string;
    label: string;
    value: string | string[];
}

/** All settings of a definition in words, in the order of its file. */
export function shownSettings(definition: Definition): ShownSetting[] {
    const settings = Object.entries(definition.settings).map(([key, value]) => ({
        key,
        label: LABELS.get(key) ?? key,
        value: shownValue(key, value),
    }));
    return isAlwaysLoaded(definition)
        ? [{ key: "paths", label: "Loaded", value: "Always" }, ...settings]
        : settings;
}

function shownValue(key: string, value: SettingValue): string | string[] {
    if (typeof value === "boolean") {
        return value ? "Yes" : "No";
    }
    return LIST_SETTINGS.has(key) || Array.isArray(value) ? listOf(value) : String(value);
}

function listOf(value: SettingValue | undefined): string[] {
    if (Array.isArray(value)) {
        return value;
    }
    return String(value ?? "")
        .split(COMMA_OUTSIDE_BRACKETS)
        .map((item) => item.trim())
        .filter((item) => item !== "");
}

/** `Bash(git add, git commit), Read` and `**\/*.{ts,tsx}` keep what is in their brackets. */
const COMMA_OUTSIDE_BRACKETS = /,(?![^({]*[)}])/;

function isAlwaysLoaded({ kind, settings }: Definition): boolean {
    return kind === "rule" && listOf(settings.paths).length === 0;
}

/** The few settings worth knowing before opening the definition. */
export function highlightsOf(definition: Definition): string[] {
    switch (definition.kind) {
        case "agent":
            return agentHighlights(definition);
        case "skill":
            return skillHighlights(definition);
        case "rule":
            return isAlwaysLoaded(definition)
                ? ["always loaded"]
                : listOf(definition.settings.paths);
        case "hook":
            return present([definition.settings.event, definition.settings.matcher]);
    }
}

function agentHighlights({ settings }: Definition): string[] {
    const tools = listOf(settings.tools);
    const missingTools = listOf(settings.disallowedTools);
    return present([
        settings.model,
        tools.length > 0 && tools.join(", "),
        missingTools.length > 0 && `without ${missingTools.join(", ")}`,
        settings.isolation === "worktree" && "own worktree",
    ]);
}

function skillHighlights({ name, settings }: Definition): string[] {
    return present([
        settings["user-invocable"] === false ? "only Claude starts it" : commandOf(name),
        settings["disable-model-invocation"] === true && "only a person starts it",
        settings.model,
        settings.context === "fork" && "own context",
    ]);
}

function present(values: (SettingValue | undefined)[]): string[] {
    return values.filter((value) => typeof value === "string" && value !== "") as string[];
}

/** The description, unless it only repeats the name, as for a rule that starts with its title. */
export function tellingDescription({ name, description }: Definition): string | null {
    const isRepeated = lettersOf(description) === lettersOf(name);
    return description === "" || isRepeated ? null : description;
}

function lettersOf(text: string): string {
    return text.toLowerCase().replaceAll(/[^\p{L}\p{N}]/gu, "");
}
