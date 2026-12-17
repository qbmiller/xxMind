import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useStore } from "zustand"
import {
  attachNodeImage,
  setNodeImageLayout,
} from "../domain/commands/assetCommands"
import { pasteClipboardContent } from "../domain/commands/clipboardCommands"
import {
  replaceDocumentText,
  setNodeNotes,
  setNodeTagsByNode,
  setNodeTasks,
} from "../domain/commands/metadataCommands"
import {
  editNodeText,
  setBranchDirection,
  setNodeFolded,
  setNodesFolded,
} from "../domain/commands/nodeCommands"
import {
  createAssociation,
  createSummaryWithNode,
} from "../domain/commands/relationCommands"
import {
  moveRootTopic,
  setRootLayout,
} from "../domain/commands/rootCommands"
import { setNodeStyle } from "../domain/commands/styleCommands"
import { setDocumentTheme } from "../domain/commands/themeCommands"
import {
  createMindDocument,
  createMindNode,
} from "../domain/document/factory"
import type {
  DocumentViewState,
  MindDocument,
  MindNode,
  SummaryDirection,
} from "../domain/document/types"
import {
  ExportDialog,
  type ExportRequest,
} from "../export/ExportDialog"
import { freemindExporter } from "../export/freemindExporter"
import {
  createHtmlExport,
  expandedDocumentForHtmlExport,
} from "../export/html/model"
import { markdownExporter } from "../export/markdownExporter"
import {
  exportFileName,
  saveNativeExportFile,
  saveNativeHtmlExport,
} from "../export/nativeExport"
import { opmlExporter } from "../export/opmlExporter"
import type {
  ExportWarning,
  StructuredExporter,
  VisualExportFormat,
} from "../export/types"
import { exportVisualDocument } from "../export/visualExporter"
import {
  importImageFile,
  nativeAssetObjectUrl,
} from "../features/assets/imageImport"
import { MindCanvas } from "../features/canvas/MindCanvas"
import {
  XXMIND_CLIPBOARD_MIME,
  createClipboardBundle,
  parseClipboardContent,
  writeClipboardBundle,
} from "../features/clipboard/clipboard"
import { resolveKeyboardAction } from "../features/editor/keyboardCommands"
import { FocusPanel } from "../features/focus/FocusPanel"
import {
  calculateNodeAutoWidth,
  layoutMindDocument,
} from "../features/layout/elkAdapter"
import {
  createFocusState,
  createFocusedDocument,
  depthFoldUpdates,
  foldSubtree,
  setExpandedDepth,
  setFocusNodeFolded,
  subtreeFoldUpdates,
  type FocusState,
} from "../features/focus/focusState"
import { OutlineView } from "../features/outline/OutlineView"
import { AssociationEditor } from "../features/relations/AssociationEditor"
import { SummaryEditor } from "../features/relations/SummaryEditor"
import { SearchPanel } from "../features/search/SearchPanel"
import {
  DocumentSearchIndex,
  expandAncestorsForResult,
} from "../features/search/searchIndex"
import { ImportReportDialog } from "../import/ImportReportDialog"
import {
  MAX_IMPORT_TEXT_BYTES,
  createDefaultImportRegistry,
} from "../import/registry"
import {
  createImportFailureReport,
  createImportSuccessReport,
  type ImportReport,
} from "../import/report"
import { ImportFailure } from "../import/types"
import type { NativeAsset } from "../io/nativeDocument"
import { createDocumentStore } from "../state/documentStore"
import { Inspector } from "./shell/Inspector"
import { StatusBar } from "./shell/StatusBar"
import { Toolbar } from "./shell/Toolbar"
import { ViewMenu } from "./shell/ViewMenu"
import "./shell/shell.css"

type ActiveRelationEditor = "association" | "summary" | null

const structuredExporters: Record<string, StructuredExporter> = {
  markdown: markdownExporter,
  opml: opmlExporter,
  freemind: freemindExporter,
}

