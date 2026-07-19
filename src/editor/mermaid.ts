import { $command, $nodeSchema, $view } from "@milkdown/utils";
import type { Node } from "@milkdown/prose/model";
import { NodeSelection } from "@milkdown/prose/state";
import type { EditorView, NodeView } from "@milkdown/prose/view";
import mermaid from "mermaid";

mermaid.initialize({ startOnLoad: false, securityLevel: "loose", theme: "default" });

export const DEFAULT_DIAGRAM = `graph TD
  A[Start] --> B{Decision}
  B -->|Yes| C[Do it]
  B -->|No| D[Skip]`;

const RENDER_DEBOUNCE_MS = 400;

let idCounter = 0;

/**
 * A mermaid diagram is stored in markdown as a fenced code block with the
 * `mermaid` language. This schema must be registered *before* the commonmark
 * preset so its parseMarkdown match is tried before the generic code block.
 */
export const mermaidSchema = $nodeSchema("mermaid_diagram", () => ({
  content: "",
  group: "block",
  marks: "",
  atom: true,
  isolating: true,
  attrs: {
    value: { default: "" },
  },
  parseDOM: [
    {
      tag: 'div[data-type="mermaid"]',
      getAttrs: (dom) => ({ value: (dom as HTMLElement).dataset.value ?? "" }),
    },
  ],
  toDOM: (node: Node) => [
    "div",
    { "data-type": "mermaid", "data-value": node.attrs.value },
    ["pre", node.attrs.value],
  ],
  parseMarkdown: {
    match: (node) => node.type === "code" && node.lang === "mermaid",
    runner: (state, node, type) => {
      state.addNode(type, { value: (node.value as string) ?? "" });
    },
  },
  toMarkdown: {
    match: (node) => node.type.name === "mermaid_diagram",
    runner: (state, node) => {
      state.addNode("code", undefined, node.attrs.value, { lang: "mermaid" });
    },
  },
}));

export const insertMermaidCommand = $command(
  "InsertMermaidDiagram",
  (ctx) => () => (state, dispatch) => {
    const type = mermaidSchema.type(ctx);
    const node = type.create({ value: DEFAULT_DIAGRAM });
    if (dispatch) {
      const { from } = state.selection;
      let tr = state.tr.replaceSelectionWith(node).scrollIntoView();
      try {
        tr = tr.setSelection(NodeSelection.create(tr.doc, from));
      } catch {
        // Selection placement is best-effort; the node is inserted either way.
      }
      dispatch(tr);
    }
    return true;
  },
);

/**
 * NodeView with two states:
 *  - rendered: the mermaid SVG (always visible when the diagram is valid)
 *  - editing: a raw-text textarea revealed while the node is selected,
 *    re-rendering the SVG in place on a debounce — no click-out required.
 * On invalid syntax mid-type the last valid render stays up and a subtle
 * inline error message is shown instead of blanking the diagram.
 */
class MermaidNodeView implements NodeView {
  dom: HTMLElement;
  private node: Node;
  private view: EditorView;
  private getPos: () => number | undefined;
  private preview: HTMLElement;
  private textarea: HTMLTextAreaElement;
  private errorEl: HTMLElement;
  private debounceTimer: number | undefined;
  private renderSeq = 0;
  private readonly renderId: string;

  constructor(node: Node, view: EditorView, getPos: () => number | undefined) {
    this.node = node;
    this.view = view;
    this.getPos = getPos;
    this.renderId = `mermaid-nv-${idCounter++}`;

    this.dom = document.createElement("div");
    this.dom.className = "mermaid-node";

    this.preview = document.createElement("div");
    this.preview.className = "mermaid-preview";

    this.errorEl = document.createElement("div");
    this.errorEl.className = "mermaid-error";

    this.textarea = document.createElement("textarea");
    this.textarea.className = "mermaid-source";
    this.textarea.spellcheck = false;
    this.textarea.value = node.attrs.value;
    this.textarea.addEventListener("input", () => {
      this.autoSize();
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = window.setTimeout(() => this.commit(), RENDER_DEBOUNCE_MS);
    });
    this.textarea.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        this.commit();
        this.view.focus();
      }
    });
    this.textarea.addEventListener("blur", () => this.commit());

    this.dom.appendChild(this.preview);
    this.dom.appendChild(this.errorEl);
    this.dom.appendChild(this.textarea);

    void this.renderDiagram(node.attrs.value);
  }

  private autoSize() {
    this.textarea.style.height = "auto";
    this.textarea.style.height = `${this.textarea.scrollHeight}px`;
  }

  /** Push the textarea content into the document node and re-render. */
  private commit() {
    window.clearTimeout(this.debounceTimer);
    const value = this.textarea.value;
    void this.renderDiagram(value);
    if (value === this.node.attrs.value) return;
    const pos = this.getPos();
    if (pos == null) return;
    const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { value });
    this.view.dispatch(tr);
  }

  private async renderDiagram(code: string) {
    const seq = ++this.renderSeq;
    if (!code.trim()) {
      this.preview.innerHTML = '<span class="mermaid-empty">Empty diagram</span>';
      this.dom.classList.remove("has-error");
      return;
    }
    const id = `${this.renderId}-${seq}`;
    try {
      const { svg } = await mermaid.render(id, code);
      if (seq !== this.renderSeq) return;
      this.preview.innerHTML = svg;
      this.dom.classList.remove("has-error");
    } catch (error) {
      // mermaid.render can leave an orphaned temp element behind on failure.
      document.getElementById(id)?.remove();
      document.getElementById(`d${id}`)?.remove();
      if (seq !== this.renderSeq) return;
      this.dom.classList.add("has-error");
      this.errorEl.textContent = String(
        (error as Error)?.message ?? error ?? "Invalid mermaid syntax",
      ).split("\n")[0];
    }
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    const changed = node.attrs.value !== this.node.attrs.value;
    this.node = node;
    if (changed && document.activeElement !== this.textarea) {
      this.textarea.value = node.attrs.value;
      void this.renderDiagram(node.attrs.value);
    }
    return true;
  }

  selectNode() {
    this.dom.classList.add("editing");
    this.autoSize();
    this.textarea.focus();
    this.textarea.setSelectionRange(this.textarea.value.length, this.textarea.value.length);
  }

  deselectNode() {
    this.dom.classList.remove("editing");
  }

  stopEvent(event: Event) {
    return event.target === this.textarea;
  }

  ignoreMutation() {
    return true;
  }

  destroy() {
    window.clearTimeout(this.debounceTimer);
  }
}

export const mermaidView = $view(
  mermaidSchema.node,
  () => (node, view, getPos) => new MermaidNodeView(node, view, getPos),
);

export const mermaidPlugin = [mermaidSchema, insertMermaidCommand, mermaidView].flat();
