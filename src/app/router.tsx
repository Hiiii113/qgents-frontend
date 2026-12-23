import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from '@tanstack/react-router'
import { LoginPage } from '@/features/auth/LoginPage'
import { RegisterPage } from '@/features/auth/RegisterPage'
import { ProjectsPlaceholderPage } from '@/features/projects/ProjectsPlaceholderPage'
import { ProfileSettingsPage } from '@/features/settings/ProfileSettingsPage'
import { AppShell } from '@/features/shell/AppShell'
import { getSessionTokens } from '@/shared/api/http'

function hasSession(): boolean {
  return getSessionTokens() !== null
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
  component: ProjectsPlaceholderPage,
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
  appLayoutRoute.addChildren([projectsRoute, settingsRoute]),
])

export const createAppRouter = () =>
  createRouter({
    routeTree,
  })

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