export function App() {
  const store = useMemo(
    () =>
      createDocumentStore(
        createMindDocument({
          documentId: crypto.randomUUID(),
          rootId: crypto.randomUUID(),
        }),
      ),
    [],
  )
  const document = useStore(store, (state) => state.document)
  const isDirty = useStore(store, (state) => state.isDirty)
  const canUndo = useStore(store, (state) => state.canUndo)
  const canRedo = useStore(store, (state) => state.canRedo)
  const importRegistry = useMemo(createDefaultImportRegistry, [])
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [viewMenuOpen, setViewMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [focusPanelOpen, setFocusPanelOpen] = useState(false)
  const [focusState, setFocusState] = useState<FocusState | null>(null)
  const [revealedNodeId, setRevealedNodeId] = useState<string | null>(
    null,
  )
  const [centerRequest, setCenterRequest] = useState<{
    nodeId: string
    requestId: number
  }>()
  const [editRequest, setEditRequest] = useState<{
    nodeId: string
    requestId: number
  }>()
  const [viewMode, setViewMode] = useState<DocumentViewState["mode"]>(
    document.view.mode,
  )
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([])
  const [activeRelationEditor, setActiveRelationEditor] =
    useState<ActiveRelationEditor>(null)
  const [importReport, setImportReport] = useState<ImportReport | null>(
    null,
  )
  const [exportOpen, setExportOpen] = useState(false)
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({})
  const assetUrlsRef = useRef<Record<string, string>>({})
  const nativeAssetsRef = useRef<Record<string, NativeAsset>>({})
  const imageInputRef = useRef<HTMLInputElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)
  const importRequestIdRef = useRef(0)
  const centerRequestId = useRef(0)
  const editRequestId = useRef(0)
  const searchIndex = useMemo(
    () => new DocumentSearchIndex(document),
    [],
  )
  const revealedDocument = useMemo(
    () =>
      revealedNodeId
        ? expandAncestorsForResult(document, revealedNodeId)
        : document,
    [document, revealedNodeId],
  )
  const displayDocument = useMemo(
    () => createFocusedDocument(revealedDocument, focusState),
    [focusState, revealedDocument],
  )
  const focusControlNodeId =
    selectedNodeIds[0] ?? focusState?.focusedNodeId
  const focusControlNode = focusControlNodeId
    ? document.nodes[focusControlNodeId]
    : undefined
  const handleSelectionChange = useCallback((nodeIds: string[]) => {
    setSelectedNodeIds((current) =>
      equalNodeIds(current, nodeIds) ? current : nodeIds,
    )
  }, [])
  const toggleBranch = useCallback((nodeId: string) => {
    const folded = !displayDocument.nodes[nodeId]?.folded
    setRevealedNodeId(null)
    setEditRequest(undefined)
    handleSelectionChange([nodeId])
    if (focusState) {
      setFocusState(setFocusNodeFolded(focusState, nodeId, folded))
    } else {
      store.getState().execute(setNodeFolded(nodeId, folded))
    }
  }, [displayDocument, focusState, handleSelectionChange, store])

  const createChildFromEditor = useCallback(
    (nodeId: string) => {
      const action = resolveKeyboardAction(document, nodeId, { key: "Tab" })
      if (!action.handled) {
        return
      }
      if (focusState?.foldedByNodeId[nodeId]) {
        setFocusState(setFocusNodeFolded(focusState, nodeId, false))
      }
      if (action.command) {
        store.getState().execute(action.command)
      }
      if (action.selectNodeId) {
        handleSelectionChange([action.selectNodeId])
      }
      if (action.startEditing && action.selectNodeId) {
        editRequestId.current += 1
        setEditRequest({
          nodeId: action.selectNodeId,
          requestId: editRequestId.current,
        })
      }
    },
    [document, focusState, handleSelectionChange, store],
  )
  const importDocumentFile = useCallback(
    async (file: File) => {
      const stateAtStart = store.getState()
      if (
        stateAtStart.isDirty &&
        !window.confirm(
          "当前导图有未保存的修改。继续导入将放弃这些修改，是否继续？",
        )
      ) {
        return
      }
      const documentAtStart = stateAtStart.document
      importRequestIdRef.current += 1
      const requestId = importRequestIdRef.current
      setImportReport(null)
      try {
        if (file.size > MAX_IMPORT_TEXT_BYTES) {
          throw new ImportFailure(
            "input-too-large",
            "文件超过 8 MB 的文本导入限制。",
          )
        }
        const text = await file.text()
        if (requestId !== importRequestIdRef.current) {
          return
        }
        const selected = await importRegistry.import({
          fileName: file.name,
          text,
          mediaType: file.type || undefined,
        })
        if (requestId !== importRequestIdRef.current) {
          return
        }
        const currentState = store.getState()
        if (
          currentState.document !== documentAtStart &&
          currentState.isDirty &&
          !window.confirm(
            "导入期间当前导图产生了未保存的修改。继续导入将放弃这些修改，是否继续？",
          )
        ) {
          return
        }

        for (const url of Object.values(assetUrlsRef.current)) {
          URL.revokeObjectURL(url)
        }
        assetUrlsRef.current = {}
        nativeAssetsRef.current = {}
        setAssetUrls({})
        setSelectedNodeIds([])
        setActiveRelationEditor(null)
        setFocusState(null)
        setFocusPanelOpen(false)
        setSearchOpen(false)
        setRevealedNodeId(null)
        setCenterRequest(undefined)
        setViewMenuOpen(false)
        setViewMode(selected.result.document.view.mode)
        store
          .getState()
          .loadImportedDocument(selected.result.document)
        setImportReport(
          createImportSuccessReport(
            selected.adapter.label,
            selected.result,
          ),
        )
      } catch (error) {
        if (requestId === importRequestIdRef.current) {
          setImportReport(createImportFailureReport(error))
        }
      }
    },
    [importRegistry, store],
  )
  const exportDocument = useCallback(
    async (request: ExportRequest): Promise<ExportWarning[] | null> => {
      const structuredExporter = structuredExporters[request.format]
      if (structuredExporter) {
        const result = await structuredExporter.export({
          document,
          assets: structuredAssetBytes(nativeAssetsRef.current),
        })
        const saved = await saveNativeExportFile({
          title: `导出 ${structuredExporter.label}`,
          defaultPath: exportFileName(
            document.title,
            result.fileExtension,
          ),
          extension: result.fileExtension,
          mediaType: result.mediaType,
          bytes: new TextEncoder().encode(result.content),
          attachments: result.attachments,
        })
        return saved ? result.warnings : null
      }
      if (request.format === "html") {
        const layout = await layoutMindDocument(
          expandedDocumentForHtmlExport(document),
        )
        const result = createHtmlExport(
          document,
          layout,
          nativeAssetsRef.current,
        )
        const saved = await saveNativeHtmlExport(
          exportFileName(document.title, ""),
          result.files,
        )
        return saved ? result.warnings : null
      }
      if (!isVisualExportFormat(request.format)) {
        throw new Error("不支持的导出格式。")
      }
      const result = await exportVisualDocument(
        document,
        {
          format: request.format,
          scope: request.scope,
          selectedNodeIds,
          transparent: request.transparent,
          pdfPageMode: request.pdfPageMode,
        },
        {
          assetDataUrls: embeddedAssetDataUrls(
            document,
            nativeAssetsRef.current,
          ),
        },
      )
      const bytes =
        typeof result.data === "string"
          ? new TextEncoder().encode(result.data)
          : result.data
      const saved = await saveNativeExportFile({
        title: `导出 ${request.format.toUpperCase()}`,
        defaultPath: exportFileName(
          document.title,
          result.fileExtension,
        ),
        extension: result.fileExtension,
        mediaType: result.mediaType,
        bytes,
      })
      return saved ? result.warnings : null
    },
    [document, selectedNodeIds],
  )
  const attachImageFiles = useCallback(
    async (files: File[]) => {
      const targetNodeId = selectedNodeIds[0]
      const file = files.find((candidate) =>
        candidate.type.startsWith("image/"),
      )
      if (!targetNodeId || selectedNodeIds.length !== 1 || !file) {
        return
      }
      const imported = await importImageFile(file)
      nativeAssetsRef.current[imported.asset.id] = imported.nativeAsset
      let imageUrl = assetUrlsRef.current[imported.asset.id]
      if (!imageUrl) {
        imageUrl = nativeAssetObjectUrl(imported.asset, imported.nativeAsset)
        assetUrlsRef.current[imported.asset.id] = imageUrl
        setAssetUrls({ ...assetUrlsRef.current })
      }
      store.getState().execute(
        attachNodeImage(
          targetNodeId,
          imported.asset,
          {
            assetId: imported.asset.id,
            position: "top",
            width: 180,
          },
        ),
      )
    },
    [selectedNodeIds, store],
  )
  const pasteContent = useCallback(
    (content: {
      structured?: string
      markdown?: string
      plainText?: string
    }) => {
      const targetNodeId =
        selectedNodeIds[0] ?? document.roots[0]?.nodeId
      if (!targetNodeId) {
        return
      }
      const pasted = parseClipboardContent(content, targetNodeId)
      if (pasted.nodes.length === 0) {
        return
      }
      store
        .getState()
        .execute(
          pasteClipboardContent(
            pasted.nodes,
            pasted.associations,
            pasted.summaries,
          ),
        )
      handleSelectionChange(
        pasted.nodes
          .filter((node) => node.parentId === targetNodeId)
          .map((node) => node.id),
      )
    },
    [document.roots, handleSelectionChange, selectedNodeIds, store],
  )

  useEffect(() => {
    searchIndex.update(document)
  }, [document, searchIndex])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const modifier = event.metaKey || event.ctrlKey
      if (modifier && event.key.toLowerCase() === "f") {
        event.preventDefault()
        setSearchOpen(true)
        setFocusPanelOpen(false)
        return
      }
      if (isTextEntryTarget(event.target)) {
        return
      }
      if (modifier && event.key.toLowerCase() === "z") {
        event.preventDefault()
        if (event.shiftKey) {
          store.getState().redo()
        } else {
          store.getState().undo()
        }
        return
      }
      if (modifier && event.key.toLowerCase() === "c") {
        if (selectedNodeIds.length === 0) {
          return
        }
        event.preventDefault()
        void writeClipboardBundle(
          createClipboardBundle(document, selectedNodeIds),
        ).catch(() => undefined)
        return
      }
      if (modifier || selectedNodeIds.length !== 1) {
        return
      }
      if (isCommandControlTarget(event.target)) {
        return
      }

      if (event.key === "Tab" && !event.shiftKey) {
        event.preventDefault()
        createChildFromEditor(selectedNodeIds[0])
        return
      }
      if (event.key === " " || event.key === "Space") {
        event.preventDefault()
        toggleBranch(selectedNodeIds[0])
        return
      }
      const action = resolveKeyboardAction(
        document,
        selectedNodeIds[0],
        event,
      )
      if (!action.handled) {
        return
      }
      event.preventDefault()
      if (action.command) {
        store.getState().execute(action.command)
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        setEditRequest(undefined)
      }
      if (action.selectNodeId) {
        handleSelectionChange([action.selectNodeId])
      }
      if (action.startEditing && action.selectNodeId) {
        editRequestId.current += 1
        setEditRequest({
          nodeId: action.selectNodeId,
          requestId: editRequestId.current,
        })
      }
    }
    const handlePaste = (event: ClipboardEvent) => {
      if (isTextEntryTarget(event.target) || !event.clipboardData) {
        return
      }
      const files = Array.from(event.clipboardData.files).filter((file) =>
        file.type.startsWith("image/"),
      )
      if (files.length > 0) {
        event.preventDefault()
        void attachImageFiles(files).catch(() => undefined)
        return
      }
      const structured = event.clipboardData.getData(
        XXMIND_CLIPBOARD_MIME,
      )
      const markdown = event.clipboardData.getData("text/markdown")
      const plainText = event.clipboardData.getData("text/plain")
      if (structured || markdown || plainText) {
        event.preventDefault()
        pasteContent({ structured, markdown, plainText })
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    window.addEventListener("paste", handlePaste)
    return () => {
      window.removeEventListener("keydown", handleKeyDown)
      window.removeEventListener("paste", handlePaste)
    }
  }, [
    attachImageFiles,
    createChildFromEditor,
    toggleBranch,
    document,
    handleSelectionChange,
    pasteContent,
    selectedNodeIds,
    store,
  ])

  useEffect(
    () => () => {
      for (const url of Object.values(assetUrlsRef.current)) {
        URL.revokeObjectURL(url)
      }
    },
    [],
  )

  return (
    <main className="app-shell">
      <Toolbar
        documentTitle={document.title}
        isDirty={isDirty}
        inspectorOpen={inspectorOpen}
        viewMenuOpen={viewMenuOpen}
        canUndo={canUndo}
        canRedo={canRedo}
        canCreateAssociation={selectedNodeIds.length === 2}
        canCreateSummary={selectedNodeIds.length > 0}
        canAttachImage={selectedNodeIds.length === 1}
        searchOpen={searchOpen}
        focusOpen={focusPanelOpen || focusState !== null}
        onInspectorToggle={() => setInspectorOpen((open) => !open)}
        onViewMenuToggle={() => setViewMenuOpen((open) => !open)}
        onUndo={() => store.getState().undo()}
        onRedo={() => store.getState().redo()}
        onAssociation={() => setActiveRelationEditor("association")}
        onSummary={() => setActiveRelationEditor("summary")}
        onImage={() => imageInputRef.current?.click()}
        onImport={() => importInputRef.current?.click()}
        onExport={() => setExportOpen(true)}
        onSearch={() => {
          setSearchOpen((open) => !open)
          setFocusPanelOpen(false)
        }}
        onFocus={() => {
          setFocusPanelOpen((open) => !open)
          setSearchOpen(false)
        }}
      />
      <input
        ref={importInputRef}
        className="sr-only"
        type="file"
        accept=".md,.markdown,.opml,.mm,text/markdown,application/xml,text/xml"
        aria-label="选择要导入的文档"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) {
            void importDocumentFile(file)
          }
          event.target.value = ""
        }}
      />
      <input
        ref={imageInputRef}
        className="sr-only"
        type="file"
        accept="image/*"
        aria-label="选择图片文件"
        onChange={(event) => {
          void attachImageFiles(Array.from(event.target.files ?? [])).catch(
            () => undefined,
          )
          event.target.value = ""
        }}
      />
      <section
        className={[
          "workspace",
          inspectorOpen ? "" : "workspace--inspector-closed",
        ]
          .filter(Boolean)
          .join(" ")}
        aria-label="思维导图编辑区"
      >
        {viewMenuOpen ? (
          <ViewMenu
            mode={viewMode}
            onModeChange={(mode) => {
              setViewMode(mode)
              setViewMenuOpen(false)
            }}
          />
        ) : null}
        {searchOpen ? (
          <SearchPanel
            document={document}
            index={searchIndex}
            onClose={() => {
              setSearchOpen(false)
              setRevealedNodeId(null)
            }}
            onSelectResult={(nodeId) => {
              setFocusState(null)
              setRevealedNodeId(nodeId)
              handleSelectionChange([nodeId])
              centerRequestId.current += 1
              setCenterRequest({
                nodeId,
                requestId: centerRequestId.current,
              })
            }}
            onReplace={(query, replacement, nodeIds) => {
              store
                .getState()
                .execute(
                  replaceDocumentText(query, replacement, nodeIds),
                )
            }}
          />
        ) : null}
        {focusPanelOpen ? (
          <FocusPanel
            selectedNodeLabel={focusControlNode?.text.plainText}
            currentFolded={
              focusControlNodeId
                ? (focusState?.foldedByNodeId[focusControlNodeId] ??
                  focusControlNode?.folded ??
                  false)
                : false
            }
            focusActive={focusState !== null}
            onClose={() => setFocusPanelOpen(false)}
            onToggleCurrent={() => {
              if (!focusControlNodeId || !focusControlNode) {
                return
              }
              toggleBranch(focusControlNodeId)
            }}
            onSetSubtree={(folded) => {
              if (!focusControlNodeId) {
                return
              }
              if (focusState) {
                setFocusState(
                  foldSubtree(
                    document,
                    focusState,
                    focusControlNodeId,
                    folded,
                  ),
                )
              } else {
                store
                  .getState()
                  .execute(
                    setNodesFolded(
                      subtreeFoldUpdates(
                        document,
                        focusControlNodeId,
                        folded,
                      ),
                    ),
                  )
              }
            }}
            onSetDepth={(depth) => {
              if (!focusControlNodeId) {
                return
              }
              if (focusState) {
                setFocusState(
                  setExpandedDepth(
                    document,
                    focusState,
                    focusControlNodeId,
                    depth,
                  ),
                )
              } else {
                store
                  .getState()
                  .execute(
                    setNodesFolded(
                      depthFoldUpdates(
                        document,
                        focusControlNodeId,
                        depth,
                      ),
                    ),
                  )
              }
            }}
            onToggleBranchFocus={() => {
              if (focusState) {
                setFocusState(null)
                return
              }
              if (focusControlNodeId) {
                setRevealedNodeId(null)
                setFocusState(
                  createFocusState(document, focusControlNodeId),
                )
              }
            }}
          />
        ) : null}
        {viewMode === "mindmap" ? (
          <MindCanvas
            document={displayDocument}
            assetUrls={assetUrls}
            centerRequest={centerRequest}
            editRequest={editRequest}
            selectedNodeIds={selectedNodeIds}
            onSelectionChange={handleSelectionChange}
            onImageFiles={(files) => {
              void attachImageFiles(files).catch(() => undefined)
            }}
            onNodeTextEdit={(nodeId, value) => {
              setEditRequest((current) => current?.nodeId === nodeId ? undefined : current)
              if (store.getState().document.nodes[nodeId]?.text.plainText !== value) {
                store.getState().execute(editNodeText(nodeId, value))
              }
            }}
            onNodeEditStart={(nodeId) => {
              editRequestId.current += 1
              setEditRequest({
                nodeId,
                requestId: editRequestId.current,
              })
            }}
            onNodeToggleFold={toggleBranch}
            onNodeCreateChild={createChildFromEditor}
            onNodeWidthChange={(nodeId, width) => {
              store.getState().execute(
                setNodeStyle([nodeId], { width, wrapText: true }),
              )
            }}
            onNodeAutoWidth={(nodeId) => {
              const node = document.nodes[nodeId]
              if (!node) {
                return
              }
              store.getState().execute(
                setNodeStyle([nodeId], {
                  width: calculateNodeAutoWidth(
                    node,
                    document.roots.some((root) => root.nodeId === nodeId),
                  ),
                  wrapText: false,
                }),
              )
            }}
            onRootMove={(rootId, position) => {
              store.getState().execute(moveRootTopic(rootId, position))
            }}
            onBranchDirectionChange={(nodeId, direction) => {
              store.getState().execute(setBranchDirection(nodeId, direction))
            }}
          />
        ) : (
          <OutlineView
            document={displayDocument}
            selectedNodeIds={selectedNodeIds}
            onSelectionChange={handleSelectionChange}
            onCommand={(command) => store.getState().execute(command)}
          />
        )}
        {inspectorOpen ? (
          <Inspector
            document={document}
            selectedNodeIds={selectedNodeIds}
            onThemeChange={(theme) =>
              store.getState().execute(setDocumentTheme(theme))
            }
            onStyleChange={(patch) => {
              if (selectedNodeIds.length > 0) {
                store
                  .getState()
                  .execute(setNodeStyle(selectedNodeIds, patch))
              }
            }}
            onImageChange={(patch) => {
              if (selectedNodeIds.length === 1) {
                store
                  .getState()
                  .execute(setNodeImageLayout(selectedNodeIds, patch))
              }
            }}
            onRootLayoutChange={(rootId, layout) =>
              store.getState().execute(setRootLayout(rootId, layout))
            }
            onNotesChange={(nodeId, notesMarkdown) =>
              store
                .getState()
                .execute(setNodeNotes(nodeId, notesMarkdown))
            }
            onTagsChange={(tagsByNodeId) =>
              store
                .getState()
                .execute(setNodeTagsByNode(tagsByNodeId))
            }
            onTaskChange={(nodeIds, task) =>
              store
                .getState()
                .execute(setNodeTasks(nodeIds, task))
            }
          />
        ) : null}
        <StatusBar
          mode={viewMode}
          selectedCount={selectedNodeIds.length}
          nodeCount={Object.keys(displayDocument.nodes).length}
        />
      </section>
      {activeRelationEditor === "association" &&
      selectedNodeIds.length === 2 ? (
        <div className="relation-dialog-backdrop">
          <div
            className="relation-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="创建关联"
          >
            <AssociationEditor
              sourceLabel={document.nodes[selectedNodeIds[0]].text.plainText}
              targetLabel={document.nodes[selectedNodeIds[1]].text.plainText}
              onCancel={() => setActiveRelationEditor(null)}
              onCreate={(label) => {
                store.getState().execute(
                  createAssociation({
                    id: crypto.randomUUID(),
                    sourceNodeId: selectedNodeIds[0],
                    targetNodeId: selectedNodeIds[1],
                    label,
                    style: { endArrow: "arrow" },
                  }),
                )
                setActiveRelationEditor(null)
              }}
            />
          </div>
        </div>
      ) : null}
      {activeRelationEditor === "summary" &&
      selectedNodeIds.length > 0 ? (
        <div className="relation-dialog-backdrop">
          <div
            className="relation-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="创建总结"
          >
            <SummaryEditor
              memberCount={selectedNodeIds.length}
              onCancel={() => setActiveRelationEditor(null)}
              onCreate={({ text, direction }) => {
                const nodeId = crypto.randomUUID()
                store.getState().execute(
                  createSummaryWithNode(
                    createMindNode({
                      id: nodeId,
                      order: document.roots.length,
                      text,
                    }),
                    {
                      nodeId,
                      position: summaryPosition(
                        document,
                        selectedNodeIds,
                        direction,
                      ),
                      layout: "right",
                    },
                    {
                      id: crypto.randomUUID(),
                      memberNodeIds: selectedNodeIds,
                      summaryNodeId: nodeId,
                      direction,
                      style: {},
                    },
                  ),
                )
                handleSelectionChange([nodeId])
                setActiveRelationEditor(null)
              }}
            />
          </div>
        </div>
      ) : null}
      {importReport ? (
        <ImportReportDialog
          report={importReport}
          onClose={() => setImportReport(null)}
        />
      ) : null}
      {exportOpen ? (
        <ExportDialog
          selectedNodeCount={selectedNodeIds.length}
          onClose={() => setExportOpen(false)}
          onExport={exportDocument}
        />
      ) : null}
    </main>
  )
}

