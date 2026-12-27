---
name: change-factory
description: How to change the factory itself. Use before editing plugin/factory.yaml or the rules, agents, skills and hooks beside it.
---

# Change the factory

The factory is a Claude Code plugin in `plugin/`, and the app only shows it. Every change is made here, in a session, and the human accepts it (`plugin/rules/human-gates.md`).

## Where it belongs

| What changes                                            | Where                                                    |
| ------------------------------------------------------- | -------------------------------------------------------- |
| Which stages exist, who does them, what comes next      | `plugin/factory.yaml`                                    |
| How the coordinator runs the queue of issues            | `plugin/skills/deliver/`                                 |
| How the orchestrator takes one issue through the stages | `plugin/agents/orchestrator.md`                          |
| How one stage does its work, and what it hands on       | `plugin/agents/<worker>.md`                              |
| What holds in more than one stage                       | `plugin/rules/<topic>.md`                                |
| What must hold even if an agent forgets it              | `plugin/hooks/`, registered in `plugin/hooks/hooks.json` |
| How a project gets ready for the factory                | `plugin/skills/init/`                                    |
| What is true for one project only                       | that project's `CLAUDE.md`                               |

Say each thing in one place, and point to it from the others. The plugin runs in other projects, where the paths of this repository don't exist, so write what is true there:

| To point to                  | Write                              | Works in                         |
| ---------------------------- | ---------------------------------- | -------------------------------- |
| a rule                       | `.claude/rules/factory/<topic>.md` | every text                       |
| any other file of the plugin | `${CLAUDE_PLUGIN_ROOT}/<path>`     | `SKILL.md`, agents, `hooks.json` |
| a skill that a person starts | `/factory:<skill>`                 | every text                       |

`/factory:init` copies the rules into the project. Claude Code puts the real folder in the place of `${CLAUDE_PLUGIN_ROOT}` only where the table says so, not in rules, `factory.yaml` or the files beside a `SKILL.md`. Name the thing in words there. In `factory.yaml`, workers and skills have no `factory:` in front. The app reads these forms to show what depends on what.

## Steps

1. **Read the file you change and everything that depends on it:** `grep -rn "<name>" plugin`.
2. **Make the change.** Write what to do, the reason if it isn't obvious, and a bound that tells done from not done. Leave out what an agent does anyway.
3. **Keep both ends in step.** The `outputs` of a stage, the report its worker hands back, and the `when` of its transitions use the same words. So do names in the frontmatter, the file name and the blueprint.
4. **Keep it portable.** The factory runs in other projects too: let the agents look up the base branch, the checks and the standards.
5. **Check it** with `bun run check:factory`, which finds references to nothing and stages without a way out. After a change to the stages or transitions, run `bun run write:graph`, which draws them anew for the panel of the plugin. For a hook, add its case to `test/`. Then try the change in a throwaway repository with `claude --plugin-dir <this repository>/plugin`. Done when there are no problems, and a stranger could run the changed stage from its text alone.
