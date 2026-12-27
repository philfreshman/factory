import type { DefinitionId, Factory, Stage, Transition } from "../../types";
import { limitText } from "./label";

/** `agent:triage` as "triage agent". */
export function workerText(worker: DefinitionId): string {
    const [kind, ...name] = worker.split(":");
    return `${name.join(":")} ${kind}`;
}

/** Who runs the stages of a group: its own worker, or the coordinator of the whole blueprint. */
export function runnerOf(group: Stage, factory: Factory): DefinitionId | undefined {
    return group.worker ?? factory.coordinator;
}

/** Without start and end, which only mark where the group begins and ends. */
export function nestedStagesText(group: Stage, stages: Stage[]): string {
    const count = stages.filter(
        ({ parent, kind }) => parent === group.id && kind !== "start" && kind !== "end",
    ).length;
    return `${count} nested ${count === 1 ? "stage" : "stages"}`;
}

export function describeStage(stage: Stage, factory: Factory, isJevOn: boolean): string {
    const group = factory.stages.find(({ id }) => id === stage.parent);
    const parts = [
        `Stage ${stage.name}`,
        group && `in ${group.name}`,
        stage.kind === "group" && nestedStagesText(stage, factory.stages),
        stage.worker && `done by the ${workerText(stage.worker)}`,
        isJevOn && stage.jev && "with Jev",
    ];
    return parts.filter(Boolean).join(", ");
}

export function describeTransition(transition: Transition, stages: Stage[]): string {
    const parts = [
        `Transition from ${nameOf(transition.from, stages)} to ${nameOf(transition.to, stages)}.`,
        withoutBackticks(transition.when),
        transition.gate && describeGate(transition.gate),
        transition.limit !== undefined && describeLimit(transition.limit),
    ];
    return parts.filter(Boolean).join(" ");
}

export function describeGate(gate: string): string {
    return `A human decides: ${withoutBackticks(gate)}`;
}

export function describeLimit(limit: number): string {
    return `At most ${limit} ${limit === 1 ? "time" : "times"} in one run (${limitText(limit)}).`;
}

function nameOf(stageId: string, stages: Stage[]): string {
    return stages.find(({ id }) => id === stageId)?.name ?? stageId;
}

/** A screen reader says each backtick. */
function withoutBackticks(text: string): string {
    return text.replaceAll("`", "");
}
