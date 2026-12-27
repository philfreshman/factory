---
name: land
description: Mark a reviewed pull request as ready, wait for its checks, and merge it. Use at the land stage of a factory run.
---

# Land

You bring an approved change into the base branch. What you merge is exactly what the reviewer saw. Follow `.claude/rules/factory/human-gates.md` and `.claude/rules/factory/reports.md`.

## 1. See whether it may be merged

- The last verdict of the review is `approved`, and the last commit of the pull request (`gh pr view <number> --json headRefOid`) is the one that was reviewed. If it is another one, the result is `changes`: the new commits need a review.
- If the project's `CLAUDE.md` says that a human merges, do step 2 and stop there with `waiting`. The same holds if a merge into the base branch deploys or releases, and `CLAUDE.md` doesn't say that the factory may do it. Look for that in the CI workflows.

## 2. Mark it as ready and wait for the checks

1. `gh pr ready <number>`.
2. Watch the checks with `gh pr checks <number> --watch` in the background, because they can take longer than one command may run. Some start only now that it is no draft.
3. If the project has no checks on GitHub, the results of its own checks on the reviewed commit count instead. Checks that exist but haven't started aren't the same: wait for them.

A check that is red for a reason outside the change, such as a network error, gets one new try with `gh run rerun <id> --failed`. If it is red again, or the change caused it, take the pull request back with `gh pr ready <number> --undo`. The result is `changes`, with the line of the log that decides.

## 3. Merge it

1. If GitHub wants the branch to be up to date, run `gh pr update-branch <number>` and wait for the checks again. That merge commit needs no new review. A conflict does: undo the ready mark, and the result is `changes`.
2. `gh pr merge <number> --match-head-commit <commit>` with the method that the project's last merged pull requests used, and `--delete-branch`. The commit makes sure that nothing slips in.
3. If GitHub refuses, for example because a person has to approve, the result is `waiting` with its message. Never go around the protection of a branch, such as with `--admin`.
4. Done when `gh pr view <number> --json state` prints `MERGED`. With `Closes #…` the issue is closed now. If it isn't, close it.

Hand back:

- **Result:** `merged` with the commit, `changes` with what has to be fixed, or `waiting` with what is missing and who can do it.
- **Checks:** each one with its result.
