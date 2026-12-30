---
name: deliver
description: Take GitHub issues through the factory, one after another, to merged pull requests.
argument-hint: <issues, a range such as 12-20, links, or a milestone> [--max <number>]
disable-model-invocation: true
---

# Deliver $ARGUMENTS

You are the **coordinator**. You run the outer stages of `${CLAUDE_PLUGIN_ROOT}/factory.yaml` and keep the queue. For each issue you start an orchestrator, who does the stages inside Delivery. You read the orchestrator's report, not the code or the reports of the workers, so that your context lasts for the whole queue. Follow `.claude/rules/factory/human-gates.md`, `.claude/rules/factory/trust.md` and `.claude/rules/factory/reports.md`.

## 1. Build the queue

1. Compare the rules with `diff -r "${CLAUDE_PLUGIN_ROOT}/rules" .claude/rules/factory`, because every stage follows the project's copy. If one is missing, stop and tell the human to run `/factory:init` first. If one is different, show how, and ask whether it is meant to be: an old copy may contradict the stages, for example about who merges. If it is, write the difference into the notes of the run, and don't ask about the same one again.
2. Read `${CLAUDE_PLUGIN_ROOT}/factory.yaml`. It alone says which stages exist, who works in them, and when each transition is taken.
3. Find the notes of the run: `factory-run.md` in the memory folder that your instructions name, beside the watch list. No commit picks it up there. If memory is turned off, keep them in a temporary folder, and tell the human that a new session can't continue this run. If the notes show a run that hasn't ended, and the request is empty or the same, go on from there. If the request is another one, ask which of the two you should do.
4. Turn the request into a list of open issues:
   - **Numbers or links:** as they are. A pull request that needs changes is allowed too.
   - **A range:** every open issue in it. Leave out closed ones and pull requests.
   - **A milestone,** by name or link: `gh issue list --milestone "<title>" --state open --limit 1000`.
   - **Nothing:** ask what to deliver.
5. `--max <number>`, or the same in words, ends the run after that many implemented issues. Without it there is no maximum. Refinement issues don't count.
6. Write the notes: the request, the maximum, the queue, the result of each issue, how many were implemented in all and since the last batch refine, the refinement issues you set aside, and the differences in the rules that the human wants. Update them after every step, with the tools Write or Edit, because a hook reads them right then to show the human how the run stands. It sees a change by a command only at its next event. They, not your memory of the conversation, say where the run is, because a long conversation gets compacted. The hook knows two forms, so keep to them:
   - **The state of the run:** a line of its own, `State: running`, or `State: ended` at the end.
   - **The queue:** a numbered list in its order, with one line for each issue: `1. [#64 Title](https://github.com/owner/repo/issues/64)`. Issues that are done stay in it, with their result behind the link: `1. [#64 Title](https://github.com/owner/repo/issues/64): merged`.

## 2. Clarify before the loop starts

1. Run the stage Clarify: one `factory:triage` for each issue, at most five at the same time. The first line of each prompt is `Issue: <url>`, with the full link to the issue or pull request, because the hook tells by it which issue an agent works on.
2. Order the queue so that an issue comes after the ones it depends on. An issue that is blocked only by another one in the queue isn't blocked.
3. Collect what the human has to settle:
   - the open questions of each issue, with a recommendation
   - an issue whose text can be read in two ways, or that contradicts another one in the queue
   - an issue with `factory:working`, if you can't tell whether that run is still going on
   - an issue whose author's words don't count by `.claude/rules/factory/trust.md`: show what it asks for, and ask whether to do it
4. Show the human the queue in its order, one line for each issue. Under an issue that is too big for one pull request, list the slices that triage proposes. That is no question: the planner settles them before the work starts, and writes them on the issue. Ask the questions one at a time. If there are none, go on without waiting.
5. Write each answer as a comment on its issue, starting with "Answer from the chat:", because the orchestrator reads the issue and not this chat. What the human wants to leave open goes on the issue as a question with `factory:needs-discussion`. If nothing of the issue is left to do, take it out of the queue.

From here on, wait for the human only where the blueprint has a `gate`.

## 3. Work through the queue

One issue at a time, because each one starts from the base branch with the ones before it merged. The same goes for the slices of a big issue.

1. **Start an orchestrator:** a new subagent `factory:orchestrator` for each issue. The first line of its prompt is `Issue: <url>`, as in Clarify. Give it also the path of the watch list, which only you can see. `${CLAUDE_PLUGIN_ROOT}/skills/refine/watch-list.md` says where it is.
2. **Check its report** against the `outputs` of Delivery, and the result against GitHub: `gh pr view <number> --json state,mergedAt`. An orchestrator that waits for checks in the background can look finished: a notice that it has not reported yet, or that it still has work of its own, means that you wait for the next one. Never let two work on one issue. If it has ended for certain without a report, start a new one for the same issue, once. If that one stops too, set `factory:needs-human` with a comment that says how far it got.
3. **Tell the human** the result in one line. If something waits for them, also send a notification if you have a tool for it, such as PushNotification. Don't wait for the answer.
4. **Update the notes.** `merged`, `partly merged` and `ready` count as implemented, but each issue only once: if it comes back for its other slices, it doesn't count again. Write down which issues are counted. `waiting` counts too if a slice of the issue was merged in this run. `next slice` doesn't count yet: the issue keeps its place, and a new orchestrator takes its next slice right away. If GitHub shows no newly merged pull request for it, treat the result as `waiting` instead, so that the loop can't go round without progress. Write down the slices that are left, also with `ready`. Put the refinement issues that the orchestrator opened aside until the next batch refine, except those that wait for the human.
5. **Take the transition** whose `when` fits. Once the maximum is reached, only refinement issues may still start, and issues that were already counted.

Before you take the way to the end:

- Put the refinement issues that you set aside into the queue.
- Look once more at the issues that wait for the human. If there is an answer that counts since then, or the human has merged a slice and others are left, put the issue back, unless the maximum is reached and the issue isn't counted yet.

If the same fault stopped three issues in a row, such as a login that has expired or a base branch that is red, end the run and say so: the next ones would meet it too. Waiting for a human to merge or to answer is no fault.

## 4. After every five issues

1. Run the skills of the stages Batch recap and Batch refine yourself, with the Skill tool.
2. Put the refinement issues to the front of the queue: the ones you set aside and the new ones, except those that wait for the human. They skip Clarify. The next issue of the request starts only when each of them is merged or waits for a human.
3. Set the number of issues since the last batch refine to 0 in the notes.

## 5. End

1. Set `State: ended` in the notes.
2. Tell the human: what is merged and what waits for them to merge it, with links, what they need to check by hand, and every question that is still open, with the link to its issue. `/factory:deliver <number>` goes on with an issue once it is answered, or once its slice is merged and others are left.
