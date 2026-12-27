import type {
    DefinitionId,
    DefinitionKind,
    FactoryFile,
    Stage,
    StageColor,
    StageKind,
    Transition,
} from "../src/types.ts";
import { BLUEPRINT_PATH } from "./paths.ts";
import type { Report } from "./report.ts";
import { type Fields, isFields, toOptionalText, toText, toTextList } from "./values.ts";
import { readYamlFields } from "./yaml.ts";

export interface Blueprint {
    name?: string;
    description: string;
    jev?: string;
    coordinator?: DefinitionId;
    stages: Stage[];
    transitions: Transition[];
}

const STAGE_KINDS: readonly StageKind[] = ["start", "work", "group", "end"];
const STAGE_COLORS: readonly StageColor[] = ["blue", "orange", "pink", "purple", "green", "teal"];

export function readBlueprint(file: FactoryFile | undefined, report: Report): Blueprint {
    if (!file) report(BLUEPRINT_PATH, "The blueprint is missing. Create this file with `stages`.");
    const fields = file ? readYamlFields(file.path, file.content, report) : undefined;
    if (!fields) return { description: "", stages: [], transitions: [] };

    const stages = readStages(fields.stages, report);
    const transitions = readTransitions(fields.transitions, stages, report);
    reportHiddenStages(stages, report);
    reportHiddenTransitions(stages, transitions, report);
    return {
        name: toOptionalText(fields.name),
        description: toText(fields.description),
        jev: toOptionalText(fields.jev),
        coordinator: definitionId("skill", fields.coordinator),
        stages,
        transitions,
    };
}

function readStages(value: unknown, report: Report): Stage[] {
    const stages = new Map<string, Stage>();
    const addStages = (list: unknown, key: string, parent?: string): void => {
        for (const fields of readFieldsList(list, key, report)) {
            const id = toText(fields.id);
            if (!id) {
                report(BLUEPRINT_PATH, `A stage in ${key} has no \`id\`. Add one.`);
                continue;
            }
            if (stages.has(id)) {
                report(
                    BLUEPRINT_PATH,
                    `Two stages have the id \`${id}\`. Rename one, as only the first is used.`,
                );
                continue;
            }
            stages.set(id, readStage(id, fields, parent, report));
            addStages(fields.stages, `\`stages\` of \`${id}\``, id);
        }
    };
    addStages(value, "`stages`");
    return [...stages.values()];
}

function readStage(id: string, fields: Fields, parent: string | undefined, report: Report): Stage {
    return {
        id,
        name: toOptionalText(fields.name) ?? id,
        kind: readKind(id, fields, report),
        summary: toText(fields.summary),
        jev: toOptionalText(fields.jev),
        parent,
        worker: definitionId("agent", fields.worker) ?? definitionId("skill", fields.skill),
        color: readColor(id, fields.color, report),
        inputs: toTextList(fields.inputs),
        outputs: toTextList(fields.outputs),
        integrations: toTextList(fields.integrations),
    };
}

function readKind(id: string, fields: Fields, report: Report): StageKind {
    const kind = STAGE_KINDS.find((known) => known === fields.kind);
    if (kind) return kind;
    reportUnknownValue(id, "kind", fields.kind, STAGE_KINDS, report);
    return fields.stages ? "group" : "work";
}

function readColor(id: string, value: unknown, report: Report): StageColor | undefined {
    if (value === undefined || value === null) return undefined;
    const color = STAGE_COLORS.find((known) => known === value);
    if (!color) reportUnknownValue(id, "color", value, STAGE_COLORS, report);
    return color;
}

function reportUnknownValue(
    id: string,
    key: string,
    value: unknown,
    known: readonly string[],
    report: Report,
): void {
    const text = toText(value);
    const mistake = text ? `has the unknown ${key} \`${text}\`` : `has no \`${key}\``;
    report(BLUEPRINT_PATH, `The stage \`${id}\` ${mistake}. Use one of: ${known.join(", ")}.`);
}

function readTransitions(value: unknown, stages: Stage[], report: Report): Transition[] {
    const stageIds = new Set(stages.map((stage) => stage.id));
    const transitions = new Map<string, Transition>();
    for (const fields of readFieldsList(value, "`transitions`", report)) {
        const transition = readTransition(fields, report);
        const { id } = transition;
        if (!hasKnownStages(transition, stageIds, report)) continue;
        if (transitions.has(id)) {
            report(
                BLUEPRINT_PATH,
                `The transition \`${id}\` exists twice. Merge them, as only the first is used.`,
            );
            continue;
        }
        transitions.set(id, transition);
    }
    return [...transitions.values()];
}

function readTransition(fields: Fields, report: Report): Transition {
    const from = toText(fields.from);
    const to = toText(fields.to);
    const id = `${from}->${to}`;
    return {
        id,
        from,
        to,
        when: toText(fields.when),
        gate: toOptionalText(fields.gate),
        limit: readLimit(id, fields.limit, report),
    };
}

function readLimit(id: string, value: unknown, report: Report): number | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
    report(
        BLUEPRINT_PATH,
        `The limit of the transition \`${id}\` must be a whole number above 0, such as \`limit: 3\`.`,
    );
    return undefined;
}

/** The canvas draws nested stages only in a group. */
function reportHiddenStages(stages: Stage[], report: Report): void {
    const parents = new Set(stages.map((stage) => stage.parent));
    for (const { id, kind } of stages) {
        if (kind === "group" || !parents.has(id)) continue;
        report(
            BLUEPRINT_PATH,
            `The stage \`${id}\` has nested stages, which only a group shows. Give it \`kind: group\`.`,
        );
    }
}

/** The canvas has no way to draw a line from a group to its own inside. */
function reportHiddenTransitions(stages: Stage[], transitions: Transition[], report: Report): void {
    const parentOf = new Map(stages.map((stage) => [stage.id, stage.parent]));
    const isInside = (id: string, group: string): boolean => {
        for (let parent = parentOf.get(id); parent; parent = parentOf.get(parent)) {
            if (parent === group) return true;
        }
        return false;
    };
    for (const { id, from, to } of transitions) {
        if (!isInside(from, to) && !isInside(to, from)) continue;
        report(
            BLUEPRINT_PATH,
            `The transition \`${id}\` connects a group with a stage inside it. Use a start or an end inside the group.`,
        );
    }
}

function hasKnownStages(
    transition: Transition,
    stageIds: ReadonlySet<string>,
    report: Report,
): boolean {
    const unknownEnds = (["from", "to"] as const).filter((end) => !stageIds.has(transition[end]));
    for (const end of unknownEnds) {
        report(
            BLUEPRINT_PATH,
            `The transition \`${transition.id}\` has an unknown stage in \`${end}\`. Use the id of a stage.`,
        );
    }
    return unknownEnds.length === 0;
}

function readFieldsList(value: unknown, key: string, report: Report): Fields[] {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value) && value.every(isFields)) return value;
    report(
        BLUEPRINT_PATH,
        `Every entry in ${key} must have keys with values, such as \`- id: plan\`.`,
    );
    return Array.isArray(value) ? value.filter(isFields) : [];
}

function definitionId(kind: DefinitionKind, name: unknown): DefinitionId | undefined {
    const text = toText(name);
    return text ? `${kind}:${text}` : undefined;
}
