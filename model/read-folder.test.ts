import { mkdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { expect, it } from "vitest";
import { loadFactory } from "./load-factory.ts";
import { createRepository, loadFiles, markdown, MINIMAL_BLUEPRINT } from "./temporary-factory.ts";

const BLUEPRINT = { ".claude/factory.yaml": MINIMAL_BLUEPRINT };

it("lists every text file sorted by path, without personal ones", async () => {
    const { files } = await loadFiles({
        ".claude/skills/a/SKILL.md": markdown("a"),
        ".claude/skills/a/scripts/run.sh": "echo a\n",
        ".claude/skills/a/logo.png": new Uint8Array([137, 80, 0]),
        ".claude/settings.local.json": '{"mine":true}',
        ".claude/worktrees/x/.claude/rules/a.md": "# Copy\n",
        ".claude/.env": "secret",
        ".claude/notes.txt": "secret",
        ".claude/CLAUDE.local.md": "secret",
        ".claude/settings.local.json.bak": "secret",
        ".claude/agent-memory-local/a/MEMORY.md": "secret",
        ".claude/skills/a/.env.production": "secret",
        ".claude/skills/a/node_modules/x/index.js": "secret",
        ".claude/README.md": "# Read me\n",
        "README.md": "# Outside\n",
    });

    expect(files.map((file) => file.path)).toEqual([
        ".claude/README.md",
        ".claude/factory.yaml",
        ".claude/skills/a/SKILL.md",
        ".claude/skills/a/scripts/run.sh",
    ]);
    expect(files[0]?.content).toBe("# Read me\n");
});

it("doesn't follow links out of the folder or to personal files", async () => {
    const root = await createRepository({
        ...BLUEPRINT,
        "secret/SKILL.md": "secret",
        ".claude/settings.local.json": "secret",
    });
    await mkdir(join(root, ".claude/skills"));
    await symlink(join(root, "secret"), join(root, ".claude/skills/out"));
    await symlink(join(root, "secret/SKILL.md"), join(root, ".claude/out.md"));
    await symlink(join(root, ".claude/settings.local.json"), join(root, ".claude/mine.json"));
    await symlink(join(root, "gone"), join(root, ".claude/broken.md"));

    const factory = await loadFactory(root);

    expect(JSON.stringify(factory)).not.toContain('"secret"');
    expect(factory.files.map((file) => file.path)).toEqual([".claude/factory.yaml"]);
    expect(factory.problems.map((problem) => problem.path)).toEqual([
        ".claude/broken.md",
        ".claude/out.md",
        ".claude/skills/out",
    ]);
});

it("follows links inside the folder without running in circles", async () => {
    const root = await createRepository({ ...BLUEPRINT, ".claude/rules/a.md": "# A\n" });
    await symlink(join(root, ".claude/rules/a.md"), join(root, ".claude/rules/b.md"));
    await symlink(join(root, ".claude/rules"), join(root, ".claude/rules/circle"));

    const { files, problems } = await loadFactory(root);

    expect(problems).toEqual([]);
    expect(files.map((file) => file.path)).toEqual([
        ".claude/factory.yaml",
        ".claude/rules/a.md",
        ".claude/rules/b.md",
    ]);
});

it("reports only the missing blueprint of an empty repository", async () => {
    const factory = await loadFactory(await createRepository({}));

    expect(factory.files).toEqual([]);
    expect(factory.problems).toHaveLength(1);
});
