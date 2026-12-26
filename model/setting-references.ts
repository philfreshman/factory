import type { Definition, DefinitionId, SettingValue } from "../src/types.ts";

export interface SettingReference {
    /** The key in the frontmatter. */
    key: string;
    to: DefinitionId;
}

/** Agents that come with Claude Code. */
const BUILT_IN_AGENTS = new Set([
    "general-purpose",
    "Explore",
    "Plan",
    "claude",
    "claude-code-guide",
    "statusline-setup",
]);
/** `plugin:name` belongs to a plugin, which can't be looked up here. */
const PLUGIN_SEPARATOR = ":";

/** The definitions that the frontmatter of an agent or a skill names. */
export function findSettingReferences(definition: Definition): SettingReference[] {
    const { kind, settings } = definition;
    if (kind === "agent") {
        return namesIn(settings.skills).map((name) => ({ key: "skills", to: `skill:${name}` }));
    }
    if (kind === "skill") {
        return namesIn(settings.agent)
            .filter((name) => !BUILT_IN_AGENTS.has(name))
            .map((name) => ({ key: "agent", to: `agent:${name}` }));
    }
    return [];
}

function namesIn(value: SettingValue | undefined): string[] {
    const names = Array.isArray(value) ? value : String(value ?? "").split(",");
    return names
        .map((name) => name.trim())
        .filter((name) => name && !name.includes(PLUGIN_SEPARATOR));
}
