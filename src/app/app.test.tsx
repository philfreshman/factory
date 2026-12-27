// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import type { Factory } from "@/types";
import { fixture } from "../../model/fixture";

// The graphs measure the page, which happy-dom can't. They have tests of their own.
vi.mock("@/graph/blueprint-canvas", () => ({
    BlueprintCanvas: ({ onSelect }: { onSelect: (selection: unknown) => void }) => (
        <button type="button" onClick={() => onSelect({ type: "stage", id: "build" })}>
            Stage on the canvas
        </button>
    ),
}));
vi.mock("@/graph/dependency-graph", () => ({
    DependencyGraph: ({ onSelect }: { onSelect: (id: string) => void }) => (
        <button type="button" onClick={() => onSelect("rule:code")}>
            Rule in the graph
        </button>
    ),
}));

beforeEach(() => {
    window.location.hash = "";
    localStorage.clear();
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

function open(address: string, factory: Factory = fixture) {
    window.location.hash = address;
    render(<App factory={factory} />);
}

async function follow(link: HTMLElement) {
    // happy-dom doesn't follow links to an anchor by itself.
    act(() => {
        window.location.hash = link.getAttribute("href") ?? "";
    });
    await waitFor(() => expect(window.location.hash).toBe(link.getAttribute("href")));
}

const panel = () => within(screen.getByRole("complementary"));
const linkIn = (scope: { getByRole: typeof screen.getByRole }, name: string) =>
    scope.getByRole("link", { name }).getAttribute("href");

describe("sidebar", () => {
    it("counts each list and leaves problems out while there are none", () => {
        open("");
        const nav = within(screen.getByRole("navigation", { name: "Main" }));
        const entries = nav.getAllByRole("listitem").map((entry) => entry.textContent);
        expect(entries).toEqual([
            "Blueprint",
            "Agents2",
            "Skills1",
            "Rules1",
            "Hooks1",
            "Dependencies",
            "Files2",
        ]);
    });

    it("shows problems with their count", () => {
        const problems = [{ path: "plugin/factory.yaml", message: "No stage `x`." }];
        open("#/problems", { ...fixture, problems });
        const nav = within(screen.getByRole("navigation", { name: "Main" }));
        expect(nav.getByRole("link", { name: "Problems" }).getAttribute("aria-current")).toBe(
            "page",
        );
        expect(linkIn(within(screen.getByRole("main")), "plugin/factory.yaml")).toBe(
            "#/files/plugin/factory.yaml",
        );
    });
});

describe("blueprint", () => {
    it("lists all stages and transitions when nothing is selected", () => {
        open("");
        expect(linkIn(panel(), "Build")).toBe("#/blueprint/stage/build");
        expect(linkIn(panel(), "Build → Check")).toBe("#/blueprint/transition/build-%3Echeck");
    });

    it("shows a stage, without sections that would be empty", () => {
        open("#/blueprint/stage/check");
        expect(panel().getByRole("heading", { name: "Check" })).toBeTruthy();
        expect(linkIn(panel(), "checker")).toBe("#/agents/checker");
        expect(panel().getByText("Transitions out")).toBeTruthy();
        expect(panel().getByText("The human agrees.")).toBeTruthy();
        expect(panel().queryByText("Inputs")).toBeNull();
        expect(panel().queryByText("Nested stages")).toBeNull();
    });

    it("shows the nested stages of a group", () => {
        open("#/blueprint/stage/delivery");
        const nested = panel().getByText("Nested stages").parentElement as HTMLElement;
        expect(within(nested).getAllByRole("link")).toHaveLength(2);
    });

    it("shows when a transition is taken, its gate and its limit", async () => {
        open("#/blueprint/transition/build-%3Echeck");
        expect(panel().getByText("The branch is pushed.")).toBeTruthy();
        expect(panel().getByText("The human agrees.")).toBeTruthy();
        expect(panel().queryByText("Limit")).toBeNull();
        act(() => {
            window.location.hash = "#/blueprint/transition/check-%3Ebuild";
        });
        expect(await panel().findByText("At most 3 times in one run.")).toBeTruthy();
        expect(panel().queryByText("Gate")).toBeNull();
    });

    it("gives a selection on the canvas its own address, and a way back", async () => {
        open("");
        fireEvent.click(screen.getByText("Stage on the canvas"));
        expect(window.location.hash).toBe("#/blueprint/stage/build");
        await follow(await panel().findByRole("link", { name: "Overview" }));
        expect(await panel().findByRole("heading", { name: "Overview" })).toBeTruthy();
    });

    it("hides the panel, and shows it again for a new selection", async () => {
        open("");
        fireEvent.click(screen.getByRole("button", { name: "Hide the panel" }));
        expect(screen.queryByRole("complementary")).toBeNull();
        fireEvent.click(screen.getByText("Stage on the canvas"));
        expect(await screen.findByRole("complementary")).toBeTruthy();
    });

    it("shows the source, and keeps it while the selection changes", async () => {
        open("#/blueprint/stage/build");
        fireEvent.click(screen.getByRole("button", { name: "YAML" }));
        expect(await screen.findByText("name: sample")).toBeTruthy();
        expect(window.location.hash).toBe("#/blueprint/stage/build?view=source");
        expect(linkIn(panel(), "Overview")).toBe("#/blueprint?view=source");
    });
});

describe("what is open", () => {
    const reload = () => {
        cleanup();
        render(<App factory={fixture} />);
    };
    const sidebar = () => document.querySelector<HTMLElement>("[data-slot=sidebar]")?.dataset.state;

    it.each(["", "#/blueprint/stage/build", "#/dependencies/rules/code"])(
        "keeps the panel hidden after a reload of the address `%s`",
        (address) => {
            open(address);
            fireEvent.click(screen.getByRole("button", { name: "Hide the panel" }));
            reload();
            expect(screen.queryByRole("complementary")).toBeNull();
            fireEvent.click(screen.getByRole("button", { name: "Show the panel" }));
            reload();
            expect(screen.getByRole("complementary")).toBeTruthy();
        },
    );

    it("keeps the panel hidden on the other page, until something is selected from elsewhere", async () => {
        open("");
        fireEvent.click(screen.getByRole("button", { name: "Hide the panel" }));
        await follow(screen.getByRole("link", { name: "Dependencies" }));
        expect(await screen.findByText("Rule in the graph")).toBeTruthy();
        expect(screen.queryByRole("complementary")).toBeNull();
        act(() => {
            window.location.hash = "#/agents/builder";
        });
        await follow(await screen.findByRole("link", { name: "Build" }));
        expect(await screen.findByRole("complementary")).toBeTruthy();
    });

    it("keeps the sidebar as it was left", () => {
        open("");
        const before = sidebar();
        fireEvent.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
        const after = sidebar();
        expect(after).not.toBe(before);
        reload();
        expect(sidebar()).toBe(after);
    });

    it("stores nothing before something is opened or hidden", () => {
        open("");
        expect(localStorage.length).toBe(0);
    });

    it("works in a browser that blocks storage", () => {
        const blocked = () => {
            throw new Error("Storage is blocked.");
        };
        vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
        open("");
        fireEvent.click(screen.getByRole("button", { name: "Hide the panel" }));
        expect(screen.queryByRole("complementary")).toBeNull();
    });
});

describe("the switch for Jev", () => {
    const jev = () => screen.getByRole("switch", { name: /^Jev/ });

    it("adds the texts about Jev and takes them away again", () => {
        open("#/blueprint/stage/build");
        expect(panel().getByText("Builds it.")).toBeTruthy();
        fireEvent.click(jev());
        expect(panel().getByText("Builds it. Jev checks the report.")).toBeTruthy();
        fireEvent.click(jev());
        expect(panel().getByText("Builds it.")).toBeTruthy();
    });

    it("is off at first, and stays as it was left", () => {
        open("");
        expect(jev().getAttribute("aria-checked")).toBe("false");
        fireEvent.click(jev());
        cleanup();
        open("");
        expect(jev().getAttribute("aria-checked")).toBe("true");
        expect(panel().getByText("A sample factory. Jev looks at everything.")).toBeTruthy();
    });

    it("says that it doesn't turn Jev on", () => {
        open("");
        const explanation = document.getElementById(jev().getAttribute("aria-describedby") ?? "");
        expect(explanation?.textContent).toContain("doesn't turn it on in a project");
    });
});

describe("definitions", () => {
    it("lists the settings worth knowing", () => {
        open("#/agents");
        const cards = within(screen.getByRole("main")).getAllByRole("heading", { level: 2 });
        expect(cards.map((card) => card.textContent)).toEqual(["builder", "checker"]);
        expect(screen.getByText("Read, Edit")).toBeTruthy();
        expect(screen.getByText("own worktree")).toBeTruthy();
        expect(screen.getByText("without Edit, Write")).toBeTruthy();
    });

    it("links what a definition uses, what uses it and where it works", () => {
        open("#/agents/builder");
        const section = (title: string) =>
            within(panel().getByText(title).parentElement as HTMLElement);
        expect(linkIn(section("Uses"), "code")).toBe("#/rules/code");
        expect(linkIn(section("Used by"), "Blueprint")).toBe("#/blueprint");
        expect(linkIn(section("Works in"), "Build")).toBe("#/blueprint/stage/build");
        expect(linkIn(section("File"), "plugin/agents/builder.md")).toBe(
            "#/files/plugin/agents/builder.md",
        );
    });

    it("says that the coordinator runs the blueprint", () => {
        const runsIt = { from: "blueprint", to: "skill:deliver", via: ["stage"] } as const;
        const dependencies = [{ ...runsIt, via: [...runsIt.via] }];
        open("#/skills/deliver", { ...fixture, dependencies });
        expect(screen.getByText("runs it")).toBeDefined();
    });

    it("turns the path of a definition in the text into a link to it", () => {
        open("#/agents/builder");
        expect(linkIn(within(screen.getByRole("tabpanel")), ".claude/rules/factory/code.md")).toBe(
            "#/rules/code",
        );
    });

    it("shows a hook as code, without a rendered text", () => {
        open("#/hooks/guard");
        expect(screen.getByText("// Asks before a merge.")).toBeTruthy();
        expect(screen.queryByRole("tab")).toBeNull();
    });
});

describe("dependencies", () => {
    it("shows what the selected definition uses and what uses it", async () => {
        open("#/dependencies");
        fireEvent.click(screen.getByText("Rule in the graph"));
        expect(window.location.hash).toBe("#/dependencies/rules/code");
        expect(await panel().findByRole("heading", { name: "code" })).toBeTruthy();
        expect(linkIn(panel(), "builder")).toBe("#/agents/builder");
        expect(linkIn(panel(), "Open the page of this rule")).toBe("#/rules/code");
        expect(panel().queryByText("Uses")).toBeNull();
    });
});

describe("files", () => {
    it("shows the tree and the content of the file in the address", () => {
        open("#/files/plugin/agents/builder.md");
        const tree = within(screen.getByRole("navigation", { name: "Files" }));
        expect(tree.getByRole("button", { name: "agents" })).toBeTruthy();
        expect(tree.getByRole("link", { name: "builder.md" }).getAttribute("aria-current")).toBe(
            "page",
        );
        expect(screen.getByText("name: builder")).toBeTruthy();
    });
});

describe("unknown address", () => {
    it.each([
        "#/nowhere",
        "#/agents/nobody",
        "#/blueprint/stage/nothing",
        "#/dependencies/rules/none",
        "#/files/missing.md",
    ])("offers a way back from %s", (address) => {
        open(address);
        expect(screen.getByRole("heading", { name: "Nothing at this address" })).toBeTruthy();
        expect(linkIn(screen, "Go to the blueprint")).toBe("#/blueprint");
    });
});

describe("change in Claude Code", () => {
    const button = () => screen.getByRole("button", { name: "Change in Claude Code" });

    it.each([
        ["#/blueprint", "In the factory, change the blueprint (plugin/factory.yaml): "],
        [
            "#/blueprint/stage/build",
            "In the factory, change the stage `build` of the blueprint (plugin/factory.yaml): ",
        ],
        [
            "#/blueprint/transition/build-%3Echeck",
            "In the factory, change the transition `build->check` of the blueprint (plugin/factory.yaml): ",
        ],
        [
            "#/agents/builder",
            "In the factory, change the agent `builder` (plugin/agents/builder.md): ",
        ],
    ])("copies the start of a prompt at %s", async (address, prompt) => {
        const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
        open(address);
        fireEvent.click(button());
        expect(await screen.findByText(/Prompt copied/)).toBeTruthy();
        expect(writeText).toHaveBeenCalledWith(prompt);
    });

    it("shows the prompt when the clipboard refuses", async () => {
        vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"));
        open("#/agents/builder");
        fireEvent.click(button());
        expect(await screen.findByText(/change the agent `builder`/)).toBeTruthy();
    });
});

it("moves the focus to the title of a new page", async () => {
    open("");
    await follow(screen.getByRole("link", { name: "Rules" }));
    await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Rules" })),
    );
});
