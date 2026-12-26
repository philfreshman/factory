// How the texts of the plugin name its parts once it is installed in another project. The loader and
// the app both have to lead these names back to the files in this repository.

/** Claude Code puts it in front of every agent and skill of the plugin. */
export const PLUGIN_NAME = "factory";
export const PLUGIN_FOLDER = "plugin";
/** Where the hooks are registered. */
export const HOOKS_CONFIG_PATH = `${PLUGIN_FOLDER}/hooks/hooks.json`;
export const RULES_FOLDER = `${PLUGIN_FOLDER}/rules`;

/** The skill `init` copies the rules here, because a plugin can't bring rules of its own. */
export const INSTALLED_RULES_FOLDER = `.claude/rules/${PLUGIN_NAME}`;
/** The folder of the installed plugin. A shell also takes the short form. */
const PLUGIN_ROOT = /^\$(?:\{CLAUDE_PLUGIN_ROOT\}|CLAUDE_PLUGIN_ROOT)\//;

/** What a person types to start a skill. */
export function commandOf(skillName: string): string {
    return `/${PLUGIN_NAME}:${skillName}`;
}

/** The path in this repository of a file that a text names by its place in the other project. */
export function toRepositoryPath(reference: string): string {
    if (reference.startsWith(`${INSTALLED_RULES_FOLDER}/`)) {
        return RULES_FOLDER + reference.slice(INSTALLED_RULES_FOLDER.length);
    }
    return reference.replace(PLUGIN_ROOT, `${PLUGIN_FOLDER}/`);
}
