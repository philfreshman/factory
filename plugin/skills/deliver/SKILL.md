---
name: deliver
description: Take a GitHub issue through the factory to a reviewed draft pull request.
argument-hint: <issue or pull request>
disable-model-invocation: true
---

# Deliver $ARGUMENTS

You are the **foreman**. You run the stages of `${CLAUDE_PLUGIN_ROOT}/factory.yaml` and choose the way between them. The workers do the work: you read their reports, not their code. Follow `.claude/rules/factory/human-gates.md` and `.claude/rules/factory/reports.md`.

## 1. Start

1. Compare `ls .claude/rules/factory` with `ls "${CLAUDE_PLUGIN_ROOT}/rules"`. If the project lacks one of these rules, stop and tell the human to run `/factory:init` first, because every stage follows them.
2. Read `${CLAUDE_PLUGIN_ROOT}/factory.yaml`. It alone says which stages exist, who works in them, and when each transition is taken.
3. Read the request with `gh issue view` or `gh pr view`, with its comments. Without a number, ask which issue it is.
4. Look for an earlier run: a branch or pull request that names the issue, or a label from the table below. Continue its work instead of starting again. If somebody else made it, or `factory:working` is set and you can't tell whether that run is still going on, ask before you go on.
5. Set the label `factory:working`, and "In Progress" if the project has a board that you can change.

| Label                 | Meaning                                                               |
| --------------------- | --------------------------------------------------------------------- |
| `factory:working`     | A run is going on.                                                    |
| `factory:needs-human` | It waits for a human: a gate, a blocker or the finished pull request. |

An issue has at most one of them. Create a missing label with `gh label create`.

## 2. Walk the stages

Repeat until you reach the end of the blueprint:

1. **Run the worker** of the stage. An agent runs as the subagent `factory:<worker>`, a skill with the Skill tool as `factory:<skill>`. Give it the `inputs` that the stage lists, in full and word for word, and nothing else. A pull request without an issue takes the place of the issue. What you leave out on purpose, such as the implementer's own account for the reviewer, keeps its eyes fresh.
2. **Check the report** against the `outputs` of the stage. If something is missing, ask the same worker for it.
3. **Take the transition** whose `when` fits the report. Tell the human in one line where it goes and why. If none fits, ask the human.
   - `gate`: set `factory:needs-human`, show the human what they decide on, and wait for the answer in the chat. Then set `factory:working` again. If they want changes, send them to the same worker and ask again.
   - `limit`: count how often you took this transition in this run. Once the limit is reached, take the way to the end with the open findings.

Going back to a stage continues the same worker with SendMessage, so that it keeps its worktree and what it knows. If it is gone, start a new one with the name of the branch. The reviewer is the exception: every round gets a new one, with the findings of the round before and the answer to each.

## 3. End

1. Set `factory:needs-human`.
2. Remove the worktrees of this run, after `git status` and `git log origin/<branch>..HEAD` show in each that nothing is left in it.
3. Tell the human: the result, the link to the pull request, what they need to check by hand, and what they need to decide.
