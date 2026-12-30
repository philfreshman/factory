---
name: init
description: Set up a project for the factory, or refresh its copy of the rules after an update of the plugin.
disable-model-invocation: true
---

# Set up the factory in this project

A plugin can't bring rules, so the project gets a copy of them, together with what the factory must know about the project. Every step looks first at what is there, so running this again changes only what is out of date. Commit nothing: the human reviews the changes.

## 1. Copy the rules

Compare `${CLAUDE_PLUGIN_ROOT}/rules` with `.claude/rules/factory/` in the root of the repository, with `diff -r`.

- **Missing in the project:** copy the file with `cp`, so that it stays the same to the letter. Its `paths:` at the top say when Claude Code loads it.
- **Different:** show the human the difference, and ask before you overwrite it. It is either an update of the plugin or a change that somebody made here on purpose.
- **Only in the project:** the plugin no longer has it. Tell the human, and leave it there unless they want it gone.

Done when `diff -r` shows only what the human decided to keep.

## 2. Make sure that git passes the rules on

A worker starts in a worktree, a fresh copy of the repository, and an ignored file isn't in it. Teammates and cloud sessions don't get it either. Run `git check-ignore .claude/rules/factory/git.md .claude/settings.json`, without `-v`, which also prints files that an exception brings back. If it prints nothing, or `.worktreeinclude` already has the rules, go on with step 3. Otherwise ask the human which one they want:

- **Share the rules (recommended).** In the project's `.gitignore`, put these lines in the place of the one that ignores `.claude/`, and keep exceptions that are already there. The first line is for people who ignore the folder in all their repositories.

  ```gitignore
  !.claude/
  .claude/*
  !.claude/rules/
  !.claude/settings.json
  ```

- **Keep `.claude/` ignored.** Add the line `.claude/rules/factory/` to `.worktreeinclude` in the root of the repository, which makes Claude Code copy the rules into each new worktree. Tell the human what stays: teammates, fresh clones and cloud sessions need their own `/factory:init`, and `git diff` shows no change to these files.

Done when the same command prints nothing, or `.worktreeinclude` has the line.

## 3. Create the labels

`gh label list --search factory:` shows which exist. Create the missing ones from the table in `${CLAUDE_PLUGIN_ROOT}/skills/deliver/labels.md`, with a short form of the meaning as description. GitHub takes at most 100 characters.

## 4. Ask before a deploy or a release

The guard hook knows the usual commands of `gh`, but not how this project deploys. Look for commands that deploy, publish, release or change a live system: in the scripts of the package, a `Makefile`, the CI workflows and the docs. Add each one to `permissions.ask` in `.claude/settings.json`, the way a person types it, such as `Bash(npm run deploy *)`. Keep everything else in that file. If there are none, change nothing.

The factory merges its pull requests itself, once the review has approved them and the checks are green. A deploy or a release stays with the human, also when a merge sets it off. So find out whether a merge into the base branch does that: in the workflows, in `gh api repos/{owner}/{repo}/deployments`, and from files of hosting services such as `vercel.json`, `netlify.toml` or `wrangler.jsonc`. Ask the human if it isn't clear, because an app on GitHub can deploy without leaving a trace in the repository.

- **It deploys or releases:** write into the project's `CLAUDE.md` that a human merges, and why.
- **It doesn't, but no check runs on pull requests:** tell the human that only the review and the project's own checks stand before a merge, and ask whether the factory may merge. If not, write into `CLAUDE.md` that a human merges.

## 5. Tell the workers about the project

The project's `CLAUDE.md` has to say which branch is the base branch, and which commands check a change. Find the base branch as `.claude/rules/factory/git.md` describes it, and the commands in the CI workflows and the scripts. Add what is missing in a few lines, and create the file if there is none. If it says something else than you found, ask the human which is right.

### Projects that build with Cargo

Skip this part if there is no `Cargo.toml`. Every worker starts in a new worktree and would compile all dependencies again. So offer the human to add these lines to the project's `CLAUDE.md`, and put in the commands of the project where it builds in another folder than `target` in the root:

````markdown
Before the first build in a new worktree, run this in its root. It copies what the main checkout has already compiled, or does nothing if there is nothing to copy:

```sh
main=$(git worktree list --porcelain | sed -n '1s/^worktree //p')
if [ -d "$main/target" ] && [ ! -e target ]; then
  cp -cRp "$main/target" target 2>/dev/null || cp -a --reflink=always "$main/target" target || rm -rf target
  git ls-files -z | xargs -0 touch -c
fi
```

Never leave out the `touch`, and never let two worktrees build in the same folder: Cargo compares only the times of files, so it would test the code of another worktree.
````

The first `cp` is for macOS, the second for Linux. Both share the blocks on the disk until one side changes them, so the copy takes seconds and hardly any space. On Linux, a file system that can't do that, such as ext4, gets no copy and builds from scratch.

Then run `cargo metadata --no-deps --format-version 1` and look at `target_directory`. If it is outside the repository, because of `CARGO_TARGET_DIR` or `build.target-dir` in a Cargo config, all worktrees already share one folder, and a worker can get the test results of another one. Tell the human, and recommend to remove that setting for this project. The lines above don't help until it is gone.

Other build tools get no such lines, unless the human has a way that is proven to keep worktrees apart.

## 6. Hand over

Show `git status --short` and tell the human:

- what changed, and what they decided to leave different
- what you couldn't do, such as creating labels without access, and how they can do it
- that the changes have to be on the base branch on GitHub before the first `/factory:deliver`, because the workers start from there. Ignored files don't count for this.
- that the rules load with the next session
