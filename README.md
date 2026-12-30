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

It needs [Claude Code](https://code.claude.com), Node.js for the hooks, and the [GitHub CLI](https://cli.github.com), signed in. This repository is also the marketplace of the plugin, so add it and install the plugin from it:

```bash
claude plugin marketplace add philfreshman/factory
```

```bash
claude plugin install factory@factory
```

To try a change to the factory before it is released, start Claude Code in a project with the folder from this repository instead:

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

**It cuts big issues into slices.** Triage estimates the size of every issue before the first one starts, and you see which ones are too big for one pull request. The planner then cuts such an issue into small pull requests, and writes the list in a comment on it. They are implemented, reviewed and merged one after another, each with a fresh context. The issue is closed with the last one, and counts once towards `--max`. If a merge is left to you, the slices after it wait: merge it, and run `/factory:deliver` with the issue's number again.

One session can do a long queue. It only keeps the queue, and each issue gets an orchestrator with a context of its own. The state is also in `factory-run.md`, beside the watch list in the memory that Claude Code keeps for the project, so `/factory:deliver` without a number goes on after an interruption.

**See how it stands.** While a run goes on, the desktop app of Claude Code shows a row above the message box, such as `Factory: #64 Implement, 14 min · 2 queued`. "Show stages" opens a dashboard, and `/factory-progress` does so at any time, also while Claude works. Both update by themselves, and ask nothing of Claude. The dashboard has:

- **The run as a bar,** with a piece for each issue: merged, at work, waiting for you or queued.
- **A lane for each issue** that is being worked on or needs you, with its stages. Click it to see more.
- **One issue:** its stages with their times and results, and its history. Click a stage to see only that one there. While a stage runs, it also names its pull request, says why the stage runs again if it does, when it pushed last, and how long ago an agent was last active. An agent can be quiet for minutes during a long test run.
- **The slices of a big issue,** as soon as they are planned: which are merged, with their pull requests, which one is being built, and which come later. The stages and the history are those of the current slice.
- **What comes next and what is merged.**
- **What waits for you,** with a link to the place on GitHub, and the reason if a merge is left to you. "Go on with it" writes the command for that issue into the message box, and you send it.

In a wide panel, all of this is side by side. It all comes from a logbook that a hook keeps on your computer in `~/.claude/factory/runs/`. It holds the titles and links of the issues, the stages and their results, the pull requests, the times of pushes, the tokens of each stage and where the notes of the run are, but no reports.

**Compare what runs cost.** The logbook has a `usage` line for each turn of an agent, with its issue, its stage, its model and its tokens, as the API counted them. This adds them up for each stage and model, over all runs in a repository:

```bash
cat ~/.claude/factory/runs/<owner>/<repo>/*.jsonl | jq -s 'map(select(.event == "usage")) | group_by([.stage, .model])
  | map({stage: .[0].stage, model: .[0].model, turns: length, input: (map(.tokens.input) | add), output: (map(.tokens.output) | add),
    cacheRead: (map(.tokens.cacheRead) | add), cacheWrite: (map(.tokens.cacheWrite) | add)})'
```

Give it the file of one session in the place of `*.jsonl` to see one run, and compare it with another. The four kinds have different prices, so compare them one by one. `delivery` is the orchestrator with Recap, Refine and Land, which run in its own context. The session that keeps the queue isn't counted, and neither is a turn that Claude Code reports no tokens for, such as one that was interrupted before its first answer. The numbers come from the mod, so there are none where mods are turned off.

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

## What is where

| Path                              | What it holds                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `plugin/factory.yaml`             | The blueprint: stages, who does them, and when the next one starts                                                             |
| `plugin/agents/`                  | The orchestrator of an issue, and one worker for each of its stages                                                            |
| `plugin/skills/`                  | `init` sets up a project, `deliver` runs the queue, `land` merges, `recap` sums up a run, `refine` finds how to do better      |
| `plugin/rules/`                   | What holds in more than one stage. `init` copies them into a project                                                           |
| `plugin/hooks/`                   | Asks you before the usual commands that release, start a workflow or change the repository. Records and shows how a run stands |
| `.claude-plugin/marketplace.json` | Offers the plugin to `claude plugin install`                                                                                   |
| `.claude/skills/change-factory/`  | Says how to change all this                                                                                                    |
| `model/`                          | Reads `plugin/` for the app and finds broken references                                                                        |
| `src/`                            | The app                                                                                                                        |

## Limits

- Rules and skills are instructions, which Claude can miss. The hook catches the usual commands, not every way to write them, and it doesn't know how your project deploys. `/factory:init` adds the ones it finds to `permissions.ask` in the project's `.claude/settings.json`. Check that list, and protect your branches on GitHub too.
- The app shows only the folders and files of `plugin/` that it knows, such as `agents/` and `rules/`, so that no private file ends up in it. It doesn't show hooks in the frontmatter of an agent or a skill.
- The row and the panel show the run of the session that you look at. The stages Recap, Refine and Land don't tell when they end, so each one counts as running until the next one starts or the issue is done. A push or a pull request shows once the command that made it has ended, and not at all if the agent ran that command in the background. If Claude changes the queue with a command, the panel shows it once the next stage starts or ends, or Claude stops. The queue can hold more issues than the run will do, because the panel doesn't know the maximum.
- The app shows the factory, not its runs. For those, look at the panel in Claude Code, or filter issues by the labels `factory:working`, `factory:needs-discussion` and `factory:needs-human`.
