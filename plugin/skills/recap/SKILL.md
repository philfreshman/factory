---
name: recap
description: Write the comment of a factory run on its issue and sort its findings into certain, uncertain and plain slips, or sum up a batch of runs. Use at the recap and batch recap stages.
---

# Recap

Follow `.claude/rules/factory/reports.md` and `.claude/rules/factory/trust.md`. Work from the reports of the stages in this conversation. For the stage Batch recap, do only step 4.

## 1. Comment on the issue

Post one comment, or on the pull request if there is no issue. Keep it short enough to read on a phone. If an earlier run left one, post a new one, so that the history stays true.

```markdown
<!-- factory -->

**<Approved, goes to Land: #pull-request | Not approved, the limit of rounds is reached: #pull-request | Blocked: the reason in one sentence>**

<What is different now, in two or three sentences.>

**For you to check:** <steps that only a human can do, or "nothing">
**For you to decide:** <links to the questions on this issue, or "nothing">

<Review rounds, and findings that are still open.>
```

## 2. Sort the findings

Go through every finding, blocker and detour of this run: a review round, a check that was red for a reason nobody expected, a file that took long to find. Each one is one of these:

- **Certain:** the run shows the cause, the fix is clear, and it would help in other changes too. It goes to the stage Refine in this run. If the issue is a refinement itself (`factory:refinement`), it goes on the watch list as `due` instead, so that refinements don't cause each other without end.
- **Uncertain:** the cause is a guess, it may have happened only this once, or the fix could cost more than it saves. It goes on the watch list, with what is unclear.
- **Plain slip:** it is done with its fix in this change, and nothing about the project or the factory led to it. It is recorded nowhere.

If you hesitate between certain and uncertain, it is uncertain.

## 3. Update the watch list

Its place, its format and the meaning of each state are in `${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md`. Change it with the Edit or Write tool, because the hook that looks for an older entry about the same finding doesn't see what a shell command changes.

1. Add one to the number of runs.
2. Compare every finding with the list, also the certain ones. Two are the same when one change would prevent both. If the list has it, add this run to the entry. Otherwise add it if it is uncertain.
3. Set the state of each entry that you touched. A finding whose entry is `proposed`, `declined` or `accepted` is settled, so don't report it as certain.

Done when every finding of the run is sorted. Report the certain findings, each with its cause, its evidence in the run and the fix, then what is `due` on the list.

## 4. Sum up a batch

For the stage Batch recap. The runs already have their comments and are on the watch list, so don't sort or count them again. Work from the reports of the orchestrators since the last batch refine, and read the comment on an issue where a report isn't enough.

1. Tell the human in the chat, one line for each issue: what is different now, or what it waits for.
2. List what repeats or only shows across the runs: the same detour, the same kind of finding in the review, the same question to the human. Each has the runs it comes from.
