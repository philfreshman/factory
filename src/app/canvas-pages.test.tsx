// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "@/app/app";
import { fixture } from "../../model/fixture";

// With the real graphs, unlike in `app.test.tsx`.

afterEach(() => {
    cleanup();
    sessionStorage.clear();
});

function open(address: string) {
    window.location.hash = address;
    render(<App factory={fixture} />);
}

const panel = () => within(screen.getByRole("complementary"));
const isPressed = (name: RegExp) =>
    screen.getByRole("button", { name }).getAttribute("aria-pressed");

it("marks the stage in the address on the canvas", () => {
    open("#/blueprint/stage/build");
    expect(isPressed(/^Stage Build\b/)).toBe("true");
    expect(isPressed(/^Stage Check\b/)).toBe("false");
});

it("marks the definition in the address in the graph", () => {
    open("#/dependencies/agents/builder");
    expect(isPressed(/^builder\b/)).toBe("true");
    expect(isPressed(/^checker\b/)).toBe("false");
});

it.each([
    ["#/blueprint", "Build", "Build"],
    ["#/blueprint/stage/build", "Overview", "Overview"],
    ["#/dependencies", "builder", "builder"],
])("from %s, the link %s moves the focus to the new title", async (address, link, title) => {
    open(address);
    const element = panel().getByRole("link", { name: link });
    element.focus();
    // happy-dom doesn't follow links to an anchor by itself.
    act(() => {
        window.location.hash = element.getAttribute("href") ?? "";
    });
    await waitFor(() =>
        expect(document.activeElement).toBe(
            panel().getByRole("heading", { name: title, level: 2 }),
        ),
    );
});

describe("zoom and position", () => {
    const view = () =>
        document.querySelector<HTMLElement>(".react-flow__viewport")?.style.transform;

    function goTo(address: string) {
        act(() => {
            window.location.hash = address;
            window.dispatchEvent(new HashChangeEvent("hashchange"));
        });
    }

    it.each([
        ["#/blueprint", "factory-blueprint-view", "#/dependencies"],
        ["#/dependencies", "factory-dependencies-view", "#/blueprint"],
    ])("of %s are the same after a visit to another page", async (address, key, otherAddress) => {
        open(address);
        const fitted = view();
        fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
        await waitFor(() => expect(sessionStorage.getItem(key)).not.toBeNull());
        const zoomed = view();
        expect(zoomed).not.toBe(fitted);
        goTo(otherAddress);
        expect(view()).not.toBe(zoomed);
        goTo(address);
        expect(view()).toBe(zoomed);
    });

    it("are forgotten when the graph is fitted to the window", () => {
        sessionStorage.setItem("factory-blueprint-view", '{"x":10,"y":20,"zoom":0.5}');
        open("#/blueprint");
        expect(view()).toBe("translate(10px,20px) scale(0.5)");
        fireEvent.click(screen.getByRole("button", { name: "Fit to window" }));
        expect(sessionStorage.getItem("factory-blueprint-view")).toBeNull();
    });

    it.each(["not JSON", "null", '{"x":10}'])("ignore a stored %s", (stored) => {
        open("#/blueprint");
        const fitted = view();
        cleanup();
        sessionStorage.setItem("factory-blueprint-view", stored);
        open("#/blueprint");
        expect(view()).toBe(fitted);
    });
});
