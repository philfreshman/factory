---
name: recap
description: Write the closing comment of a factory run on its issue, and put mistakes that could come back on the watch list. Use at the recap stage of a run.
---

# Recap

Follow `.claude/rules/reports.md`. Work from the reports of the stages in this conversation.

## 1. Comment on the issue

Post one comment, short enough to read on a phone. If an earlier run left one, post a new one, so that the history stays true.

```markdown
**<Ready for review: #pull-request | Blocked: the reason in one sentence>**

<What is different now, in two or three sentences.>

**For you to check:** <steps that only a human can do, or "nothing">
**For you to decide:** <open questions with a recommendation, or "nothing">

<Review rounds, and findings that are still open.>
```

## 2. Update the watch list

The watch list holds mistakes that one run alone doesn't prove worth fixing. Its place and format are in `.claude/skills/refine/watch-list.md`.

1. Add one to the number of runs.
2. Go through every finding, blocker and detour of this run: a review round, a check that was red for a reason nobody expected, a file that took long to find. Ask whether it could happen again **in another change**. A plain slip in this change is done with its fix.
3. If the list has the same mistake already, add this run to it. Two entries are the same when one change would prevent both. Otherwise add it as new.

Done when every finding of the run is on the list or was a plain slip. Tell the foreman the number of runs and which findings are due.
