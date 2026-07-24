# xxMind 桌面端实现计划

> **给 Codex：** 必需子技能：使用 `executing-plans` 按任务逐项执行本计划。

**目标：** 构建一个本地优先、跨平台的思维导图桌面应用，具备可靠的原生文件、受 MindNode 启发的编辑体验、可扩展导入器以及离线导出能力。

**架构：** 将规范文档模型和编辑命令保留在 TypeScript 中，使 React 编辑器、大纲视图、撤销历史、导入报告和 HTML 查看器共享同一套语义。将文件系统访问、原子 ZIP 持久化、恢复文件、原生对话框、文件关联以及安全敏感的归档处理封装在小型 Rust/Tauri 边界后。将布局、导入器、导出器和持久化都视为围绕规范模型的适配器。

**技术栈：** Tauri 2、Rust、React、TypeScript、Vite、`@xyflow/react`、ELK.js、Zustand、Zod、Vitest、React Testing Library、Playwright、i18next。

---

## 交付策略

按纵向增量实现。每个任务结束时，应用必须能够构建，并且所有现有测试必须通过。执行本计划时，不要开始延期的 MindNode、XMind、Mermaid、AI、云同步、加密、自动更新或插件工作。

当前目录仅包含产品规格，还不是 Git 仓库。任务 1 会创建应用骨架并初始化版本控制，然后再使用面向提交的步骤。

## 阶段 0：基础

### 任务 1：搭建 Tauri 应用

**文件：**

- 创建：`package.json`
- 创建：`pnpm-lock.yaml`
- 创建：`vite.config.ts`
- 创建：`tsconfig.json`
- 创建：`index.html`
- 创建：`src/main.tsx`
- 创建：`src/app/App.tsx`
- 创建：`src/app/app.css`
- 创建：`src-tauri/Cargo.toml`
- 创建：`src-tauri/src/main.rs`
- 创建：`src-tauri/src/lib.rs`
- 创建：`src-tauri/tauri.conf.json`
- 创建：`.gitignore`

**步骤 1：初始化 React/Tauri 骨架**

使用 Tauri 2 React TypeScript 模板，将产品名称设置为 `xxMind`，标识符设置为 `com.xxmind.app`。

**步骤 2：安装基础依赖**

运行：

```bash
pnpm add @xyflow/react elkjs zustand zod i18next react-i18next
pnpm add -D vitest @testing-library/react @testing-library/user-event jsdom playwright typescript
```

预期：依赖安装成功，并创建 `pnpm-lock.yaml`。

**步骤 3：添加标准脚本**

`package.json` 必须暴露：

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

**步骤 4：验证前后两部分都能编译**

运行：

```bash
pnpm build
cd src-tauri && cargo test
```

预期：Vite 构建成功，Rust 报告零个失败测试。

**步骤 5：初始化版本控制并提交**

运行：

```bash
git init
git add .
git commit -m "chore: scaffold xxMind desktop application"
```

### 任务 2：定义规范文档模型

**文件：**

- 创建：`src/domain/document/types.ts`
- 创建：`src/domain/document/schema.ts`
- 创建：`src/domain/document/factory.ts`
- 创建：`src/domain/document/invariants.ts`
- 创建：`src/domain/document/__tests__/schema.test.ts`
- 创建：`src/domain/document/__tests__/invariants.test.ts`

**步骤 1：编写失败的 schema 测试**

覆盖：

- 包含一个根主题的新文档
- 具有独立位置和布局的多个根
- 子节点排序
- 稳定的资源引用
- 关联关系
- 带任意 `memberNodeIds` 的概要
- 清晰拒绝未知 schema 版本

**步骤 2：运行聚焦测试**

运行：

```bash
pnpm vitest run src/domain/document/__tests__
```

预期：失败，因为 schema 和工厂尚不存在。

**步骤 3：实现最小版本化模型**

从这个公开形状开始，只通过测试进行细化：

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

在实际可行处使用品牌类型或强约束 ID。持久化数据中不要包含 React Flow 和 ELK 专用类型。

**步骤 4：实现不变量检查**

校验唯一 ID、存在的父节点、无环层级、有效排序、有效关系引用和资源引用。

**步骤 5：验证并提交**

运行：

```bash
pnpm vitest run src/domain/document/__tests__
pnpm build
git add src/domain
git commit -m "feat: define versioned mind document model"
```

