# xxMind Desktop Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task.

**Goal:** Build a local-first, cross-platform mind-map desktop application with reliable native files, MindNode-inspired editing, extensible importers, and offline exports.

**Architecture:** Keep the canonical document model and editing commands in TypeScript so the React editor, outline view, undo history, import reports, and HTML viewer share the same semantics. Keep filesystem access, atomic ZIP persistence, recovery files, native dialogs, file associations, and security-sensitive archive handling behind a small Rust/Tauri boundary. Treat layouts, importers, exporters, and persistence as adapters around the canonical model.

**Tech Stack:** Tauri 2, Rust, React, TypeScript, Vite, `@xyflow/react`, ELK.js, Zustand, Zod, Vitest, React Testing Library, Playwright, i18next.

---

## Delivery Strategy

Implement in vertical increments. At the end of every task, the application must build and all existing tests must pass. Do not start deferred MindNode, XMind, Mermaid, AI, cloud, encryption, auto-update, or plugin work while executing this plan.

The directory currently contains only the product specification and is not yet a Git repository. Task 1 creates the application skeleton and initializes version control before commit-oriented steps are used.

## Phase 0: Foundation

### Task 1: Scaffold the Tauri Application

**Files:**

- Create: `package.json`
- Create: `pnpm-lock.yaml`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/app/App.tsx`
- Create: `src/app/app.css`
- Create: `src-tauri/Cargo.toml`
- Create: `src-tauri/src/main.rs`
- Create: `src-tauri/src/lib.rs`
- Create: `src-tauri/tauri.conf.json`
- Create: `.gitignore`

**Step 1: Initialize the React/Tauri skeleton**

Use the Tauri 2 React TypeScript template, set the product name to `xxMind`, and set the identifier to `com.xxmind.app`.

**Step 2: Install baseline dependencies**

Run:

```bash
pnpm add @xyflow/react elkjs zustand zod i18next react-i18next
pnpm add -D vitest @testing-library/react @testing-library/user-event jsdom playwright typescript
```

Expected: dependency installation succeeds and `pnpm-lock.yaml` is created.

**Step 3: Add standard scripts**

`package.json` must expose:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "tauri": "tauri"
  }
}
```

**Step 4: Verify both halves compile**

Run:

```bash
pnpm build
cd src-tauri && cargo test
```

Expected: the Vite build succeeds and Rust reports zero failed tests.

**Step 5: Initialize version control and commit**

Run:

```bash
git init
git add .
git commit -m "chore: scaffold xxMind desktop application"
```

### Task 2: Define the Canonical Document Model

**Files:**

- Create: `src/domain/document/types.ts`
- Create: `src/domain/document/schema.ts`
- Create: `src/domain/document/factory.ts`
- Create: `src/domain/document/invariants.ts`
- Create: `src/domain/document/__tests__/schema.test.ts`
- Create: `src/domain/document/__tests__/invariants.test.ts`

**Step 1: Write failing schema tests**

Cover:

- a new document containing one root topic
- multiple roots with independent positions and layouts
- child ordering
- stable asset references
- association relations
- summaries with arbitrary `memberNodeIds`
- unknown schema versions being rejected clearly

**Step 2: Run the focused tests**

Run:

```bash
pnpm vitest run src/domain/document/__tests__
```

Expected: FAIL because the schema and factories do not exist.

**Step 3: Implement the minimum versioned model**

Start with this public shape and refine only through tests:

```ts
export interface MindDocument {
  schemaVersion: 1
  id: string
  title: string
  roots: RootTopic[]
  nodes: Record<string, MindNode>
  associations: Association[]
  summaries: SummaryRelation[]
  assets: Record<string, AssetRecord>
  theme: DocumentTheme
  view: DocumentViewState
}

export interface SummaryRelation {
  id: string
  memberNodeIds: string[]
  summaryNodeId: string
  direction: "left" | "right" | "top" | "bottom"
}
```

Use branded or strongly constrained IDs where practical. Keep persisted data free of React Flow and ELK-specific types.

**Step 4: Implement invariant checks**

Validate unique IDs, existing parents, acyclic hierarchy, valid ordering, valid relation references, and asset references.

