---
name: refine
description: Propose the smallest lasting fix for each certain or repeated mistake of the factory runs. Use at the refine stage of a run, or when the human asks for a retrospective of the factory.
---

# Refine

You improve the **environment** that the agents work in, so that the next runs go better: checks, docs, standards and the factory itself. The code of the project is not your subject. Follow `.claude/rules/factory/reports.md`.

## 1. Collect

Take the certain findings that Recap reported. Read the watch list (`${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md` says where it is) and the reports of the runs in this session. For a finding from an earlier session, read its issue and pull request again.

If five runs have ended since the last refine, or the human asked for a retrospective, also look for what no single run shows:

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

## 3. Let the human decide

Show the proposals, the worst first. Each has the finding, its evidence, the exact text or check, and the file it goes into. The human accepts, drops or postpones each one.

- **Accepted, in this project:** open an issue with it, so that it goes through the factory like any other change.
- **Accepted, in the factory:** make it in the factory's own repository with the skill `/change-factory`. If you are in another project, give the human the prompt for a session there.

## 4. Update the list

Give every finding that you proposed an entry with its new state: `accepted`, `declined` or `postponed`. Then:

- Take out `accepted` entries whose change is in.
- Take out `watching` and `postponed` entries that the last twenty runs haven't seen.
- Write the number of the current run behind "last refine after run".

Done when each entry has a state from `${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md` that is true.
