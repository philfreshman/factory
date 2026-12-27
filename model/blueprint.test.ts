import { describe, expect, it } from "vitest";
import { loadFactory } from "./load-factory.ts";
import { createRepository, loadBlueprint, loadFiles, markdown } from "./temporary-factory.ts";

const AGENT = { "plugin/agents/triage.md": markdown("triage") };

const NESTED_BLUEPRINT = `
name: sample
description: A sample.
coordinator: deliver
stages:
  - id: start
    name: Start
    kind: start
    summary: It begins.
    integrations: [github]
  - id: delivery
    kind: group
    stages:
      - id: triage
        name: Triage
        kind: work
        worker: triage
        color: blue
        inputs: [An issue.]
        outputs: [A verdict.]
  - id: recap
    kind: work
    skill: recap
  - id: end
    kind: end
transitions:
  - from: start
    to: delivery
    when: A person starts it.
  - from: delivery
    to: recap
    gate: The human agrees.
    limit: 3
  - from: recap
    to: end
`;

const WORKERS = {
    ...AGENT,
    "plugin/skills/recap/SKILL.md": markdown("recap"),
    "plugin/skills/deliver/SKILL.md": markdown("deliver"),
};

/** A blueprint with work stages in a row and these transitions. */
function blueprintWith(stages: string, transitions: string): string {
    return `
stages:
  - { id: start, kind: start }
${stages}
  - { id: end, kind: end }
transitions:
${transitions}
`;
}

async function messagesOf(blueprint: string): Promise<string[]> {
    const { problems } = await loadBlueprint(blueprint, AGENT);
    return problems.map((problem) => problem.message);
}

describe("reading the blueprint", () => {
    it("flattens nested stages and names their workers", async () => {
        const factory = await loadBlueprint(NESTED_BLUEPRINT, WORKERS);

        expect(factory).toMatchObject({
            name: "sample",
            description: "A sample.",
            blueprintPath: "plugin/factory.yaml",
            coordinator: "skill:deliver",
            problems: [],
        });
        expect(factory.stages.map(({ id, parent, worker }) => ({ id, parent, worker }))).toEqual([
            { id: "start" },
            { id: "delivery" },
            { id: "triage", parent: "delivery", worker: "agent:triage" },
            { id: "recap", worker: "skill:recap" },
            { id: "end" },
        ]);
        expect(factory.stages[2]).toMatchObject({
            name: "Triage",
            color: "blue",
            inputs: ["An issue."],
            outputs: ["A verdict."],
            integrations: [],
        });
    });

    it("reads transitions with their gate and limit", async () => {
        const { transitions } = await loadBlueprint(NESTED_BLUEPRINT, WORKERS);

        expect(transitions).toEqual([
            { id: "start->delivery", from: "start", to: "delivery", when: "A person starts it." },
            {
                id: "delivery->recap",
                from: "delivery",
                to: "recap",
                when: "",
                gate: "The human agrees.",
                limit: 3,
            },
            { id: "recap->end", from: "recap", to: "end", when: "" },
        ]);
    });
});

describe("texts about Jev", () => {
    it("reads them from the blueprint and from a stage", async () => {
        const factory = await loadBlueprint(`
jev: Jev looks at everything.
stages:
  - { id: start, kind: start, jev: Jev looks at the start. }
  - { id: end, kind: end }
transitions:
  - { from: start, to: end }
`);
        expect(factory.jev).toBe("Jev looks at everything.");
        expect(factory.stages.map((stage) => stage.jev)).toEqual([
            "Jev looks at the start.",
            undefined,
        ]);
    });
});

