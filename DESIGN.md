# Design System: Qgents Web

Quiet Neutral Desktop AI Workspace（Linear / Notion / Claude Desktop 桌面工作台水准）：人机同屏协作，高密度可读，克制留白。

## 色彩真源（Tailwind v4 `@theme`）

- 表面层级：
  - `--color-surface: #FFFFFF`（主画布、激活卡片、弹窗、输入框）
  - `--color-surface-soft: #F8F9FB`（会话侧栏、工作状态条、右侧详情栏、悬停消息背景）
  - `--color-surface-rail: #F5F6F8`（64px 左侧导轨、顶栏搜索框）
  - `--color-surface-sunken: #EFF1F4`（行悬停、行内代码、禁用按钮、Segmented Tabs 槽底）
- 墨色层级（保证正文与次级标签对比度 >= 4.5:1）：
  - `--color-ink-900: #101114`（主标题、正文重点、实心主按钮底色）
  - `--color-ink-700: #3F3F46`（正文）
  - `--color-ink-500: #52525B`（次级标签、未激活导轨图标）
  - `--color-ink-400: #686D76`（元数据、时间戳、占位符）
  - `--color-ink-300: #A1A1AA`（禁用态提示）
- 头发丝边框：
  - `--color-line: rgba(21, 28, 41, 0.09)`（默认 1px 结构分隔线）
  - `--color-line-strong: rgba(21, 28, 41, 0.16)`（控件边框与强调分隔线）
- 单点强调色（仅用于激活导航、链接、焦点环、选中态、运行中脉冲指示）：
  - `--color-mark: #126BE0`
  - `--color-mark-strong: #0B54BA`
  - `--color-mark-soft: #EAF3FF`
  - `--color-mark-line: #B9D8FF`
- 语义状态（低饱和柔和色）：
  - 成功：`#16794B` / `rgba(22, 121, 75, 0.08)`
  - 等待：`#A16207` / `rgba(161, 98, 7, 0.08)`
  - 停止/错误/删除：`#C83737` / `rgba(200, 55, 55, 0.08)`

## 排版与数字

- 正文字体：`'Geist Sans', 'Noto Sans SC Variable', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei UI', system-ui, sans-serif`
- 等宽字体：`'Geist Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, monospace`
- 所有时间戳、未读数、工具序号、运行耗时和 Token 计数均启用 `tabular-nums`。
- 聊天正文 `15px / 1.65`，UI 标签 `14px / 1.55`，辅助元信息 `12px–13px`。

## 桌面工作台骨架

- AppShell：`grid-template-rows: 56px minmax(0, 1fr)` + `grid-template-columns: 64px minmax(0, 1fr)`。
  - 56px 全宽顶栏：左上纯字标 `Qgents` + `/` + Project 快速切换器；右上 `⌘K` 全局命令面板入口 + 通知铃铛 + 用户头像菜单。
  - 64px 左侧导轨（位于顶栏下方，`--color-surface-rail`）：项目内主区为 对话 / Agent / 记忆 / Skill / 代码 / MCP（6 项），底部固定 项目设置。
- 聊天页三栏骨架：
  - 左侧会话列（`288px`，`--color-surface-soft`）：Topic / 私聊双标签、搜索、置顶标志、未读胶囊、`@` 提醒、最新摘要与相对时间。
  - 中间聊天画布（纯白）：60px 会话头 + 整条交付的消息流 + 输入框正上方 `RunStopBar` 工作状态条 + 底部 14px 圆角输入坞（支持引用回复、附件直传、`@Agent/@成员` 补全）。
  - 右侧 340px 互斥详情侧栏：成员面板 / Agent 运行与计划面板（`AgentRunPanel`，展示状态、实时活动、步骤、工作区、Token 与 `AgentPlan`）。
- 认证入口页（`/login`、`/register`、`/forgot-password`）：左右双栏桌面布局——左侧点阵编辑感舞台（纯字标 + 交互式 3 步演示窗），右侧 380px 简洁表单。
- 响应式：`<= 1100px` 侧栏与右侧面板转为抽屉；`<= 900px` 左侧导轨转为单行顶部导航。
