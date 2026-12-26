// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "@/app/app";
import type { ChangeState } from "@/change-types";
import { fixture } from "../../../model/fixture";

const DIFF = `diff --git a/plugin/rules/code.md b/plugin/rules/code.md
--- a/plugin/rules/code.md
+++ b/plugin/rules/code.md
@@ -1 +1 @@
-Old
+New
`;
const IDLE: ChangeState = { status: "idle", entries: [], diff: "" };
const RUNNING: ChangeState = {
    ...IDLE,
    status: "running",
    entries: [
        { kind: "request", text: "Change it" },
        { kind: "step", text: "Edit plugin/rules/code.md" },
    ],
};
const REVIEW: ChangeState = {
    status: "review",
    entries: [...RUNNING.entries, { kind: "answer", text: "Changed **it**." }],
    diff: DIFF,
};
const PROMPT = "In the factory, change the agent `builder` (plugin/agents/builder.md): ";

let tell: (state: ChangeState) => void;
let sent: { path: string; body: unknown }[];
let refusal: Response | undefined;

beforeEach(() => {
    sent = [];
    refusal = undefined;
    sessionStorage.clear();
    window.location.hash = "#/agents/builder";
    vi.stubGlobal("fetch", async (path: string, { body, signal }: RequestInit) => {
        if (path === "/api/watch") return new Response(openStream(signal));
        sent.push({ path, body: body === undefined ? undefined : JSON.parse(String(body)) });
        return refusal ?? new Response(null, { status: 204 });
    });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

function openStream(signal: AbortSignal | null | undefined): ReadableStream<Uint8Array> {
    return new ReadableStream({
        start(controller) {
            tell = (state) =>
                controller.enqueue(new TextEncoder().encode(`${JSON.stringify(state)}\n`));
            signal?.addEventListener("abort", () => controller.close());
        },
    });
}

async function open(state: ChangeState) {
    render(<App factory={fixture} canChange />);
    await update(state);
}

const update = (state: ChangeState) => act(async () => tell(state));
const button = (name: string) => screen.getByRole("button", { name });
const findPanel = async () => within(await screen.findByRole("dialog"));
const openPanel = () => {
    fireEvent.click(button("Change in Claude Code"));
    return findPanel();
};

it("sends what the person wants, with what is selected", async () => {
    await open(IDLE);
    const panel = await openPanel();
    const input = panel.getByRole("textbox") as HTMLTextAreaElement;
    expect(input.value).toBe(PROMPT);
    expect(input.selectionStart).toBe(PROMPT.length);
    expect((panel.getByRole("button", { name: "Send" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: `${PROMPT}Be brief ` } });
    fireEvent.click(panel.getByRole("button", { name: "Send" }));

    await waitFor(() =>
        expect(sent).toEqual([
            {
                path: "/api/change",
                body: { request: `${PROMPT}Be brief`, model: "claude-opus-5-6", effort: "high" },
            },
        ]),
    );
    await waitFor(() => expect(input.value).toBe(""));
});

it("sends with Enter, but not with Shift, in a composed character or without a text", async () => {
    await open(IDLE);
    const input = (await openPanel()).getByRole("textbox");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.change(input, { target: { value: `${PROMPT}Be brief` } });
    // `false` means that the browser doesn't add a line.
    expect(fireEvent.keyDown(input, { key: "Enter", shiftKey: true })).toBe(true);
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229 });
    expect(sent).toEqual([]);
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    await waitFor(() =>
        expect(sent.map(({ body }) => body)).toEqual([
            expect.objectContaining({ request: `${PROMPT}Be brief` }),
        ]),
    );
});

it("sends the model and the effort that the person chose, also after a reload", async () => {
    await open(IDLE);
    const panel = await openPanel();
    fireEvent.click(panel.getByRole("button", { name: /Opus 5.6/ }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Sonnet 5.6" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Low" }));
    cleanup();

    await open(IDLE);
    const reloaded = await findPanel();
    expect(reloaded.getByRole("button", { name: /Sonnet 5.6\s*Low/ })).toBeTruthy();
    fireEvent.change(reloaded.getByRole("textbox"), { target: { value: "Be brief" } });
    fireEvent.click(reloaded.getByRole("button", { name: "Send" }));
    await waitFor(() =>
        expect(sent[0]?.body).toMatchObject({ model: "claude-sonnet-5-6", effort: "low" }),
    );
});