**Step 5: Verify and commit**

Run:

```bash
pnpm vitest run src/domain/document/__tests__
pnpm build
git add src/domain
git commit -m "feat: define versioned mind document model"
```

Expected: all tests and the build pass.

### Task 3: Build the Command and Undo System

**Files:**

- Create: `src/domain/commands/command.ts`
- Create: `src/domain/commands/history.ts`
- Create: `src/domain/commands/nodeCommands.ts`
- Create: `src/domain/commands/relationCommands.ts`
- Create: `src/domain/commands/styleCommands.ts`
- Create: `src/domain/commands/__tests__/history.test.ts`
- Create: `src/state/documentStore.ts`

**Step 1: Write failing command-history tests**

Test create sibling, create child, delete subtree, reparent, reorder, edit text, set style, create association, create summary, undo, redo, and redo invalidation after a new command.

**Step 2: Prove the tests fail**

Run:

```bash
pnpm vitest run src/domain/commands/__tests__/history.test.ts
```

Expected: FAIL because command history is missing.

**Step 3: Implement serializable document commands**

Commands must update the canonical document without depending on React components. Mark the store dirty after any document command. View-only selection and zoom changes must not mark it dirty.

**Step 4: Add Zustand integration**

Expose `execute`, `undo`, `redo`, `canUndo`, `canRedo`, `isDirty`, and `markSaved`. Keep history in memory only.

**Step 5: Verify and commit**

Run:

```bash
pnpm vitest run src/domain/commands
pnpm build
git add src/domain/commands src/state/documentStore.ts
git commit -m "feat: add undoable document command system"
```

## Phase 1: Reliable Local Documents

### Task 4: Implement the `.xxmind` Container

**Files:**

- Create: `src-tauri/src/document/mod.rs`
- Create: `src-tauri/src/document/manifest.rs`
- Create: `src-tauri/src/document/archive.rs`
- Create: `src-tauri/src/document/migrations.rs`
- Create: `src-tauri/src/document/tests.rs`
- Modify: `src-tauri/Cargo.toml`
- Modify: `src-tauri/src/lib.rs`
- Create: `src/io/nativeDocument.ts`

**Step 1: Add Rust dependencies**

Add narrowly scoped crates for Serde JSON, ZIP archives, UUIDs, temporary files, hashing, and structured errors. Disable unnecessary default features.

**Step 2: Write failing Rust tests**

Cover round-trip save/open, multiple assets, manifest version, corrupted ZIP, missing document data, path traversal, excessive entry count, excessive expanded size, and an unsupported future version.

**Step 3: Run tests and confirm failure**

Run:

```bash
cd src-tauri && cargo test document
```

Expected: FAIL because the archive functions do not exist.

**Step 4: Implement bounded archive reading and atomic writing**

Write to a temporary sibling file, flush it, then atomically replace the destination. Never write asset paths outside `assets/`. Return structured error codes to TypeScript.

**Step 5: Add Tauri commands and TypeScript wrappers**

Expose only typed `open_document` and `save_document` commands. Validate the TypeScript document with Zod before sending it to Rust and after opening it.

**Step 6: Verify and commit**

Run:

```bash
cd src-tauri && cargo test
cd .. && pnpm test && pnpm build
git add src-tauri src/io/nativeDocument.ts
git commit -m "feat: add secure xxmind document persistence"
```

### Task 5: Implement Explicit Save, Conflict Detection, and Recovery

**Files:**

- Create: `src-tauri/src/recovery/mod.rs`
- Create: `src-tauri/src/recovery/tests.rs`
- Create: `src/io/recovery.ts`
- Create: `src/app/useDocumentLifecycle.ts`
- Create: `src/app/__tests__/documentLifecycle.test.tsx`
- Modify: `src-tauri/src/lib.rs`

**Step 1: Write failing lifecycle tests**

Test these exact behaviors:

- editing an opened document does not overwrite it
- `Cmd/Ctrl+S` saves and clears dirty state
- closing a dirty window offers Save, Don't Save, and Cancel
- Don't Save leaves the original bytes unchanged
- Cancel keeps the window open
- a recovery file never replaces the source document
- normal save and intentional discard remove recovery data
- external modification blocks silent overwrite

