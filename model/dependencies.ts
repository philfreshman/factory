import { dirname } from "node:path/posix";
import { HOOKS_CONFIG_PATH } from "../src/plugin-names.ts";
import {
    BLUEPRINT_ID,
    type Definition,
    type Dependency,
    type DependencyVia,
    type FactoryFile,
} from "../src/types.ts";
import type { Blueprint } from "./blueprint.ts";
import { findCommands, findPaths } from "./mentions.ts";
import { BLUEPRINT_PATH, isInFolder } from "./paths.ts";
import { findSettingReferences } from "./setting-references.ts";

type NodeId = Dependency["from"];
type AddDependency = (from: NodeId, to: NodeId | undefined, via: DependencyVia) => void;

export function findDependencies(
    blueprint: Blueprint,
    definitions: Definition[],
    files: FactoryFile[],
): Dependency[] {
    const known = new Set<NodeId>([BLUEPRINT_ID, ...definitions.map(({ id }) => id)]);
    const dependencies = new Map<string, Dependency>();
    const add: AddDependency = (from, to, via) => {
        if (to === undefined || to === from || !known.has(to)) return;
        const key = `${from}\n${to}`;
        const dependency = dependencies.get(key) ?? { from, to, via: [] };
        if (!dependency.via.includes(via)) dependency.via.push(via);
        dependencies.set(key, dependency);
    };

    addStages(blueprint, add);
    for (const definition of definitions) {
        for (const { to } of findSettingReferences(definition)) add(definition.id, to, "setting");
        addMentions(definition, definition, definitions, add);
    }
    addSupportingFiles(definitions, files, add);
    return [...dependencies.values()];
}

function addStages(blueprint: Blueprint, add: AddDependency): void {
    add(BLUEPRINT_ID, blueprint.coordinator, "stage");
    for (const stage of blueprint.stages) add(BLUEPRINT_ID, stage.worker, "stage");
}

function addMentions(
    from: Definition,
    { body, path: fromPath }: Pick<Definition, "body" | "path">,
    definitions: Definition[],
    add: AddDependency,
): void {
    for (const path of findPaths(body, fromPath)) {
        const to = path === BLUEPRINT_PATH ? BLUEPRINT_ID : findOwner(path, definitions)?.id;
        add(from.id, to, "mention");
    }
    for (const command of findCommands(body)) add(from.id, `skill:${command}`, "mention");
}

function addSupportingFiles(
    definitions: Definition[],
    files: FactoryFile[],
    add: AddDependency,
): void {
    for (const { path, content } of files) {
        const owner = findOwner(path, definitions);
        if (owner && owner.path !== path)
            addMentions(owner, { body: content, path }, definitions, add);
    }
}

/**
 * The definition that a file belongs to. A skill owns everything in its folder, and
 * `hooks.json` belongs to none, although commands without a script are written there.
 */
function findOwner(path: string, definitions: Definition[]): Definition | undefined {
    return definitions.find(
        (definition) =>
            (definition.path === path && path !== HOOKS_CONFIG_PATH) ||
            (definition.kind === "skill" && isInFolder(path, dirname(definition.path))),
    );
}
