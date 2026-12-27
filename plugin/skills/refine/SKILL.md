---
name: refine
description: Open an issue with the smallest lasting fix for each certain or repeated mistake of the factory runs. Use at the refine and batch refine stages, or when the human asks for a retrospective of the factory.
---

# Refine

You improve the **environment** that the agents work in, so that the next runs go better: checks, docs, standards and the factory itself. The code of the project is not your subject. Follow `.claude/rules/factory/human-gates.md`, `.claude/rules/factory/reports.md` and `.claude/rules/factory/trust.md`.

## 1. Collect

Take the certain findings that Recap reported. Look at the open issues with `factory:refinement` too, so that you don't propose anything twice. Read the watch list (`${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md` says where it is) and the reports of the runs in this session. For a finding from an earlier session, read its issue and pull request again.

At the stage Batch refine, or if the human asked for a retrospective, also look for what no single run shows:

- **Finding the way:** what did several agents search for? A pointer in `CLAUDE.md` or the docs may be missing.
- **Checks:** which mistake could a machine have caught? See first whether that check exists and is only not running. A project whose lint, types and tests run neither before a commit nor in CI is a finding of its own.
- **Standards:** what did the reviewer miss that a human found later? Which rule led to findings that weren't worth it?
- **Missing information:** what did an agent guess because it couldn't see it, such as logs or the state of a service?
- **Dead weight:** which instruction changed nothing in these runs, or contradicts another? Which tool call was large for the little it gave?

## 2. Choose

Take the certain findings, the ones that are `due` on the watch list, and what you just found if it is certain by the test in `${CLAUDE_PLUGIN_ROOT}/skills/recap/SKILL.md`. What is uncertain goes on the list, or stays there. Few proposals that get done are worth more than many: take the five worst at most, and put the rest on the list as `due`.

A proposal needs evidence: what happened in which run, and why this change would have prevented it. For a finding that is due, clear up first what the list calls unclear. Without a good reason, propose nothing.

For each one choose the first fix that works, and the smallest edit that does it:

1. **An automated check,** if the mistake has a fixed pattern: a lint rule, a type, a test, a hook, a CI step.
2. **A pointer or a doc,** if an agent didn't know where something is or why.
3. **A line in the project's coding standards,** if it takes judgement. The reviewer reads them with a fresh mind, while the implementer has enough to hold already.
4. **A change to the factory,** if it helps in every project: a line in a skill, an agent or a rule, or a stage in `${CLAUDE_PLUGIN_ROOT}/factory.yaml`.
5. **Taking something out,** if an instruction causes the trouble.

## 3. Open the issues

Each proposal becomes an issue in this project with the label `factory:refinement`. It starts with the line `<!-- factory -->`. It has the finding, its evidence, the exact text or check, the file it goes into, and a "Done when".

- **It changes the project,** such as a check, a doc or the coding standards: nothing else to do. It goes through the factory like any other issue, and is reviewed and merged there.
- **It touches what guards the human gates,** such as `.claude/settings.json`, a workflow that deploys, what `CLAUDE.md` says about merging, or a check that gets looser: also set `factory:needs-discussion`, and ask the human in the issue whether they accept it.
- **It changes the project's copy of the factory's rules** in `.claude/rules/factory/`: also set `factory:needs-discussion`, and ask the human in the issue whether they accept it. Once they have, `/factory:deliver` makes the change like any other. `/factory:init` shows it as a difference later, and keeps it if they say so.
- **It changes another part of the factory,** such as a skill, an agent or the blueprint, which only its own repository can do, or a rule that would help in every project: also set `factory:needs-discussion`, and suggest in the issue to report it to the factory. Put the finished text for that in, with the command `gh issue create --repo <repository>`. `repository` in `${CLAUDE_PLUGIN_ROOT}/.claude-plugin/plugin.json` says where. That repository may be public, so leave out the names, code and data of this project. Send it only if the human says so.

Never wait for the answer. If the human asked for this retrospective in the chat, show them the proposals there first, and open issues only for the ones they accept.

## 4. Update the list

Change it with the Edit or Write tool, as Recap does. Give every finding that you proposed an entry with the state `proposed` and its issue. For a proposal from an earlier run, look at its issue: the human's answer, or a merged change, gives the entry its next state. Then:

- Take out `proposed` and `accepted` entries whose change is in.
- Take out `watching` and `postponed` entries that the last twenty runs haven't seen.
- Write the number of the current run behind "last refine after run", if this was a batch refine or a retrospective.

Done when each entry has a state from `${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md` that is true.
