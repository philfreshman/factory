// Draws the blueprint with the way that an issue, or the run between two issues, takes through it.

import type { Graph, IssueView, View } from "../types/index.d.ts";
import { GRAPH_LAYOUT } from "./graph-layout.mjs";
import { drawGraph } from "./graph.mjs";
import type { PanelContext } from "./panel-parts.tsx";

/** The blueprint without a run, in which no stage was reached. */
const EMPTY_GRAPH: Graph = { steps: [], taken: {} };

/** Nothing where it can't be drawn. An issue that has not started shows where the run is instead. */
export function drawBlueprint(
    { issue, view }: { issue?: IssueView; view?: View },
    { ui: { Box }, Svg }: PanelContext,
) {
    if (!Svg) return null;
    const { source, alt } = issue?.graph
        ? drawGraph(GRAPH_LAYOUT, issue.graph, issue.number)
        : drawGraph(GRAPH_LAYOUT, view?.graph ?? EMPTY_GRAPH);
    return (
        <Box flexDirection="column" alignItems="center">
            <Svg source={source} alt={alt} />
        </Box>
    );
}
