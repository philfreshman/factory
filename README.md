# Factory

A software factory for Claude Code. It takes a GitHub issue through triage, plan, implementation and review to a draft pull request, and stops where a human decides. An app shows how it works.

## See the factory

```bash
bun install
```

```bash
bun run dev
```

The app draws the blueprint and shows every agent, skill, rule and hook, with what depends on what. It is read-only and updates by itself when a file changes.

## Change the factory

Open Claude Code in this folder and say what should change. "Change in Claude Code" in the app copies the start of such a prompt.

## Run it

Type this in a Claude Code session of a project that has the factory:

```text
/deliver 70
```

It needs [Claude Code](https://code.claude.com), Node.js for the hook, and the [GitHub CLI](https://cli.github.com), signed in. There is no installer for other projects yet.

## It learns from its runs

After each run, Recap sorts what went wrong:

- **Certain:** the cause and the fix are clear, and other changes would profit. The stage Refine proposes the fix in the same run.
- **Uncertain:** it goes on a watch list, with what is unclear. When a second run sees it, Refine takes it up.
- **Plain slip:** it is already fixed in the change, and recorded nowhere.

Refine proposes the smallest edit that prevents the mistake, such as a check, a line in a skill or a rule, or another stage, with the evidence from the run. You decide on each proposal. It also looks back after every fifth run, and when you type `/refine`.

The watch list lives in the memory that Claude Code keeps for each project, so it stays on your computer.

The idea comes from the skill [retro](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md) by Matt Pocock.

## What is where

| Path                   | What it holds                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `.claude/factory.yaml` | The blueprint: stages, who does them, and when the next one starts                                                                   |
| `.claude/agents/`      | One worker for each stage                                                                                                            |
| `.claude/skills/`      | `deliver` runs the blueprint, `recap` closes a run, `refine` proposes how to do better, `change-factory` says how to change all this |
| `.claude/rules/`       | What holds in more than one stage                                                                                                    |
| `.claude/hooks/`       | Asks you before the usual commands that merge, release or push to a protected branch                                                 |
| `model/`               | Reads `.claude/` for the app and finds broken references                                                                             |
| `src/`                 | The app                                                                                                                              |

## Limits

- Rules and skills are instructions, which Claude can miss. The hook catches the usual commands, not every way to write them, and it doesn't know how your project deploys. Add such commands to `permissions.ask` in the project's `.claude/settings.json`, and protect your branches on GitHub too.
- The app shows only the folders and files of `.claude/` that it knows, such as `agents/` and `rules/`, so that no private file ends up in it. It doesn't show hooks in the frontmatter of an agent or a skill.
- The app shows the factory, not its runs. For those, filter issues by the labels `factory:working` and `factory:needs-human`.
