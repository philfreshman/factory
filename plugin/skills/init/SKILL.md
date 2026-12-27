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

## 6. Offer Jev

Jev by TypeSafe AI is a small model that answers yes-or-no questions about a text. It is optional, and the factory works without it. The hook `jev-status` has put the status of Jev into this conversation: whether there is a token, whether it works, what `FACTORY_JEV` is, and where the log is. You can't see the token yourself. If there is no such status, say that it can't be checked here, and go on with step 7.

If the token works and `FACTORY_JEV` is `log` or `on`, say so and go on with step 7. If the token works and only `FACTORY_JEV` is missing, ask as below and go on with "Allow it". If TypeSafe rejects the token, say so and offer to enter a new one. If TypeSafe can't be reached, say that the token couldn't be checked.

Otherwise ask: "Do you have a Jev API token that the factory should use? It is optional." Explain that Jev checks the reports of the workers, compares findings on the watch list, and looks at commands that may deploy or release. Also say that these reports, entries and commands are then sent to TypeSafe. The choices are "Yes", "No" and "I want to create one", which happens at <https://console.typesafe.ai/keys>.

- **No:** change nothing, and don't ask again in this run.
- **Yes, or once it is created:** go through these steps.

1. **Enter the token.** The human does this alone. **Never take the token in the chat, because it would stay in the transcript.** If they paste it anyway, tell them to revoke it and create a new one, and don't use it. They type this in Claude Code:

   ```text
   /plugin configure factory@inline
   ```

   `inline` stands for a plugin that was loaded with `--plugin-dir`. For an installed one, put the name of its marketplace there, which `/plugin` shows. If the dialog doesn't open, this does the same in a terminal, without showing the token or leaving it in the history of the shell. For an installed plugin, leave out `--plugin-dir` with its path:

   ```bash
   read -rs JEV_TOKEN && printf '{"jev_api_token":"%s"}' "$JEV_TOKEN" | claude --plugin-dir "${CLAUDE_PLUGIN_ROOT}" plugin configure factory@inline --values-stdin; unset JEV_TOKEN
   ```

2. **Allow it for this project.** Set `"FACTORY_JEV": "log"` under `env` in `.claude/settings.json`, and keep everything else in the file. `log` only writes down what Jev answers, and `on` also acts on it. If git doesn't ignore this file, tell the human that it then holds for everybody in the project who has a token.
3. **Check it.** The token counts after a restart. Ask the human to restart Claude Code and to run `/factory:init` again, which then says whether the token works.

Done when the human said no, or when the token works and `FACTORY_JEV` is set, or when only the restart is left.

## 7. Hand over

Show `git status --short` and tell the human:

- what changed, and what they decided to leave different
- what you couldn't do, such as creating labels without access, and how they can do it
- that the changes have to be on the base branch on GitHub before the first `/factory:deliver`, because the workers start from there. Ignored files don't count for this.
- whether Jev is off, in `log` or `on`, where its log is, and that `FACTORY_JEV` in `.claude/settings.json` changes it
- that the rules load with the next session
