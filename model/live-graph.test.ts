// @vitest-environment node
import { expect, it } from "vitest";
import { GRAPH_LAYOUT } from "../plugin/hooks/graph-layout.mjs";
import { fixture } from "./fixture.ts";
import { layoutLiveGraph } from "./live-graph.ts";
import { loadFactory } from "./load-factory.ts";

it("is the layout that the plugin has, so run `bun run write:graph` if this fails", async () => {
    // As text, because the module leaves out what is undefined.
    const layout = JSON.stringify(layoutLiveGraph(await loadFactory(process.cwd())));
    expect(GRAPH_LAYOUT).toEqual(JSON.parse(layout));
});

it("keeps every stage and every line inside the drawing", () => {
    const { width, height, stages, lines } = layoutLiveGraph(fixture);
    expect(stages.map(({ id }) => id)).toEqual(fixture.stages.map(({ id }) => id));
    expect(lines.map(({ id }) => id).toSorted()).toEqual(
        fixture.transitions.map(({ id }) => id).toSorted(),
    );
    const corners = [
        ...stages.flatMap((stage) => [
            stage,
            { x: stage.x + stage.width, y: stage.y + stage.height },
        ]),
        ...lines.flatMap(({ start, tip }) => [start, tip]),
    ];
    for (const { x, y } of corners) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(height);
    }
});
