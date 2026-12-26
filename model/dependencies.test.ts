import { describe, expect, it } from "vitest";
import { findCommands, findPaths } from "./mentions.ts";
import { loadBlueprint, loadFiles, markdown } from "./temporary-factory.ts";

const RULE = { ".claude/rules/git.md": "# Git\n" };

describe("dependencies", () => {
    it("lists what the blueprint needs", async () => {
        const { dependencies } = await loadBlueprint(
            `
foreman: deliver
stages:
  - { id: start, kind: start }
  - { id: a, kind: work, worker: builder }
  - { id: b, kind: work, worker: builder }
  - { id: c, kind: work, worker: nobody }
`,
            {
                ".claude/agents/builder.md": markdown("builder"),
                ".claude/skills/deliver/SKILL.md": markdown("deliver"),
            },
        );

        expect(dependencies).toEqual([
            { from: "blueprint", to: "skill:deliver", via: ["stage"] },
            { from: "blueprint", to: "agent:builder", via: ["stage"] },
        ]);
    });

    it("joins a setting and a mention of the same definition", async () => {
        const { dependencies } = await loadFiles({
            ".claude/agents/builder.md": markdown(
                "builder",
                "Use `/recap 12`, then `/recap`, and `/unknown`.",
                "skills: [recap]\n",
            ),
            ".claude/skills/recap/SKILL.md": markdown("recap", "", "agent: builder\n"),
        });

        expect(dependencies).toEqual([
            { from: "agent:builder", to: "skill:recap", via: ["setting", "mention"] },
            { from: "skill:recap", to: "agent:builder", via: ["setting"] },
        ]);
    });

    it("finds mentions of definitions and of the blueprint, but not of itself", async () => {
        const { dependencies, problems } = await loadFiles({
            ...RULE,
            ".claude/skills/deliver/SKILL.md": markdown(
                "deliver",
                "Follow .claude/factory.yaml. See [rules](../../../.claude/rules/git.md) and `/deliver`.",
            ),
        });

        expect(problems).toEqual([]);
        expect(dependencies).toEqual([
            { from: "skill:deliver", to: "blueprint", via: ["mention"] },
            { from: "skill:deliver", to: "rule:git", via: ["mention"] },
        ]);
    });

    it("counts the supporting files of a skill for the skill, in both directions", async () => {
        const { dependencies } = await loadFiles({
            ...RULE,
            ".claude/skills/a/SKILL.md": markdown("a", "See `.claude/skills/a/more.md`."),
            ".claude/skills/a/more.md": "Follow `.claude/rules/git.md`.",
            ".claude/agents/b.md": markdown("b", "Fill in `.claude/skills/a/more.md`."),
        });

        expect(dependencies).toEqual([
            { from: "agent:b", to: "skill:a", via: ["mention"] },
            { from: "skill:a", to: "rule:git", via: ["mention"] },
        ]);
    });
});

describe("references to nothing", () => {
    it("reports settings that name nothing", async () => {
        const { problems } = await loadFiles({
            ".claude/agents/a.md": markdown("a", "", "skills: [gone, plugin:other]\n"),
            ".claude/skills/b/SKILL.md": markdown("b", "", "agent: nobody\n"),
            ".claude/skills/c/SKILL.md": markdown("c", "", "agent: Explore\n"),
        });

        expect(problems).toEqual([
            {
                path: ".claude/agents/a.md",
                message:
                    "The setting `skills` names the skill `gone`, which doesn't exist. Create it or correct the name.",
            },
            {
                path: ".claude/skills/b/SKILL.md",
                message:
                    "The setting `agent` names the agent `nobody`, which doesn't exist. Create it or correct the name.",
            },
        ]);
    });

    it("reports a path to nothing in every text, once", async () => {
        const { problems } = await loadFiles({
            ".claude/rules/a.md": "# A\n\n`.claude/rules/gone.md` and .claude/rules/gone.md.",
            ".claude/skills/b/SKILL.md": markdown("b"),
            ".claude/skills/b/more.md": "`.claude/agents/gone.md`",
        });

        expect(problems.map((problem) => problem.path)).toEqual([
            ".claude/rules/a.md",
            ".claude/skills/b/more.md",
        ]);
        expect(problems[0]?.message).toContain("`.claude/rules/gone.md`");
    });

    it("accepts folders, personal files and files that aren't text", async () => {
        const { problems } = await loadFiles({
            ".claude/skills/a/SKILL.md": markdown(
                "a",
                "`.claude/skills/a`, `.claude/hooks`, `.claude/settings.local.json`, `.claude/worktrees/x`, `.claude/skills/a/logo.png`",
            ),
            ".claude/skills/a/logo.png": new Uint8Array([137, 0, 255]),
        });

        expect(problems).toEqual([]);
    });
});

describe("paths in a text", () => {
    it.each([
        ["**.claude/rules/a.md**", [".claude/rules/a.md"]],
        ["@.claude/rules/a.md#part", [".claude/rules/a.md"]],
        ["(.claude/rules/a.md:12)", [".claude/rules/a.md"]],
        ["`$CLAUDE_PROJECT_DIR/.claude/hooks/a.sh`", [".claude/hooks/a.sh"]],
        [".claude/rules/*.md .claude/rules/** .claude/agents/{a,b}.md", []],
        [".claude/agents/<name>.md .claude/skills/<the name>/SKILL.md .claude/rules/$X.md", []],
        [".claude/rules/ .claude/rules/... .claude/rules/[id].md", []],
        ["~/.claude/rules/a.md /home/me/.claude/rules/a.md x.claude/a", []],
        [".claude/../secret.md", []],
    ])("of %j are %j", (text, paths) => {
        expect(findPaths(text)).toEqual(paths);
    });

    it("stay fast to find in a long line", () => {
        const start = performance.now();
        findPaths("x".repeat(500_000) + ".claude/".repeat(20_000));
        expect(performance.now() - start).toBeLessThan(1000);
    });

    it("are not commands", () => {
        expect(findCommands("`/deliver` /plain `src/deliver` `/a/b` `/recap #12`")).toEqual([
            "deliver",
            "recap",
        ]);
    });
});

it("finds relative links and the agents that an agent may start", async () => {
    const { dependencies, problems } = await loadFiles({
        ".claude/rules/code.md": "# Code\n",
        ".claude/agents/helper.md": markdown("helper"),
        ".claude/agents/a.md": markdown(
            "a",
            "[the rule](../rules/code.md#names), [gone](../rules/gone.md), [example](src/x.ts:4)\n",
            "tools: Agent(helper, Explore, lost), Read\n",
        ),
    });
    expect(dependencies.map(({ from, to }) => `${from} ${to}`)).toEqual([
        "agent:a agent:helper",
        "agent:a rule:code",
    ]);
    const messages = problems.map((problem) => problem.message);
    expect(messages).toHaveLength(2);
    expect(messages.join("\n")).toContain("names the agent `lost`");
    expect(messages.join("\n")).toContain("names `.claude/rules/gone.md`");
});

it("survives a value that contains itself", async () => {
    const { definitions } = await loadFiles({
        ".claude/agents/a.md": "---\nname: a\ndescription: &d [*d]\n---\n",
    });
    expect(definitions).toHaveLength(1);
});
