// @vitest-environment happy-dom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { App } from "@/app/app";
import { fixture } from "../../model/fixture";

// With the real graphs, unlike in `app.test.tsx`.

afterEach(cleanup);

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
