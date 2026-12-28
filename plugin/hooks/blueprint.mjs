// Reads from `factory.yaml` what the logbook and the mod need: the stages in their order, who does
// them, the words of their verdicts, their colors, and how many rounds they may take. The plugin has no
// packages, so this knows only the way that file is written. A test compares it with a real YAML parser.

/**
 * @typedef {object} Stage
 * @property {string} id
 * @property {string} name
 * @property {string} kind
 * @property {string} [worker]
 * @property {string} [skill]
 * @property {boolean} isInner Whether it is inside Delivery, where an orchestrator runs it.
 * @property {string[]} results The words its verdict or result can be.
 * @property {string[]} reasons The words that tell why a human merges.
 * @property {import("../types/index.d.ts").StageColor} [color]
 * @property {number} [maxRounds]
 */

/** The stage in which an orchestrator takes one issue to a merged pull request. */
export const DELIVERY = "delivery";

const STAGE_START = /^( *)- id: (\S+)$/;
const TRANSITION_START = /^ *- from: (\S+)$/;
const FIELD = /^ *(name|kind|worker|skill|color|limit): (.+)$/;
const RESULT_OUTPUT = /^ *- "?A (?:verdict|result)\b/;
const REASON_OUTPUT = /^ *- "?A reason\b/;
const QUOTED_WORD = /`([^`]+)`/g;
/** How far the outer stages are indented. The ones inside a group are further in. */
const OUTER_INDENT = 2;

/**
 * @param {string} text
 * @returns {Stage[]}
 */
export function readStages(text) {
    /** @type {Stage[]} */
    const stages = [];
    /** @type {Stage | undefined} The stage that a line belongs to, also in the transitions. */
    let current;
    for (const line of text.split(/\r?\n/)) {
        const [, indent = "", id] = STAGE_START.exec(line) ?? [];
        const from = TRANSITION_START.exec(line)?.[1];
        if (id) {
            const isInner = indent.length > OUTER_INDENT;
            current = { id, name: id, kind: "", isInner, results: [], reasons: [] };
            stages.push(current);
        } else if (from) {
            current = stages.find((stage) => stage.id === from);
        } else if (current) {
            readLine(line, current);
        }
    }
    return stages;
}

/**
 * @param {string} line
 * @param {Stage} stage
 */
function readLine(line, stage) {
    if (RESULT_OUTPUT.test(line)) {
        stage.results = readQuotedWords(line);
        return;
    }
    if (REASON_OUTPUT.test(line)) {
        stage.reasons = readQuotedWords(line);
        return;
    }
    const [, key, value = ""] = FIELD.exec(line) ?? [];
    if (key === "name") stage.name = value;
    if (key === "kind") stage.kind = value;
    if (key === "worker") stage.worker = value;
    if (key === "skill") stage.skill = value;
    if (key === "color") stage.color = /** @type {Stage["color"]} */ (value);
    if (key === "limit") stage.maxRounds = Math.max(stage.maxRounds ?? 0, Number(value));
}

/** @param {string} line */
function readQuotedWords(line) {
    return [...line.matchAll(QUOTED_WORD)].map(([, word = ""]) => word);
}
