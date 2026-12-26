import type { Definition, DefinitionId } from "../src/types.ts";
import type { Blueprint } from "./blueprint.ts";
import { findPaths } from "./mentions.ts";
import {
    AGENTS_FOLDER,
    BLUEPRINT_PATH,
    HOOKS_FOLDER,
    isPersonal,
    RULES_FOLDER,
    SKILLS_FOLDER,
} from "./paths.ts";
import type { FactoryFolder } from "./read-folder.ts";
import type { Report } from "./report.ts";
import { findSettingReferences } from "./setting-references.ts";

/** A text may name these before the first file is in them. */
const STANDARD_FOLDERS = new Set([AGENTS_FOLDER, HOOKS_FOLDER, RULES_FOLDER, SKILLS_FOLDER]);

export function reportUnknownWorkers(
    blueprint: Blueprint,
    definitions: Definition[],
    report: Report,
): void {
    const known = idsOf(definitions);
    const { foreman, stages } = blueprint;
    if (foreman && !known.has(foreman)) {
        report(BLUEPRINT_PATH, `The foreman is ${describeMissing(foreman)}`);
    }
    for (const { id, worker } of stages) {
        if (!worker || known.has(worker)) continue;
        report(BLUEPRINT_PATH, `The stage \`${id}\` is done by ${describeMissing(worker)}`);
    }
}

export function reportUnknownSettings(definitions: Definition[], report: Report): void {
    const known = idsOf(definitions);
    for (const definition of definitions) {
        for (const { key, to } of findSettingReferences(definition)) {
            if (known.has(to)) continue;
            report(definition.path, `The setting \`${key}\` names ${describeMissing(to)}`);
        }
    }
}

export function reportUnknownPaths(folder: FactoryFolder, report: Report): void {
    for (const { path, content } of folder.files) {
        if (!isProse(path)) continue;
        for (const mention of findPaths(content, path)) {
            if (folder.paths.has(mention) || isPersonal(mention) || STANDARD_FOLDERS.has(mention)) {
                continue;
            }
            report(path, `The text names \`${mention}\`, which doesn't exist. Correct the path.`);
        }
    }
}

/** A script may name a file that it creates itself. */
function isProse(path: string): boolean {
    return path.endsWith(".md") || path === BLUEPRINT_PATH;
}

function idsOf(definitions: Definition[]): Set<DefinitionId> {
    return new Set(definitions.map((definition) => definition.id));
}

function describeMissing(id: DefinitionId): string {
    const [kind, name] = [id.slice(0, id.indexOf(":")), id.slice(id.indexOf(":") + 1)];
    return `the ${kind} \`${name}\`, which doesn't exist. Create it or correct the name.`;
}
