import { useCallback, useEffect, useRef, useState } from "react";
import { Editor, defaultValueCtx, editorViewCtx, rootCtx } from "@milkdown/core";
import { commonmark } from "@milkdown/preset-commonmark";
import { gfm } from "@milkdown/preset-gfm";
import { history } from "@milkdown/plugin-history";
import { listener, listenerCtx } from "@milkdown/plugin-listener";
import { Milkdown, useEditor } from "@milkdown/react";
import { getMarkdown, replaceAll } from "@milkdown/utils";
import { mermaidPlugin } from "./editor/mermaid";
import Toolbar from "./Toolbar";
import { openMarkdownFile, saveMarkdownFile } from "./fileio";

const WELCOME = `# Welcome to Md Editor

A local **WYSIWYG** markdown editor. Everything you see *is* the document — no split pane.

- Toggle **bold**, *italic*, ~~strikethrough~~ and \`inline code\` from the toolbar or with the usual shortcuts.
- Insert GFM tables and add/remove rows and columns anywhere.
- Insert live-rendered mermaid diagrams: click one to edit its source in place.

| Feature | Status |
| --- | --- |
| Tables | Ready |
| Diagrams | Ready |

\`\`\`mermaid
graph LR
  Edit[Edit markdown] --> Save[Save .md]
  Save --> Edit
\`\`\`
`;

export default function EditorShell() {
  const [filePath, setFilePath] = useState<string | null>(null);
  const [fileName, setFileName] = useState("untitled.md");
  const [dirty, setDirty] = useState(false);
  const markdownRef = useRef(WELCOME);

  const { get } = useEditor((root) =>
    Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, root);
        ctx.set(defaultValueCtx, WELCOME);
        ctx.get(listenerCtx).markdownUpdated((_ctx, md) => {
          if (md !== markdownRef.current) {
            markdownRef.current = md;
            setDirty(true);
          }
        });
      })
      // mermaid schema must precede commonmark so ```mermaid fences parse
      // as diagram nodes instead of generic code blocks
      .use(mermaidPlugin)
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(listener),
  );

  const currentMarkdown = useCallback(() => {
    const editor = get();
    if (!editor) return markdownRef.current;
    return editor.action(getMarkdown());
  }, [get]);

  const loadContent = useCallback(
    (content: string, path: string | null, name: string) => {
      const editor = get();
      if (!editor) return;
      editor.action(replaceAll(content));
      markdownRef.current = content;
      setFilePath(path);
      setFileName(name);
      setDirty(false);
      editor.action((ctx) => ctx.get(editorViewCtx).focus());
    },
    [get],
  );

  const confirmDiscard = useCallback(
    () => !dirty || window.confirm("Discard unsaved changes?"),
    [dirty],
  );

  const handleNew = useCallback(() => {
    if (!confirmDiscard()) return;
    loadContent("", null, "untitled.md");
  }, [confirmDiscard, loadContent]);

  const handleOpen = useCallback(async () => {
    if (!confirmDiscard()) return;
    const file = await openMarkdownFile();
    if (file) loadContent(file.content, file.path, file.name);
  }, [confirmDiscard, loadContent]);

  const handleSave = useCallback(
    async (forceDialog = false) => {
      const content = currentMarkdown();
      const saved = await saveMarkdownFile(filePath, fileName, content, forceDialog);
      if (!saved) return;
      markdownRef.current = content;
      setFilePath(saved.path);
      setFileName(saved.name);
      setDirty(false);
    },
    [currentMarkdown, filePath, fileName],
  );

  useEffect(() => {
    document.title = `${dirty ? "• " : ""}${fileName} — Md Editor`;
  }, [dirty, fileName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === "s") {
        event.preventDefault();
        void handleSave(event.shiftKey);
      } else if (key === "o") {
        event.preventDefault();
        void handleOpen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave, handleOpen]);

  // Test/automation hook: lets e2e checks drive the editor without the UI.
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__mdeditor = {
      getMarkdown: currentMarkdown,
      setMarkdown: (md: string) => loadContent(md, filePath, fileName),
    };
  }, [currentMarkdown, loadContent, filePath, fileName]);

  return (
    <div className="app">
      <Toolbar
        getEditor={get}
        fileName={fileName}
        dirty={dirty}
        onNew={handleNew}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave(false)}
        onSaveAs={() => void handleSave(true)}
      />
      <main className="editor-container">
        <Milkdown />
      </main>
    </div>
  );
}
