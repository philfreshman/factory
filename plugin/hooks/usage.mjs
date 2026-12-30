// Prepares what Claude Code counted for one turn of an agent, so that `record-progress` can add it to the
// logbook. It touches no files, because a mod has no access to Node.js.

/** @typedef {{ id: string, type: string, parentId?: string }} Agent */

/**
 * The tokens of a turn, as the API reported them for its requests. Each kind has its own price, so they
 * are never added up here.
 * @typedef {object} Tokens
 * @property {number} input Without what the cache read or wrote.
 * @property {number} output
 * @property {number} cacheRead
 * @property {number} cacheWrite
 * @property {number} [cacheWrite1h] The part of `cacheWrite` that is kept for an hour, which costs more.
 */

/**
 * The names that Claude Code gives them.
 * @typedef {object} TurnUsage
 * @property {string} model
 * @property {number} input_tokens
 * @property {number} output_tokens
 * @property {number} cache_read_input_tokens
 * @property {number} cache_creation_input_tokens
 * @property {number} [ephemeral_1h_input_tokens]
 */

const WORKER_TYPE = /^factory:/;

/**
 * The agent of the factory that a turn belongs to. A worker can start helpers of its own, and what they
 * use counts for the worker.
 * @template {Agent} T
 * @param {T[]} agents
 * @param {string | undefined} id
 * @returns {T | undefined}
 */
export function findWorker(agents, id) {
    const agent = agents.find((one) => one.id === id);
    if (!agent || WORKER_TYPE.test(agent.type)) return agent;
    return findWorker(
        agents.filter((one) => one !== agent),
        agent.parentId,
    );
}

/**
 * @param {TurnUsage} usage
 * @returns {Tokens}
 */
export function readTokens(usage) {
    return {
        input: usage.input_tokens,
        output: usage.output_tokens,
        cacheRead: usage.cache_read_input_tokens,
        cacheWrite: usage.cache_creation_input_tokens,
        cacheWrite1h: usage.ephemeral_1h_input_tokens,
    };
}
