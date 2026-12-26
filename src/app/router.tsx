import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ProjectSectionPlaceholder } from '@/features/projects/ProjectSectionPlaceholder'
import { ProjectsPage } from '@/features/projects/ProjectsPage'
import { ProfileSettingsPage } from '@/features/settings/ProfileSettingsPage'
import { AppShell } from '@/features/shell/AppShell'
import { NotFoundPage } from '@/features/shell/NotFoundPage'
import { getSessionTokens } from '@/shared/api/http'

function isAuthenticated(): boolean {
  return getSessionTokens() !== null
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
  notFoundComponent: NotFoundPage,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: isAuthenticated() ? '/projects' : '/login' })
  },
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: () => {
    if (isAuthenticated()) throw redirect({ to: '/projects' })
  },
  component: LoginPage,
})

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register',
  beforeLoad: () => {
    if (isAuthenticated()) throw redirect({ to: '/projects' })
  },
  component: RegisterPage,
})

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
})

const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: () => {
    if (!isAuthenticated()) throw redirect({ to: '/login' })
  },
  component: AppShell,
})

const projectsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects',
  validateSearch: (search: Record<string, unknown>): { create?: boolean } => ({
    create:
      search.create === true || search.create === 'true' || search.create === '1'
        ? true
        : undefined,
  }),
  component: ProjectsPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings',
  component: ProfileSettingsPage,
})

const projectIndexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/projects/$projectId/chat', params })
  },
})

export interface ChatSearch {
  topicId?: string
  dm?: string
  view?: 'direct'
}

export interface MemorySearch {
  topicId?: string
}

export interface CodeSearch {
  installed?: string
}

const projectChatRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/chat',
  validateSearch: (search: Record<string, unknown>): ChatSearch => {
    const out: ChatSearch = {}
    if (typeof search.topicId === 'string' && search.topicId) out.topicId = search.topicId
    if (typeof search.dm === 'string' && search.dm) out.dm = search.dm
    if (search.view === 'direct') out.view = 'direct'
    return out
  },
  component: () => (
    <ProjectSectionPlaceholder title="对话" description="Topic 与私聊工作台将在下一切片接入" />
  ),
})

const projectAgentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/agents',
  component: () => (
    <ProjectSectionPlaceholder title="Agent" description="项目 Agent 列表与自定义申请" />
  ),
})

const projectMemoryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/memory',
  validateSearch: (search: Record<string, unknown>): MemorySearch => {
    const out: MemorySearch = {}
    if (typeof search.topicId === 'string' && search.topicId) out.topicId = search.topicId
    return out
  },
  component: () => (
    <ProjectSectionPlaceholder title="记忆" description="项目记忆与 Topic 记忆只读文档" />
  ),
})

const projectSkillsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/skills',
  component: () => (
    <ProjectSectionPlaceholder title="Skill" description="项目 Skill 目录与审核工作流" />
  ),
})

const projectCodeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/code',
  validateSearch: (search: Record<string, unknown>): CodeSearch => {
    const out: CodeSearch = {}
    if (search.installed === '1' || search.installed === true) out.installed = '1'
    return out
  },
  component: () => (
    <ProjectSectionPlaceholder
      title="代码与 GitHub"
      description="仓库导入、Pull Requests 与 Issues"
    />
  ),
})

const projectMcpRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/mcp',
  component: () => (
    <ProjectSectionPlaceholder
      title="MCP 连接"
      description="项目共享 MCP 服务、凭证与 Agent 分配"
    />
  ),
})

const projectSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/settings',
  component: () => (
    <ProjectSectionPlaceholder title="项目设置" description="项目资料、归档与成员管理" />
  ),
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  registerRoute,
  forgotPasswordRoute,
  appRoute.addChildren([
    projectsRoute,
    settingsRoute,
    projectIndexRoute,
    projectChatRoute,
    projectAgentsRoute,
    projectMemoryRoute,
    projectSkillsRoute,
    projectCodeRoute,
    projectMcpRoute,
    projectSettingsRoute,
  ]),
])

export function createAppRouter() {
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
  })
}

export const router = createAppRouter()

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
