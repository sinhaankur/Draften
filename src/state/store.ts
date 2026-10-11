/**
 * App state — the document + design system, in a Zustand store.
 *
 * Since the canvas moved to Excalidraw (which owns drawing, selection, viewport,
 * undo/redo), this store's job narrowed to what Draften's *shell* owns: the
 * document metadata, the boards list, and the **design system** (brand · tokens ·
 * atomic component library) that the right-hand panel renders and the AI fills.
 * Keeping that in one place is what lets the ✦ AI action and importers funnel
 * their results through a single, reviewable path.
 */

import { create } from "zustand";

import { createEmptyDocument, type DraftenDocument } from "../model/document";
import type { DesignSystem } from "../model/design-system";
import { reconcileScene, type ExElement } from "../canvas/elements-to-nodes";

interface EditorState {
  doc: DraftenDocument;
  activeBoardId: string;

  // ── selectors ──
  activeBoard: () => DraftenDocument["boards"][number] | undefined;

  // ── mutations ──
  setActiveBoard: (id: string) => void;
  /** Replace the whole document (importers load a foreign file into here). */
  loadDocument: (doc: DraftenDocument) => void;
  /**
   * Reconcile the live Excalidraw scene back INTO the document model. The canvas
   * is the live truth while you edit; this closes the loop so doc.nodes reflects
   * your edits (not just what an importer/AI last loaded). Export, code-view, MCP
   * and git all read doc.nodes, so without this they go stale. Called (debounced)
   * from the canvas onChange. See [[canvas-model-boundary]].
   */
  syncFromScene: (elements: readonly ExElement[]) => void;
  /** Replace the design system (the ✦ AI generator loads its result here). */
  setDesignSystem: (ds: DesignSystem) => void;
  /** Rename the document. */
  rename: (name: string) => void;
  /** Add a new board and make it active. */
  addBoard: (kind?: DraftenDocument["boards"][number]["kind"], name?: string) => void;
  renameBoard: (id: string, name: string) => void;
  deleteBoard: (id: string) => void;
}

const initialDoc = createEmptyDocument();

export const useEditor = create<EditorState>((set, get) => ({
  doc: initialDoc,
  activeBoardId: initialDoc.boards[0].id,

  activeBoard: () => {
    const { doc, activeBoardId } = get();
    return doc.boards.find((b) => b.id === activeBoardId);
  },

  setActiveBoard: (id) => set({ activeBoardId: id }),

  loadDocument: (doc) =>
    set({ doc, activeBoardId: doc.boards[0]?.id ?? "" }),

  syncFromScene: (elements) =>
    set((s) => ({ doc: reconcileScene(s.doc, elements) })),

  setDesignSystem: (ds) =>
    set((s) => ({
      doc: { ...s.doc, designSystem: ds, updatedAt: new Date().toISOString() },
    })),

  rename: (name) =>
    set((s) => ({ doc: { ...s.doc, name, updatedAt: new Date().toISOString() } })),

  addBoard: (kind = "design", name) =>
    set((s) => {
      const board = { id: crypto.randomUUID(), name: name?.trim() || `Page ${s.doc.boards.length + 1}`, kind, children: [] };
      return {
        doc: { ...s.doc, boards: [...s.doc.boards, board], updatedAt: new Date().toISOString() },
        activeBoardId: board.id,
      };
    }),

  renameBoard: (id, name) =>
    set((s) => ({
      doc: { ...s.doc, boards: s.doc.boards.map((b) => (b.id === id ? { ...b, name } : b)), updatedAt: new Date().toISOString() },
    })),

  deleteBoard: (id) =>
    set((s) => {
      if (s.doc.boards.length <= 1) return s; // keep at least one page
      const boards = s.doc.boards.filter((b) => b.id !== id);
      return {
        doc: { ...s.doc, boards, updatedAt: new Date().toISOString() },
        activeBoardId: s.activeBoardId === id ? boards[0].id : s.activeBoardId,
      };
    }),
}));
