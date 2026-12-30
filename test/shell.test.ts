import { expect, test } from "vitest";
import {
    fromProgram,
    GH_OPTIONS_WITH_VALUE,
    listPrograms,
    splitCommands,
    withoutOptions,
} from "../plugin/hooks/shell.mjs";

test("quotes keep separators inside a word", () => {
    expect(splitCommands(`a "b; c" 'd && e' | f`)).toEqual([["a", "b; c", "d && e"], ["f"]]);
});

test("a substitution in double quotes is a command too", () => {
    expect(splitCommands('a "x $(b c) $(d $(e))" f')).toEqual([
        ["b", "c"],
        ["d"],
        ["e"],
        ["a", "x $(b c) $(d $(e))", "f"],
    ]);
});

test("the script of a shell counts as its programs", () => {
    expect(listPrograms("cd x && bash -lc 'a b; c'")).toEqual([["cd", "x"], ["a", "b"], ["c"]]);
});

test("a command starts at its program", () => {
    expect(fromProgram(["FOO=bar", "timeout", "60", "git", "push"])).toEqual(["git", "push"]);
});

test("options go together with their values", () => {
    const words = ["-R", "owner/repo", "pr", "create", "--fill"];
    expect(withoutOptions(words, GH_OPTIONS_WITH_VALUE)).toEqual(["pr", "create"]);
});
