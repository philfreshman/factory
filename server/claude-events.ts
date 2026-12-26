/** What the app needs from the output of `claude --output-format stream-json`. */
export type ClaudeEvent =
    | { type: "session"; id: string }
    | { type: "answer"; text: string }
    | { type: "step"; text: string }
    | { type: "result"; isError: boolean; text: string };

type Json = Record<string, unknown>;

/** The input that says best what a tool does, the most telling first. */
const TELLING_INPUTS = ["file_path", "command", "pattern", "skill", "url", "query", "description"];

/** Reads one line. Unknown events, and lines that aren't JSON, mean nothing to the app. */
export function readClaudeEvents(line: string, root: string): ClaudeEvent[] {
    const event = parseObject(line);
    // Subagents report to Claude, and not to the person.
    if (!event || typeof event.parent_tool_use_id === "string") return [];
    return [...readSession(event), ...readAnswer(event, root), ...readResult(event)];
}

function readSession({ session_id: id }: Json): ClaudeEvent[] {
    return typeof id === "string" ? [{ type: "session", id }] : [];
}

function readAnswer({ type, message }: Json, root: string): ClaudeEvent[] {
    if (type !== "assistant" || !isObject(message) || !Array.isArray(message.content)) return [];
    return message.content.filter(isObject).flatMap((block): ClaudeEvent[] => {
        if (block.type === "text" && typeof block.text === "string") {
            return [{ type: "answer", text: block.text }];
        }
        if (block.type === "tool_use" && typeof block.name === "string") {
            return [{ type: "step", text: describeStep(block.name, block.input, root) }];
        }
        return [];
    });
}

function readResult(event: Json): ClaudeEvent[] {
    if (event.type !== "result") return [];
    // `subtype` can be "success" for a failed run, so it says nothing here.
    const isError = event.is_error === true;
    return [{ type: "result", isError, text: resultText(event) }];
}

function resultText({ result, errors, subtype }: Json): string {
    if (typeof result === "string") return result;
    if (Array.isArray(errors) && errors.length > 0) return errors.join("\n");
    return String(subtype);
}

function describeStep(tool: string, input: unknown, root: string): string {
    const values = isObject(input) ? TELLING_INPUTS.map((name) => input[name]) : [];
    const telling = values.find((value) => typeof value === "string");
    return telling === undefined ? tool : `${tool} ${telling.replaceAll(`${root}/`, "")}`;
}

function parseObject(line: string): Json | undefined {
    try {
        const value: unknown = JSON.parse(line);
        return isObject(value) ? value : undefined;
    } catch {
        return undefined;
    }
}

function isObject(value: unknown): value is Json {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
