---
name: refine
description: Look back over the last factory runs and propose lasting fixes for what went wrong more than once. Use at the refine stage of a run, or when the human asks for a retrospective of the factory.
---

# Refine

You improve the **environment** that the agents work in, so that the next runs go better: checks, docs, standards and the factory itself. The code of the project is not your subject. Follow `.claude/rules/reports.md`.

## 1. Collect

Read the watch list (`.claude/skills/refine/watch-list.md` says where it is) and the reports of the runs in this session. For a finding from an earlier session, read its issue and pull request again.

Then look for what no single run shows:

- **Finding the way:** what did several agents search for? A pointer in `CLAUDE.md` or the docs may be missing.
- **Checks:** which mistake could a machine have caught? See first whether that check exists and is only not running. A project whose lint, types and tests run neither before a commit nor in CI is a finding of its own.
- **Standards:** what did the reviewer miss that a human found later? Which rule led to findings that weren't worth it?
- **Missing information:** what did an agent guess because it couldn't see it, such as logs or the state of a service?
- **Dead weight:** which instruction changed nothing in these runs, or contradicts another? Which tool call was large for the little it gave?

## 2. Choose

A finding is **due** when it was seen in two runs, or once if it lost data, leaked a secret or reached users. Everything else stays on the list. Few proposals that get done are worth more than many: take the five worst at most.

For each one choose the first fix that works:

1. **An automated check,** if the mistake has a fixed pattern: a lint rule, a type, a test, a hook, a CI step.
2. **A pointer or a doc,** if an agent didn't know where something is or why.
3. **A line in the project's coding standards,** if it takes judgement. The reviewer reads them with a fresh mind, while the implementer has enough to hold already.
4. **A change to the factory,** if it helps in every project.
5. **Taking something out,** if an instruction causes the trouble.

## 3. Let the human decide

Show the proposals, the worst first. Each has the finding, the runs it was seen in, the exact text or check, and the file it goes into. The human accepts, drops or postpones each one.

- **Accepted, in this project:** open an issue with it, so that it goes through the factory like any other change.
- **Accepted, in the factory:** make it in the factory's own repository with the skill `/change-factory`. If you are in another project, give the human the prompt for a session there.
- **Dropped:** mark it as declined with the reason, so that nobody proposes it again.
- **Postponed:** it stays, and is due again when it is seen once more.

## 4. Clean up the list

Set the number of runs to zero. Take out what an accepted proposal covers, and what no run has seen in the last twenty. Done when each entry is one that you would still want to hear about.