**Step 2: Run the tests**

Run:

```bash
pnpm vitest run src/app/__tests__/documentLifecycle.test.tsx
cd src-tauri && cargo test recovery
```

Expected: FAIL before lifecycle hooks and recovery commands exist.

**Step 3: Implement recovery snapshots**

Debounce writes to a dedicated application recovery directory. Store the source path, source fingerprint, recovery timestamp, and document payload. Keep one recovery file per open document.

**Step 4: Implement explicit save semantics**

Do not call `save_document` from ordinary edits. Use the recovery writer only. Before explicit save, compare the stored source fingerprint to the current disk fingerprint.

**Step 5: Add startup recovery discovery**

Offer recovery only after abnormal termination. Opening a recovery creates a dirty document and does not overwrite its source until the user explicitly saves.

**Step 6: Verify and commit**

Run all Rust and frontend tests, then commit:

```bash
pnpm test
cd src-tauri && cargo test
cd .. && git add src/app src/io src-tauri/src/recovery
git commit -m "feat: add explicit save and isolated crash recovery"
```

## Phase 2: Core Editor

### Task 6: Build the Canvas and Layout Adapter

**Files:**

- Create: `src/features/canvas/MindCanvas.tsx`
- Create: `src/features/canvas/MindNodeView.tsx`
- Create: `src/features/canvas/AssociationEdge.tsx`
- Create: `src/features/canvas/SummaryEdge.tsx`
- Create: `src/features/layout/types.ts`
- Create: `src/features/layout/elkAdapter.ts`
- Create: `src/features/layout/layout.worker.ts`
- Create: `src/features/layout/__tests__/elkAdapter.test.ts`
- Create: `src/features/canvas/__tests__/MindCanvas.test.tsx`

**Step 1: Write layout contract tests**

Test right, left, and balanced layouts; multiple free-positioned roots; stable sibling order; collapsed descendants; and moving a root with its complete subtree.

**Step 2: Implement a layout adapter**

Keep ELK IDs and coordinates at the adapter boundary. The canonical document stores root positions and structure, not transient React Flow nodes.

**Step 3: Move expensive layout work to a Web Worker**

Include request IDs so stale results can be discarded. Provide cancellation by ignoring superseded results.

**Step 4: Implement the React Flow canvas**

Add stable viewport dimensions, zoom/pan, selection, box selection, root dragging, subtree movement, and keyboard focus. Do not add a decorative card around the canvas.

**Step 5: Verify and commit**

Run:

```bash
pnpm vitest run src/features/layout src/features/canvas
pnpm build
git add src/features/canvas src/features/layout
git commit -m "feat: add multi-root mind map canvas and layouts"
```

### Task 7: Build the MindNode-Inspired Application Shell

**Files:**

- Create: `src/app/shell/Toolbar.tsx`
- Create: `src/app/shell/ViewMenu.tsx`
- Create: `src/app/shell/Inspector.tsx`
- Create: `src/app/shell/StatusBar.tsx`
- Create: `src/app/shell/shell.css`
- Create: `src/features/inspector/StylePanel.tsx`
- Create: `src/features/inspector/NotesPanel.tsx`
- Create: `src/features/inspector/TagsTasksPanel.tsx`
- Create: `src/features/inspector/ThemePanel.tsx`
- Modify: `src/app/App.tsx`

**Step 1: Write interaction tests**

Verify inspector collapse, four inspector tabs, document title and dirty indicator, view menu, icon tooltips, and selected-node versus document-level inspector state.

**Step 2: Implement the fixed shell**

Use a top toolbar, full remaining canvas, and a responsive inspector with a stable width. Avoid a persistent left sidebar. Keep controls compact and use Lucide icons if that library is selected during implementation.

**Step 3: Implement system appearance handling**

The shell follows system light/dark mode. The canvas background and map colors come from the document theme.

**Step 4: Add 4 to 6 built-in themes**

Use a varied, restrained palette rather than a single-hue interface. Theme switching must preserve local overrides.

**Step 5: Verify visually**

