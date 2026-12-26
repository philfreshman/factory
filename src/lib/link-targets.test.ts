import { expect, it } from "vitest";
import { findTarget, linkTargetsOf } from "@/lib/link-targets";
import { fixture } from "../../model/fixture";

const BESIDE_SKILL = ".claude/skills/deliver/labels.md";
const targets = linkTargetsOf({
    ...fixture,
    files: [...fixture.files, { path: BESIDE_SKILL, content: "" }],
});

it("finds definitions by path, skills by command, and other files", () => {
    expect(findTarget(targets, ".claude/agents/builder.md")).toBe("#/agents/builder");
    expect(findTarget(targets, "/deliver")).toBe("#/skills/deliver");
    expect(findTarget(targets, ".claude/factory.yaml")).toBe("#/blueprint");
    expect(findTarget(targets, "src/other.ts")).toBeUndefined();
});

it("finds a file that a skill names relative to its own folder", () => {
    const skill = ".claude/skills/deliver/SKILL.md";
    const address = `#/files/${BESIDE_SKILL}`;
    expect(findTarget(targets, "labels.md", skill)).toBe(address);
    expect(findTarget(targets, "./labels.md", skill)).toBe(address);
    expect(findTarget(targets, "../../rules/code.md", skill)).toBe("#/rules/code");
});
