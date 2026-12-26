export const CLAUDE_FOLDER = ".claude";
export const BLUEPRINT_PATH = `${CLAUDE_FOLDER}/factory.yaml`;
export const SETTINGS_PATH = `${CLAUDE_FOLDER}/settings.json`;
export const AGENTS_FOLDER = `${CLAUDE_FOLDER}/agents`;
export const SKILLS_FOLDER = `${CLAUDE_FOLDER}/skills`;
export const RULES_FOLDER = `${CLAUDE_FOLDER}/rules`;
export const HOOKS_FOLDER = `${CLAUDE_FOLDER}/hooks`;
export const WORKTREES_FOLDER = `${CLAUDE_FOLDER}/worktrees`;
const PERSONAL_SETTINGS_PATH = `${CLAUDE_FOLDER}/settings.local.json`;

/** Personal files belong to one person's checkout, and must never reach the app. */
export function isPersonal(path: string): boolean {
    // macOS and Windows find a file whatever the case of its name.
    const lowerCased = path.toLowerCase();
    return lowerCased === PERSONAL_SETTINGS_PATH || isInFolder(lowerCased, WORKTREES_FOLDER);
}

export function isInFolder(path: string, folder: string): boolean {
    return path === folder || path.startsWith(`${folder}/`);
}