function isVisualExportFormat(
  format: ExportRequest["format"],
): format is VisualExportFormat {
  return format === "svg" || format === "png" || format === "pdf"
}

function embeddedAssetDataUrls(
  document: MindDocument,
  assets: Record<string, NativeAsset>,
): Record<string, string> {
  const urls: Record<string, string> = {}
  for (const [assetId, asset] of Object.entries(document.assets)) {
    const nativeAsset = assets[assetId]
    if (!nativeAsset) {
      continue
    }
    let binary = ""
    const bytes = new Uint8Array(nativeAsset.bytes)
    for (let offset = 0; offset < bytes.length; offset += 32_768) {
      binary += String.fromCharCode(
        ...bytes.subarray(offset, offset + 32_768),
      )
    }
    urls[assetId] = `data:${asset.mediaType};base64,${btoa(binary)}`
  }
  return urls
}

function structuredAssetBytes(
  assets: Record<string, NativeAsset>,
): Record<string, Uint8Array> {
  return Object.fromEntries(
    Object.entries(assets).map(([assetId, asset]) => [
      assetId,
      new Uint8Array(asset.bytes),
    ]),
  )
}

function summaryPosition(
  document: MindDocument,
  memberNodeIds: string[],
  direction: SummaryDirection,
): { x: number; y: number } {
  const rootPositions = document.roots
    .filter((root) =>
      memberNodeIds.some(
        (nodeId) => rootForNode(document, nodeId) === root.nodeId,
      ),
    )
    .map((root) => root.position)
  const positions =
    rootPositions.length > 0
      ? rootPositions
      : document.roots.map((root) => root.position)
  const center = positions.reduce(
    (value, position) => ({
      x: value.x + position.x / positions.length,
      y: value.y + position.y / positions.length,
    }),
    { x: 0, y: 0 },
  )
  const offset = {
    left: { x: -360, y: 0 },
    right: { x: 360, y: 0 },
    top: { x: 0, y: -220 },
    bottom: { x: 0, y: 220 },
  }[direction]
  return { x: center.x + offset.x, y: center.y + offset.y }
}

function rootForNode(document: MindDocument, nodeId: string): string | null {
  let currentId: string | null = nodeId
  while (currentId) {
    const node: MindNode | undefined = document.nodes[currentId]
    if (!node) {
      return null
    }
    if (node.parentId === null) {
      return node.id
    }
    currentId = node.parentId
  }
  return null
}

function equalNodeIds(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((nodeId, index) => nodeId === right[index])
  )
}

function isTextEntryTarget(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement && target.hasAttribute("data-standby")) {
    return false
  }
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

function isCommandControlTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest("button, a, [role='menuitem'], [role='tab'], [role='radio']") !==
      null
  )
}
