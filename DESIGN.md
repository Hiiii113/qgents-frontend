# Design System: Qgents Web

Calm Editorial Desktop AI Workspace（中性柔灰纸感 / 哑光石墨灰 + 舒展阅读排版 + 零浮动克制控件）：人机同屏协作，低眩光护眼，无多余动效。

## 色彩真源（Tailwind v4 `@theme`）

- 浅色表面层级（低眩光柔白纸感）：
  - `--color-surface: #FBFBFA`（主画布）
  - `--color-surface-elevated: #FFFFFF`（输入坞、弹窗、激活项、卡片，平铺无阴影）
  - `--color-surface-soft: #F4F4F2`（会话侧栏、工作状态条、右侧详情栏、成员气泡）
  - `--color-surface-rail: #EFEFEC`（64px 左侧导轨）
  - `--color-surface-sunken: #E8E8E4`（行悬停、行内代码、禁用按钮、Segmented Tabs 槽底）
- 深色表面层级（哑光中性石墨灰，告别纯黑光晕）：
  - `--color-surface: #1B1B1B`，`--color-surface-soft: #222222`，`--color-surface-rail: #171717`，`--color-surface-elevated: #282828`，`--color-surface-sunken: #2C2C2C`
- 墨色层级（高可读中性墨色，保证对比度 >= 4.5:1）：
  - 浅色：`#181818` / `#2B2B2B` / `#636363` / `#787878` / `#A6A6A6`
  - 深色：`#F3F3F3` / `#E5E5E5` / `#A6A6A6` / `#858585` / `#575757`
- 头发丝边框：
  - `--color-line: rgba(24, 24, 24, 0.08)`（深色 `rgba(255, 255, 255, 0.08)`）
  - `--color-line-strong: rgba(24, 24, 24, 0.15)`（深色 `rgba(255, 255, 255, 0.14)`）
- 单点强调色（雾感蓝灰，仅用于激活导航、链接、Agent 标记与静态运行指示）：
  - 浅色：`--color-mark: #325D88` / `--color-mark-strong: #23476B`
  - 深色：`--color-mark: #9CC2E2` / `--color-mark-strong: #B6D4EE`
- 语义状态（低饱和柔和色）：
  - 成功：`#236B48`（深色 `#5BC28E`）
  - 等待：`#9A5D12`（深色 `#E0AA4F`）
  - 停止/错误/删除：`#B93838`（深色 `#E27272`）

## 排版、阅读流与克制动效

- 正文字体：`'Geist Sans', 'Noto Sans SC Variable', 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei UI', system-ui, sans-serif`
- 等宽字体：`'Geist Mono', ui-monospace, 'SF Mono', 'Cascadia Mono', Menlo, monospace`
- 所有时间戳、未读数、工具序号、运行耗时和 Token 计数均启用 `tabular-nums`。
- 对话阅读列宽 `768px`、输入坞宽 `800px`；保留左右圆角气泡结构，Agent 回复采用浅边框气泡容器（`15.5px / 1.75`、段间距 `16px`），成员与自己的消息采用轻量圆角气泡（`15px / 1.68`）。
- 动效与阴影原则：输入框与卡片完全平铺无浮动阴影、无外发光焦点环；不引入脉冲波纹、呼吸闪烁、骨架屏闪动、旋转图标、悬停渐显和平滑滚动。

## 桌面工作台骨架

- AppShell：`grid-template-rows: 56px minmax(0, 1fr)` + `grid-template-columns: 64px minmax(0, 1fr)`。
  - 56px 全宽顶栏：左上纯字标 `Qgents` + `/` + Project 快速切换器；右上 `⌘K` 全局命令面板入口 + 通知铃铛 + 用户头像菜单。
  - 64px 左侧导轨（位于顶栏下方，`--color-surface-rail`）：项目内主区为 对话 / Agent / 记忆 / Skill / GitHub / MCP（6 项），底部固定 项目设置。
- 聊天页三栏骨架：
  - 左侧会话列（`288px`，`--color-surface-soft`）：Topic / 私聊双标签、搜索、置顶标志、未读胶囊、`@` 提醒、最新摘要与相对时间。
  - 中间聊天画布（纯白）：60px 会话头 + 整条交付的消息流 + 输入框正上方 `RunStopBar` 工作状态条 + 底部 14px 圆角输入坞（支持引用回复、附件直传、`@Agent/@成员` 补全）。
  - 右侧 340px 互斥详情侧栏：成员面板 / Agent 运行与计划面板（`AgentRunPanel`，展示状态、实时活动、步骤、工作区、Token 与 `AgentPlan`）。
- 认证入口页（`/login`、`/register`、`/forgot-password`）：左右双栏桌面布局——左侧点阵编辑感舞台（纯字标 + 交互式 3 步演示窗），右侧 380px 简洁表单。
- 响应式：`<= 1100px` 侧栏与右侧面板转为抽屉；`<= 900px` 左侧导轨转为单行顶部导航。
