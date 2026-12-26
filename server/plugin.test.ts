// @vitest-environment node
import { realpath } from "node:fs/promises";
import { request as sendRequest } from "node:http";
import type { AddressInfo } from "node:net";
import { createServer, type InlineConfig, preview } from "vite";
import { expect, it, onTestFinished, vi } from "vitest";
import { createRepository } from "../model/temporary-factory.ts";
import type { ChangeState } from "../src/change-types.ts";
import { changePlugin } from "./plugin.ts";
import { createGitRepository, installFakeClaude } from "./testing.ts";

const FAKE = `
fs.writeFileSync("a.md", "Changed\\n");
const input = { file_path: process.cwd() + "/a.md" };
say({ type: "assistant", message: { content: [{ type: "tool_use", name: "Write", input }] } });
result("Done.");
`;
const PAGE = {
    "index.html": "<title>App</title>",
    "a.md": "A\n",
    // Vite keeps its cache there.
    ".gitignore": ".vite\n",
};
const REQUEST = { request: "Change it", model: "claude-opus-5-6", effort: "high" };
const LONG_TEXT_LENGTH = 100_000;

const configFor = (root: string, plugin = changePlugin): InlineConfig => ({
    root,
    configFile: false,
    logLevel: "silent",
    plugins: [plugin(root)],
    server: { port: 0, host: "127.0.0.1" },
    preview: { port: 0, host: "127.0.0.1" },
});

async function startServer(root: string, plugin = changePlugin): Promise<string> {
    const server = await createServer(configFor(root, plugin));
    onTestFinished(() => server.close());
    await server.listen();
    return originOf(server.httpServer?.address());
}

function originOf(address: string | AddressInfo | null | undefined): string {
    if (typeof address !== "object" || !address) throw new Error("The server has no port.");
    return `http://127.0.0.1:${address.port}`;
}

const post = (origin: string, path: string, body?: unknown, from = origin) =>
    fetch(`${origin}/api${path}`, {
        method: "POST",
        headers: { Origin: from },
        body: JSON.stringify(body),
    });

/** Reads the states until one fits. */
async function untilState(origin: string, fits: (state: ChangeState) => boolean) {
    const response = await post(origin, "/watch");
    let text = "";
    for await (const chunk of response.body ?? []) {
        text += new TextDecoder().decode(chunk);
        const states: ChangeState[] = text
            .split("\n")
            .slice(0, -1)
            .map((line) => JSON.parse(line));
        const state = states.find(fits);
        if (state) return state;
    }
    throw new Error("The server ended the answer.");
}

it("changes files on request, and discards them", async () => {
    await installFakeClaude(FAKE);
    const origin = await startServer(await createGitRepository(PAGE));

    expect((await post(origin, "/change", REQUEST)).status).toBe(204);
    const { diff } = await untilState(origin, ({ status }) => status === "review");
    expect(diff).toContain("+Changed");

    expect((await post(origin, "/discard")).status).toBe(204);
    expect((await untilState(origin, () => true)).outcome).toBe("discarded");
    const refused = await post(origin, "/discard");
    expect(refused.status).toBe(409);
    expect(await refused.json()).toEqual({ message: "There is no change to decide." });
});

it("goes on with the change after the server started again", async () => {
    await installFakeClaude(FAKE);
    const root = await createGitRepository(PAGE);
    await post(await startServer(root), "/change", REQUEST);

    // Vite loads its config again, with everything that it imports.
    vi.resetModules();
    const { changePlugin: reloadedPlugin } = await import("./plugin.ts");
    const origin = await startServer(root, reloadedPlugin);
    const { entries } = await untilState(origin, ({ status }) => status === "review");
    expect(entries[0]).toEqual({ kind: "request", text: "Change it" });
    expect((await post(origin, "/cancel")).status).toBe(409);
});

it("handles the next request with the new code after the server started again", async () => {
    await installFakeClaude(FAKE);
    const root = await createGitRepository(PAGE);
    const oldOrigin = await startServer(root);
    await post(oldOrigin, "/change", REQUEST);
    await untilState(oldOrigin, ({ status }) => status === "review");

    vi.resetModules();
    const startClaude = vi.fn(() => ({
        problem: Promise.resolve(undefined),
        cancel: vi.fn(),
        kill: vi.fn(),
    }));
    vi.doMock("./claude-process.ts", () => ({ startClaude }));
    onTestFinished(() => {
        vi.doUnmock("./claude-process.ts");
        vi.resetModules();
    });
    const { changePlugin: reloadedPlugin } = await import("./plugin.ts");
    const origin = await startServer(root, reloadedPlugin);
    await post(origin, "/change", { ...REQUEST, request: "Go on" });

    expect(startClaude).toHaveBeenCalledWith(expect.objectContaining({ root }));
    const { entries } = await untilState(origin, ({ status }) => status === "review");
    expect(entries.filter(({ kind }) => kind === "request")).toEqual([
        { kind: "request", text: "Change it" },
        { kind: "request", text: "Go on" },
    ]);
});

it("shows short paths, also when the root ends with a slash", async () => {
    await installFakeClaude(FAKE);
    // The process names its folder without links, and macOS has one in the path of temporary files.
    const root = await realpath(await createGitRepository(PAGE));
    const origin = await startServer(`${root}/`);
    await post(origin, "/change", REQUEST);
    const { entries } = await untilState(origin, ({ status }) => status === "review");
    expect(entries).toContainEqual({ kind: "step", text: "Write a.md" });
});

it("refuses other websites, other methods and other names of the host on every route", async () => {
    const origin = await startServer(await createGitRepository(PAGE));
    for (const path of ["/watch", "/change", "/cancel", "/keep", "/discard", "/unknown"]) {
        expect((await post(origin, path, {}, "https://example.com")).status).toBe(403);
        expect((await fetch(`${origin}/api${path}`)).status).toBe(403);
        expect(await statusForHost(origin, path, "evil.test:80")).toBe(403);
    }
});

/** `fetch` doesn't let anyone choose the host. */
function statusForHost(origin: string, path: string, host: string): Promise<number | undefined> {
    return new Promise((resolve, reject) => {
        const headers = { Host: host, Origin: `http://${host}` };
        sendRequest(`${origin}/api${path}`, { method: "POST", headers }, (response) => {
            response.resume();
            resolve(response.statusCode);
        })
            .on("error", reject)
            .end();
    });
}

it.each([
    ["without a text", { ...REQUEST, request: " " }, 400],
    ["with something else", [], 400],
    ["for an unknown model", { ...REQUEST, model: "--resume" }, 400],
    ["with an unknown effort", { ...REQUEST, effort: "toString" }, 400],
    ["that is too long", { ...REQUEST, request: "a".repeat(LONG_TEXT_LENGTH) }, 413],
])("refuses a request %s", async (_name, body, status) => {
    const origin = await startServer(await createGitRepository(PAGE));
    expect((await post(origin, "/change", body)).status).toBe(status);
});

it("doesn't exist in the preview of a build", async () => {
    const root = await createRepository({ "dist/index.html": "<title>App</title>" });
    const server = await preview(configFor(root));
    onTestFinished(() => server.close());
    const origin = originOf(server.httpServer.address());
    // The preview answers with the page, as for any address.
    expect(await (await post(origin, "/watch")).text()).not.toContain("status");
});
