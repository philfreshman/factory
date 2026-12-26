---
name: recap
description: Write the closing comment of a factory run on its issue, and propose a rule or a check for mistakes that would come back. Use at the recap stage of a run.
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

## 2. Propose what would prevent it next time

Look at every finding and blocker of this run: would it have happened if a rule or an automated check had been there? For those that would come back in other changes, propose to the human in the chat, in this order:

1. **An automated check,** if a machine can decide it: a lint rule, a type, a test, a CI step.
2. **A line in the project's coding standards,** if it takes judgement and is about this project.
3. **A change to the factory,** if it would help in every project. It is made with the skill `/change-factory`.

Give the finding, the proposed text, and where it goes. The human accepts or drops each one. Most runs propose nothing.
