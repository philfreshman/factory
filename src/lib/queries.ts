import { BLUEPRINT_ID } from "@/types";
import type {
    BlueprintSelection,
    Definition,
    DefinitionId,
    DefinitionKind,
    Dependency,
    DependencyVia,
    Factory,
    FactoryFile,
    Stage,
    Transition,
} from "@/types";

/** The other end of a dependency, seen from one definition. */
export interface Relation {
    id: Dependency["from"];
    via: DependencyVia[];
}

export function findDefinition(factory: Factory, id: DefinitionId): Definition | undefined {
    return factory.definitions.find((definition) => definition.id === id);
}

export function definitionsOfKind(factory: Factory, kind: DefinitionKind): Definition[] {
    return factory.definitions.filter((definition) => definition.kind === kind);
}

export function findStage(factory: Factory, id: string): Stage | undefined {
    return factory.stages.find((stage) => stage.id === id);
}

export function findTransition(factory: Factory, id: string): Transition | undefined {
    return factory.transitions.find((transition) => transition.id === id);
}

export function findFile(factory: Factory, path: string): FactoryFile | undefined {
    return factory.files.find((file) => file.path === path);
}

export function usesOf(factory: Factory, id: Dependency["from"]): Relation[] {
    return factory.dependencies
        .filter((dependency) => dependency.from === id)
        .map((dependency) => ({ id: dependency.to, via: dependency.via }));
}

export function usedByOf(factory: Factory, id: Dependency["to"]): Relation[] {
    return factory.dependencies
        .filter((dependency) => dependency.to === id)
        .map((dependency) => ({ id: dependency.from, via: dependency.via }));
}

export function stagesDoneBy(factory: Factory, id: DefinitionId): Stage[] {
    return factory.stages.filter((stage) => stage.worker === id);
}

export function nestedStagesOf(factory: Factory, id: string): Stage[] {
    return factory.stages.filter((stage) => stage.parent === id);
}

/** How many stages this one is nested in. */
export function depthOf(factory: Factory, stage: Stage): number {
    const parent = stage.parent === undefined ? undefined : findStage(factory, stage.parent);
    return parent ? depthOf(factory, parent) + 1 : 0;
}

/** The name of a stage. A nested one whose name exists twice also gets the name of its parent. */
export function stageLabel(factory: Factory, id: string): string {
    const stage = findStage(factory, id);
    if (!stage) {
        return id;
    }
    const isUnique = factory.stages.filter((other) => other.name === stage.name).length === 1;
    return isUnique || stage.parent === undefined
        ? stage.name
        : `${stageLabel(factory, stage.parent)} ${stage.name}`;
}

export function transitionLabel(factory: Factory, transition: Transition): string {
    return `${stageLabel(factory, transition.from)} → ${stageLabel(factory, transition.to)}`;
}

export function selectionExists(factory: Factory, selection: BlueprintSelection): boolean {
    switch (selection?.type) {
        case undefined:
            return true;
        case "stage":
            return findStage(factory, selection.id) !== undefined;
        case "transition":
            return findTransition(factory, selection.id) !== undefined;
    }
}

/** What to call either end of a dependency. */
export function relationName(factory: Factory, id: Dependency["from"]): string {
    return id === BLUEPRINT_ID ? "Blueprint" : (findDefinition(factory, id)?.name ?? id);
}
