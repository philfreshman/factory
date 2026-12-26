import { PLUGIN_NAME } from "../src/plugin-names.ts";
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
/** `other:name` belongs to another plugin, which can't be looked up here. */
const PLUGIN_SEPARATOR = ":";
const OWN_PREFIX = `${PLUGIN_NAME}${PLUGIN_SEPARATOR}`;
/** `Task` is the older name of the tool. */
const AGENT_TOOL = /\b(?:Agent|Task)\(([^)]*)\)/g;

/** The definitions that the frontmatter of an agent or a skill names. */
export function findSettingReferences(definition: Definition): SettingReference[] {
    const { kind, settings } = definition;
    if (kind === "agent") {
        return [
            ...namesIn(settings.skills).map((name) => reference("skills", `skill:${name}`)),
            ...agentsIn(settings.tools).map((name) => reference("tools", `agent:${name}`)),
        ];
    }
    if (kind === "skill") {
        return namesIn(settings.agent)
            .filter((name) => !BUILT_IN_AGENTS.has(name))
            .map((name) => reference("agent", `agent:${name}`));
    }
    return [];
}

function reference(key: string, to: DefinitionId): SettingReference {
    return { key, to };
}

/** The agents that an agent may start, from `Agent(helper, tester)` in its tools. */
function agentsIn(tools: SettingValue | undefined): string[] {
    return [...[tools].flat().join(",").matchAll(AGENT_TOOL)]
        .flatMap((match) => namesIn(match[1]))
        .filter((name) => !BUILT_IN_AGENTS.has(name));
}

function namesIn(value: SettingValue | undefined): string[] {
    const names = Array.isArray(value) ? value : String(value ?? "").split(",");
    return names
        .map((name) => name.trim())
        .map((name) => (name.startsWith(OWN_PREFIX) ? name.slice(OWN_PREFIX.length) : name))
        .filter((name) => name && !name.includes(PLUGIN_SEPARATOR));
}
