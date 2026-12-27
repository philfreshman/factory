# Factory

A software factory for Claude Code, as a plugin. It takes a GitHub issue through triage, plan, implementation and review to a draft pull request, and stops where a human decides. An app shows how it works.

## See the factory

```bash
bun install
```

```bash
bun run dev
```

The app draws the blueprint and shows every agent, skill, rule and hook, with what depends on what. It updates by itself when a file changes.

## Change the factory

Select a stage, an agent, a skill, a rule or a hook in the app, press "Change in Claude Code" and say what should change. Below the text you choose the model and how much it thinks. Claude Code edits files in `plugin/` and `test/`, and the app shows its answer and the diff. Answer to go on, or decide:

- **Keep** leaves the change in your files, uncommitted.
- **Discard** takes back what Claude Code changed, after a question.

The app has no editor of its own. It needs [Claude Code](https://code.claude.com), signed in, and it starts only when everything is committed, so that a discard can't destroy your work. Don't edit files while Claude Code works, because the app can't tell your edits from its own.

This works only with `bun run dev`, opened on the same computer. With `--host`, other computers can see the app but can't start Claude Code. In a build, the button copies the start of a prompt instead.

You can also open Claude Code in this folder and say there what should change.

## Run it

It needs [Claude Code](https://code.claude.com), Node.js for the hook, and the [GitHub CLI](https://cli.github.com), signed in. The plugin isn't published yet, so start Claude Code in your project with the folder from this repository:

```bash
claude --plugin-dir <path to this repository>/plugin
```

Set the project up once. This copies the rules to `.claude/rules/factory/`, creates two labels, and writes down how your project checks and deploys. It commits nothing, so read the changes, and bring them to your base branch on GitHub:

```text
/factory:init
```

Then give it an issue in a new session:

```text
/factory:deliver 70
```

After an update of the plugin, run `/factory:init` again to refresh the rules.

## It learns from its runs

After each run, Recap sorts what went wrong:

- **Certain:** the cause and the fix are clear, and other changes would profit. The stage Refine proposes the fix in the same run.
- **Uncertain:** it goes on a watch list, with what is unclear. When a second run sees it, Refine takes it up.
- **Plain slip:** it is already fixed in the change, and recorded nowhere.

Refine proposes the smallest edit that prevents the mistake, such as a check, a line in a skill or a rule, or another stage, with the evidence from the run. You decide on each proposal. It also looks back after every fifth run, and when you type `/factory:refine`.

The watch list lives in the memory that Claude Code keeps for each project, so it stays on your computer.

The idea comes from the skill [retro](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md) by Matt Pocock.

## What is where

| Path                             | What it holds                                                                                                    |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `plugin/factory.yaml`            | The blueprint: stages, who does them, and when the next one starts                                               |
| `plugin/agents/`                 | One worker for each stage                                                                                        |
| `plugin/skills/`                 | `init` sets up a project, `deliver` runs the blueprint, `recap` closes a run, `refine` proposes how to do better |
| `plugin/rules/`                  | What holds in more than one stage. `init` copies them into a project                                             |
| `plugin/hooks/`                  | Asks you before the usual commands that merge, release or push to a protected branch                             |
| `.claude/skills/change-factory/` | Says how to change all this                                                                                      |
| `model/`                         | Reads `plugin/` for the app and finds broken references                                                          |
| `server/`                        | Starts Claude Code for the app, and keeps or discards its changes                                                |
| `src/`                           | The app                                                                                                          |

## Limits

- Rules and skills are instructions, which Claude can miss. The hook catches the usual commands, not every way to write them, and it doesn't know how your project deploys. `/factory:init` adds the ones it finds to `permissions.ask` in the project's `.claude/settings.json`. Check that list, and protect your branches on GitHub too.
- The app shows only the folders and files of `plugin/` that it knows, such as `agents/` and `rules/`, so that no private file ends up in it. It doesn't show hooks in the frontmatter of an agent or a skill.
- The app shows the factory, not its runs. For those, filter issues by the labels `factory:working` and `factory:needs-human`.
