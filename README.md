# xxMind

xxMind 是一个本地优先的跨平台桌面思维导图编辑器。它使用 Tauri 2、Rust、React 和 TypeScript 构建，提供可编辑的无限画布、本地原生文件、结构化导入导出，以及离线 HTML 导出。

## 已实现功能

- 多根主题与全左、全右、双侧平衡布局
- 思维导图与大纲两种视图
- 节点创建、层级调整、拖拽排序、折叠、撤销与重做
- 节点富文本标记、备注、标签、任务、图片与局部样式
- 关联线、总结关系、聚焦模式、搜索与替换
- 导入 Markdown、OPML 与 FreeMind (`.mm`) 文件
- 导出 Markdown、OPML、FreeMind、SVG、PNG、PDF 和离线 HTML
- `.xxmind` 原生文件、资源打包、原子保存、恢复记录与外部修改检测

## 技术栈

- 桌面运行时：Tauri 2、Rust
- 前端：React 19、TypeScript、Vite、Zustand
- 画布与布局：`@xyflow/react`、ELK.js
- 校验与测试：Zod、Vitest、React Testing Library、Playwright

## 环境要求

- Node.js 20 或更高版本
- pnpm 10（项目通过 `packageManager` 字段锁定版本）
- Rust stable 与当前平台对应的 Tauri 系统依赖

macOS 上可直接使用 Xcode Command Line Tools。其他平台的 Tauri 依赖请参照 [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)。

## 快速开始

```bash
pnpm install
pnpm tauri dev
```

仅启动前端开发服务器：

```bash
pnpm dev
```

构建桌面应用：

```bash
pnpm tauri build
```

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 启动 Vite 前端开发服务器 |
| `pnpm tauri dev` | 启动 Tauri 桌面应用开发模式 |
| `pnpm build` | TypeScript 类型检查并构建前端 |
| `pnpm test` | 运行前端单元与组件测试 |
| `pnpm test:watch` | 以监听模式运行 Vitest |
| `pnpm test:e2e` | 运行 Playwright 端到端测试 |
| `cd src-tauri && cargo test` | 运行 Rust 单元测试 |
| `pnpm tauri build` | 打包桌面应用 |

## 使用说明

启动应用后可直接编辑首个根主题。选择节点后，可通过工具栏、右侧检查器或键盘完成常用操作：

- `Enter`：创建同级节点
- `Tab`：创建子节点
- `Shift+Tab`：提升节点层级
- `Space`：折叠或展开节点
- `Cmd/Ctrl+Z`：撤销
- `Cmd/Ctrl+Shift+Z`：重做
- `Cmd/Ctrl+S`：保存文档

编辑节点标题时，按 `Enter` 或 `Esc` 确认修改，默认按 `Control + Enter` 换行。在左上角「切换视图 → 节点标题换行」中可改为 `Shift + Enter` 或 `Command + Enter`。设置保存在本机，画布和大纲共用。

导入入口位于顶部工具栏，单个文本导入文件最大为 8 MB。导出功能支持整张画布或已选节点；离线 HTML 会将查看器和资源一并写入所选目录。

## 原生文件

`.xxmind` 是 ZIP 格式的本地项目包，包含：

```text
manifest.json
document.json
assets/
```

保存过程使用临时文件与原子替换。打开文档后，应用会在保存时检查文件指纹，避免覆盖由其他进程修改过的文件。未保存修改会写入应用数据目录中的恢复记录。

## 项目结构

```text
src/
  app/            应用装配、文档生命周期与编辑器外壳
  domain/         规范文档模型、校验、命令与撤销历史
  features/       画布、大纲、布局、搜索、关系、样式等交互功能
  import/         可扩展的导入器及导入报告
  export/         结构化、视觉和离线 HTML 导出
  io/             前端到 Tauri 原生能力的桥接
  state/          文档 Zustand 状态
src-tauri/
  src/document/   原生项目包读写、版本迁移与安全校验
  src/export/     原生文件与离线 HTML 写入
  src/recovery/   恢复文件与外部修改指纹
```

## 开发约定

变更前请阅读 [AGENTS.md](AGENTS.md)。领域模型、命令系统和原生文件格式都是跨模块契约；新增功能应通过既有边界接入，并为行为变化补充对应测试。

## 规划

产品范围和后续实现拆解见：

- [产品规格](mindnode.md)
- [实现计划（中文）](docs/plans/2026-07-24-xxmind-desktop.zh-CN.md)
- [Implementation Plan (English)](docs/plans/2026-07-24-xxmind-desktop.md)

## 许可证

该项目目前为私有项目，尚未声明开源许可证。