describe("problems of the blueprint", () => {
    it("reports a missing blueprint and still loads the rest", async () => {
        const factory = await loadFactory(await createRepository(AGENT));

        expect(factory.stages).toEqual([]);
        expect(factory.definitions).toHaveLength(1);
        expect(factory.problems).toEqual([
            {
                path: "plugin/factory.yaml",
                message: "The blueprint is missing. Create this file with `stages`.",
            },
        ]);
    });

    it("reports broken YAML with the line and still loads the rest", async () => {
        const factory = await loadBlueprint("name: sample\nstages: [", AGENT);

        expect(factory.definitions).toHaveLength(1);
        expect(factory.problems).toHaveLength(1);
        expect(factory.problems[0]?.message).toMatch(/^The YAML can't be read.*line 2/);
    });

    it.each(["just a text", "- a\n- list", "stages: text", "stages: [text]", "stages: {a: 1}"])(
        "doesn't throw on `%s`",
        async (blueprint) => {
            expect(await messagesOf(blueprint)).not.toEqual([]);
        },
    );

    it("reports unknown workers, kinds and colors", async () => {
        const messages = await messagesOf(
            blueprintWith(
                "  - { id: a, kind: wrok, worker: nobody, color: red }\n  - { id: b, skill: nothing, kind: work }",
                "  - { from: start, to: a }\n  - { from: a, to: b }\n  - { from: b, to: end }",
            ),
        );

        expect(messages).toEqual([
            "The stage `a` has the unknown kind `wrok`. Use one of: start, work, group, end.",
            "The stage `a` has the unknown color `red`. Use one of: blue, orange, pink, purple, green, teal.",
            "The stage `a` is done by the agent `nobody`, which doesn't exist. Create it or correct the name.",
            "The stage `b` is done by the skill `nothing`, which doesn't exist. Create it or correct the name.",
        ]);
    });

    it("reports duplicate stages and transitions, and keeps the first", async () => {
        const factory = await loadBlueprint(
            blueprintWith(
                "  - { id: a, kind: work, name: First }\n  - { id: a, kind: work, name: Second }",
                "  - { from: start, to: a }\n  - { from: a, to: end }\n  - { from: a, to: end }",
            ),
        );

        expect(factory.stages.map((stage) => stage.name)).toEqual(["start", "First", "end"]);
        expect(factory.transitions).toHaveLength(2);
        expect(factory.problems.map((problem) => problem.message)).toEqual([
            "Two stages have the id `a`. Rename one, as only the first is used.",
            "The transition `a->end` exists twice. Merge them, as only the first is used.",
        ]);
    });

    it("reports a transition to an unknown stage and leaves it out", async () => {
        const factory = await loadBlueprint(
            blueprintWith("", "  - { from: start, to: end }\n  - { from: start, to: nowhere }"),
        );

        expect(factory.transitions.map((transition) => transition.id)).toEqual(["start->end"]);
        expect(factory.problems[0]?.message).toContain("`start->nowhere` has an unknown stage");
    });

    it("reports an unknown coordinator", async () => {
        const messages = await messagesOf(`coordinator: nobody\n${blueprintWith("", "")}`);

        expect(messages[0]).toContain("The coordinator is the skill `nobody`");
    });
});

describe("stages that no request passes", () => {
    it("reports a stage without a way in and one without a way out", async () => {
        const messages = await messagesOf(
            blueprintWith(
                "  - { id: a, kind: work }\n  - { id: b, kind: work }",
                "  - { from: start, to: a }\n  - { from: b, to: end }",
            ),
        );

        expect(messages).toEqual([
            "The stage `b` can't be reached from the start. Add a transition to it.",
            "No end can be reached from the stage `a`. Add a transition from it.",
        ]);
    });

    it("reports a loop that never ends", async () => {
        const messages = await messagesOf(
            blueprintWith(
                "  - { id: a, kind: work }\n  - { id: b, kind: work }",
                "  - { from: start, to: a }\n  - { from: a, to: b }\n  - { from: b, to: a }",
            ),
        );

        expect(messages.filter((message) => message.startsWith("No end"))).toHaveLength(2);
    });

    const group = (children: string): string =>
        `  - id: group\n    kind: group\n    stages:\n${children}`;
    const AROUND_GROUP = "  - { from: start, to: group }\n  - { from: group, to: end }";

    it("enters a group at its start stage", async () => {
        const messages = await messagesOf(
            blueprintWith(
                group(
                    "      - { id: a, kind: work }\n      - { id: in, kind: start }\n      - { id: b, kind: work }",
                ),
                `${AROUND_GROUP}\n  - { from: in, to: b }`,
            ),
        );

        expect(messages).toEqual([
            "The stage `a` can't be reached from the start. Add a transition to it.",
        ]);
    });

    it("enters a group without a start at its first stage, and leaves it from any", async () => {
        const messages = await messagesOf(
            blueprintWith(
                group("      - { id: a, kind: work }\n      - { id: b, kind: work }"),
                AROUND_GROUP,
            ),
        );

        expect(messages).toEqual([
            "The stage `b` can't be reached from the start. Add a transition to it.",
        ]);
    });

    it("leaves a group with an end only through that end", async () => {
        const messages = await messagesOf(
            blueprintWith(
                group("      - { id: a, kind: work }\n      - { id: out, kind: end }"),
                AROUND_GROUP,
            ),
        );

        expect(messages).toEqual([
            "No end can be reached from the stage `a`. Add a transition from it.",
        ]);
    });

    it("reports one missing start and end, not every stage", async () => {
        const messages = await messagesOf("stages: [{ id: a, kind: work }, { id: b, kind: work }]");

        expect(messages).toEqual([
            "No stage outside of a group has `kind: start`. Add one.",
            "No stage has `kind: end`. Add one.",
        ]);
    });

    it("has nothing to say about a blueprint without work", async () => {
        expect((await loadFiles({})).problems).toEqual([]);
    });
});

it("reports what the canvas can't draw, and a limit that isn't a number", async () => {
    const { problems } = await loadBlueprint(`
stages:
  - { id: start, kind: start }
  - id: work
    kind: work
    stages: [{ id: inner, kind: work }]
  - id: group
    kind: group
    stages: [{ id: a, kind: start }, { id: b, kind: end }]
  - { id: end, kind: end }
transitions:
  - { from: start, to: work }
  - { from: work, to: group, limit: "3" }
  - { from: a, to: b }
  - { from: b, to: group }
  - { from: group, to: end }
`);
    const messages = problems.map((problem) => problem.message).join("\n");
    expect(messages).toContain("The stage `work` has nested stages");
    expect(messages).toContain("The transition `b->group` connects a group with a stage inside it");
    expect(messages).toContain("The limit of the transition `work->group` must be a whole number");
});