Run the app and capture desktop screenshots at 1440x900 and 1920x1080. Confirm no overlap, clipped text, nested cards, or canvas obstruction.

**Step 6: Verify and commit**

Run:

```bash
pnpm test
pnpm build
git add src/app src/features/inspector
git commit -m "feat: add editor shell and inspector"
```

### Task 8: Implement Node Editing, Outline View, and Clipboard

**Files:**

- Create: `src/features/editor/NodeTextEditor.tsx`
- Create: `src/features/editor/keyboardCommands.ts`
- Create: `src/features/outline/OutlineView.tsx`
- Create: `src/features/outline/OutlineRow.tsx`
- Create: `src/features/clipboard/clipboard.ts`
- Create: `src/features/clipboard/__tests__/clipboard.test.ts`
- Create: `src/features/outline/__tests__/OutlineView.test.tsx`

**Step 1: Write failing behavior tests**

Cover Enter, Tab, Shift+Tab, directional navigation, Space folding, inline multiline editing, reordering, map/outline synchronization, Markdown clipboard output, and indented-text paste.

**Step 2: Implement one command path**

Canvas, outline, menus, and shortcuts must dispatch the same domain commands. Do not duplicate hierarchy mutation logic in components.

**Step 3: Implement the two independent views**

Switching views must retain selection where possible. Do not implement the deferred split view.

**Step 4: Implement clipboard MIME fallbacks**

Prefer an xxMind-specific structured MIME payload inside the app, then Markdown, then plain text. Regenerate IDs when pasting to avoid collisions.

**Step 5: Verify and commit**

Run:

```bash
pnpm vitest run src/features/editor src/features/outline src/features/clipboard
pnpm build
git add src/features/editor src/features/outline src/features/clipboard
git commit -m "feat: add keyboard editing outline and clipboard"
```

### Task 9: Add Relations, Summaries, Images, and Style Editing

**Files:**

- Create: `src/features/relations/AssociationEditor.tsx`
- Create: `src/features/relations/SummaryEditor.tsx`
- Create: `src/features/assets/imageImport.ts`
- Create: `src/features/assets/ImageNodeContent.tsx`
- Create: `src/features/styles/styleResolver.ts`
- Create: `src/features/styles/__tests__/styleResolver.test.ts`
- Create: `src/features/relations/__tests__/summaryGeometry.test.ts`

**Step 1: Write failing tests**

Test arbitrary summary member IDs, cross-root summaries, dynamic summary bounds, relation labels, theme inheritance, local overrides, multi-selection styling, embedded asset references, and all four image positions.

**Step 2: Implement relation tools**

Association and summary creation must enter the command history. Summary text is user-entered; do not call or reserve an AI API.

**Step 3: Implement image ingestion**

Accept paste, drop, and file picker input. Hash and copy bytes into document assets. Never persist the source absolute path.

**Step 4: Implement style resolution**

Resolve `built-in defaults -> document theme -> branch override -> node override`. Test that changing a theme leaves overridden properties unchanged.

**Step 5: Verify and commit**

Run focused tests, the full suite, and the build before committing.

## Phase 3: Metadata and Exchange

### Task 10: Add Notes, Tags, Tasks, Search, and Focus

**Files:**

- Create: `src/features/metadata/NotesEditor.tsx`
- Create: `src/features/metadata/TagEditor.tsx`
- Create: `src/features/metadata/TaskToggle.tsx`
- Create: `src/features/search/SearchPanel.tsx`
- Create: `src/features/search/searchIndex.ts`
- Create: `src/features/focus/focusState.ts`
- Create: `src/features/search/__tests__/searchIndex.test.ts`

**Step 1: Write search tests**

Cover title, link, Markdown note, summary text, tag, task state, replacement, hidden descendants, and automatic ancestor expansion.

**Step 2: Implement a document-local search index**

Build incrementally after document commands. Keep it in memory and out of `.xxmind`.

**Step 3: Implement focus and expansion controls**

Support current node, subtree, depth, and focused branch. Restore the previous fold state after leaving focus.

**Step 4: Verify and commit**

Run focused tests and then the full suite.

