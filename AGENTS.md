# xxMind 开发指南

## 项目目标

xxMind 是本地优先的跨平台桌面思维导图编辑器。文档、图片、恢复数据和导出结果均在本地处理；不要为账号、云同步、遥测、AI、自动更新或插件系统引入隐式依赖。

## 技术边界

- 前端位于 `src/`：React 19、TypeScript、Zustand、React Flow 与 ELK.js。
- 原生能力位于 `src-tauri/`：Rust/Tauri 负责文件对话框、`.xxmind` 项目包、恢复数据和原生写入。
- `src/domain/document/` 是持久化文档的唯一规范模型。不得把 React Flow、ELK 或 DOM 类型写入模型。
- `src/domain/commands/` 是编辑语义的唯一入口。工具栏、快捷键、画布、大纲与检查器应复用命令，不要各自直接修改文档。
- `src/state/documentStore.ts` 负责命令执行、撤销重做和脏状态；不要在组件中维护另一份文档真相。

## 目录职责

| 目录 | 职责 |
| --- | --- |
| `src/app/` | 应用装配、文档生命周期、工具栏、状态栏和检查器外壳 |
| `src/domain/document/` | 类型、Zod schema、工厂与不变量校验 |
| `src/domain/commands/` | 纯文档变换命令与历史记录 |
| `src/features/` | 画布、大纲、布局、搜索、图片、关系、焦点与样式交互 |
| `src/import/` | 格式识别、适配器、解析与导入报告 |
| `src/export/` | 结构化、视觉与离线 HTML 导出 |
| `src/io/` | 前端调用 Tauri 命令的类型化适配层 |
| `src-tauri/src/document/` | `.xxmind` ZIP 归档、清单、迁移与安全检查 |
| `src-tauri/src/recovery/` | 恢复文件与文件指纹 |

## 开发规则
- 自动测试+提交

1. 修改持久化模型时，同时更新 `types.ts`、`schema.ts`、`factory.ts`、`invariants.ts` 和相关测试。兼容性变化需要 Rust 端迁移支持。
2. 以不可变方式实现领域命令，并通过 `applyDocumentCommand` 与文档 store 执行，保证撤销与重做一致。
3. 布局结果是派生数据。根主题位置可持久化，子节点位置不得绕过布局器写入文档。
4. 新增导入格式时，实现 `ImportAdapter` 并注册到 `createDefaultImportRegistry()`；解析失败应返回可读的 `ImportFailure` 或警告，不得静默丢失数据。
5. 新增导出格式时实现导出器契约，并在 UI 中明确不可表达数据的降级或警告。
6. 图片必须作为受控 `assets/` 条目存入 `.xxmind` 包，不得持久化本机绝对路径。
7. 新增 Tauri 命令时，在 `src/io/` 增加类型化封装，并将权限、输入校验、原子写入和错误信息放在 Rust 边界处理。
8. 归档读写必须维持路径穿越、重复条目、条目数量和解压大小限制；不要降低现有安全边界。
9. 用户可见字符串使用简体中文，代码、命令和文件格式字段保持英文。
10. 画布触控板手势当前仅保证 macOS：双指滑动用于自由平移画布，双指捏合或张开用于缩放；Windows 手势暂不适配，后续应单独验证后再调整。

## 验证

优先运行与变更范围相符的测试，提交前至少执行：

```bash
pnpm test
pnpm build
cd src-tauri && cargo test
```

常用定向命令：

```bash
pnpm vitest run src/domain/document/__tests__
pnpm vitest run src/features/layout/__tests__
pnpm test:e2e
```

涉及原生文件、恢复或 Tauri 命令时，必须运行 `cargo test`。涉及画布或导出视觉结果时，还应运行相关测试或端到端测试。

## 代码风格

- 使用 TypeScript 严格类型；跨层数据先经 schema 或显式类型校验。
- 组件保持在所属功能目录，纯业务逻辑与 UI 分离并单测。
- 沿用项目现有的无分号、双引号格式，不引入无关格式化改动。
- 不修改生成的 `src-tauri/gen/` 内容，除非配置变化明确要求重新生成。
- 保持改动小而完整。不要顺手重构无关代码，也不要覆盖工作区中未归属当前任务的修改。

## 常用命令

```bash
pnpm install
pnpm tauri dev
pnpm build
pnpm test
pnpm test:e2e
cd src-tauri && cargo test
```