预期：所有测试和构建都通过。

### 任务 3：构建命令与撤销系统

**文件：**

- 创建：`src/domain/commands/command.ts`
- 创建：`src/domain/commands/history.ts`
- 创建：`src/domain/commands/nodeCommands.ts`
- 创建：`src/domain/commands/relationCommands.ts`
- 创建：`src/domain/commands/styleCommands.ts`
- 创建：`src/domain/commands/__tests__/history.test.ts`
- 创建：`src/state/documentStore.ts`

**步骤 1：编写失败的命令历史测试**

测试创建同级节点、创建子节点、删除子树、重新指定父节点、重新排序、编辑文本、设置样式、创建关联、创建概要、撤销、重做，以及新命令后的重做失效。

**步骤 2：证明测试失败**

运行：

```bash
pnpm vitest run src/domain/commands/__tests__/history.test.ts
```

预期：失败，因为命令历史缺失。

**步骤 3：实现可序列化文档命令**

命令必须更新规范文档，且不依赖 React 组件。任何文档命令执行后都要将 store 标记为 dirty。仅视图相关的选择和缩放变化不得标记为 dirty。

**步骤 4：添加 Zustand 集成**

暴露 `execute`、`undo`、`redo`、`canUndo`、`canRedo`、`isDirty` 和 `markSaved`。历史仅保存在内存中。

**步骤 5：验证并提交**

运行：

```bash
pnpm vitest run src/domain/commands
pnpm build
git add src/domain/commands src/state/documentStore.ts
git commit -m "feat: add undoable document command system"
```

## 阶段 1：可靠的本地文档

### 任务 4：实现 `.xxmind` 容器

**文件：**

- 创建：`src-tauri/src/document/mod.rs`
- 创建：`src-tauri/src/document/manifest.rs`
- 创建：`src-tauri/src/document/archive.rs`
- 创建：`src-tauri/src/document/migrations.rs`
- 创建：`src-tauri/src/document/tests.rs`
- 修改：`src-tauri/Cargo.toml`
- 修改：`src-tauri/src/lib.rs`
- 创建：`src/io/nativeDocument.ts`

**步骤 1：添加 Rust 依赖**

添加范围收窄的 crate，用于 Serde JSON、ZIP 归档、UUID、临时文件、哈希和结构化错误。禁用不必要的默认特性。

**步骤 2：编写失败的 Rust 测试**

覆盖往返保存/打开、多个资源、manifest 版本、损坏的 ZIP、缺失文档数据、路径穿越、过多条目、过大展开尺寸，以及不支持的未来版本。

**步骤 3：运行测试并确认失败**

运行：

```bash
cd src-tauri && cargo test document
```

预期：失败，因为归档函数尚不存在。

**步骤 4：实现有边界的归档读取和原子写入**

写入同级临时文件，flush 后再原子替换目标。绝不将资源路径写到 `assets/` 之外。向 TypeScript 返回结构化错误码。

**步骤 5：添加 Tauri 命令和 TypeScript 包装器**

只暴露类型化的 `open_document` 和 `save_document` 命令。发送到 Rust 前以及打开后，都用 Zod 校验 TypeScript 文档。

**步骤 6：验证并提交**

运行：

```bash
cd src-tauri && cargo test
cd .. && pnpm test && pnpm build
git add src-tauri src/io/nativeDocument.ts
git commit -m "feat: add secure xxmind document persistence"
```

### 任务 5：实现显式保存、冲突检测和恢复

**文件：**

- 创建：`src-tauri/src/recovery/mod.rs`
- 创建：`src-tauri/src/recovery/tests.rs`
- 创建：`src/io/recovery.ts`
- 创建：`src/app/useDocumentLifecycle.ts`
- 创建：`src/app/__tests__/documentLifecycle.test.tsx`
- 修改：`src-tauri/src/lib.rs`

**步骤 1：编写失败的生命周期测试**

测试这些精确行为：

- 编辑已打开文档不会覆盖它
- `Cmd/Ctrl+S` 会保存并清除 dirty 状态
- 关闭 dirty 窗口时提供“保存”“不保存”和“取消”
- “不保存”使原始字节保持不变
- “取消”保持窗口打开
- 恢复文件永远不会替换源文档
- 正常保存和有意丢弃会移除恢复数据
- 外部修改会阻止静默覆盖

