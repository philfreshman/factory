# Git

- **Base branch:** `development` if the repository has one, otherwise its default branch. Fetch it before branching, and branch off `origin/<base>`.
- **Branch names** are short and say what the change is: `feat/pause-jobs`, `fix/late-error`.
- **Commits** are small and stand on their own: checks pass after each one. Renaming a file is a commit of its own, so that the diff of its content stays readable.
- **Commit messages** use Conventional Commits, unless the project's history shows another style. An imperative header, a blank line, then a short body: the feature, or the problem and how this fixes it. Each paragraph is one line without manual breaks.
- **The base branch** changes only through a merged pull request.
- **Pull requests** start as drafts against the base branch, and only the stage Land marks them as ready. Their description starts with the line `<!-- factory -->`. They link their issue and list what is not verified. Write `Closes #…` only if every criterion of the whole issue is met with this pull request, otherwise `Part of #…`. The criteria of one slice aren't enough.
- **Size:** a pull request holds one change that can be reviewed in one go and proved on its own. Plan it with at most 500 added lines. The upper limit is 750, for a change that turns out bigger than planned: only above that is a finished pull request too big. It may still be above it if the fixes for a review brought it there, or if it is a single step that can't be split, and its description says which. Tests, generated files and pure renames don't count. A bigger issue is delivered in **slices**: small pull requests that are merged one after another, each branched off the base branch with the one before it merged. Each slice leaves the project working, and nothing half-built where users can reach it.
- **After use**, remove temporary branches and worktrees, once `git log` shows that their work is safe on the real branch.
