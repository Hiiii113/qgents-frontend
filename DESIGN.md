# Design System: Qgents Web

Quiet Neutral Desktop AI Workspace（Linear / Notion / Claude Desktop 桌面工作台水准）：人机同屏协作，高密度可读，克制留白。

## 品牌标识

- 纯文字字标：`Qgents`（`Geist Sans`、`font-semibold`、`tracking-[-0.04em]`、`#101114`），不配图形 Logo 或图标。

## 色彩真源（Tailwind v4 `@theme`）

- 表面层级：
  - `--color-surface: #FFFFFF`（主画布、激活卡片、弹窗、输入框）
  - `--color-surface-soft: #F8F9FB`（会话侧栏、工作状态条、右侧详情侧栏、悬停消息背景）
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
  - 56px 顶栏横跨全宽：左上纯字标 `Qgents` + 斜线分隔 + Project 快速切换器；右上柔和搜索框（`⌘K` / `Ctrl K`）+ 用户方圆头像菜单。
  - 64px 左侧导轨位于顶栏下方（`--color-surface-rail`）：激活态为纯白浮卡 + 1px 细线 + 精准蓝文字。
- 聊天页三栏骨架：
  - 左侧会话列（`clamp(272px, 21vw, 312px)`，`--color-surface-soft`）：顶部胶囊分段 Tabs（话题 / 私聊）+ 34px 白色新建按钮、搜索框、悬停浮出置顶按钮的会话行。
  - 中间聊天画布（纯白）：60px 会话头（带前 3 位成员叠层头像）、整洁的整条交付消息流（日期分隔线 `daybreak`、悬停浮出操作条、触发消息下仅放一行轻量运行入口胶囊）、输入框正上方 `RunStopBar` 工作状态条、底部 14px 圆角输入坞与胶囊发送按钮。
  - 右侧 340px 专属侧边栏（成员面板 / 运行详情面板 / 置顶消息面板互斥）：运行详情面板集中展示 Agent 身份、实时耗时、工作区（非空才显示）、可折叠思考过程（`reasoning_content`）、执行步骤与工具入参/输出展开、停止按钮与历史运行切换。
- 认证入口页（`/login`、`/register`）：左右双栏桌面布局——左侧点阵微渐变编辑感舞台（纯字标 `Qgents` + 大排版标题 + 可点击切换 3 步的交互式协作演示窗），右侧 380px 简洁表单。
- 响应式：`<= 1100px` 左侧会话列与右侧详情栏转为抽屉；`<= 900px` 左侧导轨转为单行导航。
