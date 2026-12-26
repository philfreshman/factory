import { mkdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { loadFactory } from "./load-factory.ts";
import { createRepository, loadFiles, markdown, MINIMAL_BLUEPRINT } from "./temporary-factory.ts";

const BLUEPRINT = { "plugin/factory.yaml": MINIMAL_BLUEPRINT };

it("lists every text file sorted by path, without personal ones", async () => {
    const { files } = await loadFiles({
        "plugin/skills/a/SKILL.md": markdown("a"),
        "plugin/skills/a/scripts/run.sh": "echo a\n",
        "plugin/skills/a/logo.png": new Uint8Array([137, 80, 0]),
        "plugin/settings.local.json": '{"mine":true}',
        "plugin/.claude-plugin/plugin.json": "{}\n",
        "plugin/.claude-plugin/notes.json": "secret",
        "plugin/.env": "secret",
        "plugin/notes.txt": "secret",
        "plugin/CLAUDE.local.md": "secret",
        "plugin/settings.local.json.bak": "secret",
        "plugin/agent-memory-local/a/MEMORY.md": "secret",
        "plugin/skills/a/.env.production": "secret",
        "plugin/skills/a/node_modules/x/index.js": "secret",
        "plugin/README.md": "# Read me\n",
        "README.md": "# Outside\n",
    });

    expect(files.map((file) => file.path)).toEqual([
        "plugin/.claude-plugin/plugin.json",
        "plugin/README.md",
        "plugin/factory.yaml",
        "plugin/skills/a/SKILL.md",
        "plugin/skills/a/scripts/run.sh",
    ]);
    expect(files[1]?.content).toBe("# Read me\n");
});

it("doesn't follow links out of the folder or to personal files", async () => {
    const root = await createRepository({
        ...BLUEPRINT,
        "secret/SKILL.md": "secret",
        "plugin/settings.local.json": "secret",
    });
    await mkdir(join(root, "plugin/skills"));
    await symlink(join(root, "secret"), join(root, "plugin/skills/out"));
    await symlink(join(root, "secret/SKILL.md"), join(root, "plugin/out.md"));
    await symlink(join(root, "plugin/settings.local.json"), join(root, "plugin/mine.json"));
    await symlink(join(root, "gone"), join(root, "plugin/broken.md"));

    const factory = await loadFactory(root);

    expect(JSON.stringify(factory)).not.toContain('"secret"');
    expect(factory.files.map((file) => file.path)).toEqual(["plugin/factory.yaml"]);
    expect(factory.problems.map((problem) => problem.path)).toEqual([
        "plugin/broken.md",
        "plugin/out.md",
        "plugin/skills/out",
    ]);
});

it("follows links inside the folder without running in circles", async () => {
    const root = await createRepository({ ...BLUEPRINT, "plugin/rules/a.md": "# A\n" });
    await symlink(join(root, "plugin/rules/a.md"), join(root, "plugin/rules/b.md"));
    await symlink(join(root, "plugin/rules"), join(root, "plugin/rules/circle"));

    const { files, problems } = await loadFactory(root);

    expect(problems).toEqual([]);
    expect(files.map((file) => file.path)).toEqual([
        "plugin/factory.yaml",
        "plugin/rules/a.md",
        "plugin/rules/b.md",
    ]);
});

it("reports only the missing blueprint of an empty repository", async () => {
    const factory = await loadFactory(await createRepository({}));

    expect(factory.files).toEqual([]);
    expect(factory.problems).toHaveLength(1);
});
