import type { DefinitionKind, Factory } from "../src/types.ts";
import { loadFactory } from "./load-factory.ts";

const KINDS: readonly DefinitionKind[] = ["agent", "skill", "rule", "hook"];

const [root = process.cwd()] = process.argv.slice(2);
const factory = await loadFactory(root);

if (factory.problems.length > 0) {
    for (const { path, message } of factory.problems) console.log(`${path}: ${message}`);
    process.exitCode = 1;
} else {
    console.log(summarize(factory));
}

function summarize({ name, stages, definitions }: Factory): string {
    const counts = KINDS.map((kind) =>
        count(definitions.filter((definition) => definition.kind === kind).length, kind),
    );
    return `${name}: ${[count(stages.length, "stage"), ...counts].join(", ")}, no problems`;
}

function count(amount: number, noun: string): string {
    return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
}
