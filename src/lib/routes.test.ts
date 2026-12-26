import { describe, expect, it } from "vitest";
import { addressOf, HOME, routeOf } from "@/lib/routes";
import type { Route } from "@/lib/routes";

const ROUTES: [string, Route][] = [
    ["#/blueprint", HOME],
    ["#/blueprint?view=source", { page: "blueprint", view: "source", selection: null }],
    [
        "#/blueprint/stage/triage",
        { page: "blueprint", view: "canvas", selection: { type: "stage", id: "triage" } },
    ],
    [
        "#/blueprint/transition/triage-%3Eplan?view=source",
        {
            page: "blueprint",
            view: "source",
            selection: { type: "transition", id: "triage->plan" },
        },
    ],
    ["#/agents", { page: "definitions", kind: "agent" }],
    ["#/skills/deliver", { page: "definition", id: "skill:deliver" }],
    ["#/rules/web%2Fforms", { page: "definition", id: "rule:web/forms" }],
    ["#/dependencies", { page: "dependencies", selected: null }],
    ["#/dependencies/hooks/guard", { page: "dependencies", selected: "hook:guard" }],
    ["#/files", { page: "files", path: null }],
    ["#/files/.claude/rules/a%20b.md", { page: "files", path: ".claude/rules/a b.md" }],
    ["#/problems", { page: "problems" }],
];

describe("routes", () => {
    it.each(ROUTES)("writes and reads %s", (address, route) => {
        expect(addressOf(route)).toBe(address);
        expect(routeOf(address)).toEqual(route);
    });

    it.each(["", "#", "#/"])("opens the blueprint for the address %j", (address) => {
        expect(routeOf(address)).toEqual(HOME);
    });

    it.each([
        "#/nowhere",
        "#/agents/a/b",
        "#/blueprint/stage",
        "#/blueprint/other/x",
        "#/dependencies/files/x",
        "#/problems/x",
        "#/agents/%",
    ])("doesn't know %s", (address) => {
        expect(routeOf(address)).toEqual({ page: "unknown", address });
    });
});
