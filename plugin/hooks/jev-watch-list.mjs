// Lets Jev compare a new entry on the watch list with the older ones, and tells the agent that wrote it
// which ones may be the same. The agent decides. Does nothing unless Jev is turned on.

import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { answer, isStartedDirectly, readInput } from "./io.mjs";
import { askJev, jevMode, logAnswer } from "./jev.mjs";

/** Its format is in `skills/refine/watch-list.md`. */
const WATCH_LIST = "factory-watch-list.md";
/** The agent gets a hint from this probability on. A first guess, to be tuned with the log. */
const HINT_FROM = 0.8;

/**
 * @typedef {object} Entry
 * @property {string} title
 * @property {number} position its place on the list, from 1
 * @property {string} finding the title and what the entry says about the finding
 * @property {boolean} isNew whether only the current run has seen it
 */

/**
 * @param {string} watchList
 * @returns {Entry[]}
 */
export function readEntries(watchList) {
    const currentRun = /^Runs: (\d+)/m.exec(watchList)?.[1];
    const [, ...sections] = watchList.split(/^## /m);
    return sections.map((section, index) => {
        const lines = section.trim().split("\n");
        const seen = lines.find((line) => line.startsWith("- **Seen:**")) ?? "";
        const runs = [...seen.matchAll(/\brun (\d+)/g)].map(([, run]) => run);
        return {
            title: lines[0] ?? "",
            position: index + 1,
            // When it was seen and its state say nothing about what the finding is.
            finding: lines.filter((line) => !/^- \*\*(Seen|State):\*\*/.test(line)).join("\n"),
            isNew: runs.length > 0 && runs.every((run) => run === currentRun),
        };
    });
}

/**
 * The older entries that may be the same as this new one.
 * @param {Entry} entry
 * @param {Entry[]} olderEntries
 * @param {import("./io.mjs").HookInput} input
 */
async function findMatches(entry, olderEntries, input) {
    // The log holds positions and no titles.
    const idOf = (/** @type {Entry} */ older) => `${entry.position} and ${older.position}`;
    const questions = olderEntries.map((older) => [
        idOf(older),
        {
            instructions: `Would one change prevent both this finding and the following one?\n\n${older.finding}`,
        },
    ]);
    const probabilities = await askJev(entry.finding, Object.fromEntries(questions));
    const matches = olderEntries
        .map((older) => ({ entry, older, probability: probabilities?.[idOf(older)] ?? 0 }))
        .filter(({ probability }) => probability >= HINT_FROM);
    logAnswer({
        check: "watch list",
        input,
        probabilities,
        action: matches.length > 0 ? "give a hint" : "say nothing",
    });
    return matches;
}

/**
 * Empty if it can't be read, for example because it was moved since the edit.
 * @param {string} path
 */
function readWatchList(path) {
    try {
        return readFileSync(path, "utf8");
    } catch {
        return "";
    }
}

async function main() {
    const input = await readInput();
    const path = input.tool_input?.file_path ?? "";
    if (jevMode() === "off" || basename(path) !== WATCH_LIST) return;
    const entries = readEntries(readWatchList(path));
    const olderEntries = entries.filter(({ isNew }) => !isNew);
    if (olderEntries.length === 0) return;

    const newEntries = entries.filter(({ isNew }) => isNew);
    const matches = await Promise.all(
        newEntries.map((entry) => findMatches(entry, olderEntries, input)),
    );
    const hints = matches
        .flat()
        .map(
            ({ entry, older, probability }) =>
                `- "${entry.title}" and "${older.title}" (probability ${probability.toFixed(2)})`,
        );
    if (jevMode() !== "on" || hints.length === 0) return;
    answer("PostToolUse", {
        additionalContext: [
            "Jev, a small model, thinks that these entries on the watch list may be the same finding:",
            ...hints,
            "Compare them again. Two are the same only when one change would prevent both. This is a hint, and you decide.",
        ].join("\n"),
    });
}

if (isStartedDirectly(import.meta.url)) await main();
