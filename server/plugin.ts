import { resolve } from "node:path";
import type { Plugin } from "vite";
import { createApi } from "./api.ts";
import {
    type ChangeMemory,
    type ChangeSession,
    createChangeMemory,
    createChangeSession,
} from "./change-session.ts";

const API_PATH = "/api";
/**
 * Vite starts itself again when its config or a file that it imports changes, which can happen while
 * Claude Code works. The change goes on, so what is known about it is kept where the next server finds it.
 * Not the session itself: its code would be the one from before, which may not understand the app.
 */
const MEMORIES = Symbol.for("factory.change-memories");
const shared = globalThis as { [MEMORIES]?: Map<string, ChangeMemory> };

/** Lets the app start Claude Code in `root`. Only in the dev server, never in a build or preview. */
export function changePlugin(root: string): Plugin {
    return {
        name: "factory-change",
        apply: "serve",
        configureServer(server) {
            server.middlewares.use(API_PATH, createApi(createSession(resolve(root))));
        },
    };
}

function createSession(root: string): ChangeSession {
    return createChangeSession(root, sharedMemory(root));
}

function sharedMemory(root: string): ChangeMemory {
    const memories = (shared[MEMORIES] ??= new Map());
    const existing = memories.get(root);
    if (existing) return existing;
    const memory = createChangeMemory();
    memories.set(root, memory);
    // Nobody could see or cancel Claude Code any more.
    process.once("exit", () => memory.run?.kill());
    return memory;
}
