import { basename, resolve } from "node:path";
import type { Definition, Factory } from "../src/types.ts";
import { readBlueprint } from "./blueprint.ts";
import { readDefinitions } from "./definitions.ts";
import { findDependencies } from "./dependencies.ts";
import { readHooks } from "./hooks.ts";
import { BLUEPRINT_PATH } from "./paths.ts";
import { reportUnreachableStages } from "./reachability.ts";
import { readFactoryFolder } from "./read-folder.ts";
import {
    reportUnknownPaths,
    reportUnknownSettings,
    reportUnknownWorkers,
} from "./reference-problems.ts";
import { createProblemList, type Report } from "./report.ts";

/** Reads `<root>/plugin/`. What is broken there ends up in `problems` and never throws. */
export async function loadFactory(root: string): Promise<Factory> {
    const { report, all: allProblems } = createProblemList();
    const folder = await readFactoryFolder(root, report);
    const blueprintFile = folder.files.find((file) => file.path === BLUEPRINT_PATH);
    const blueprint = readBlueprint(blueprintFile, report);
    const { stages, transitions } = blueprint;
    const definitions = keepUniqueIds(
        [...readDefinitions(folder.files, report), ...readHooks(folder, report)],
        report,
    );

    reportUnreachableStages(stages, transitions, report);
    reportUnknownWorkers(blueprint, definitions, report);
    reportUnknownSettings(definitions, report);
    reportUnknownPaths(folder, report);

    return {
        name: blueprint.name ?? basename(resolve(root)),
        description: blueprint.description,
        jev: blueprint.jev,
        blueprintPath: BLUEPRINT_PATH,
        coordinator: blueprint.coordinator,
        stages,
        transitions,
        definitions,
        dependencies: findDependencies(blueprint, definitions, folder.files),
        files: folder.files,
        problems: allProblems(),
    };
}

function keepUniqueIds(definitions: Definition[], report: Report): Definition[] {
    const unique = new Map<string, Definition>();
    for (const definition of definitions) {
        const first = unique.get(definition.id);
        if (first) {
            report(
                definition.path,
                `The ${definition.kind} \`${definition.name}\` exists already in \`${first.path}\`. Rename one, as only the first is shown.`,
            );
        } else {
            unique.set(definition.id, definition);
        }
    }
    return [...unique.values()];
}
