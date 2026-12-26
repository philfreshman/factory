import { PLUGIN_FOLDER } from "../src/plugin-names.ts";

export const BLUEPRINT_PATH = `${PLUGIN_FOLDER}/factory.yaml`;
export const AGENTS_FOLDER = `${PLUGIN_FOLDER}/agents`;
export const SKILLS_FOLDER = `${PLUGIN_FOLDER}/skills`;
export const HOOKS_FOLDER = `${PLUGIN_FOLDER}/hooks`;
/** Claude Code keeps the worktrees of its agents here, each a copy of the repository. */
export const WORKTREES_FOLDER = ".claude/worktrees";

/** What a plugin consists of: these folders and files, and texts beside them such as `README.md`. */
const SHARED =
    /^plugin(?:\/(?:(?:agents|commands|hooks|output-styles|rules|skills)(?:\/.*)?|\.claude-plugin(?:\/plugin\.json)?|factory\.yaml|[^/]+\.md))?$/;
const MANIFEST_FOLDER = ".claude-plugin";
/** Hidden files such as `.env`, installed packages, and what Claude Code calls local. */
const PERSONAL_NAME = /^(?:\..+|node_modules|.+\.local(?:\..+)?)$/;

/**
 * Personal files belong to one person's checkout, and must never reach the app. Whatever isn't known
 * to be shared counts as personal, because it could hold a secret.
 */
export function isPersonal(path: string): boolean {
    // macOS and Windows find a file whatever the case of its name.
    const lowerCased = path.toLowerCase();
    const [, ...names] = lowerCased.split("/");
    return (
        !SHARED.test(lowerCased) ||
        names.some((name) => name !== MANIFEST_FOLDER && PERSONAL_NAME.test(name))
    );
}

export function isInFolder(path: string, folder: string): boolean {
    return path === folder || path.startsWith(`${folder}/`);
}
