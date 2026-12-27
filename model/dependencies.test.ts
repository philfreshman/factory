import { describe, expect, it } from "vitest";
import { findCommands, findPaths } from "./mentions.ts";
import { loadBlueprint, loadFiles, markdown } from "./temporary-factory.ts";

const RULE = { "plugin/rules/git.md": "# Git\n" };

describe("dependencies", () => {
    it("lists what the blueprint needs", async () => {
        const { dependencies } = await loadBlueprint(
            `
coordinator: deliver
stages:
  - { id: start, kind: start }
  - { id: a, kind: work, worker: builder }
  - { id: b, kind: work, worker: builder }
  - { id: c, kind: work, worker: nobody }
`,
            {
                "plugin/agents/builder.md": markdown("builder"),
                "plugin/skills/deliver/SKILL.md": markdown("deliver"),
            },
        );

        expect(dependencies).toEqual([
            { from: "blueprint", to: "skill:deliver", via: ["stage"] },
            { from: "blueprint", to: "agent:builder", via: ["stage"] },
        ]);
    });

    it("joins a setting and a mention of the same definition", async () => {
        const { dependencies } = await loadFiles({
            "plugin/agents/builder.md": markdown(
                "builder",
                "Use `/factory:recap 12`, then `/factory:recap`, and `/factory:unknown`.",
                "skills: [factory:recap]\n",
            ),
            "plugin/skills/recap/SKILL.md": markdown("recap", "", "agent: builder\n"),
        });

        expect(dependencies).toEqual([
            { from: "agent:builder", to: "skill:recap", via: ["setting", "mention"] },
            { from: "skill:recap", to: "agent:builder", via: ["setting"] },
        ]);
    });

    it("finds mentions of definitions and of the blueprint, but not of itself", async () => {
        const { dependencies, problems } = await loadFiles({
            ...RULE,
            "plugin/skills/deliver/SKILL.md": markdown(
                "deliver",
                `Follow \${CLAUDE_PLUGIN_ROOT}/factory.yaml. See [rules](../../../.claude/rules/factory/git.md) and \`/factory:deliver\`.`,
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
            "plugin/skills/a/SKILL.md": markdown(
                "a",
                `See \${CLAUDE_PLUGIN_ROOT}/skills/a/more.md.`,
            ),
            "plugin/skills/a/more.md": "Follow `.claude/rules/factory/git.md`.",
            "plugin/agents/b.md": markdown("b", `Fill in \${CLAUDE_PLUGIN_ROOT}/skills/a/more.md.`),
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
            "plugin/agents/a.md": markdown("a", "", "skills: [gone, plugin:other]\n"),
            "plugin/skills/b/SKILL.md": markdown("b", "", "agent: nobody\n"),
            "plugin/skills/c/SKILL.md": markdown("c", "", "agent: Explore\n"),
        });

        expect(problems).toEqual([
            {
                path: "plugin/agents/a.md",
                message:
                    "The setting `skills` names the skill `gone`, which doesn't exist. Create it or correct the name.",
            },
            {
                path: "plugin/skills/b/SKILL.md",
                message:
                    "The setting `agent` names the agent `nobody`, which doesn't exist. Create it or correct the name.",
            },
        ]);
    });

    it("reports a path to nothing in every text, once", async () => {
        const { problems } = await loadFiles({
            "plugin/rules/a.md":
                "# A\n\n`.claude/rules/factory/gone.md` and .claude/rules/factory/gone.md.",
            "plugin/skills/b/SKILL.md": markdown("b"),
            "plugin/skills/b/more.md": `\${CLAUDE_PLUGIN_ROOT}/agents/gone.md`,
        });

        expect(problems.map((problem) => problem.path)).toEqual([
            "plugin/rules/a.md",
            "plugin/skills/b/more.md",
        ]);
        expect(problems[0]?.message).toContain("`plugin/rules/gone.md`");
    });

    it("accepts folders, files that aren't text, and other files of the project", async () => {
        const { problems } = await loadFiles({
            "plugin/skills/a/SKILL.md": markdown(
                "a",
                `\${CLAUDE_PLUGIN_ROOT}/skills/a, \${CLAUDE_PLUGIN_ROOT}/hooks, \${CLAUDE_PLUGIN_ROOT}/skills/a/logo.png, .claude/settings.json, .claude/rules/mine.md`,
            ),
            "plugin/skills/a/logo.png": new Uint8Array([137, 0, 255]),
        });

        expect(problems).toEqual([]);
    });
});

describe("paths in a text", () => {
    it.each([
        ["**.claude/rules/factory/a.md**", ["plugin/rules/a.md"]],
        ["@.claude/rules/factory/a.md#part", ["plugin/rules/a.md"]],
        ["(.claude/rules/factory/a.md:12)", ["plugin/rules/a.md"]],
        ["`$CLAUDE_PROJECT_DIR/.claude/rules/factory/a.md`", ["plugin/rules/a.md"]],
        [`**\${CLAUDE_PLUGIN_ROOT}/hooks/a.sh**`, ["plugin/hooks/a.sh"]],
        [`x=\${CLAUDE_PLUGIN_ROOT}/factory.yaml:12`, ["plugin/factory.yaml"]],
        [".claude/rules/factory/*.md .claude/rules/factory/** .claude/rules/factory/{a,b}.md", []],
        [`\${CLAUDE_PLUGIN_ROOT}/agents/<name>.md \${CLAUDE_PLUGIN_ROOT}/rules/$X.md`, []],
        [`\${CLAUDE_PLUGIN_ROOT}/ .claude/rules/factory/... .claude/rules/factory/[id].md`, []],
        ["~/.claude/rules/factory/a.md /home/me/.claude/rules/factory/a.md", []],
        [".claude/rules/a.md .claude/settings.json .claude/rules/factory-2/a.md", []],
        [`\${CLAUDE_PLUGIN_ROOT}/../secret.md .claude/rules/factory/../../../secret.md`, []],
    ])("of %j are %j", (text, paths) => {
        expect(findPaths(text)).toEqual(paths);
    });

    it("stay fast to find in a long line", () => {
        const start = performance.now();
        findPaths("x".repeat(500_000) + ".claude/rules/factory/".repeat(20_000));
        expect(performance.now() - start).toBeLessThan(1000);
    });

    it("are not commands", () => {
        expect(
            findCommands("`/factory:deliver` /plain `/deliver` `/other:a` `/factory:recap #12`"),
        ).toEqual(["deliver", "recap"]);
    });
});

it("finds relative links and the agents that an agent may start", async () => {
    const { dependencies, problems } = await loadFiles({
        "plugin/rules/code.md": "# Code\n",
        "plugin/agents/helper.md": markdown("helper"),
        "plugin/agents/a.md": markdown(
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
    expect(messages.join("\n")).toContain("names `plugin/rules/gone.md`");
});

it("survives a value that contains itself", async () => {
    const { definitions } = await loadFiles({
        "plugin/agents/a.md": "---\nname: a\ndescription: &d [*d]\n---\n",
    });
    expect(definitions).toHaveLength(1);
});
