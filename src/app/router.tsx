import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ChatWorkspacePage } from '@/features/chat/ChatWorkspacePage'
import { parseChatSearch } from '@/features/chat/search'
import { MemoryPage } from '@/features/memory/MemoryPage'
import { AgentsPage } from '@/features/projects/AgentsPage'
import { ProjectSettingsPage } from '@/features/projects/ProjectSettingsPage'
import { ProjectsPage } from '@/features/projects/ProjectsPage'
import { ProfileSettingsPage } from '@/features/settings/ProfileSettingsPage'
import { AppShell } from '@/features/shell/AppShell'
import { NotFoundPage } from '@/features/shell/NotFoundPage'
import { getSessionTokens } from '@/shared/api/http'

function hasSession(): boolean {
  return getSessionTokens() !== null
}

interface ProjectsSearch {
  create?: boolean
}

interface MemorySearch {
  topicId?: string
}

const rootRoute = createRootRoute({
  component: () => <Outlet />,
})

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: () => {
    throw redirect({ to: hasSession() ? '/projects' : '/login' })
  },
})

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  beforeLoad: () => {
    if (hasSession()) {
      throw redirect({ to: '/projects' })
    }
  },
  component: LoginPage,
})

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register',
  beforeLoad: () => {
    if (hasSession()) {
      throw redirect({ to: '/projects' })
    }
  },
  component: RegisterPage,
})

const appLayoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_app',
  beforeLoad: () => {
    if (!hasSession()) {
      throw redirect({ to: '/login' })
    }
  },
  component: AppShell,
})

const projectsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects',
  validateSearch: (search: Record<string, unknown>): ProjectsSearch => ({
    create:
      search.create === true || search.create === '1' || search.create === 'true'
        ? true
        : undefined,
  }),
  component: ProjectsPage,
})

const projectEntryRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects/$projectId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/projects/$projectId/chat', params })
  },
})

const projectChatRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects/$projectId/chat',
  validateSearch: (search: Record<string, unknown>) => parseChatSearch(search),
  component: ChatWorkspacePage,
})

const projectAgentsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects/$projectId/agents',
  component: AgentsPage,
})

const projectMemoryRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects/$projectId/memory',
  validateSearch: (search: Record<string, unknown>): MemorySearch => {
    const topicId =
      typeof search.topicId === 'string' && search.topicId.trim() ? search.topicId : undefined
    return topicId ? { topicId } : {}
  },
  component: MemoryPage,
})

const projectSettingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/projects/$projectId/settings',
  component: ProjectSettingsPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => appLayoutRoute,
  path: '/settings',
  component: ProfileSettingsPage,
})

const routeTree = rootRoute.addChildren([
  indexRoute,
  loginRoute,
  registerRoute,
  appLayoutRoute.addChildren([
    projectsRoute,
    projectEntryRoute,
    projectChatRoute,
    projectAgentsRoute,
    projectMemoryRoute,
    projectSettingsRoute,
    settingsRoute,
  ]),
])

export const createAppRouter = () =>
  createRouter({
    routeTree,
    defaultNotFoundComponent: NotFoundPage,
  })

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
