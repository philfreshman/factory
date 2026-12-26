import type { Stage, Transition } from "../src/types.ts";
import { BLUEPRINT_PATH } from "./paths.ts";
import type { Report } from "./report.ts";

type Steps = Map<string, string[]>;

/** Every stage has two points, so that leaving a group doesn't count as entering it again. */
const entering = (id: string): string => `enter ${id}`;
const leaving = (id: string): string => `leave ${id}`;

export function reportUnreachableStages(
    stages: Stage[],
    transitions: Transition[],
    report: Report,
): void {
    if (stages.length === 0) return;
    const starts = stages.filter((stage) => stage.kind === "start" && !stage.parent);
    const ends = stages.filter((stage) => stage.kind === "end");
    const work = stages.filter((stage) => stage.kind === "work");
    const steps = findSteps(stages, transitions);

    if (starts.length === 0) {
        report(BLUEPRINT_PATH, "No stage outside of a group has `kind: start`. Add one.");
    } else {
        const reached = follow(
            steps,
            starts.map((stage) => entering(stage.id)),
        );
        for (const { id } of work.filter((stage) => !reached.has(entering(stage.id)))) {
            report(
                BLUEPRINT_PATH,
                `The stage \`${id}\` can't be reached from the start. Add a transition to it.`,
            );
        }
    }

    if (ends.length === 0) {
        report(BLUEPRINT_PATH, "No stage has `kind: end`. Add one.");
    } else {
        const finishing = follow(
            reverse(steps),
            ends.map((stage) => entering(stage.id)),
        );
        for (const { id } of work.filter((stage) => !finishing.has(leaving(stage.id)))) {
            report(
                BLUEPRINT_PATH,
                `No end can be reached from the stage \`${id}\`. Add a transition from it.`,
            );
        }
    }
}

function findSteps(stages: Stage[], transitions: Transition[]): Steps {
    const steps: Steps = new Map();
    for (const { id } of stages) {
        addStep(steps, entering(id), leaving(id));
        const children = stages.filter((stage) => stage.parent === id);
        const first = children.find((child) => child.kind === "start") ?? children[0];
        if (first) addStep(steps, entering(id), entering(first.id));
        for (const child of lastStages(children)) addStep(steps, leaving(child.id), leaving(id));
    }
    for (const { from, to } of transitions) addStep(steps, leaving(from), entering(to));
    return steps;
}

/** Without an end of its own, a group can be left from any of its stages. */
function lastStages(children: Stage[]): Stage[] {
    const ends = children.filter((child) => child.kind === "end");
    return ends.length > 0 ? ends : children;
}

function addStep(steps: Steps, from: string, to: string): void {
    const targets = steps.get(from);
    if (targets) targets.push(to);
    else steps.set(from, [to]);
}

function reverse(steps: Steps): Steps {
    const reversed: Steps = new Map();
    for (const [from, targets] of steps) {
        for (const to of targets) addStep(reversed, to, from);
    }
    return reversed;
}

function follow(steps: Steps, from: string[]): Set<string> {
    const reached = new Set(from);
    // A `Set` also visits what is added while it is iterated.
    for (const point of reached) {
        for (const next of steps.get(point) ?? []) reached.add(next);
    }
    return reached;
}
