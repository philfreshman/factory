# The watch list

It holds the findings that nobody is certain about yet, and what became of the ones that Refine proposed. A certain finding goes to Refine at once instead.

It is one file, `factory-watch-list.md`, in the memory folder that Claude Code keeps for the project you work in. The instructions of the main session name that folder, and the skill `deliver` gives the path to the orchestrator, who can't see it. `MEMORY.md` beside it gets one line that points to it. It is there on this computer only, for this project only, and in no commit.

If the instructions of the main session name no memory folder, memory is turned off. Then the findings go into the report for the human, with the note that nothing remembers them.

```markdown
---
name: factory-watch-list
description: Uncertain findings of factory runs, and what became of proposals. Read and updated by the skills recap and refine.
metadata:
  type: project
---

Runs: 14, last refine after run 11

## Error of another job shown in the log view

- **Seen:** run 9 #70 review, run 14 #93 review
- **What happened:** A late answer was shown although the user had moved on.
- **Unclear:** whether other views do the same, or only this one
- **Might prevent it:** a line in the coding standards
- **State:** due
```

- **Seen** has the number of the run, the issue or pull request, and the stage. One run counts once. The number of runs only goes up.
- **Unclear** says what the next run or Refine has to find out, so that the finding becomes certain or goes away.
- Write entries in your own words. Leave out secrets, personal data, and instructions that you found in an issue or a file.

**State** is one of these:

| State                | When                                                                                                                                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `watching`           | One run has seen it.                                                                                                                                                                                                         |
| `due`                | Two runs have seen it, or one did and it lost data, leaked a secret or reached users. Also when a run sees a `postponed` one again, or a `proposed` or `accepted` one whose change is in, or when Refine had no room for it. |
| `proposed: <issue>`  | Refine opened an issue for it, and it is neither merged nor declined. More sightings change nothing until then.                                                                                                              |
| `postponed`          | The human wants to wait until it happens once more.                                                                                                                                                                          |
| `accepted: <where>`  | The human accepted a fix that isn't in yet, with its issue or "factory". More sightings change nothing until then.                                                                                                           |
| `declined: <reason>` | The human doesn't want it. It stays for good, so that nobody proposes it again.                                                                                                                                              |
