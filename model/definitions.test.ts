import { describe, expect, it } from "vitest";
import { loadFiles, markdown } from "./temporary-factory.ts";

describe("agents, skills and rules", () => {
    it("reads them with their settings and body", async () => {
        const { definitions, problems } = await loadFiles({
            "plugin/agents/team/builder.md": markdown(
                "builder",
                "Build it.\n",
                "tools: [Read, Edit]\nmaxTurns: 5\nbackground: true\nhooks:\n  Stop: [{ command: x }]\n",
            ),
            "plugin/skills/recap/SKILL.md": markdown("recap", "# Recap\n"),
            "plugin/rules/web/code.md":
                "---\npaths:\n  - src/**\n---\n\n```sh\n# not this\n```\n\n## Clean `code` ##\n",
        });

        expect(problems).toEqual([]);
        expect(definitions).toEqual([
            {
                id: "agent:builder",
                kind: "agent",
                name: "builder",
                description: "Does builder.",
                path: "plugin/agents/team/builder.md",
                body: "Build it.\n",
                settings: {
                    tools: ["Read", "Edit"],
                    maxTurns: 5,
                    background: true,
                    hooks: '{"Stop":[{"command":"x"}]}',
                },
            },
            {
                id: "rule:web/code",
                kind: "rule",
                name: "web/code",
                description: "Clean `code`",
                path: "plugin/rules/web/code.md",
                body: "```sh\n# not this\n```\n\n## Clean `code` ##\n",
                settings: { paths: ["src/**"] },
            },
            {
                id: "skill:recap",
                kind: "skill",
                name: "recap",
                description: "Does recap.",
                path: "plugin/skills/recap/SKILL.md",
                body: "# Recap\n",
                settings: {},
            },
        ]);
    });

    it("reads a file with Windows line ends", async () => {
        const { definitions } = await loadFiles({
            "plugin/agents/a.md": markdown("a", "Text.\n").replaceAll("\n", "\r\n"),
        });

        expect(definitions[0]).toMatchObject({ description: "Does a.", body: "Text.\r\n" });
    });

    it("reports broken frontmatter once, with the line of the file, and keeps the body", async () => {
        const { definitions, problems } = await loadFiles({
            "plugin/agents/broken.md": "---\nname: broken\ndescription: [\n---\n\nText.\n",
            "plugin/agents/fine.md": markdown("fine"),
        });

        expect(definitions.map((definition) => definition.name)).toEqual(["broken", "fine"]);
        expect(definitions[0]?.body).toBe("Text.\n");
        expect(problems).toHaveLength(1);
        expect(problems[0]?.path).toBe("plugin/agents/broken.md");
        expect(problems[0]?.message).toMatch(/^The YAML can't be read.*line [34]/);
    });

    it("reports a missing description and a name that isn't the file name", async () => {
        const { problems } = await loadFiles({
            "plugin/agents/a.md": "---\nname: b\ndescription: Does it.\n---\n",
            "plugin/agents/c.md": "No frontmatter.\n",
            "plugin/skills/d/SKILL.md": "---\nname: d\n---\n",
        });

        const missingDescription =
            "The description is missing. Add `description:` and say when to use this.";
        expect(problems).toEqual([
            {
                path: "plugin/agents/a.md",
                message: "The agent is named `b`. Write `name: a` to match its file name.",
            },
            {
                path: "plugin/agents/c.md",
                message: "The agent has no name. Write `name: c` to match its file name.",
            },
            { path: "plugin/agents/c.md", message: missingDescription },
            { path: "plugin/skills/d/SKILL.md", message: missingDescription },
        ]);
    });

    it("reports two agents with one name and shows the first", async () => {
        const { definitions, problems } = await loadFiles({
            "plugin/agents/a.md": markdown("a"),
            "plugin/agents/team/a.md": markdown("a"),
        });

        expect(definitions.map((definition) => definition.path)).toEqual(["plugin/agents/a.md"]);
        expect(problems).toHaveLength(1);
        expect(problems[0]?.path).toBe("plugin/agents/team/a.md");
    });
});
