/**
 * File I/O backed by the Tauri fs + dialog plugins when running inside the
 * Tauri shell, with a plain-browser fallback (file input / download) so the
 * frontend can also run standalone during development.
 */

export interface OpenedFile {
  path: string | null;
  name: string;
  content: string;
}

export interface SavedFile {
  path: string | null;
  name: string;
}

const MD_FILTERS = [{ name: "Markdown", extensions: ["md", "markdown"] }];

export const isTauri = () => "__TAURI_INTERNALS__" in window;

const baseName = (path: string) => path.replace(/\\/g, "/").split("/").pop() ?? path;

export async function openMarkdownFile(): Promise<OpenedFile | null> {
  if (isTauri()) {
    const { open } = await import("@tauri-apps/plugin-dialog");
    const { readTextFile } = await import("@tauri-apps/plugin-fs");
    const path = await open({ multiple: false, directory: false, filters: MD_FILTERS });
    if (typeof path !== "string") return null;
    const content = await readTextFile(path);
    return { path, name: baseName(path), content };
  }

  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.markdown,text/markdown";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ path: null, name: file.name, content: await file.text() });
    };
    input.oncancel = () => resolve(null);
    input.click();
  });
}

export async function saveMarkdownFile(
  path: string | null,
  suggestedName: string,
  content: string,
  forceDialog = false,
): Promise<SavedFile | null> {
  if (isTauri()) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { writeTextFile } = await import("@tauri-apps/plugin-fs");
    let target = path;
    if (!target || forceDialog) {
      target = await save({ filters: MD_FILTERS, defaultPath: path ?? suggestedName });
      if (!target) return null;
    }
    await writeTextFile(target, content);
    return { path: target, name: baseName(target) };
  }

  const blob = new Blob([content], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = suggestedName;
  anchor.click();
  URL.revokeObjectURL(url);
  return { path: null, name: suggestedName };
}
