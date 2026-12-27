// How a hook talks to Claude Code: JSON comes in on stdin, and the answer goes out on stdout.

import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * The fields that the hooks of the factory use. An event leaves out what it doesn't have.
 * @typedef {object} HookInput
 * @property {string} [transcript_path]
 * @property {string} [agent_id]
 * @property {string} [agent_type]
 * @property {string} [command_name]
 * @property {{ command?: string, file_path?: string, message?: string }} [tool_input]
 */

/**
 * Whether Node.js was started with this module, and not a test that imports it. Node.js resolves
 * symlinks in the URL of a module but not in `argv`, so without `realpathSync` a hook in a linked
 * folder would do nothing, without an error.
 * @param {string} moduleUrl
 */
export function isStartedDirectly(moduleUrl) {
    const script = process.argv[1];
    return script !== undefined && realpathSync(script) === realpathSync(fileURLToPath(moduleUrl));
}

/** @returns {Promise<HookInput>} */
export async function readInput() {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    return JSON.parse(input);
}

/**
 * @param {string} hookEventName
 * @param {Record<string, string>} fields
 */
export function answer(hookEventName, fields) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName, ...fields } }));
}
