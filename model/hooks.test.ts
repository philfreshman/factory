import { describe, expect, it } from "vitest";
import { leadingComment } from "./leading-comment.ts";
import { loadFiles } from "./temporary-factory.ts";

const SCRIPT = { ".claude/hooks/guard.mjs": "// Asks before a merge.\nrun();\n" };

function settingsWith(hooks: unknown): Record<string, string> {
    return { ".claude/settings.json": JSON.stringify({ hooks }) };
}

function registration(command: string, matcher?: string): unknown {
    return { matcher, hooks: [{ type: "command", command }] };
}

describe("hooks", () => {
    it.each([
        "node .claude/hooks/guard.mjs",
        "./.claude/hooks/guard.mjs --strict",
        "node $CLAUDE_PROJECT_DIR/.claude/hooks/guard.mjs",
        `node "\${CLAUDE_PROJECT_DIR}"/.claude/hooks/guard.mjs`,
        `node "\${CLAUDE_PROJECT_DIR:-.}/.claude/hooks/guard.mjs"`,
        `cd "$CLAUDE_PROJECT_DIR"&&node '.claude/hooks/guard.mjs'>/dev/null`,
    ])("finds the script in `%s`", async (command) => {
        const { definitions, problems } = await loadFiles({
            ...SCRIPT,
            ...settingsWith({ PreToolUse: [registration(command, "Bash")] }),
        });

        expect(problems).toEqual([]);
        expect(definitions).toEqual([
            {
                id: "hook:guard",
                kind: "hook",
                name: "guard",
                description: "Asks before a merge.",
                path: ".claude/hooks/guard.mjs",
                body: SCRIPT[".claude/hooks/guard.mjs"],
                settings: { event: "PreToolUse", matcher: "Bash", command },
            },
        ]);
    });

    it("keeps a script for several events one definition", async () => {
        const command = "node .claude/hooks/guard.mjs";
        const { definitions } = await loadFiles({
            ...SCRIPT,
            ...settingsWith({
                PreToolUse: [registration(command, "Bash"), registration(command, "Edit")],
                Stop: [registration(command)],
            }),
        });

        expect(definitions).toHaveLength(1);
        expect(definitions[0]?.settings).toEqual({
            event: ["PreToolUse", "Stop"],
            matcher: ["Bash", "Edit"],
            command,
        });
    });

    it("shows a command without a script here, but no script that isn't registered", async () => {
        const { definitions, dependencies, problems } = await loadFiles({
            ...SCRIPT,
            ...settingsWith({
                Stop: [registration("~/.claude/hooks/mine.sh"), registration("echo done")],
            }),
        });

        expect(definitions.map(({ name, path }) => [name, path])).toEqual([
            ["~/.claude/hooks/mine.sh", ".claude/settings.json"],
            ["echo done", ".claude/settings.json"],
        ]);
        expect(definitions[1]?.settings).toEqual({ event: "Stop", command: "echo done" });
        expect(dependencies).toEqual([]);
        expect(problems).toEqual([]);
    });

    it("reports a script that doesn't exist", async () => {
        const { definitions, problems } = await loadFiles(
            settingsWith({ Stop: [registration("sh .claude/hooks/gone.sh")] }),
        );

        expect(definitions).toEqual([]);
        expect(problems).toEqual([
            {
                path: ".claude/settings.json",
                message:
                    "The hook script `.claude/hooks/gone.sh` doesn't exist. Create it, or remove it from `hooks`.",
            },
        ]);
    });

    it.each(["{ broken", "[]"])("reports the settings `%s`", async (settings) => {
        const { problems } = await loadFiles({ ".claude/settings.json": settings });

        expect(problems).toHaveLength(1);
        expect(problems[0]?.path).toBe(".claude/settings.json");
    });

    it.each([{ Stop: "text" }, { Stop: [1, { hooks: {} }] }, "text"])(
        "doesn't throw on the hooks %j",
        async (hooks) => {
            expect((await loadFiles(settingsWith(hooks))).definitions).toEqual([]);
        },
    );
});

describe("the leading comment of a script", () => {
    it.each([
        ["#!/bin/sh\n# Checks it.\n# Then stops.\n\n# Not this.\n", "Checks it. Then stops."],
        ["#!/usr/bin/env node\n// @ts-check\n// Checks it.\nrun();", "Checks it."],
        ["/**\n * Checks it.\n * Then stops.\n */\nrun();", "Checks it. Then stops."],
        ["/* Checks it. */", "Checks it."],
        ["run();\n// Not this.", ""],
        ["", ""],
    ])("of %j is %j", (source, comment) => {
        expect(leadingComment(source)).toBe(comment);
    });
});
