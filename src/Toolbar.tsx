import type { CmdKey, Editor } from "@milkdown/core";
import { editorViewCtx } from "@milkdown/core";
import {
  toggleEmphasisCommand,
  toggleInlineCodeCommand,
  toggleStrongCommand,
  turnIntoTextCommand,
  wrapInBulletListCommand,
  wrapInHeadingCommand,
  wrapInOrderedListCommand,
} from "@milkdown/preset-commonmark";
import { insertTableCommand, toggleStrikethroughCommand } from "@milkdown/preset-gfm";
import type { Command } from "@milkdown/prose/state";
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
} from "@milkdown/prose/tables";
import { callCommand } from "@milkdown/utils";
import { insertMermaidCommand } from "./editor/mermaid";

interface ToolbarProps {
  getEditor: () => Editor | undefined;
  fileName: string;
  dirty: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onSaveAs: () => void;
}

export default function Toolbar({
  getEditor,
  fileName,
  dirty,
  onNew,
  onOpen,
  onSave,
  onSaveAs,
}: ToolbarProps) {
  const run = <T,>(command: CmdKey<T>, payload?: T) => {
    const editor = getEditor();
    if (!editor) return;
    editor.action(callCommand(command, payload));
    editor.action((ctx) => ctx.get(editorViewCtx).focus());
  };

  // prosemirror-tables structural commands operate on the view directly
  const runPm = (command: Command) => {
    const editor = getEditor();
    if (!editor) return;
    editor.action((ctx) => {
      const view = ctx.get(editorViewCtx);
      command(view.state, view.dispatch);
      view.focus();
    });
  };

  // Keep the editor selection alive while clicking toolbar buttons.
  const keepFocus = (event: React.MouseEvent) => event.preventDefault();

  const button = (label: string, title: string, onClick: () => void) => (
    <button type="button" title={title} onMouseDown={keepFocus} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <header className="toolbar">
      <div className="toolbar-group">
        {button("New", "New file", onNew)}
        {button("Open", "Open file (Ctrl+O)", onOpen)}
        {button("Save", "Save (Ctrl+S)", onSave)}
        {button("Save As", "Save As (Ctrl+Shift+S)", onSaveAs)}
      </div>
      <div className="toolbar-group">
        {button("B", "Bold (Ctrl+B)", () => run(toggleStrongCommand.key))}
        {button("I", "Italic (Ctrl+I)", () => run(toggleEmphasisCommand.key))}
        {button("S̶", "Strikethrough", () => run(toggleStrikethroughCommand.key))}
        {button("</>", "Inline code (Ctrl+E)", () => run(toggleInlineCodeCommand.key))}
      </div>
      <div className="toolbar-group">
        {button("H1", "Heading 1", () => run(wrapInHeadingCommand.key, 1))}
        {button("H2", "Heading 2", () => run(wrapInHeadingCommand.key, 2))}
        {button("H3", "Heading 3", () => run(wrapInHeadingCommand.key, 3))}
        {button("¶", "Paragraph", () => run(turnIntoTextCommand.key))}
        {button("• List", "Bullet list", () => run(wrapInBulletListCommand.key))}
        {button("1. List", "Ordered list", () => run(wrapInOrderedListCommand.key))}
      </div>
      <div className="toolbar-group">
        {button("Table", "Insert 3×3 table", () => run(insertTableCommand.key))}
        {button("←+Col", "Insert column before", () => runPm(addColumnBefore))}
        {button("+Col→", "Insert column after", () => runPm(addColumnAfter))}
        {button("↑+Row", "Insert row before", () => runPm(addRowBefore))}
        {button("+Row↓", "Insert row after", () => runPm(addRowAfter))}
        {button("−Col", "Delete column", () => runPm(deleteColumn))}
        {button("−Row", "Delete row", () => runPm(deleteRow))}
        {button("−Table", "Delete table", () => runPm(deleteTable))}
      </div>
      <div className="toolbar-group">
        {button("Diagram", "Insert mermaid diagram", () => run(insertMermaidCommand.key))}
      </div>
      <div className="toolbar-file" title={fileName}>
        {dirty ? "• " : ""}
        {fileName}
      </div>
    </header>
  );
}
