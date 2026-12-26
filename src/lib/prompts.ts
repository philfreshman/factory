import { BLUEPRINT_ID } from "@/types";
import type { Definition, Factory, Stage, Transition } from "@/types";

/** The start of a prompt. It ends with a space, so that the person goes on typing. */
function changePrompt(what: string, path: string): string {
    return `In the factory, change the ${what} (${path}): `;
}

export function blueprintPrompt(factory: Factory): string {
    return changePrompt(BLUEPRINT_ID, factory.blueprintPath);
}

export function stagePrompt(factory: Factory, stage: Stage): string {
    return changePrompt(`stage \`${stage.id}\` of the blueprint`, factory.blueprintPath);
}

export function transitionPrompt(factory: Factory, transition: Transition): string {
    return changePrompt(`transition \`${transition.id}\` of the blueprint`, factory.blueprintPath);
}

export function definitionPrompt(definition: Definition): string {
    return changePrompt(`${definition.kind} \`${definition.name}\``, definition.path);
}
