import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { onTestFinished } from "vitest";

export const TOKEN = "correct-horse/batteries";

interface JevRequest {
    model: string;
    state: string;
    questions: Record<string, { type: string; instructions: string }>;
}

export interface Jev {
    address: string;
    /** What was sent to it, in order. */
    requests: JevRequest[];
    authorizations: (string | undefined)[];
}

/** Gives the probability of yes for a question. */
type Judge = (id: string, request: JevRequest) => number;

/** A server on this computer in the place of TypeSafe, until the test is done. */
export async function startJev(judge: Judge): Promise<Jev> {
    const jev: Jev = { address: "", requests: [], authorizations: [] };
    jev.address = await startServer(async (request, response) => {
        jev.authorizations.push(request.headers.authorization);
        const body = await readBody(request);
        if (request.url === "/v1/models") return void response.end('{"models":[]}');
        const asked = JSON.parse(body) as JevRequest;
        jev.requests.push(asked);
        const answers = Object.keys(asked.questions).map((id) => [
            id,
            { type: "noul", noul: judge(id, asked) },
        ]);
        response.end(JSON.stringify({ model: asked.model, answers: Object.fromEntries(answers) }));
    });
    return jev;
}

export async function startServer(
    respond: (request: IncomingMessage, response: ServerResponse) => unknown,
): Promise<string> {
    const server = createServer((request, response) => void respond(request, response));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    onTestFinished(() => {
        server.closeAllConnections();
        server.close();
    });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

async function readBody(request: IncomingMessage): Promise<string> {
    let body = "";
    for await (const chunk of request) body += chunk;
    return body;
}

/** An empty folder for what a hook remembers, until the test is done. */
export async function createDataFolder(): Promise<string> {
    const folder = await mkdtemp(join(tmpdir(), "factory-hook-"));
    onTestFinished(() => rm(folder, { recursive: true, force: true }));
    return folder;
}

/** The environment of a hook with a token, in a project that allows Jev. */
export function jevEnvironment(address: string, dataFolder: string, mode = "on") {
    return {
        CLAUDE_PLUGIN_OPTION_JEV_API_TOKEN: TOKEN,
        CLAUDE_PLUGIN_DATA: dataFolder,
        FACTORY_JEV: mode,
        TYPESAFE_BASE_URL: address,
    };
}

/** Runs `plugin/hooks/<name>.mjs` as Claude Code does. Returns its answer, or undefined if it gave none. */
export async function runHook(
    name: string,
    input: object,
    environment: Record<string, string> = {},
): Promise<Record<string, string> | undefined> {
    const script = fileURLToPath(new URL(`../plugin/hooks/${name}.mjs`, import.meta.url));
    const output = await new Promise<string>((resolve, reject) => {
        // Not the environment of the tests, where a real token may be.
        const env = { PATH: process.env.PATH, ...environment };
        const child = execFile("node", [script], { env }, (error, stdout) =>
            error ? reject(error) : resolve(stdout),
        );
        child.stdin?.end(JSON.stringify(input));
    });
    return output === "" ? undefined : JSON.parse(output).hookSpecificOutput;
}

export async function readLog(dataFolder: string): Promise<Record<string, unknown>[]> {
    const log = await readFile(join(dataFolder, "jev-log.jsonl"), "utf8").catch(() => "");
    return log
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
}
