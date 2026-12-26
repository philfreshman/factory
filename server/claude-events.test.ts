// @vitest-environment node
import { expect, it } from "vitest";
import { readClaudeEvents } from "./claude-events.ts";

const ROOT = "/home/me/factory";
const read = (event: unknown) => readClaudeEvents(JSON.stringify(event), ROOT);
const assistant = (...content: unknown[]) => ({ type: "assistant", message: { content } });

it("reads the session, the answers and the steps", () => {
    expect(read({ type: "system", subtype: "init", session_id: "s" })).toEqual([
        { type: "session", id: "s" },
    ]);
    const edit = { file_path: `${ROOT}/plugin/rules/a.md`, old_string: "a" };
    expect(
        read(
            assistant(
                { type: "thinking", thinking: "Hm" },
                { type: "text", text: "Done." },
                { type: "tool_use", name: "Edit", input: edit },
                { type: "tool_use", name: "Bash", input: { description: "List", command: "ls" } },
                { type: "tool_use", name: "Other", input: {} },
            ),
        ),
    ).toEqual([
        { type: "answer", text: "Done." },
        { type: "step", text: "Edit plugin/rules/a.md" },
        { type: "step", text: "Bash ls" },
        { type: "step", text: "Other" },
    ]);
});

it("takes the failure from `is_error`, whatever the subtype says", () => {
    const result = { type: "result", subtype: "success", result: "Overloaded" };
    expect(read({ ...result, is_error: true })).toEqual([
        { type: "result", isError: true, text: "Overloaded" },
    ]);
    expect(read({ ...result, is_error: false })).toEqual([
        { type: "result", isError: false, text: "Overloaded" },
    ]);
});

it("says why a run failed that has no result", () => {
    const failed = { type: "result", subtype: "error_during_execution", is_error: true };
    expect(read({ ...failed, errors: ["No conversation found"] })).toEqual([
        { type: "result", isError: true, text: "No conversation found" },
    ]);
    expect(read(failed)).toEqual([
        { type: "result", isError: true, text: "error_during_execution" },
    ]);
});

it("leaves out what subagents say, and everything it doesn't know", () => {
    const inner = assistant({ type: "text", text: "Inner" });
    expect(read({ ...inner, parent_tool_use_id: "t" })).toEqual([]);
    expect(read({ type: "assistant" })).toEqual([]);
    expect(read({ type: "new" })).toEqual([]);
    expect(read(null)).toEqual([]);
    expect(readClaudeEvents("no JSON", ROOT)).toEqual([]);
    expect(readClaudeEvents("", ROOT)).toEqual([]);
});
