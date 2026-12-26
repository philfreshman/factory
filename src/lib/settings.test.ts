import { describe, expect, it } from "vitest";
import { highlightsOf, shownSettings, tellingDescription } from "@/lib/settings";
import type { Definition, DefinitionKind } from "@/types";

function definition(kind: DefinitionKind, settings: Definition["settings"]): Definition {
    return {
        id: `${kind}:sample`,
        kind,
        name: "sample",
        description: "Sample.",
        path: "sample.md",
        body: "",
        settings,
    };
}

describe("highlights", () => {
    it("says that a rule without paths is always loaded, and else for which files", () => {
        expect(highlightsOf(definition("rule", {}))).toEqual(["always loaded"]);
        expect(highlightsOf(definition("rule", { paths: "src/**/*.{ts,tsx}, docs/**" }))).toEqual([
            "src/**/*.{ts,tsx}",
            "docs/**",
        ]);
    });

    it("names the command of a skill, unless a person can't use it", () => {
        expect(highlightsOf(definition("skill", { "disable-model-invocation": true }))).toEqual([
            "/factory:sample",
            "only a person starts it",
        ]);
        expect(highlightsOf(definition("skill", { "user-invocable": false }))).toEqual([
            "only Claude starts it",
        ]);
    });

    it("names the event and the matcher of a hook", () => {
        const hook = definition("hook", { event: "PreToolUse", matcher: "Bash", command: "x" });
        expect(highlightsOf(hook)).toEqual(["PreToolUse", "Bash"]);
    });
});

describe("shown settings", () => {
    it("splits tools at the commas outside of brackets", () => {
        const agent = definition("agent", { tools: "Bash(git add, git commit), Read" });
        expect(shownSettings(agent)[0]?.value).toEqual(["Bash(git add, git commit)", "Read"]);
    });

    it("keeps the name of a setting that it doesn't know", () => {
        const [setting] = shownSettings(definition("agent", { effort: "high" }));
        expect(setting).toEqual({ key: "effort", label: "effort", value: "high" });
    });
});

it("leaves out a description that only repeats the name", () => {
    const rule = { ...definition("rule", {}), name: "human-gates" };
    expect(tellingDescription({ ...rule, description: "Human gates" })).toBeNull();
    expect(tellingDescription({ ...rule, description: "What a human decides" })).not.toBeNull();
});
