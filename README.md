# Md Editor

A locally-run desktop WYSIWYG markdown editor. There is no split-pane preview — the rendered view *is* the editor.

Built with **Tauri 2** (Rust shell), **React**, and **Milkdown** (ProseMirror), with live-rendered **mermaid** diagrams.

## Features

- **WYSIWYG editing** — bold, italic, strikethrough, inline code via toolbar or the standard shortcuts (Ctrl/Cmd+B, Ctrl/Cmd+I, …), headings, lists, blockquotes, code blocks.
- **GFM tables** — insert a table, then insert/delete rows and columns at any position (powered by `prosemirror-tables` commands: `addColumnBefore/After`, `addRowBefore/After`, `deleteColumn`, `deleteRow`).
- **Mermaid diagrams** — stored as ` ```mermaid ` fenced code blocks. A custom ProseMirror NodeView shows the rendered SVG; clicking a diagram reveals its raw source in place. Edits re-render the SVG live on a ~400 ms debounce — no click-out required. Invalid syntax mid-type keeps the last valid render and shows a subtle inline error.
- **File I/O** — open / save / save-as of local `.md` files through native dialogs (Tauri `dialog` + `fs` plugins). Ctrl/Cmd+O to open, Ctrl/Cmd+S to save, Ctrl/Cmd+Shift+S to save as. The document round-trips through Milkdown's markdown parser/serializer.

## Architecture

| Layer | Choice |
| --- | --- |
| Shell | Tauri 2 (`src-tauri/`) — no custom Rust commands needed; the `fs` and `dialog` plugins cover file I/O |
| Frontend | React 18 + Vite (`src/`) |
| Editor engine | Milkdown 7 — `@milkdown/preset-commonmark`, `@milkdown/preset-gfm`, `@milkdown/plugin-listener` (dirty tracking), `@milkdown/plugin-history` (undo/redo) |
| Diagrams | `mermaid` via a custom node schema + NodeView (`src/editor/mermaid.ts`) |

Notes:

- The `mermaid_diagram` node schema is registered **before** the commonmark preset so its `parseMarkdown` matcher claims ` ```mermaid ` fences before the generic code-block node does.
- Table structure commands come straight from `prosemirror-tables` (re-exported as `@milkdown/prose/tables`, so the same instance Milkdown uses) and operate on the GFM preset's table schema via its `tableRole` specs.
- When the frontend runs outside Tauri (plain `npm run dev` in a browser), file open/save fall back to a file input / download so the editor stays usable for development.

## Development

Prerequisites: Node.js ≥ 20, Rust (stable), and the [Tauri system dependencies](https://tauri.app/start/prerequisites/) (e.g. `webkit2gtk-4.1` on Linux).

```sh
npm install
npm run tauri dev     # full desktop app
npm run dev           # frontend only, in a browser (file dialogs use browser fallbacks)
```

## Building a release binary

```sh
npm run tauri build
```

Note for Windows builds: add an `icon.ico` to `src-tauri/icons/` and list it in `tauri.conf.json`'s `bundle.icon`.

## Non-goals (v1)

- No split-pane raw markdown view
- No cloud sync / collaboration
- No plugin marketplace