### Task 11: Build the Import Adapter Registry

**Files:**

- Create: `src/import/types.ts`
- Create: `src/import/registry.ts`
- Create: `src/import/report.ts`
- Create: `src/import/markdown/markdownImporter.ts`
- Create: `src/import/opml/opmlImporter.ts`
- Create: `src/import/freemind/freemindImporter.ts`
- Create: `src/import/fixtures/sample.md`
- Create: `src/import/fixtures/sample.opml`
- Create: `src/import/fixtures/sample.mm`
- Create: `src/import/__tests__/registry.test.ts`
- Create: `src/import/__tests__/importers.test.ts`

**Step 1: Define the adapter contract**

```ts
export interface ImportAdapter {
  id: string
  extensions: string[]
  detect(input: ImportInput): Promise<number>
  import(input: ImportInput): Promise<ImportResult>
}

export interface ImportResult {
  document: MindDocument
  warnings: ImportWarning[]
}
```

Detection must inspect content as well as extensions.

**Step 2: Write fixtures and failing tests**

Include malformed input, nested content, notes, links, folded nodes, unknown style data, and empty documents.

**Step 3: Implement Markdown, OPML, and FreeMind adapters**

Every adapter converts to the canonical model and returns explicit preservation and degradation warnings. Imported files always open as new dirty documents.

**Step 4: Add an import report dialog**

Show imported counts, downgraded features, ignored features, and fatal errors without exposing raw stack traces.

**Step 5: Verify and commit**

Run:

```bash
pnpm vitest run src/import
pnpm test
git add src/import
git commit -m "feat: add extensible document importers"
```

### Task 12: Implement Structured, Visual, and Offline HTML Exports

**Files:**

- Create: `src/export/types.ts`
- Create: `src/export/markdownExporter.ts`
- Create: `src/export/opmlExporter.ts`
- Create: `src/export/freemindExporter.ts`
- Create: `src/export/visualExporter.ts`
- Create: `src/export/html/model.ts`
- Create: `src/export/html/viewer/index.html`
- Create: `src/export/html/viewer/viewer.ts`
- Create: `src-tauri/src/export/html.rs`
- Create: `src/export/__tests__/exporters.test.ts`
- Create: `src/export/__tests__/htmlExport.test.ts`

**Step 1: Write round-trip and snapshot tests**

Test canonical document to Markdown/OPML/FreeMind, exported escaping, image references, relations degradation warnings, full-canvas versus selection, and HTML paths containing spaces or non-ASCII names.

**Step 2: Implement structured exporters**

Keep each exporter isolated behind a common interface. Emit warnings when a target format cannot represent associations, summaries, rich styles, or multiple roots exactly.

**Step 3: Implement PNG, SVG, and PDF export**

Support entire canvas or selection. Test transparent PNG/SVG and single-page versus paginated PDF behavior.

**Step 4: Implement the offline viewer**

Bundle local CSS and JavaScript. Support pan, zoom, fold, search, notes, and links. Do not use a CDN, remote font, analytics, editable state, or server requirement.

**Step 5: Implement safe folder output**

Prompt before replacing an existing destination. Write into a temporary directory and move it into place only after all required files succeed.

**Step 6: Verify offline behavior**

Open the generated `index.html` through a `file://` URL in Playwright. Disable network and verify the map still renders and interacts.

**Step 7: Verify and commit**

Run all tests and commit the export subsystem.

## Phase 4: Product Hardening

### Task 13: Add Internationalization and Accessibility

**Files:**

- Create: `src/i18n/index.ts`
- Create: `src/i18n/locales/zh-CN.json`
- Create: `src/i18n/locales/en-US.json`
- Create: `src/accessibility/announcer.ts`
- Create: `tests/e2e/accessibility.spec.ts`
- Modify: all user-facing React components

**Step 1: Add a test that fails on raw user-facing strings**

Keep document content and format identifiers out of translation logic.

**Step 2: Move UI strings into locale catalogs**

Default to system language and fall back to English.

**Step 3: Add accessibility semantics**

Label controls, preserve visible focus, announce structural edits, and make the outline view fully keyboard operable. Do not use color as the only task or selection indicator.

