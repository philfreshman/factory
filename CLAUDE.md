# Working on the factory

`.claude/` is the product: the blueprint, rules, agents, skills and hooks that take an issue to a reviewed draft pull request. The app around it only shows them.

- **The factory:** before you change anything in `.claude/`, use the skill `change-factory`.
- **The app never writes.** No editing, no saving, no server besides Vite. Changes are asked for in a session, and the open app updates by itself.
- **`src/types.ts`** is the contract between the loader (`model/`), the graphs (`src/graph/`) and the pages (`src/pages/`). The app reads `.claude/` only through `model/`.
- **`src/components/ui/`** comes from shadcn. Leave it as generated, and put changes into a component around it.
- **Before you push:** `bun run check`.
