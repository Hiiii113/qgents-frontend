# 工作规则

- 最小改动：只解决当前切片需求，不写推测性代码，不引入未约定的依赖或旧版废弃功能。
- 领域与契约一致：所有文案、路由、组件命名与数据结构以真实 `qgents-go` 后端为准；发现后端缺口或字段偏差时先核对后端源码，不发明假字段。
- UI 风格铁律：保持 Quiet Neutral（Linear / Notion 桌面工作台）克制美学——纯白画布、冷灰导轨与侧栏、1px 细线边框、深墨主按钮与单点精准蓝；不引入高饱和渐变、发光阴影或多余装饰。

## 导航指针

- 调整配色、字体、圆角、间距、布局或页面视觉前 → [DESIGN.md](DESIGN.md)
- 核对领域术语（Project / Agent / Topic / 私聊 / 运行 / 记忆）前 → `../qgents-go/GLOSSARY.md`
- 对接或修改 API 请求、响应字段与 WS 事件前 → `../qgents-go/internal/httpapi/httpapi.go`
- 需要对照旧版交互细节或视觉比例时（只参考设计，不照搬代码）→ `../qgents-frontend/DESIGN.md`

## 技术栈与架构边界

- 框架与路由：React 19、TypeScript strict（禁止 `any`）、Vite 8、`pnpm`、TanStack Router（强类型路径与 URL search params）。
- 样式与组件：Tailwind CSS v4（CSS-first `@theme` 单一 token 真源）+ Radix UI 无头原语（封装在 `src/shared/ui/`）+ `lucide-react` 线性图标；不使用 Ant Design 或第二套组件库。
- 状态分层：URL 状态归 TanStack Router，服务端数据快照归 TanStack Query v5，高频流式推流归独立 Zustand `runStreamStore`（按 `runId` 隔离订阅，避免整表重渲染）。
- 传输与校验：原生 `fetch` 统一封装（401 并发单飞 refresh、发消息自动附带 `client_message_id`）、单例 WS 状态机（`?access_token=` 鉴权、重连按 `after_seq` 补拉）、Zod 边界校验。
- 目录组织：`src/app/`（入口、路由、Provider）、`src/shared/`（`@theme`、UI 原语、HTTP/WS、Markdown）、`src/entities/`（各领域 Zod schema 与 Query hooks）、`src/features/`（页面与交互切片）。

## UI/UX 质量与可用工具

- Impeccable CLI 与设计规范：本机已安装 Impeccable（`C:\Users\Administrator\.impeccable\bin\0.1.27\impeccable.exe`，或 `npx impeccable`）。编写或打磨 UI 页面前，优先遵循 `DESIGN.md` 与 Impeccable 命令工作流（如 `/audit`、`/polish`、`/critique`、`/layout`、`/harden`）；交付前运行 `impeccable detect src` 检查 UI 反模式与可访问性问题。
- 前端设计参考技能：遇到复杂布局、组件抽象或交互打磨时，可参考本机已有的 `frontend-design`、`react-best-practices`、`shadcn-best-practices` 规范，以及用户安装的 UI/UX 技能（如 `impeccable`、`ui-ux-pro-max`）。
- 真实浏览器视觉验收：完成关键页面或端到端联调后，优先使用 `ego-browser` skill 打开本地 dev 服务检查真实渲染、响应式断点、控制台零报错及与 `qgents-go` 的真实交互。

## 开发与交付流程

- 垂直切片与 PR：基于 `develop` 按小型垂直切片建独立分支与 `git worktree`，推 PR 到 `develop`，经 Codex 审查并修复后再合并，合并后清理 worktree 与远端分支。
- 测试先行：主 Agent 先在公共边界（状态机、API/WS 契约、核心页面交互）写红灯验收测试并锁定为基准提交，再由 `pi` 实现并跑绿；实现过程不得修改、跳过或削弱基准测试。
- 质量门禁：每次提交前依次通过 `pnpm lint`（Biome）、`pnpm typecheck`（`tsc --noEmit`）、`pnpm test`（Vitest）与 `pnpm build`；提交信息使用 `<type>(<scope>): <简述>`。