**Step 4: Run keyboard and automated checks**

Use Playwright to complete create, edit, move, fold, search, save, and export flows without a mouse.

**Step 5: Verify and commit**

Run unit tests, end-to-end tests, and the production build.

### Task 14: Enforce Performance Budgets

**Files:**

- Create: `src/testing/documentFactory.ts`
- Create: `tests/performance/layout.perf.test.ts`
- Create: `tests/performance/editor.perf.spec.ts`
- Modify: canvas and layout modules only where measurements justify changes

**Step 1: Generate deterministic test documents**

Create 100, 500, and 2,000-node fixtures with multiple roots, images, folded branches, associations, and summaries.

**Step 2: Record baseline timings**

Measure initial layout, subtree relayout, search indexing, and common command latency. Store thresholds appropriate for CI hardware with reasonable variance.

**Step 3: Optimize measured bottlenecks only**

Prefer memoized selectors, collapsed-subtree omission, stale worker result cancellation, and batched React updates. Do not add 10,000-node architecture without evidence.

**Step 4: Verify interaction stability**

Use screenshots and canvas bounds checks at 1440x900, 1920x1080, and a compact 1024x768 window. Confirm no toolbar, inspector, node, or menu overlap.

**Step 5: Commit**

Commit the fixtures, budgets, and justified optimizations.

### Task 15: Package and Verify the Desktop Releases

**Files:**

- Create: `scripts/verify-release.sh`
- Create: `docs/RELEASING.md`
- Create: `tests/e2e/document-lifecycle.spec.ts`
- Modify: `src-tauri/tauri.conf.json`
- Modify: platform capability and bundle configuration files generated by Tauri

**Step 1: Register the `.xxmind` file type**

Verify double-click open, drag-to-app open, and recent-document behavior. External `.md`, `.opml`, and `.mm` inputs must import into new dirty documents.

**Step 2: Add lifecycle end-to-end tests**

Cover new document, explicit save, dirty close choices, recovery, external conflict, import, export, reopen, and multiple application windows.

**Step 3: Configure packages**

Target macOS 13+, Windows 10 22H2/11, and Ubuntu 22.04 LTS+. Document macOS signing and notarization. Produce standard Windows and Linux installers without prematurely adding an update server.

**Step 4: Run the release gate**

Run:

```bash
pnpm test
pnpm test:e2e
pnpm build
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd .. && pnpm tauri build
```

Expected: every command succeeds, the application bundle is created, and release smoke tests pass.

**Step 5: Perform manual acceptance**

Walk through every criterion in `mindnode.md` section 15 on macOS. Repeat core open/edit/save/import/export flows on Windows and Linux before declaring a cross-platform release.

**Step 6: Commit**

```bash
git add scripts docs/RELEASING.md tests src-tauri
git commit -m "build: add cross-platform release verification"
```

## Deferred Adapter Preparation

Do not implement these during the initial plan. When the first release is stable, create separate plans for:

1. MindNode package and binary-plist importer using `/Users/miller/workplace/tron/erm/内控.mindnode` as an authorized local fixture source. Copy only sanitized, non-sensitive test fixtures into the repository.
2. XMind importer and a later decision on XMind export.
3. Offline Mermaid text preview and SVG/PNG export.
4. Historical versions, rotating recovery snapshots, and cross-session undo.
5. Custom theme libraries, auto-update, document encryption, AI, and third-party plugins.

## Final Verification Checklist

Before claiming the implementation complete:

1. Run every unit, Rust, end-to-end, accessibility, and performance test.
2. Confirm a normal edit never overwrites an existing file without explicit save.
3. Kill the application during editing and confirm recovery does not alter the source.
4. Open a deliberately malformed archive and confirm bounded, user-readable failure.
5. Export HTML, disconnect networking, and open `index.html` directly.
6. Import and export Markdown, OPML, and FreeMind fixtures.
7. Exercise multiple roots, all layouts, associations, summaries, images, outline editing, search, tags, and tasks.
8. Inspect desktop screenshots for overlap, clipping, blank canvas, and unintended palette dominance.
9. Build installable artifacts for all three target platforms.