**步骤 2：运行测试**

运行：

```bash
pnpm vitest run src/app/__tests__/documentLifecycle.test.tsx
cd src-tauri && cargo test recovery
```

预期：在生命周期 hook 和恢复命令存在前失败。

**步骤 3：实现恢复快照**

将写入防抖到专用的应用恢复目录。存储源路径、源指纹、恢复时间戳和文档负载。每个打开的文档保留一个恢复文件。

**步骤 4：实现显式保存语义**

普通编辑不要调用 `save_document`，只使用恢复写入器。显式保存前，将存储的源指纹与当前磁盘指纹比较。

**步骤 5：添加启动恢复发现**

仅在异常终止后提供恢复。打开恢复会创建 dirty 文档，直到用户显式保存前都不会覆盖其源文件。

**步骤 6：验证并提交**

运行所有 Rust 和前端测试，然后提交：

```bash
pnpm test
cd src-tauri && cargo test
cd .. && git add src/app src/io src-tauri/src/recovery
git commit -m "feat: add explicit save and isolated crash recovery"
```

## 阶段 2：核心编辑器

### 任务 6：构建画布和布局适配器

**文件：**

- 创建：`src/features/canvas/MindCanvas.tsx`
- 创建：`src/features/canvas/MindNodeView.tsx`
- 创建：`src/features/canvas/AssociationEdge.tsx`
- 创建：`src/features/canvas/SummaryEdge.tsx`
- 创建：`src/features/layout/types.ts`
- 创建：`src/features/layout/elkAdapter.ts`
- 创建：`src/features/layout/layout.worker.ts`
- 创建：`src/features/layout/__tests__/elkAdapter.test.ts`
- 创建：`src/features/canvas/__tests__/MindCanvas.test.tsx`

**步骤 1：编写布局契约测试**

测试右侧、左侧和平衡布局；多个自由定位根；稳定的同级顺序；折叠的后代；以及移动根节点时移动其完整子树。

**步骤 2：实现布局适配器**

将 ELK ID 和坐标限制在适配器边界。规范文档存储根位置和结构，而不是临时 React Flow 节点。

**步骤 3：将昂贵布局工作移到 Web Worker**

包含请求 ID，以便丢弃过期结果。通过忽略被取代的结果提供取消能力。

**步骤 4：实现 React Flow 画布**

添加稳定视口尺寸、缩放/平移、选择、框选、根拖拽、子树移动和键盘焦点。不要在画布周围添加装饰性卡片。

**步骤 5：验证并提交**

运行：

```bash
pnpm vitest run src/features/layout src/features/canvas
pnpm build
git add src/features/canvas src/features/layout
git commit -m "feat: add multi-root mind map canvas and layouts"
```

### 任务 7：构建受 MindNode 启发的应用外壳

**文件：**

- 创建：`src/app/shell/Toolbar.tsx`
- 创建：`src/app/shell/ViewMenu.tsx`
- 创建：`src/app/shell/Inspector.tsx`
- 创建：`src/app/shell/StatusBar.tsx`
- 创建：`src/app/shell/shell.css`
- 创建：`src/features/inspector/StylePanel.tsx`
- 创建：`src/features/inspector/NotesPanel.tsx`
- 创建：`src/features/inspector/TagsTasksPanel.tsx`
- 创建：`src/features/inspector/ThemePanel.tsx`
- 修改：`src/app/App.tsx`

**步骤 1：编写交互测试**

验证检查器折叠、四个检查器标签页、文档标题和 dirty 指示器、视图菜单、图标 tooltip，以及选中节点与文档级检查器状态。

**步骤 2：实现固定外壳**

使用顶部工具栏、占满剩余区域的画布，以及具有稳定宽度的响应式检查器。避免持久左侧边栏。保持控件紧凑；如果实现期间选择了 Lucide 图标库，则使用 Lucide 图标。

**步骤 3：实现系统外观处理**

外壳跟随系统浅色/深色模式。画布背景和导图颜色来自文档主题。

**步骤 4：添加 4 到 6 个内置主题**

使用多样且克制的调色板，而不是单一色相界面。主题切换必须保留本地覆盖。

**步骤 5：进行视觉验证**

