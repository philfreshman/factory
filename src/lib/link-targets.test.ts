import { expect, it } from "vitest";
import { findTarget, linkTargetsOf } from "@/lib/link-targets";
import { fixture } from "../../model/fixture";

const BESIDE_SKILL = "plugin/skills/deliver/labels.md";
const targets = linkTargetsOf({
    ...fixture,
    files: [...fixture.files, { path: BESIDE_SKILL, content: "" }],
});

it("finds definitions by path, skills by command, and other files", () => {
    expect(findTarget(targets, "plugin/agents/builder.md")).toBe("#/agents/builder");
    expect(findTarget(targets, "/factory:deliver")).toBe("#/skills/deliver");
    expect(findTarget(targets, "plugin/factory.yaml")).toBe("#/blueprint");
    expect(findTarget(targets, "src/other.ts")).toBeUndefined();
});

it("finds what a text names by its place in the project that has the plugin", () => {
    const inPlugin = (path: string) => `\${CLAUDE_PLUGIN_ROOT}/${path}`;
    expect(findTarget(targets, ".claude/rules/factory/code.md")).toBe("#/rules/code");
    expect(findTarget(targets, inPlugin("factory.yaml"))).toBe("#/blueprint");
    expect(findTarget(targets, inPlugin("skills/deliver/labels.md"))).toBe(
        `#/files/${BESIDE_SKILL}`,
    );
    expect(findTarget(targets, ".claude/rules/code.md")).toBeUndefined();
});

it("finds a file that a skill names relative to its own folder", () => {
    const skill = "plugin/skills/deliver/SKILL.md";
    const address = `#/files/${BESIDE_SKILL}`;
    expect(findTarget(targets, "labels.md", skill)).toBe(address);
    expect(findTarget(targets, "./labels.md", skill)).toBe(address);
    expect(findTarget(targets, "../../rules/code.md", skill)).toBe("#/rules/code");
});
