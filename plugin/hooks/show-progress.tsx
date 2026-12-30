// Shows how the run of the factory in this session stands: a row above the message box, and a panel with
// every issue and its stages, which `/factory-progress` opens too. It is a mod, an addition to the
// interface of Claude Code. It reads what `record-progress` wrote down, and asks nothing of Claude. It also
// hands the tokens of each agent to `record-progress`, because Claude Code tells them only to a mod.

import { atom, read, update } from "claude-code";
import type { EngineInterface, Register } from "claude-code";
import type { Choices, View } from "../types/index.d.ts";
import { readStages, type Stage } from "./blueprint.mjs";
import type { PanelContext } from "./panel-parts.tsx";
import { drawGlance, drawPanel } from "./panel.tsx";
import { createView, followRun, isAtWork, readLines, type RunProgress } from "./progress.mjs";
import { findWorker, type TurnUsage } from "./usage.mjs";

const PANEL = "factory-progress";
const PANEL_TITLE = "Factory";
// Not `/factory:progress`: only a skill can have that name, and it would wait until Claude is done.
const COMMAND = "factory-progress";
const POLL_MS = 3000;
const RECORD_TIMEOUT_MS = 10_000;
const WORKER_TYPE = /^factory:/;
const AT_WORK = new Set(["pending", "running", "waiting"]);

/** What a button of the panel puts into the message box, so that another one may replace it. */
const OWN_DRAFT = /^\/factory:deliver( \d*)?$/;

const NO_CHOICES: Choices = {
    issue: null,
    stage: null,
    tab: "run",
};

// Change a tag when the shape of its value changes, because an old one outlives a reload.
const view = atom({ plugin: "factory", key: "view" } as const, null, { shape: "view-6" });
const hiddenRow = atom({ plugin: "factory", key: "hiddenRow" } as const, null);
const choices = atom({ plugin: "factory", key: "choices" } as const, NO_CHOICES, {
    shape: "choices-3",
});

interface Log {
    path: string;
    repositoryUrl: string;
}

/** What is kept from one look at the logbook to the next. */
interface Poll {
    stages: Stage[];
    log?: Log;
    /** The last view, to write only what has changed. */
    drawn: string;
    isRunning: boolean;
}

export const register: Register = (on) => {
    const poll: Poll = { stages: [], drawn: "", isRunning: false };

    on("session.start", async ($, e, next) => {
        $.clock.every(POLL_MS, async () => {
            if (poll.isRunning) return;
            poll.isRunning = true;
            try {
                await refresh($, poll);
            } catch {
                // A file can disappear between two calls. The next round tries again.
                poll.log = undefined;
            } finally {
                poll.isRunning = false;
            }
        });
        await $.command.register({
            name: COMMAND,
            description: "Show how the run of the factory stands",
            immediate: true,
        });
        return next(e);
    });

    on("command.run", { command: COMMAND }, async ($) => {
        const opened = await openPanel($);
        return {
            text: opened.isPlaced ? "Opened the panel." : `The panel isn't shown: ${opened.reason}`,
        };
    });

    on("turn.complete", async ($, e, next) => {
        // Looked up first, while the agent is sure to be in the list.
        const worker = e.agentId && e.usage && (await findWorkerOf($, e.agentId));
        const result = await next(e);
        if (worker && e.usage) await recordUsage($, worker, e.usage);
        return result;
    });

    on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
        const current = await read($, view);
        const row = current?.row;
        if (!row || row === (await read($, hiddenRow))) return next(e);
        const { Box, Button, Text } = $.ui.resolve(e);
        return (
            <Box gap="sm">
                <Text wrap="truncate-end">Factory: {row}</Text>
                <Button key="show" label="Show stages" onPress={() => openPanel($)} />
                {!current.isGoingOn && (
                    <Button
                        key="hide"
                        label="Hide"
                        onPress={() => update($, hiddenRow, () => row)}
                    />
                )}
            </Box>
        );
    });

    on("ui.render", { component: "Pane", requestId: PANEL }, async ($, e) => {
        const { placement, bodyColumns } = e.props;
        const context: PanelContext = {
            ui: $.ui.resolve(e),
            isTerminal: e.surface === "terminal",
            columns: bodyColumns,
            choices: await read($, choices),
            choose: (chosen) => update($, choices, (before) => ({ ...before, ...chosen })),
            draft: (text) => fillMessageBox($, text),
        };
        const current = await read($, view);
        return placement === "widget" ? drawGlance(current, context) : drawPanel(current, context);
    });
};

async function findWorkerOf($: EngineInterface, agent: string) {
    try {
        return findWorker(await $.agent.list(), agent);
    } catch {
        // Without it the logbook has no tokens for this turn. The run matters more.
        return undefined;
    }
}

