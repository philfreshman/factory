---
name: recap
description: Write the closing comment of a factory run on its issue, and sort its findings into certain, uncertain and plain slips. Use at the recap stage of a run.
---

# Recap

Follow `.claude/rules/factory/reports.md`. Work from the reports of the stages in this conversation.

## 1. Comment on the issue

Post one comment, or on the pull request if there is no issue. Keep it short enough to read on a phone. If an earlier run left one, post a new one, so that the history stays true.

```markdown
**<Ready for review: #pull-request | Not approved after 3 rounds: #pull-request | Blocked: the reason in one sentence>**

<What is different now, in two or three sentences.>

**For you to check:** <steps that only a human can do, or "nothing">
**For you to decide:** <open questions with a recommendation, or "nothing">

<Review rounds, and findings that are still open.>
```

## 2. Sort the findings

Go through every finding, blocker and detour of this run: a review round, a check that was red for a reason nobody expected, a file that took long to find. Each one is one of these:

- **Certain:** the run shows the cause, the fix is clear, and it would help in other changes too. It goes to the stage Refine in this run.
- **Uncertain:** the cause is a guess, it may have happened only this once, or the fix could cost more than it saves. It goes on the watch list, with what is unclear.
- **Plain slip:** it is done with its fix in this change, and nothing about the project or the factory led to it. It is recorded nowhere.

If you hesitate between certain and uncertain, it is uncertain.

## 3. Update the watch list

Its place, its format and the meaning of each state are in `${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md`.

1. Add one to the number of runs.
2. Compare every finding with the list, also the certain ones. Two are the same when one change would prevent both. If the list has it, add this run to the entry. Otherwise add it if it is uncertain.
3. Set the state of each entry that you touched. A finding whose entry is `declined` or `accepted` is settled, so don't report it as certain.

Done when every finding of the run is sorted. Report the certain findings, each with its cause, its evidence in the run and the fix, then what is `due` on the list, and how many runs have ended since the last refine.
