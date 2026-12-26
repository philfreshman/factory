import type { IncomingMessage, ServerResponse } from "node:http";
import { CHANGE_ROUTES, type ChangeRefusal } from "../src/change-types.ts";
import type { ChangeSession } from "./change-session.ts";
import { Refusal, statusOf } from "./refusal.ts";
import { isFromOwnPage } from "./request-guard.ts";

const MAX_BODY_BYTES = 16 * 1024;

/** Answers what is below `/api`. The server has taken that part off the URL. */
export type Api = (request: IncomingMessage, response: ServerResponse) => Promise<void>;

export function createApi(session: ChangeSession): Api {
    const actions: Record<string, (request: IncomingMessage) => Promise<void> | void> = {
        [CHANGE_ROUTES.start]: async (request) => session.start(await readRequest(request)),
        [CHANGE_ROUTES.cancel]: session.cancel,
        [CHANGE_ROUTES.keep]: session.keep,
        [CHANGE_ROUTES.discard]: session.discard,
    };
    return async (request, response) => {
        if (!isFromOwnPage(request)) {
            response.writeHead(403).end();
            return;
        }
        const path = request.url ?? "";
        if (path === CHANGE_ROUTES.watch) {
            sendStates(session, response);
            return;
        }
        try {
            const action = Object.hasOwn(actions, path) ? actions[path] : undefined;
            if (!action) throw new Refusal("The app doesn't know this request.", 404);
            await action(request);
            response.writeHead(204).end();
        } catch (error) {
            refuse(response, error);
        }
    };
}

function sendStates(session: ChangeSession, response: ServerResponse): void {
    response.writeHead(200, {
        "Content-Type": "application/x-ndjson",
        "Cache-Control": "no-store",
    });
    const stop = session.watch((state) => response.write(`${JSON.stringify(state)}\n`));
    response.once("close", stop);
}

function refuse(response: ServerResponse, error: unknown): void {
    const body: ChangeRefusal = { message: error instanceof Error ? error.message : String(error) };
    response
        .writeHead(statusOf(error), { "Content-Type": "application/json" })
        .end(JSON.stringify(body));
}

async function readRequest(message: IncomingMessage): Promise<string> {
    const request = parseRequest(await readBody(message));
    if (request === undefined) throw new Refusal("The request has no text.", 400);
    return request;
}

function parseRequest(body: string): string | undefined {
    try {
        const { request } = JSON.parse(body);
        return typeof request === "string" && request.trim() !== "" ? request : undefined;
    } catch {
        return undefined;
    }
}

async function readBody(message: IncomingMessage): Promise<string> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of message) {
        size += chunk.length;
        // Reads on without keeping it, because an answer in the middle of a request gets lost.
        if (size <= MAX_BODY_BYTES) chunks.push(chunk);
    }
    if (size > MAX_BODY_BYTES) throw new Refusal("The text is too long. Shorten it.", 413);
    return Buffer.concat(chunks).toString("utf8");
}
