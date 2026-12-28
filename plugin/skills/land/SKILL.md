---
name: land
description: Mark a reviewed pull request as ready, wait for its checks, and merge it. Use at the land stage of a factory run.
---

# Land

You bring an approved change into the base branch. What you merge is exactly what the reviewer saw. Follow `.claude/rules/factory/human-gates.md` and `.claude/rules/factory/reports.md`.

## 1. See whether it may be merged

The **approved commit** is the one that the last report of the reviewer names. Never take the current head for it. If the report names none, or `gh pr view <number> --json headRefOid` prints another one, the result is `unreviewed`.

A human merges in these cases. Then do step 2 and end with `ready` and the reason:

- **`project rule`:** the project's `CLAUDE.md` says so.
- **`deploys`:** a merge into the base branch deploys or releases. Look at the workflows that run on a push to it, at `gh api repos/{owner}/{repo}/deployments`, and at files of hosting services such as `vercel.json`, `netlify.toml` or `wrangler.jsonc`, because an app on GitHub can deploy without a workflow. Previews of pull requests don't count. If there is a sign of it that you can't rule out, a human merges.

## 2. Mark it as ready and wait for the checks

1. **Find out which checks to expect** on this change: the workflows that run on pull requests and fit its files, the checks that the base branch requires, and the ones that `gh pr checks` shows for the last merged pull requests.
2. `gh pr ready <number>`, and note the time.
3. **Wait until every expected check is listed.** `gh pr checks <number> --watch` stops as soon as no listed check is pending, so it misses the ones that haven't started. A workflow that runs on `ready_for_review` needs a run that is newer than the ready mark: `gh run list --commit <commit> --json workflowName,event,status,conclusion,createdAt`. If one still isn't there after ten minutes, the result is `waiting` with its name.
4. **Wait until all are done,** with `--watch` in the background, because they can take longer than one command may run. Then list them once more: each expected check is there and green, or was skipped by its own conditions.

If the project has no checks on GitHub at all, neither workflows nor checks on earlier pull requests, the results of its own checks on the approved commit count instead.

If a check is red:

- **It is also red on the last commit of the base branch,** for the same reason: the change can't fix it. The result is `waiting`, with the check and the line that decides.
- **The reason is outside the change,** such as a network error: one new try with `gh run rerun <id> --failed`. If it stays red, the result is `waiting` too.
- **The change caused it:** take the pull request back with `gh pr ready <number> --undo`. The result is `changes`, with the line of the log that decides.

## 3. Merge it

1. If GitHub wants the branch to be up to date, run `gh pr update-branch <number>`. A conflict needs the implementer: undo the ready mark, and the result is `changes`. Otherwise fetch, and prove that the new head only brings in the base branch:
   - `git rev-list --parents -n 1 <new head>` prints the new head and exactly two parents: the approved commit, and one that `git merge-base --is-ancestor <parent> origin/<base>` finds in the base branch.
   - `git merge-tree --write-tree <approved commit> <parent>` prints the same tree as `git rev-parse <new head>^{tree}`.

   If both hold, the new head takes the place of the approved commit. Wait for the checks on it again, as in step 2. If one doesn't, the result is `unreviewed`.

2. `gh pr merge <number> --match-head-commit <approved commit>` with the method that the project's last merged pull requests used, and `--delete-branch`. The commit makes sure that nothing slips in.
3. If GitHub refuses because a person has to approve, the result is `ready` with the reason `needs approval`. For any other reason it is `waiting` with its message. Never go around the protection of a branch, such as with `--admin`.
4. Done when `gh pr view <number> --json state` prints `MERGED`. With `Closes #…` the issue is closed now. If it isn't, close it.

Hand back:

- **Result:** `merged` with the commit, `ready` if only the merge by a human is missing, `changes` with what has to be fixed, `unreviewed` with the commits that no review has seen, or `waiting` with what is missing and who can do it.
- **Reason:** only with `ready`: `deploys`, `project rule` or `needs approval`, and what shows it.
- **Checks:** each expected one with its result.
