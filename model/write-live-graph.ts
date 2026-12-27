import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { layoutLiveGraph, LIVE_GRAPH_PATH, toLiveGraphModule } from "./live-graph.ts";
import { loadFactory } from "./load-factory.ts";

const root = process.cwd();
await writeFile(
    join(root, LIVE_GRAPH_PATH),
    toLiveGraphModule(layoutLiveGraph(await loadFactory(root))),
);