/** A mod can't add to a file, only replace it, so the script that writes the logbook does it. */
async function recordUsage(
    $: EngineInterface,
    worker: { id: string; type: string },
    usage: TurnUsage,
): Promise<void> {
    try {
        const { transcriptPath } = await $.session.info();
        const input = {
            hook_event_name: "turn.complete",
            session_id: await $.session.id(),
            transcript_path: transcriptPath,
            agent_id: worker.id,
            agent_type: worker.type,
            usage,
        };
        await $.process.run(["node", `${$.plugin.root}/hooks/record-progress.mjs`], {
            stdin: JSON.stringify(input),
            timeoutMs: RECORD_TIMEOUT_MS,
        });
    } catch {
        // The same: a turn never fails because of the logbook.
    }
}

async function openPanel($: EngineInterface) {
    await update($, choices, (before) => ({ ...before, tab: "run" as const }));
    return $.ui.open({ id: PANEL, title: PANEL_TITLE });
}

/** Only the human sends a message. What they have already typed stays. */
async function fillMessageBox($: EngineInterface, text: string): Promise<void> {
    const { text: typed } = await $.prompt.read();
    const isFree = typed.trim() === "" || OWN_DRAFT.test(typed);
    // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- It fills no array.
    if (isFree && (await $.prompt.fill({ text })).isFilled) return;
    $.ui.toast(`Type this into the message box: ${text.trim()}`);
}

async function refresh($: EngineInterface, poll: Poll): Promise<void> {
    const session = await $.session.id();
    // After `/clear` the session has another id.
    if (!poll.log?.path.endsWith(`/${session}.jsonl`)) poll.log = await findLog($, session);
    const next = poll.log ? await readView($, poll, poll.log) : null;
    const text = JSON.stringify(next);
    if (text === poll.drawn) return;
    await update($, view, () => next);
    poll.drawn = text;
}

async function readView($: EngineInterface, poll: Poll, log: Log): Promise<View> {
    if (poll.stages.length === 0) {
        poll.stages = readStages(await $.fs.read(`${$.plugin.root}/factory.yaml`));
    }
    const lines = readLines(await $.fs.read(log.path));
    const run = followRun(lines, poll.stages, log.repositoryUrl);
    // The next run of this session may be in another repository.
    if (run.isEnded) poll.log = undefined;
    return createView(run, poll.stages, await readSession($, run));
}

/** The logbook of this session, in the folder of its repository. The newest one, if there are several. */
async function findLog($: EngineInterface, session: string): Promise<Log | undefined> {
    const home = (await $.env.get("HOME")) ?? (await $.env.get("USERPROFILE"));
    const runs = `${home}/.claude/factory/runs`;
    if (!(await $.fs.exists(runs))) return undefined;
    const found: (Log & { changed: number })[] = [];
    for (const owner of await listFolders($, runs)) {
        for (const repo of await listFolders($, `${runs}/${owner}`)) {
            const path = `${runs}/${owner}/${repo}/${session}.jsonl`;
            if (!(await $.fs.exists(path))) continue;
            const { mtimeMs: changed } = await $.fs.stat(path);
            found.push({ path, repositoryUrl: `https://github.com/${owner}/${repo}`, changed });
        }
    }
    return found.toSorted((a, b) => b.changed - a.changed)[0];
}

async function listFolders($: EngineInterface, path: string): Promise<string[]> {
    const entries = await $.fs.list(path);
    return entries.filter(({ kind }) => kind === "dir").map(({ name }) => name);
}

async function readSession($: EngineInterface, run: RunProgress) {
    const [now, agents, { state, transcriptPath }] = await Promise.all([
        $.clock.now(),
        $.agent.list(),
        $.session.info(),
    ]);
    const workers = agents.filter(
        ({ type, status }) => WORKER_TYPE.test(type) && AT_WORK.has(status),
    );
    const hasWorker = workers.length > 0;
    const isAlive = isAtWork(run, { now, hasWorker, isIdle: state?.status === "idle" });
    const lastActive = await findLastActive(
        $,
        transcriptPath,
        workers.map(({ id }) => id),
    );
    return { now, isAlive, isAsking: state?.status === "waiting", lastActive };
}

/** Claude Code adds to the transcript of an agent with everything that it does. */
async function findLastActive($: EngineInterface, transcriptPath: string, agents: string[]) {
    const folder = `${transcriptPath.replace(/\.jsonl$/, "")}/subagents`;
    const times = await Promise.all(
        agents.map(async (agent) => {
            try {
                return (await $.fs.stat(`${folder}/agent-${agent}.jsonl`)).mtimeMs;
            } catch {
                // An agent that has just started has none yet.
                return 0;
            }
        }),
    );
    return Math.max(0, ...times) || undefined;
}
