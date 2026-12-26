import { resolve } from "node:path";
import type { Plugin } from "vite";
import { createApi } from "./api.ts";
import { type ChangeSession, createChangeSession } from "./change-session.ts";

const API_PATH = "/api";
/**
 * Vite starts itself again when its config or a file that it imports changes, and Claude Code can
 * change those. The change goes on, so it is kept where the next server finds it.
 */
const SESSIONS = Symbol.for("factory.change-sessions");
const shared = globalThis as { [SESSIONS]?: Map<string, ChangeSession> };

/** Lets the app start Claude Code in `root`. Only in the dev server, never in a build or preview. */
export function changePlugin(root: string): Plugin {
    return {
        name: "factory-change",
        apply: "serve",
        configureServer(server) {
            server.middlewares.use(API_PATH, createApi(sharedSession(resolve(root))));
        },
    };
}

function sharedSession(root: string): ChangeSession {
    const sessions = (shared[SESSIONS] ??= new Map());
    const existing = sessions.get(root);
    if (existing) return existing;
    const session = createChangeSession(root);
    sessions.set(root, session);
    // Nobody could see or cancel it any more.
    process.once("exit", session.kill);
    return session;
}
