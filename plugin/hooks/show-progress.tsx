// Shows how the run of the factory in this session stands: a row above the message box, and a panel with
// every issue and its stages. It is a mod, an addition to the interface of Claude Code. It reads what
// `record-progress` wrote down, and asks nothing of Claude.

import { atom, read, update } from "claude-code";
import type { EngineInterface, Register } from "claude-code";
import type { IssueView, Step, View } from "../types/index.d.ts";
import { readStages, type Stage } from "./blueprint.mjs";
import { createView, followRun, isAtWork, readLines, type RunProgress } from "./progress.mjs";

const PANEL = "factory-progress";
const PANEL_TITLE = "Factory";
const POLL_MS = 3000;
const WORKER_TYPE = /^factory:/;
const AT_WORK = new Set(["pending", "running", "waiting"]);

const STATUS_COLORS = {
    queued: "inactive",
    running: "suggestion",
    stopped: "error",
    waiting: "warning",
    finished: "success",
} as const;

// Change the tag when the shape of a view changes, because an old one outlives a reload.
const view = atom({ plugin: "factory", key: "view" } as const, null, { shape: "view-1" });
const hiddenRow = atom({ plugin: "factory", key: "hiddenRow" } as const, null);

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

    on("session.start", ($, e, next) => {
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
        return next(e);
    });

    on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
        const current = await read($, view);
        const row = current?.row;
        if (!row || row === (await read($, hiddenRow))) return next(e);
        const { Box, Button, Text } = $.ui.resolve(e);
        return (
            <Box gap="sm">
                <Text wrap="truncate-end">Factory: {row}</Text>
                <Button
                    key="show"
                    label="Show stages"
                    onPress={() => $.ui.open({ id: PANEL, title: PANEL_TITLE })}
                />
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
        const { Box, Link, Text } = $.ui.resolve(e);
        const issues = (await read($, view))?.issues ?? [];

        const drawStep = ({ name, state }: Step) => {
            if (state === "running") return <Text weight="bold">● {name}</Text>;
            if (state === "finished") return <Text>✓ {name}</Text>;
            if (state === "skipped") return <Text dimColor>– {name} (skipped)</Text>;
            return <Text dimColor>○ {name}</Text>;
        };
        const drawIssue = ({ number, title, url, pr, status, text, steps }: IssueView) => (
            <Box flexDirection="column">
                <Box gap="sm">
                    <Link href={url} label={`#${number}`} />
                    <Text weight="semibold">{title}</Text>
                    {pr && <Link href={pr} label="Pull request" />}
                </Box>
                <Text color={STATUS_COLORS[status]}>{text}</Text>
                {steps.length > 0 && (
                    <Box gap="sm" flexWrap="wrap">
                        {steps.map(drawStep)}
                    </Box>
                )}
            </Box>
        );
        return (
            <Box flexDirection="column" gap="md">
                {issues.length === 0 && <Text dimColor>No run in this session.</Text>}
                {issues.map(drawIssue)}
            </Box>
        );
    });
};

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
    const [now, agents, { state }] = await Promise.all([
        $.clock.now(),
        $.agent.list(),
        $.session.info(),
    ]);
    const hasWorker = agents.some(
        ({ type, status }) => WORKER_TYPE.test(type) && AT_WORK.has(status),
    );
    const isAlive = isAtWork(run, { now, hasWorker, isIdle: state?.status === "idle" });
    return { now, isAlive, isAsking: state?.status === "waiting" };
}
