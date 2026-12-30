import { expect, test } from "vitest";
import { findWorker } from "../plugin/hooks/usage.mjs";

const AGENTS = [
    { id: "a1", type: "factory:orchestrator" },
    { id: "a2", type: "factory:implementer", parentId: "a1" },
    { id: "a3", type: "Explore", parentId: "a2" },
    { id: "a4", type: "Explore", parentId: "a3" },
    { id: "b1", type: "Explore" },
    { id: "c1", type: "Explore", parentId: "c2" },
    { id: "c2", type: "Explore", parentId: "c1" },
];

test.each([
    ["a worker", "a2", "a2"],
    ["the helper of a worker", "a3", "a2"],
    ["the helper of a helper", "a4", "a2"],
    ["an agent outside of the factory", "b1", undefined],
    ["agents that name each other", "c1", undefined],
    ["an agent that isn't listed", "x", undefined],
    ["the session itself", undefined, undefined],
])("the tokens of %s count for its worker", (_name, id, worker) => {
    expect(findWorker(AGENTS, id)?.id).toBe(worker);
});
