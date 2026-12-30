import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { readBlueprint } from "../model/blueprint.ts";
import { readStages } from "../plugin/hooks/blueprint.mjs";

const PATH = "plugin/factory.yaml";
const content = readFileSync(new URL(`../${PATH}`, import.meta.url), "utf8");
const stages = readStages(content);

test("reads the same stages as a real YAML parser", () => {
    const { stages: expected, transitions } = readBlueprint({ path: PATH, content }, () => {});
    expect(
        stages.map(({ id, name, kind, color, worker, skill, isInner, maxRounds }) => ({
            id,
            name,
            kind,
            color,
            worker: (worker && `agent:${worker}`) ?? (skill && `skill:${skill}`),
            isInner,
            maxRounds,
        })),
    ).toEqual(
        expected.map(({ id, name, kind, color, worker, parent }) => {
            const limits = transitions.flatMap(({ from, limit }) =>
                from === id && limit ? [limit] : [],
            );
            return {
                id,
                name,
                kind,
                color,
                worker,
                isInner: parent !== undefined,
                maxRounds: limits.length > 0 ? Math.max(...limits) : undefined,
            };
        }),
    );
});

test("knows the words of each verdict and result", () => {
    const results = stages.filter((stage) => stage.results.length > 0);
    expect(Object.fromEntries(results.map((stage) => [stage.id, stage.results]))).toEqual({
        clarify: ["implement", "plan", "blocked"],
        delivery: ["merged", "next slice", "partly merged", "ready", "waiting"],
        triage: ["implement", "plan", "blocked"],
        implement: ["pushed", "blocked"],
        review: ["approved", "changes"],
        land: ["merged", "ready", "changes", "unreviewed", "waiting"],
    });
});

test("knows why a human merges, in the same words for Land and Delivery", () => {
    const words = ["deploys", "project rule", "needs approval"];
    const reasons = stages.filter((stage) => stage.reasons.length > 0);
    expect(reasons.map((stage) => [stage.id, stage.reasons])).toEqual([
        ["delivery", words],
        ["land", words],
    ]);
});
