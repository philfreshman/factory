import type { Factory, Stage } from "@/types";

/** The factory with the texts of a project that uses Jev, or the same one if Jev is off. */
export function withJev(factory: Factory, isOn: boolean): Factory {
    if (!isOn) {
        return factory;
    }
    return {
        ...factory,
        description: joinTexts(factory.description, factory.jev),
        stages: factory.stages.map((stage): Stage =>
            stage.jev === undefined
                ? stage
                : { ...stage, summary: joinTexts(stage.summary, stage.jev) },
        ),
    };
}

function joinTexts(...texts: (string | undefined)[]): string {
    return texts.filter(Boolean).join(" ");
}