it("leaves the page usable, and stays open on the next one", async () => {
    await open(IDLE);
    const input = (await openPanel()).getByRole("textbox") as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: `${PROMPT}Be brief` } });
    // A modal dialog would hide the page from the roles.
    expect(screen.getByRole("main")).toBeTruthy();
    act(() => {
        window.location.hash = "#/rules/code";
    });
    await screen.findByRole("heading", { level: 1, name: "code" });
    await openPanel();
    expect(input).toBe(document.activeElement);
    // The start follows the page, and what the person wrote stays.
    expect(input.value).toBe(
        "In the factory, change the rule `code` (plugin/rules/code.md): Be brief",
    );
});

it("closes with Escape, and gives the focus back", async () => {
    await open(IDLE);
    const opener = button("Change in Claude Code");
    opener.focus();
    const input = (await openPanel()).getByRole("textbox");
    expect(document.activeElement).toBe(input);
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.activeElement).toBe(opener);
});

it("keeps the text when the server refuses, and says why", async () => {
    refusal = Response.json({ message: "There are uncommitted changes." }, { status: 409 });
    await open(IDLE);
    const panel = await openPanel();
    const input = await panel.findByRole("textbox");
    fireEvent.change(input, { target: { value: "Be brief" } });
    fireEvent.click(panel.getByRole("button", { name: "Send" }));

    expect(await panel.findByText("There are uncommitted changes.")).toBeTruthy();
    expect((input as HTMLTextAreaElement).value).toBe("Be brief");
});

it("shows the progress, and cancels", async () => {
    await open(RUNNING);
    fireEvent.click(button("Claude Code works"));
    const panel = await findPanel();
    expect(panel.getByText("Edit plugin/rules/code.md")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Keep" })).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(sent).toEqual([{ path: "/api/cancel", body: undefined }]));
});

it("shows the answer and the diff, and keeps the change", async () => {
    await open(REVIEW);
    fireEvent.click(button("Review the change"));
    const panel = await findPanel();
    expect(panel.getByText("it").tagName).toBe("STRONG");
    const files = within(panel.getByRole("list", { name: "Changed files" }));
    expect(files.getByRole("heading", { name: "plugin/rules/code.md" })).toBeTruthy();
    expect(files.getByText("+New")).toBeTruthy();
    fireEvent.click(panel.getByRole("button", { name: "Keep" }));
    await waitFor(() => expect(sent).toEqual([{ path: "/api/keep", body: undefined }]));

    await update({ ...IDLE, outcome: "kept" });
    expect(await panel.findByText(/isn't committed yet/)).toBeTruthy();
});

it("asks before it discards", async () => {
    await open(REVIEW);
    fireEvent.click(button("Review the change"));
    const panel = await findPanel();
    fireEvent.click(panel.getByRole("button", { name: "Discard" }));
    const question = within(await screen.findByRole("alertdialog"));
    expect(sent).toEqual([]);
    fireEvent.click(question.getByRole("button", { name: "Discard the change" }));
    await waitFor(() => expect(sent).toEqual([{ path: "/api/discard", body: undefined }]));
});

it("offers no decision when no file changed", async () => {
    await open({ ...REVIEW, diff: "" });
    fireEvent.click(button("Review the change"));
    const panel = await findPanel();
    expect(panel.getByText("No file changed")).toBeTruthy();
    expect(panel.queryByRole("button", { name: "Discard" })).toBeNull();
    expect(panel.getByRole("button", { name: "End the conversation" })).toBeTruthy();
});

it("is as it was after a reload, with the text that isn't sent yet", async () => {
    await open(RUNNING);
    fireEvent.click(button("Claude Code works"));
    fireEvent.change((await findPanel()).getByRole("textbox"), { target: { value: "And then" } });
    cleanup();

    await open(REVIEW);
    const panel = await findPanel();
    expect((panel.getByRole("textbox") as HTMLTextAreaElement).value).toBe("And then");
    expect(panel.getByText("Change it")).toBeTruthy();
});
