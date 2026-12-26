export const CLAUDE_FOLDER = ".claude";
export const BLUEPRINT_PATH = `${CLAUDE_FOLDER}/factory.yaml`;
export const SETTINGS_PATH = `${CLAUDE_FOLDER}/settings.json`;
export const AGENTS_FOLDER = `${CLAUDE_FOLDER}/agents`;
export const SKILLS_FOLDER = `${CLAUDE_FOLDER}/skills`;
export const RULES_FOLDER = `${CLAUDE_FOLDER}/rules`;
export const HOOKS_FOLDER = `${CLAUDE_FOLDER}/hooks`;
export const WORKTREES_FOLDER = `${CLAUDE_FOLDER}/worktrees`;

/** What a repository shares: these folders and files, and texts beside them such as `README.md`. */
const SHARED =
    /^\.claude(?:\/(?:(?:agents|commands|hooks|output-styles|rules|skills)(?:\/.*)?|factory\.yaml|settings\.json|[^/]+\.md))?$/;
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
    return !SHARED.test(lowerCased) || names.some((name) => PERSONAL_NAME.test(name));
}

export function isInFolder(path: string, folder: string): boolean {
    return path === folder || path.startsWith(`${folder}/`);
}
