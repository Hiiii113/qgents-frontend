import { Suspense } from 'react'
import { Outlet, useLocation, useMatch, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { projectApi, teamApi } from '@/api'
import { useCurrentTeamId } from '@/store/appUiStore'
import { useRememberTeam } from '@/hooks/useRememberTeam'
import { useRealtimeEvents } from '@/realtime/useRealtimeEvents'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { PageLoader } from '@/components/PageLoader'
import { AppBar } from './AppBar'
import { Rail } from './Rail'
import { GithubBanner } from './GithubBanner'
import './shell.css'

/**
 * 应用外壳：左侧竖轨承担项目/团队业务导航，顶栏提供项目切换、搜索、通知与账户菜单。
 * 团队切换、建团队、加团队在产品设置里；项目切换不带上一个项目的群定位。
 */
export function AppShell() {
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const storeTeamId = useCurrentTeamId()
  const projectId = /^\/app\/projects\/([^/]+)/.exec(pathname)?.[1] ?? null
  const routeTeamId = /^\/app\/teams\/([^/]+)/.exec(pathname)?.[1] ?? null
  const chatMatch = useMatch('/app/projects/:projectId/chat')
  const isSettings = pathname.startsWith('/app/settings')

  useRealtimeEvents()

  const project = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectApi.getById(projectId ?? ''),
    enabled: Boolean(projectId),
  })
  const teamId =
    project.data?.teamId ?? routeTeamId ?? params.get('teamId') ?? storeTeamId ?? null
  const team = useQuery({
    queryKey: ['teams', teamId],
    queryFn: () => teamApi.getById(teamId ?? ''),
    enabled: Boolean(teamId),
  })
  const projects = useQuery({
    queryKey: ['teams', teamId, 'projects'],
    queryFn: () => projectApi.listByTeam(teamId ?? ''),
    enabled: Boolean(teamId),
  })
  useRememberTeam(teamId ?? undefined)

  const mode = projectId ? 'project' : isSettings ? 'settings' : 'team'

  return (
    <div className="shell">
      <AppBar
        mode={mode}
        team={team.data}
        teamId={teamId}
        projects={projects.data}
        projectsPending={projects.isLoading}
        project={project.data}
        projectId={projectId}
        chatEnabled={Boolean(chatMatch)}
      />
      <Rail mode={mode} teamId={teamId} projectId={projectId} />
      <section className="workspace">
        {teamId ? (
          <GithubBanner key={teamId} teamId={teamId} />
        ) : null}
        <ErrorBoundary resetKey={pathname}>
          <Suspense
            fallback={
              <div className="canvas-status">
                <PageLoader />
              </div>
            }
          >
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </section>
    </div>
  )
}