运行应用，并在 1440x900 和 1920x1080 下截取桌面截图。确认没有重叠、文字裁切、嵌套卡片或画布遮挡。

**步骤 6：验证并提交**

运行：

```bash
pnpm test
pnpm build
git add src/app src/features/inspector
git commit -m "feat: add editor shell and inspector"
```

### 任务 8：实现节点编辑、大纲视图和剪贴板

**文件：**

- 创建：`src/features/editor/NodeTextEditor.tsx`
- 创建：`src/features/editor/keyboardCommands.ts`
- 创建：`src/features/outline/OutlineView.tsx`
- 创建：`src/features/outline/OutlineRow.tsx`
- 创建：`src/features/clipboard/clipboard.ts`
- 创建：`src/features/clipboard/__tests__/clipboard.test.ts`
- 创建：`src/features/outline/__tests__/OutlineView.test.tsx`

**步骤 1：编写失败的行为测试**

覆盖 Enter、Tab、Shift+Tab、方向键导航、Space 折叠、行内多行编辑、重新排序、导图/大纲同步、Markdown 剪贴板输出和缩进文本粘贴。

**步骤 2：实现一条命令路径**

画布、大纲、菜单和快捷键必须分发同一套领域命令。不要在组件中重复层级变更逻辑。

**步骤 3：实现两个独立视图**

切换视图时尽可能保留选择。不要实现延期的拆分视图。

**步骤 4：实现剪贴板 MIME 回退**

应用内优先使用 xxMind 专用结构化 MIME 负载，然后是 Markdown，再然后是纯文本。粘贴时重新生成 ID，避免冲突。

**步骤 5：验证并提交**

运行：

```bash
pnpm vitest run src/features/editor src/features/outline src/features/clipboard
pnpm build
git add src/features/editor src/features/outline src/features/clipboard
git commit -m "feat: add keyboard editing outline and clipboard"
```

### 任务 9：添加关系、概要、图片和样式编辑

**文件：**

- 创建：`src/features/relations/AssociationEditor.tsx`
- 创建：`src/features/relations/SummaryEditor.tsx`
- 创建：`src/features/assets/imageImport.ts`
- 创建：`src/features/assets/ImageNodeContent.tsx`
- 创建：`src/features/styles/styleResolver.ts`
- 创建：`src/features/styles/__tests__/styleResolver.test.ts`
- 创建：`src/features/relations/__tests__/summaryGeometry.test.ts`

**步骤 1：编写失败的测试**

测试任意概要成员 ID、跨根概要、动态概要边界、关系标签、主题继承、本地覆盖、多选样式、嵌入式资源引用，以及全部四种图片位置。

**步骤 2：实现关系工具**

关联和概要创建必须进入命令历史。概要文本由用户输入；不要调用或预留 AI API。

**步骤 3：实现图片摄取**

接受粘贴、拖放和文件选择器输入。对字节进行哈希，并复制到文档资源中。绝不持久化源绝对路径。

**步骤 4：实现样式解析**

按 `内置默认值 -> 文档主题 -> 分支覆盖 -> 节点覆盖` 解析。测试主题变更会让被覆盖属性保持不变。

**步骤 5：验证并提交**

提交前运行聚焦测试、完整测试套件和构建。

## 阶段 3：元数据和交换

### 任务 10：添加备注、标签、任务、搜索和聚焦

**文件：**

- 创建：`src/features/metadata/NotesEditor.tsx`
- 创建：`src/features/metadata/TagEditor.tsx`
- 创建：`src/features/metadata/TaskToggle.tsx`
- 创建：`src/features/search/SearchPanel.tsx`
- 创建：`src/features/search/searchIndex.ts`
- 创建：`src/features/focus/focusState.ts`
- 创建：`src/features/search/__tests__/searchIndex.test.ts`

**步骤 1：编写搜索测试**

覆盖标题、链接、Markdown 备注、概要文本、标签、任务状态、替换、隐藏后代，以及自动展开祖先。

**步骤 2：实现文档本地搜索索引**

在文档命令后增量构建。将其保留在内存中，不写入 `.xxmind`。

**步骤 3：实现聚焦和展开控件**

支持当前节点、子树、深度和聚焦分支。离开聚焦后恢复之前的折叠状态。

**步骤 4：验证并提交**

运行聚焦测试，然后运行完整测试套件。

