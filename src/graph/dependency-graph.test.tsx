// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { fixture } from "../../model/fixture";
import { DependencyGraph } from "./dependency-graph";

afterEach(cleanup);

function show() {
    const onSelect = vi.fn();
    render(<DependencyGraph factory={fixture} selected={null} onSelect={onSelect} />);
    return onSelect;
}

const builder = () => screen.getByRole("button", { name: "builder, agent" });

it("selects a definition with a click or the keyboard", () => {
    const onSelect = show();
    fireEvent.click(builder());
    expect(onSelect).toHaveBeenLastCalledWith("agent:builder");
    fireEvent.keyDown(builder(), { key: "Escape" });
    expect(onSelect).toHaveBeenLastCalledWith(null);
    fireEvent.keyDown(builder(), { key: "Enter" });
    expect(onSelect).toHaveBeenLastCalledWith("agent:builder");
});

it("selects nothing with the blueprint, which is no definition", () => {
    const onSelect = show();
    fireEvent.click(screen.getByText("sample"));
    expect(onSelect).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("button", { name: /sample/ })).toBeNull();
});
