<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/icon-dark.svg">
    <img src=".github/assets/icon.svg" width="80" height="80" alt="Factory icon">
  </picture>
</p>

<h1 align="center">factory</h1>

<p align="center">
  <strong>A software factory for Claude Code, as a plugin.</strong><br>
  It takes GitHub issues, one after another, through triage, plan, implementation and review to a merged pull request, and leaves what a human decides as a question on the issue. An app shows how it works.
</p>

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

It needs [Claude Code](https://code.claude.com), Node.js for the hooks, and the [GitHub CLI](https://cli.github.com), signed in. The plugin isn't published yet, so start Claude Code in your project with the folder from this repository:

```bash
claude --plugin-dir <path to this repository>/plugin
```

Set the project up once. This copies the rules to `.claude/rules/factory/`, creates the labels, and writes down how your project checks and deploys. It commits nothing, so read the changes, and bring them to your base branch on GitHub:

```text
/factory:init
```

Then give it an issue in a new session, or several, a range, links or a milestone:

```text
/factory:deliver 70
```

```text
/factory:deliver 70-85 --max 10
```

```text
/factory:deliver milestone "Version 2"
```

**It merges by itself.** A pull request starts as a draft. Once the review has approved it, it is marked as ready, and merged when its checks are green. If a merge deploys or releases, it stops there, and you merge. To always merge yourself, write in the project's `CLAUDE.md` that a human merges.

Before the first issue starts, it looks at all of them and asks you what is unclear. After that it doesn't wait for you: a new question goes on the issue with the label `factory:needs-discussion`, the clear part is implemented, and the loop goes on. Only answers from people with write access to the repository count. Answer on the issue, and run `/factory:deliver` with its number again.

One session can do a long queue. It only keeps the queue, and each issue gets an orchestrator with a context of its own. The state is also in `factory-run.md`, beside the watch list in the memory that Claude Code keeps for the project, so `/factory:deliver` without a number goes on after an interruption.

The loop stops at every permission prompt, so allow the commands that it needs, such as `gh pr merge`, before you leave it alone.

After an update of the plugin, run `/factory:init` again to refresh the rules.

## It learns from its runs

After each run, Recap sorts what went wrong:

- **Certain:** the cause and the fix are clear, and other changes would profit. The stage Refine opens an issue for the fix in the same run.
- **Uncertain:** it goes on a watch list, with what is unclear. When a second run sees it, Refine takes it up.
- **Plain slip:** it is already fixed in the change, and recorded nowhere.

Refine proposes the smallest edit that prevents the mistake, such as a check, a line in a skill or a rule, or another stage, with the evidence from the run. A fix to the project is implemented and merged like any other issue. A change to the factory's rules in your project waits for your approval, and for the rest of the factory it suggests an issue in this repository. After every five implemented issues it looks back at all of them, and the next ones start when these fixes are in. You can also type `/factory:refine`.

The watch list lives in the memory that Claude Code keeps for each project, so it stays on your computer.

The idea comes from the skill [retro](https://github.com/mattpocock/skills/blob/main/skills/engineering/retro/SKILL.md) by Matt Pocock.

## Jev (optional)

[Jev](https://docs.typesafe.ai/) by TypeSafe AI is a small model that answers yes-or-no questions about a text with a probability. With a token, the factory asks it for three judgments. Without one, everything works as before. "Jev" at the top of the app shows what is different, and doesn't turn it on.

| Judgment                                   | When                                                                                        | What it sends to TypeSafe                                         | What it may do                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| Does a report keep its rules?              | A worker hands its report back                                                              | The report                                                        | Send the report back once, with what is missing          |
| Is a new finding the same as an older one? | Recap or Refine changes the watch list                                                      | The entries, without where they were seen and their state         | Give the agent a hint, and the agent decides             |
| Does a command release or deploy?          | The guard hook lets a command through that has a word such as `deploy`, `publish` or `curl` | The command, without the text of heredocs unless a shell reads it | Ask you. It never allows a command that would be stopped |

If Jev doesn't answer within 3 seconds, the factory goes on without it. Before anything is sent, the hooks take out what looks like a token, a key or a password. They know the usual forms only, so don't rely on it for a project whose reports or commands must not leave your computer. How long TypeSafe keeps requests is a matter of its [data processing agreement](https://typesafe.ai/legal/data-processing), so read that first.

**Set it up** with `/factory:init`, which guides you. Two things turn it on: your token, and the permission of the project, which is `FACTORY_JEV` under `env` in its `.claude/settings.json`:

```json
{ "env": { "FACTORY_JEV": "log" } }
```

- **`log`** asks Jev and only writes down the answers. Start with this, because the thresholds are a first guess.
- **`on`** also acts on them.
- Anything else, or nothing, turns Jev off.

The token stays with you: Claude Code gives it to the hooks, and no agent sees it. The hooks also take it from `TYPESAFE_API_KEY`. Restart Claude Code after a change.

**The log** is `jev-log.jsonl` in the folder that Claude Code keeps for the data of the plugin, and `/factory:init` says where that is. Each line has the probabilities and what was done, or would have been done in the mode `log`. It holds no report, no command and no token. `transcript_path` and `agent_id` lead to the text. After about 20 runs, compare it with what the reviews really missed. A check that caught nothing isn't worth keeping.

**Remove it** by taking `FACTORY_JEV` out of the settings. To get rid of the token too, revoke it at [console.typesafe.ai](https://console.typesafe.ai/keys). `claude plugin configure` keeps a saved token if you enter an empty one, but a revoked token is worth nothing.

Reports are only checked in the auto mode of Claude Code. In the other permission modes, its workers hand their reports back in a way that no hook sees before the orchestrator does (tried with 2.1.358).

## What is where

| Path                             | What it holds                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `plugin/factory.yaml`            | The blueprint: stages, who does them, and when the next one starts                                                        |
| `plugin/agents/`                 | The orchestrator of an issue, and one worker for each of its stages                                                       |
| `plugin/skills/`                 | `init` sets up a project, `deliver` runs the queue, `land` merges, `recap` sums up a run, `refine` finds how to do better |
| `plugin/rules/`                  | What holds in more than one stage. `init` copies them into a project                                                      |
| `plugin/hooks/`                  | Asks you before the usual commands that release, start a workflow or change the repository, and asks Jev if you use it    |
| `.claude/skills/change-factory/` | Says how to change all this                                                                                               |
| `model/`                         | Reads `plugin/` for the app and finds broken references                                                                   |
| `src/`                           | The app                                                                                                                   |

## Limits

- Rules and skills are instructions, which Claude can miss. The hook catches the usual commands, not every way to write them, and it doesn't know how your project deploys. `/factory:init` adds the ones it finds to `permissions.ask` in the project's `.claude/settings.json`. Check that list, and protect your branches on GitHub too.
- The app shows only the folders and files of `plugin/` that it knows, such as `agents/` and `rules/`, so that no private file ends up in it. It doesn't show hooks in the frontmatter of an agent or a skill.
- The app shows the factory, not its runs. For those, filter issues by the labels `factory:working`, `factory:needs-discussion` and `factory:needs-human`.