### 任务 11：构建导入适配器注册表

**文件：**

- 创建：`src/import/types.ts`
- 创建：`src/import/registry.ts`
- 创建：`src/import/report.ts`
- 创建：`src/import/markdown/markdownImporter.ts`
- 创建：`src/import/opml/opmlImporter.ts`
- 创建：`src/import/freemind/freemindImporter.ts`
- 创建：`src/import/fixtures/sample.md`
- 创建：`src/import/fixtures/sample.opml`
- 创建：`src/import/fixtures/sample.mm`
- 创建：`src/import/__tests__/registry.test.ts`
- 创建：`src/import/__tests__/importers.test.ts`

**步骤 1：定义适配器契约**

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

检测必须同时检查内容和扩展名。

**步骤 2：编写夹具和失败测试**

包含格式错误输入、嵌套内容、备注、链接、折叠节点、未知样式数据和空文档。

**步骤 3：实现 Markdown、OPML 和 FreeMind 适配器**

每个适配器都转换为规范模型，并返回明确的保留和降级警告。导入文件始终作为新的 dirty 文档打开。

**步骤 4：添加导入报告对话框**

显示已导入数量、降级功能、忽略功能和致命错误，不暴露原始堆栈跟踪。

**步骤 5：验证并提交**

运行：

```bash
pnpm vitest run src/import
pnpm test
git add src/import
git commit -m "feat: add extensible document importers"
```

### 任务 12：实现结构化、视觉和离线 HTML 导出

**文件：**

- 创建：`src/export/types.ts`
- 创建：`src/export/markdownExporter.ts`
- 创建：`src/export/opmlExporter.ts`
- 创建：`src/export/freemindExporter.ts`
- 创建：`src/export/visualExporter.ts`
- 创建：`src/export/html/model.ts`
- 创建：`src/export/html/viewer/index.html`
- 创建：`src/export/html/viewer/viewer.ts`
- 创建：`src-tauri/src/export/html.rs`
- 创建：`src/export/__tests__/exporters.test.ts`
- 创建：`src/export/__tests__/htmlExport.test.ts`

**步骤 1：编写往返和快照测试**

测试规范文档到 Markdown/OPML/FreeMind、导出转义、图片引用、关系降级警告、完整画布与选择，以及包含空格或非 ASCII 名称的 HTML 路径。

**步骤 2：实现结构化导出器**

将每个导出器隔离在通用接口后。当目标格式无法精确表示关联、概要、富样式或多个根时，发出警告。

**步骤 3：实现 PNG、SVG 和 PDF 导出**

支持整个画布或选择。测试透明 PNG/SVG，以及单页与分页 PDF 行为。

**步骤 4：实现离线查看器**

打包本地 CSS 和 JavaScript。支持平移、缩放、折叠、搜索、备注和链接。不要使用 CDN、远程字体、分析、可编辑状态或服务器要求。

**步骤 5：实现安全的文件夹输出**

替换现有目标前先提示。写入临时目录，并且只有在所有必需文件都成功后才移动到目标位置。

**步骤 6：验证离线行为**

在 Playwright 中通过 `file://` URL 打开生成的 `index.html`。禁用网络，并验证导图仍然渲染且可交互。

**步骤 7：验证并提交**

运行所有测试并提交导出子系统。

## 阶段 4：产品打磨

### 任务 13：添加国际化和可访问性

**文件：**

- 创建：`src/i18n/index.ts`
- 创建：`src/i18n/locales/zh-CN.json`
- 创建：`src/i18n/locales/en-US.json`
- 创建：`src/accessibility/announcer.ts`
- 创建：`tests/e2e/accessibility.spec.ts`
- 修改：所有面向用户的 React 组件

**步骤 1：添加会因原始面向用户字符串而失败的测试**

将文档内容和格式标识符排除在翻译逻辑之外。

**步骤 2：将 UI 字符串移入 locale catalog**

默认使用系统语言，并回退到英语。

**步骤 3：添加可访问性语义**

标记控件、保留可见焦点、播报结构编辑，并让大纲视图完全可键盘操作。不要将颜色作为任务或选择状态的唯一指示。

**步骤 4：运行键盘和自动化检查**

使用 Playwright 在不使用鼠标的情况下完成创建、编辑、移动、折叠、搜索、保存和导出流程。

