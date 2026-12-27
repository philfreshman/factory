// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fixture } from "../../model/fixture";
import type { BlueprintSelection } from "../types";
import { BlueprintCanvas } from "./blueprint-canvas";

afterEach(cleanup);

function show(selection: BlueprintSelection = null, isJevOn = false) {
    const onSelect = vi.fn();
    const { container } = render(
        <BlueprintCanvas
            factory={fixture}
            selection={selection}
            isJevOn={isJevOn}
            onSelect={onSelect}
        />,
    );
    return { onSelect, container };
}

const stage = (name: RegExp) => screen.getByRole("button", { name });
const BUILD = /^Stage Build, in Delivery, done by the builder agent$/;
const TO_CHECK = /^Transition from Build to Check\./;

describe("selection", () => {
    it("selects a stage or a transition with a click, and nothing on the empty canvas", () => {
        const { onSelect, container } = show();
        fireEvent.click(stage(BUILD));
        expect(onSelect).toHaveBeenLastCalledWith({ type: "stage", id: "build" });
        fireEvent.click(stage(TO_CHECK));
        expect(onSelect).toHaveBeenLastCalledWith({ type: "transition", id: "build->check" });
        const pane = container.querySelector(".react-flow__pane");
        if (!pane) throw new Error("No pane");
        fireEvent.click(pane);
        expect(onSelect).toHaveBeenLastCalledWith(null);
    });

    it("works with the keyboard", () => {
        const { onSelect } = show();
        expect(stage(BUILD).tabIndex).toBe(0);
        fireEvent.keyDown(stage(BUILD), { key: "Enter" });
        expect(onSelect).toHaveBeenLastCalledWith({ type: "stage", id: "build" });
        fireEvent.keyDown(stage(TO_CHECK), { key: " " });
        expect(onSelect).toHaveBeenLastCalledWith({ type: "transition", id: "build->check" });
        fireEvent.keyDown(stage(BUILD), { key: "Escape" });
        expect(onSelect).toHaveBeenLastCalledWith(null);
    });

    it("selects the stage of an integration", () => {
        const { onSelect } = show();
        fireEvent.click(screen.getByText("GitHub"));
        expect(onSelect).toHaveBeenLastCalledWith({ type: "stage", id: "start" });
    });

    it("marks only what is selected", () => {
        show({ type: "stage", id: "build" });
        const pressed = screen.getAllByRole("button", { pressed: true });
        expect(pressed).toEqual([stage(BUILD)]);
    });
});

it("names gates and limits, and says who runs a group", () => {
    show();
    expect(screen.getByText("A human decides: The human agrees.")).toBeDefined();
    expect(screen.getByText("max 3")).toBeDefined();
    expect(screen.getByText(/^At most 3 times in one run/)).toBeDefined();
    expect(screen.getByText("2 nested stages")).toBeDefined();
    expect(screen.getByText("Run by deliver")).toBeDefined();
});

it("says that a group with a worker of its own is run by it", () => {
    const stages = fixture.stages.map((entry) =>
        entry.id === "delivery" ? { ...entry, worker: "agent:builder" as const } : entry,
    );
    render(
        <BlueprintCanvas
            factory={{ ...fixture, stages }}
            selection={null}
            isJevOn={false}
            onSelect={() => {}}
        />,
    );
    expect(screen.getByText("Run by builder")).toBeDefined();
    expect(screen.queryByText("Run by deliver")).toBeNull();
});

it("marks the stages with a text about Jev, only while it is on", () => {
    show();
    expect(screen.queryByText("Jev")).toBeNull();
    cleanup();
    show(null, true);
    expect(screen.getAllByText("Jev")).toHaveLength(1);
    expect(stage(/^Stage Build, .*, with Jev$/).textContent).toContain("Jev");
    expect(stage(/^Stage Check, in Delivery, done by the checker agent$/)).toBeDefined();
});
