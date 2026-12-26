# Working on the factory

`plugin/` is the product, a Claude Code plugin: the blueprint, rules, agents, skills and hooks that take an issue to a reviewed draft pull request. The app around it shows them and passes requests for changes to Claude Code. `.claude/` only holds what helps to develop the factory, so the factory itself isn't active in this repository.

- **The factory:** before you change anything in `plugin/`, use the skill `change-factory`.
- **The app has no editor of its own.** It starts Claude Code sessions, shows what they changed, and can discard it. Nothing else in the app writes files, and an open app updates by itself.
- **`server/`** does that, only in the dev server. Every route needs the check in `request-guard.ts`, because any website could call it otherwise. `src/change-types.ts` is its contract with the app.
- **`src/types.ts`** is the contract between the loader (`model/`), the graphs (`src/graph/`) and the pages (`src/pages/`). The app reads `plugin/` only through `model/`. `src/plugin-names.ts` knows how the texts of the plugin name its files, for both.
- **`src/components/ui/`** comes from shadcn. Leave it as generated, and put changes into a component around it.
- **Before you push:** `bun run check`.
