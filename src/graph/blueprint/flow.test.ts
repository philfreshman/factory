import { expect, it } from "vitest";
import { fixture } from "../../../model/fixture";
import type { BlueprintSelection } from "../../types";
import { toEdges } from "./flow";
import { layoutBlueprint } from "./layout";

const emphasisWith = (selection: BlueprintSelection) =>
    toEdges(layoutBlueprint(fixture), fixture, selection).map(({ data }) => data?.emphasis);

it("highlights the transitions into and out of the selected stage", () => {
    expect(emphasisWith({ type: "stage", id: "build" })).toEqual([
        "none",
        "related",
        "related",
        "none",
    ]);
});

it("highlights only the selected transition", () => {
    expect(emphasisWith({ type: "transition", id: "check->build" })).toEqual([
        "none",
        "none",
        "selected",
        "none",
    ]);
});
