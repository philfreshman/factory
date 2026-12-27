# Working on the factory

`plugin/` is the product, a Claude Code plugin: the blueprint, rules, agents, skills and hooks that take issues, one after another, to reviewed and merged pull requests. The app around it only shows them. `.claude/` only holds what helps to develop the factory, so the factory itself isn't active in this repository.

- **The factory:** before you change anything in `plugin/`, use the skill `change-factory`.
- **The app never writes.** No editing, no saving, no server besides Vite. Changes are asked for in a session, and the open app updates by itself.
- **`src/types.ts`** is the contract between the loader (`model/`), the graphs (`src/graph/`) and the pages (`src/pages/`). The app reads `plugin/` only through `model/`. `src/plugin-names.ts` knows how the texts of the plugin name its files, for both.
- **`src/components/ui/`** comes from shadcn. Leave it as generated, and put changes into a component around it.
- **Before you push:** `bun run check`.
