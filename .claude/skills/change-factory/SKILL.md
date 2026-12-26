---
name: change-factory
description: How to change the factory itself. Use before editing .claude/factory.yaml or the rules, agents, skills and hooks beside it.
---

# Change the factory

The app only shows the factory. Every change is made here, in a session, and the human accepts it (`.claude/rules/human-gates.md`).

## Where it belongs

| What changes                                       | Where                                                   |
| -------------------------------------------------- | ------------------------------------------------------- |
| Which stages exist, who does them, what comes next | `.claude/factory.yaml`                                  |
| How the foreman runs any blueprint                 | `.claude/skills/deliver/`                               |
| How one stage does its work, and what it hands on  | `.claude/agents/<worker>.md`                            |
| What holds in more than one stage                  | `.claude/rules/<topic>.md`                              |
| What must hold even if an agent forgets it         | `.claude/hooks/`, registered in `.claude/settings.json` |
| What is true for one project only                  | that project's `CLAUDE.md`                              |

Say each thing in one place, and point to it from the others by its path from the root of the repository. The app reads these paths to show what depends on what.

## Steps

1. **Read the file you change and everything that depends on it:** `grep -rn "<name>" .claude`.
2. **Make the change.** Write what to do, the reason if it isn't obvious, and a bound that tells done from not done. Leave out what an agent does anyway.
3. **Keep both ends in step.** The `outputs` of a stage, the report its worker hands back, and the `when` of its transitions use the same words. So do names in the frontmatter, the file name and the blueprint.
4. **Keep it portable.** The factory runs in other projects too: let the agents look up the base branch, the checks and the standards.
5. **Check it** with `bun run check:factory`, which finds references to nothing and stages without a way out. For a hook, add its case to `test/`. Done when there are no problems, and a stranger could run the changed stage from its text alone.
