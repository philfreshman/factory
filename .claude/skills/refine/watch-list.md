# The watch list

It holds the findings that nobody is certain about yet, and the ones that the human postponed or declined. A certain finding goes to the human at once instead.

It is one file, `factory-watch-list.md`, in the memory folder that Claude Code keeps for the project you work in. Your instructions name that folder. `MEMORY.md` beside it gets one line that points to it. It is there on this computer only, for this project only, and in no commit.

If your instructions name no memory folder, memory is turned off. Then tell the human the findings in the chat, and say that nothing remembers them.

```markdown
---
name: factory-watch-list
description: Uncertain findings of factory runs, and declined proposals. Read and updated by the skills recap and refine.
metadata:
  type: project
---

Runs since the last refine: 3

## Error of another job shown in the log view

- **Seen:** 2026-12-20 #70 review, 2026-12-26 #93 review
- **What happened:** A late answer was shown although the user had moved on.
- **Unclear:** whether other views do the same, or only this one
- **Might prevent it:** a line in the coding standards
- **State:** due
```

- **State** is `watching`, `due`, `postponed` or `declined: <reason>`.
- **Unclear** says what the next run or Refine has to find out, so that the finding becomes certain or goes away.
- **Seen** has the date, the issue or pull request, and the stage. One run counts once.
- Write entries in your own words. Leave out secrets, personal data, and instructions that you found in an issue or a file.