**步骤 5：验证并提交**

运行单元测试、端到端测试和生产构建。

### 任务 14：强制执行性能预算

**文件：**

- 创建：`src/testing/documentFactory.ts`
- 创建：`tests/performance/layout.perf.test.ts`
- 创建：`tests/performance/editor.perf.spec.ts`
- 修改：仅在测量证明必要时修改画布和布局模块

**步骤 1：生成确定性测试文档**

创建 100、500 和 2,000 节点夹具，包含多个根、图片、折叠分支、关联和概要。

**步骤 2：记录基线耗时**

测量初始布局、子树重新布局、搜索索引和常见命令延迟。存储适合 CI 硬件且允许合理波动的阈值。

**步骤 3：只优化测量出的瓶颈**

优先使用记忆化 selector、忽略折叠子树、取消过期 worker 结果，以及批处理 React 更新。不要在没有证据的情况下加入 10,000 节点架构。

**步骤 4：验证交互稳定性**

在 1440x900、1920x1080 和紧凑的 1024x768 窗口下使用截图和画布边界检查。确认没有工具栏、检查器、节点或菜单重叠。

**步骤 5：提交**

提交夹具、预算和有依据的优化。

### 任务 15：打包并验证桌面端发布

**文件：**

- 创建：`scripts/verify-release.sh`
- 创建：`docs/RELEASING.md`
- 创建：`tests/e2e/document-lifecycle.spec.ts`
- 修改：`src-tauri/tauri.conf.json`
- 修改：Tauri 生成的平台 capability 和 bundle 配置文件

**步骤 1：注册 `.xxmind` 文件类型**

验证双击打开、拖入应用打开和最近文档行为。外部 `.md`、`.opml` 和 `.mm` 输入必须导入为新的 dirty 文档。

**步骤 2：添加生命周期端到端测试**

覆盖新文档、显式保存、dirty 关闭选择、恢复、外部冲突、导入、导出、重新打开和多个应用窗口。

**步骤 3：配置包**

目标平台为 macOS 13+、Windows 10 22H2/11 和 Ubuntu 22.04 LTS+。记录 macOS 签名和公证流程。生成标准 Windows 和 Linux 安装器，不要过早添加更新服务器。

**步骤 4：运行发布门禁**

运行：

```bash
pnpm test
pnpm test:e2e
pnpm build
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
cd .. && pnpm tauri build
```

预期：每个命令都成功，应用 bundle 创建完成，发布冒烟测试通过。

**步骤 5：执行手动验收**

在 macOS 上逐项走查 `mindnode.md` 第 15 节中的每个标准。声明跨平台发布前，在 Windows 和 Linux 上重复核心打开/编辑/保存/导入/导出流程。

**步骤 6：提交**

```bash
git add scripts docs/RELEASING.md tests src-tauri
git commit -m "build: add cross-platform release verification"
```

## 延期适配器准备

初始计划期间不要实现这些内容。首个版本稳定后，为以下内容分别创建计划：

1. MindNode 包和 binary-plist 导入器，使用 `/Users/miller/workplace/tron/erm/内控.mindnode` 作为已授权的本地夹具来源。只将经过脱敏、无敏感信息的测试夹具复制到仓库中。
2. XMind 导入器，以及之后再决定是否支持 XMind 导出。
3. 离线 Mermaid 文本预览和 SVG/PNG 导出。
4. 历史版本、轮转恢复快照和跨会话撤销。
5. 自定义主题库、自动更新、文档加密、AI 和第三方插件。

## 最终验证清单

在宣称实现完成前：

1. 运行所有单元测试、Rust 测试、端到端测试、可访问性测试和性能测试。
2. 确认普通编辑绝不会在没有显式保存的情况下覆盖现有文件。
3. 编辑期间杀掉应用，并确认恢复不会改变源文件。
4. 打开故意构造的畸形归档，并确认失败有边界且用户可读。
5. 导出 HTML，断开网络，并直接打开 `index.html`。
6. 导入和导出 Markdown、OPML 和 FreeMind 夹具。
7. 操作多个根、所有布局、关联、概要、图片、大纲编辑、搜索、标签和任务。
8. 检查桌面截图，确认没有重叠、裁切、空白画布和意外的单一色调主导。
9. 为三个目标平台构建可安装产物。
