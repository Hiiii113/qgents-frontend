import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { AgentsPage } from '@/features/agents/AgentsPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ChatWorkspacePage } from '@/features/chat/ChatWorkspacePage'
import { GitHubPage } from '@/features/github/GitHubPage'
import { McpPage } from '@/features/mcp/McpPage'
import { MemoryPage } from '@/features/memory/MemoryPage'
import { ProjectSettingsPage } from '@/features/projects/ProjectSettingsPage'
import { ProjectsPage } from '@/features/projects/ProjectsPage'
import { ProfileSettingsPage } from '@/features/settings/ProfileSettingsPage'
import { AppShell } from '@/features/shell/AppShell'
import { NotFoundPage } from '@/features/shell/NotFoundPage'
import { SkillsPage } from '@/features/skills/SkillsPage'
import { getSessionTokens } from '@/shared/api/http'
import { captureReturnTarget, isSafeInternalRedirect } from '@/shared/lib/authRedirect'

function isAuthenticated(): boolean {
  return getSessionTokens() !== null
}

export interface ChatSearch {
  topicId?: string
  dm?: string
  view?: 'direct'
}

export interface MemorySearch {
  topicId?: string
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

export interface LoginSearch {
  redirect?: string
}

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const redirectTarget = typeof search.redirect === 'string' ? search.redirect : undefined
    return isSafeInternalRedirect(redirectTarget) ? { redirect: redirectTarget } : {}
  },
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
  beforeLoad: ({ location }) => {
    if (!isAuthenticated()) {
      const returnTo = captureReturnTarget({
        pathname: location.pathname,
        searchStr: location.searchStr,
        hash: location.hash || (typeof window !== 'undefined' ? window.location.hash : undefined),
      })
      throw redirect({
        to: '/login',
        search: returnTo ? { redirect: returnTo } : {},
      })
    }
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
  validateSearch: (search: Record<string, unknown>): { githubInstalled?: string } => ({
    githubInstalled:
      typeof search.githubInstalled === 'string'
        ? search.githubInstalled
        : search.githubInstalled === 1
          ? '1'
          : undefined,
  }),
  component: ProfileSettingsPage,
})

const projectIndexRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/projects/$projectId/chat', params })
  },
})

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
  component: ChatWorkspacePage,
})

const projectAgentsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/agents',
  component: AgentsPage,
})

const projectMemoryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/memory',
  validateSearch: (search: Record<string, unknown>): MemorySearch => {
    const out: MemorySearch = {}
    if (typeof search.topicId === 'string' && search.topicId) out.topicId = search.topicId
    return out
  },
  component: MemoryPage,
})

const projectSkillsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/skills',
  component: SkillsPage,
})

const projectGitHubRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/github',
  component: GitHubPage,
})

const projectMcpRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/mcp',
  component: McpPage,
})

const projectSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId/settings',
  component: ProjectSettingsPage,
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
    projectGitHubRoute,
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
