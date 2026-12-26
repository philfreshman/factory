// @vitest-environment node
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { build, createServer, type ViteDevServer } from "vite";
import { expect, it, onTestFinished, vi } from "vitest";
import type { Factory } from "../src/types.ts";
import { loadFactory } from "./load-factory.ts";
import { factoryPlugin, toModule } from "./plugin.ts";
import { createRepository, MINIMAL_BLUEPRINT, writeInto } from "./temporary-factory.ts";

const RULE_PATH = ".claude/rules/a.md";
/** Text that a build could take for code. */
const TRICKY_TEXT =
    "# A\n\n</script> \u2028 $" +
    "{x} `y` \\ import.meta.env.MODE process.env.NODE_ENV __proto__\n";
const PROJECT = {
    ".claude/factory.yaml": MINIMAL_BLUEPRINT,
    [RULE_PATH]: TRICKY_TEXT,
    "index.html": '<script type="module" src="/main.js"></script>',
    "main.js": 'import factory from "virtual:factory";\nglobalThis.factory = factory;\n',
};
const WAIT = { timeout: 5000, interval: 20 };
const QUIET_MS = 400;

async function startServer(root: string): Promise<ViteDevServer> {
    const server = await createServer({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [factoryPlugin(root)],
        server: { port: 0, host: "127.0.0.1" },
    });
    onTestFinished(() => server.close());
    await server.listen();
    await server.transformRequest("/main.js");
    await untilQuiet(server);
    return server;
}

/** macOS may still report files that were written just before the server started to watch. */
async function untilQuiet(server: ViteDevServer): Promise<void> {
    let lastEvent = Date.now();
    server.watcher.on("all", () => {
        lastEvent = Date.now();
    });
    await vi.waitFor(() => expect(Date.now() - lastEvent).toBeGreaterThan(QUIET_MS), WAIT);
}

async function servedCode(server: ViteDevServer): Promise<string> {
    return (await server.transformRequest("virtual:factory"))?.code ?? "";
}

it("updates the page when a file is added, changed or deleted", async () => {
    const root = await createRepository(PROJECT);
    const server = await startServer(root);
    expect(await servedCode(server)).toContain("rule:a");
    const send = vi.spyOn(server.environments.client.hot, "send");
    const expectUpdate = async (): Promise<void> => {
        await vi.waitFor(() => expect(send).toHaveBeenCalled(), WAIT);
        send.mockClear();
    };

    await writeInto(root, ".claude/rules/new/b.md", "# Added\n");
    await expectUpdate();
    expect(await servedCode(server)).toContain("rule:new/b");

    await writeInto(root, RULE_PATH, "# Changed\n");
    await expectUpdate();
    expect(await servedCode(server)).toContain("# Changed");

    await rm(join(root, RULE_PATH));
    await expectUpdate();
    expect(await servedCode(server)).not.toContain("rule:a");
});

it("updates once for a burst of changes, and never for personal files", async () => {
    const root = await createRepository(PROJECT);
    const server = await startServer(root);
    await servedCode(server);
    const send = vi.spyOn(server.environments.client.hot, "send");

    await writeInto(root, ".claude/settings.local.json", "{}");
    await writeInto(root, ".claude/worktrees/x/a.md", "# Copy\n");
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    expect(send).not.toHaveBeenCalled();

    for (const name of ["b", "c", "d"]) await writeInto(root, `.claude/rules/${name}.md`, "# X\n");
    await vi.waitFor(() => expect(send).toHaveBeenCalled(), WAIT);
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    expect(send).toHaveBeenCalledTimes(1);
});

it("updates the page also when the repository is a worktree itself", async () => {
    const outer = await createRepository({});
    const root = join(outer, ".claude/worktrees/x");
    for (const [path, content] of Object.entries(PROJECT)) await writeInto(root, path, content);
    const server = await startServer(root);
    await servedCode(server);
    const send = vi.spyOn(server.environments.client.hot, "send");

    await writeInto(root, RULE_PATH, "# Changed\n");

    await vi.waitFor(() => expect(send).toHaveBeenCalled(), WAIT);
});

it("builds a static snapshot with the exact content", async () => {
    const root = await createRepository(PROJECT);
    const result = await build({
        root,
        configFile: false,
        logLevel: "silent",
        plugins: [factoryPlugin(root)],
        build: { write: false, modulePreload: false },
    });
    const outputs = [result].flat().flatMap((item) => ("output" in item ? item.output : []));
    const code = outputs.map((output) => (output.type === "chunk" ? output.code : "")).join("");

    expect(code).not.toContain("</script>");
    const context: { factory?: Factory } = {};
    // oxlint-disable-next-line no-new-func -- Runs the code of the build like a page does.
    new Function("globalThis", code)(context);
    expect(context.factory).toEqual(JSON.parse(JSON.stringify(await loadFactory(root))));
});

it("keeps a key that has a meaning in JavaScript", async () => {
    const root = await createRepository({
        ".claude/agents/a.md": "---\n__proto__: { x: 1 }\n---\n",
    });
    const factory = await loadFactory(root);
    const url = `data:text/javascript,${encodeURIComponent(toModule(factory))}`;
    const module: { default: Factory } = await import(/* @vite-ignore */ url);

    expect(Object.keys(module.default.definitions[0]?.settings ?? {})).toEqual(["__proto__"]);
});
