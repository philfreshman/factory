import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readEntries } from "../plugin/hooks/jev-watch-list.mjs";
import { createDataFolder, jevEnvironment, readLog, runHook, startJev } from "./run-hook";

const entry = (title: string, seen: string) => `## ${title}

- **Seen:** ${seen}
- **What happened:** ${title} happened.
- **Unclear:** why
- **State:** watching
`;

const LATE = entry("Late answer shown", "run 9 #70 review, run 14 #93 review");
const SLOW = entry("Slow check", "run 12 #80 implement");
const NEW = entry("Old answer on screen", "run 14 #93 review");

const listOf = (...entries: string[]) =>
    `---\nname: factory-watch-list\n---\n\nRuns: 14, last refine after run 11\n\n${entries.join("\n")}`;

async function writeList(content: string, name = "factory-watch-list.md") {
    const folder = await createDataFolder();
    const path = join(folder, name);
    await writeFile(path, content);
    return { folder, input: { tool_name: "Edit", tool_input: { file_path: path } } };
}

describe("the entries", () => {
    it("are new if only the current run has seen them", () => {
        const entries = readEntries(listOf(LATE, SLOW, NEW));
        expect(entries.map(({ title, isNew }) => [title, isNew])).toEqual([
            ["Late answer shown", false],
            ["Slow check", false],
            ["Old answer on screen", true],
        ]);
        expect(entries[0]?.finding).toBe(
            "Late answer shown\n\n- **What happened:** Late answer shown happened.\n- **Unclear:** why",
        );
    });

    it("can be none", () => {
        expect(readEntries(listOf())).toEqual([]);
        expect(readEntries("")).toEqual([]);
    });
});

describe("the hint", () => {
    const judge = (_id: string) => (_id === "3 and 1" ? 0.92 : 0.1);

    it("names the older entry that may be the same", async () => {
        const jev = await startJev(judge);
        const { folder, input } = await writeList(listOf(LATE, SLOW, NEW));
        const answer = await runHook("jev-watch-list", input, jevEnvironment(jev.address, folder));
        expect(answer?.hookEventName).toBe("PostToolUse");
        expect(answer?.additionalContext).toContain(
            '"Old answer on screen" and "Late answer shown" (probability 0.92)',
        );
        expect(answer?.additionalContext).not.toContain("Slow check");
        expect(jev.requests).toHaveLength(1);
        expect(jev.requests[0]?.state).toContain("Old answer on screen happened.");
        expect(jev.requests[0]?.questions["3 and 1"]?.instructions).toContain(
            "Late answer shown happened.",
        );
    });

    it("is only written down in the mode `log`, without the titles", async () => {
        const jev = await startJev(judge);
        const { folder, input } = await writeList(listOf(LATE, SLOW, NEW));
        const environment = jevEnvironment(jev.address, folder, "log");
        expect(await runHook("jev-watch-list", input, environment)).toBeUndefined();
        const log = await readLog(folder);
        expect(log).toMatchObject([{ probabilities: { "3 and 1": 0.92 }, action: "give a hint" }]);
        expect(JSON.stringify(log)).not.toContain("answer shown");
    });

    it("stays away if nothing matches", async () => {
        const jev = await startJev(() => 0.79);
        const { folder, input } = await writeList(listOf(LATE, NEW));
        const environment = jevEnvironment(jev.address, folder);
        expect(await runHook("jev-watch-list", input, environment)).toBeUndefined();
    });
});

it("does nothing if the list is gone", async () => {
    const jev = await startJev(() => 1);
    const folder = await createDataFolder();
    const input = { tool_input: { file_path: join(folder, "factory-watch-list.md") } };
    const environment = jevEnvironment(jev.address, folder);
    expect(await runHook("jev-watch-list", input, environment)).toBeUndefined();
});

it.each([
    ["an empty list", listOf(), undefined],
    ["a list without a new entry", listOf(LATE, SLOW), undefined],
    ["a list with nothing older", listOf(NEW), undefined],
    ["another file", listOf(LATE, NEW), "notes.md"],
])("asks nothing about %s", async (_name, content, fileName) => {
    const jev = await startJev(() => 1);
    const { folder, input } = await writeList(content, fileName);
    const environment = jevEnvironment(jev.address, folder);
    expect(await runHook("jev-watch-list", input, environment)).toBeUndefined();
    expect(jev.requests).toEqual([]);
});
