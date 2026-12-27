// Lets Jev check whether the report of a worker keeps the rules for reports, and sends it back once
// if it doesn't. Does nothing unless Jev is turned on. Claude Code hands reports back with the tool
// that this hook waits for only in auto mode.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { answer, isStartedDirectly, readInput } from "./io.mjs";
import { askJev, jevMode, logAnswer } from "./jev.mjs";

/** A report goes back if the probability of yes is below this. A first guess, to be tuned with the log. */
const SEND_BACK_BELOW = 0.2;
/** Holds a file for each agent whose report was just sent back. */
const MARKERS_FOLDER = "jev-sent-back";
const FACTORY_AGENT = /^factory:([\w-]+)$/;

/**
 * @typedef {object} Check
 * @property {string} missing what the worker is told if the answer is no
 * @property {import("./jev.mjs").Question} question
 * @property {RegExp} [onlyIf] asks only about a report that fits
 */

/** @type {Record<string, Check>} */
const FOR_ALL = {
    evidence: {
        missing: "Next to each claim stands how it was checked.",
        question: {
            instructions: "Does the report say how its claims were checked?",
            criteria: {
                true: "It names commands with results, or files with lines.",
                false: "It only claims things.",
            },
        },
    },
};

/**
 * By the name of the agent. A test compares them with the blueprint.
 * @type {Record<string, Record<string, Check>>}
 */
export const FOR_WORKER = {
    triage: {
        reason: {
            missing: "The reason supports the verdict.",
            question: {
                instructions: "Does the reason given support the verdict?",
                criteria: {
                    true: "The reason explains why the work is blocked, needs a plan first, or can start, as the verdict says.",
                    false: "There is no reason, or the reason speaks for another verdict.",
                },
            },
        },
    },
    planner: {
        proof: {
            missing: "Each step says how to prove it.",
            question: {
                instructions: "Does each step say how to prove it?",
                criteria: {
                    true: "Every step names a test, a command or something to look at.",
                    false: "At least one step only says what to do.",
                },
            },
        },
    },
    implementer: {
        checks: {
            missing: "Each check of the project stands there with its result.",
            question: {
                instructions: "Does the report show the result of the project's checks?",
                criteria: {
                    true: "It names the checks with their results, or says why they could not run.",
                    false: "It says nothing about checks, or only that everything works.",
                },
            },
        },
    },
    reviewer: {
        failure: {
            missing: "Each finding says what goes wrong, and with which input.",
            onlyIf: /\bverdict\W{1,10}changes\b/i,
            question: {
                instructions: "Does each finding say what goes wrong and with which input?",
                criteria: {
                    true: "Every finding describes a failure and the input or situation that causes it.",
                    false: "At least one finding is only an opinion or a vague worry.",
                },
            },
        },
        support: {
            missing: "The findings support the verdict.",
            question: {
                instructions: "Do the findings support the verdict?",
                criteria: {
                    true: "The verdict is `changes` and a finding describes a real problem, or the verdict is `approved` and only small remarks are left.",
                    false: "The verdict is `changes` and no finding describes a real problem, or the verdict is `approved` and a finding describes a real problem.",
                },
            },
        },
    },
};

/**
 * What to ask about this report. Empty for an agent that isn't a worker of the factory.
 * @param {string | undefined} agentType such as `factory:reviewer`
 * @param {string} report
 * @returns {Record<string, Check>}
 */
export function checksFor(agentType, report) {
    const forWorker = FOR_WORKER[FACTORY_AGENT.exec(agentType ?? "")?.[1] ?? ""];
    if (!forWorker) return {};
    return Object.fromEntries(
        Object.entries({ ...FOR_ALL, ...forWorker }).filter(
            ([, { onlyIf }]) => !onlyIf || onlyIf.test(report),
        ),
    );
}

/** @param {Check[]} failed */
function reasonToSendBack(failed) {
    return [
        "An automatic check couldn't find this in your report:",
        ...failed.map(({ missing }) => `- ${missing}`),
        'Look at the report once more with .claude/rules/factory/reports.md. Add what you really checked in this run, with the command and its result, or `file:line`. List what you didn\'t check under "Not verified", with the reason. Never invent evidence. The check can be wrong: if nothing is missing, hand the same report back again. Hand back the whole report, not only what you added.',
    ].join("\n");
}

/** @param {string} agentId */
function markerOf(agentId) {
    const folder = process.env.CLAUDE_PLUGIN_DATA;
    return folder && join(folder, MARKERS_FOLDER, agentId.replaceAll(/[^\w-]/g, "_"));
}

/**
 * Whether the last report of this agent was sent back. Takes the marker away, so that a later report
 * of the same agent is checked again.
 * @param {string} agentId
 */
function takeMarker(agentId) {
    const marker = markerOf(agentId);
    if (!marker) return false;
    try {
        rmSync(marker);
        return true;
    } catch {
        return false;
    }
}

/**
 * Without a marker the report could be sent back forever, so the caller needs to know if it is there.
 * @param {string} agentId
 */
function leaveMarker(agentId) {
    const marker = markerOf(agentId);
    if (!marker) return false;
    try {
        mkdirSync(join(marker, ".."), { recursive: true });
        writeFileSync(marker, "");
        return true;
    } catch {
        return false;
    }
}

async function main() {
    const input = await readInput();
    const { agent_id: agentId, agent_type: agentType, tool_input: toolInput } = input;
    const report = toolInput?.message;
    const mode = jevMode();
    if (mode === "off" || !agentId || typeof report !== "string") return;
    const checks = checksFor(agentType, report);
    if (Object.keys(checks).length === 0 || takeMarker(agentId)) return;

    const probabilities = await askJev(
        report,
        Object.fromEntries(Object.entries(checks).map(([id, { question }]) => [id, question])),
    );
    const failed = Object.entries(checks)
        .filter(([id]) => (probabilities?.[id] ?? 1) < SEND_BACK_BELOW)
        .map(([, check]) => check);
    const isSentBack = failed.length > 0 && (mode === "log" || leaveMarker(agentId));
    logAnswer({
        check: "report",
        input,
        probabilities,
        action: isSentBack ? "send back" : "let through",
    });
    if (mode === "on" && isSentBack) {
        answer("PreToolUse", {
            permissionDecision: "deny",
            permissionDecisionReason: reasonToSendBack(failed),
        });
    }
}

if (isStartedDirectly(import.meta.url)) await main();
