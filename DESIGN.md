# Design System: Qgents Web

Quiet Neutral Desktop AI Workspace（Linear / Notion / Claude Desktop 桌面工作台水准）：人机同屏协作，高密度可读，克制留白。

## 色彩真源（Tailwind v4 `@theme`）

- 表面层级：
  - `--color-surface: #FFFFFF`（主画布、激活卡片、弹窗、输入框）
  - `--color-surface-soft: #F8F9FB`（288px 会话侧栏、RunCard 顶栏、悬停消息背景）
  - `--color-surface-rail: #F5F6F8`（64px 左侧导轨）
  - `--color-surface-sunken: #EFF1F4`（行悬停、行内代码、禁用按钮）
- 墨色层级（保证正文与次级标签对比度 >= 4.5:1）：
  - `--color-ink-900: #101114`（主标题、正文重点、实心主按钮底色）
  - `--color-ink-700: #3F3F46`（正文）
  - `--color-ink-500: #52525B`（次级标签、未激活导轨图标）
  - `--color-ink-400: #686D76`（元数据、时间戳、占位符）
  - `--color-ink-300: #A1A1AA`（禁用态提示）
- 头发丝边框：
  - `--color-line: rgba(21, 28, 41, 0.09)`（默认 1px 结构分隔线）
  - `--color-line-strong: rgba(21, 28, 41, 0.16)`（控件边框与强调分隔线）
- 单点强调色（仅用于激活导航、链接、焦点环、选中态、运行中 RunCard 边框）：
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
- 所有时间戳、未读数、工具序号、Token 计数和耗时均启用 `tabular-nums`。
- 聊天正文 `15px / 1.65`，UI 标签 `14px / 1.55`，辅助元信息 `12px–13px`。

## 桌面工作台骨架

- AppShell：`64px` 左侧固定导轨（`--color-surface-rail`）+ `56px` 顶栏（`--color-surface`，品牌标识 + Project 快速切换 + `Cmd+K` 入口 + 当前用户菜单）+ 主内容区。
- 聊天页：`288px` 左侧会话列表（Topic / 私聊双标签，支持搜索、置顶标志、未读数胶囊、`@` 提醒、最新摘要与相对时间）+ 弹性聊天画布（60px 会话头 + 滚动消息流 + 底部圆角输入坞）+ 可折叠 `320px` 右侧成员与置顶面板。
- 认证入口页（`/login`、`/register`）：左右双栏桌面布局——左侧 Quiet Neutral 编辑感产品演示卡片（展示团队与 `@Qgent` 协作流），右侧简洁表单卡。
- 响应式：`<= 1100px` 侧栏与右侧成员栏切换为滑出抽屉；`<= 900px` 左侧导轨转为单行顶部导航。

## 核心组件约定

- 主按钮：深墨 `#101114` 白字、`8px` 圆角、`34px` 高；次级按钮纯白底 1px 细线边框。
- 内联 RunCard：白底 `10px` 圆角，运行中用 `#B9D8FF` 细边框与脉冲圆点；顶栏 `#F8F9FB` 显示 Agent 名、状态标签与停止按钮；正文区支持可折叠思考过程（`reasoning_content`）、流式输出预览、可展开等宽工具调用时间线（含入参/输出 JSON 与耗时）。
- 聊天输入坞：`14px` 圆角白底卡，聚焦时出现柔和蓝色焦点环，内含引用回复条、`@Agent/@成员` 补全弹层、管理员可见的「允许更新项目记忆」开关与深墨圆形发送按钮。
