import { Link, Outlet, useNavigate, useParams, useRouterState } from '@tanstack/react-router'
import {
  BookOpen,
  Bot,
  Check,
  ChevronsUpDown,
  Folder,
  LogOut,
  MessageSquare,
  Plus,
  Search,
  Settings,
  User,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMeQuery } from '@/entities/auth'
import { useProjectsQuery } from '@/entities/project'
import { useSignOut } from '@/features/auth/useSignOut'
import { getSessionTokens } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'
import { cn } from '@/shared/lib/cn'
import {
  Avatar,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
} from '@/shared/ui'
import { CommandPalette } from './CommandPalette'

const projectNavItems = [
  { to: '/projects/$projectId/chat', section: 'chat', label: '对话', icon: MessageSquare },
  { to: '/projects/$projectId/agents', section: 'agents', label: 'Agent', icon: Bot },
  { to: '/projects/$projectId/memory', section: 'memory', label: '记忆', icon: BookOpen },
  { to: '/projects/$projectId/settings', section: 'settings', label: '项目设置', icon: Settings },
] as const

const railItemBase =
  'relative flex w-[52px] shrink-0 flex-col items-center justify-center gap-1 rounded-[8px] py-2 text-[12px] font-medium leading-none transition-colors max-[900px]:h-9 max-[900px]:w-auto max-[900px]:flex-row max-[900px]:gap-1.5 max-[900px]:px-2.5 max-[900px]:py-0'
const railItemActive =
  'bg-surface font-semibold text-mark-strong shadow-xs ring-1 ring-line max-[900px]:bg-mark-soft max-[900px]:shadow-none max-[900px]:ring-0'
const railItemInactive = 'text-ink-500 hover:bg-surface-sunken hover:text-ink-900'

function ProjectSwitcher({ currentProjectId }: { currentProjectId: string }) {
  const navigate = useNavigate()
  const { data: projects, isLoading } = useProjectsQuery()
  const [open, setOpen] = useState(false)
  const currentProject = projects?.find((project) => project.id === currentProjectId)
  const triggerLabel = currentProject?.name ?? '…'

  function goToProject(projectId: string) {
    setOpen(false)
    void navigate({ to: '/projects/$projectId/chat', params: { projectId } })
  }

  function goToCreateProject() {
    setOpen(false)
    void navigate({ to: '/projects', search: { create: true } })
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`切换项目：${triggerLabel}`}
          title="切换项目"
          className="flex h-[34px] min-w-0 max-w-[260px] items-center gap-1.5 rounded-[8px] border-0 bg-transparent px-2 text-[14px] font-semibold text-ink-900 transition-colors hover:bg-surface-sunken data-[state=open]:bg-surface-sunken"
        >
          <Folder className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="truncate">{triggerLabel}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[288px] p-1.5">
        <p className="px-2 py-1.5 text-[12px] font-medium text-ink-400">切换项目</p>

        {isLoading ? (
          <div className="flex flex-col gap-1.5 p-1">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : !projects || projects.length === 0 ? (
          <p className="px-2 py-3 text-[12px] text-ink-400">还没有可访问的项目</p>
        ) : (
          <div className="flex max-h-[260px] flex-col gap-0.5 overflow-y-auto">
            {projects.map((project) => {
              const active = project.id === currentProjectId
              return (
                <PopoverClose key={project.id} asChild>
                  <button
                    type="button"
                    onClick={() => goToProject(project.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-[8px] px-2 py-2 text-left transition-colors',
                      active
                        ? 'bg-mark-soft text-mark-strong'
                        : 'text-ink-700 hover:bg-surface-soft hover:text-ink-900',
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          'block truncate text-[13px]',
                          active ? 'font-medium' : 'font-normal',
                        )}
                      >
                        {project.name}
                      </span>
                      {project.description ? (
                        <span className="mt-0.5 block truncate text-[12px] leading-snug text-ink-400">
                          {project.description}
                        </span>
                      ) : null}
                    </span>
                    {active ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                  </button>
                </PopoverClose>
              )
            })}
          </div>
        )}

        <div className="my-1 h-px bg-line" />

        <PopoverClose asChild>
          <button
            type="button"
            onClick={goToCreateProject}
            className="flex w-full items-center gap-2 rounded-[8px] px-2 py-2 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
          >
            <Plus className="h-4 w-4 text-ink-400" aria-hidden="true" />
            新建项目
          </button>
        </PopoverClose>
      </PopoverContent>
    </Popover>
  )
}

export function AppShell() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const params = useParams({ strict: false })
  const navigate = useNavigate()
  const { data: user } = useMeQuery()
  const { signOut } = useSignOut()
  const [commandOpen, setCommandOpen] = useState(false)

  const projectId =
    typeof params.projectId === 'string' && params.projectId.length > 0
      ? params.projectId
      : undefined
  const projectBasePath = projectId ? `/projects/${encodeURIComponent(projectId)}` : undefined
  const projectSection =
    projectBasePath && pathname.startsWith(`${projectBasePath}/`)
      ? (pathname.slice(projectBasePath.length + 1).split('/')[0] ?? '')
      : ''
  const isProjectPage = pathname === '/projects'
  const isPersonalSettings = pathname === '/settings'
  const pageTitle = isPersonalSettings ? '设置' : '项目'
  const shortcutLabel =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)
      ? 'Cmd K'
      : 'Ctrl K'

  useEffect(() => {
    if (getSessionTokens()) {
      realtimeClient.connect()
    }
    return () => {
      realtimeClient.disconnect()
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((current) => !current)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <>
      <div className="grid h-[100dvh] min-h-0 grid-cols-[64px_minmax(0,1fr)] grid-rows-[56px_minmax(0,1fr)] bg-surface text-ink-700 max-[900px]:grid-cols-[minmax(0,1fr)] max-[900px]:grid-rows-[52px_minmax(0,1fr)_auto]">
        <header className="col-span-full row-start-1 flex h-14 min-w-0 items-center gap-3 border-b border-line bg-surface px-5 max-[900px]:h-[52px] max-[900px]:px-3">
          <Link
            to="/projects"
            aria-label="Qgents"
            className="flex shrink-0 items-center text-[18px] font-semibold leading-none tracking-[-0.04em] text-ink-900"
          >
            Qgents
          </Link>
          <span
            aria-hidden="true"
            className="h-[18px] w-px shrink-0 -skew-x-[15deg] bg-line-strong"
          />
          {projectId ? (
            <ProjectSwitcher currentProjectId={projectId} />
          ) : (
            <span className="truncate text-[14px] font-semibold tracking-[-0.01em] text-ink-900">
              {pageTitle}
            </span>
          )}

          <div className="ml-auto flex items-center gap-3 max-[900px]:gap-1.5">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="打开命令菜单"
              className="flex h-[34px] w-[clamp(220px,22vw,310px)] items-center gap-2 rounded-[10px] border border-transparent bg-surface-rail px-2.5 text-[13px] text-ink-400 transition-colors hover:border-line-strong hover:text-ink-900 max-[660px]:w-[34px] max-[660px]:justify-center max-[660px]:px-0"
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden truncate sm:inline">搜索或跳转</span>
              <kbd className="ml-auto hidden rounded-[5px] border border-line bg-surface px-1.5 py-0.5 font-sans text-[12px] font-medium tabular-nums text-ink-500 sm:inline">
                {shortcutLabel}
              </kbd>
            </button>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`账户菜单：${user?.display_name ?? '账户'}`}
                  className="rounded-[10px] transition-shadow hover:shadow-[0_0_0_3px_var(--color-surface-sunken)] data-[state=open]:shadow-[0_0_0_3px_var(--color-surface-sunken)]"
                >
                  <Avatar name={user?.display_name} email={user?.email} size="sm" decorative />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64">
                <div className="mb-1 flex items-center gap-3 border-b border-line px-2 py-2 pb-3">
                  <Avatar name={user?.display_name} email={user?.email} size="lg" decorative />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink-900">
                      {user?.display_name ?? '账户'}
                    </p>
                    <p className="truncate text-[12px] text-ink-400">{user?.email ?? ''}</p>
                  </div>
                </div>
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void navigate({ to: '/settings' })}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
                  >
                    <User className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    个人设置
                  </button>
                </PopoverClose>
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
                  >
                    <LogOut className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    退出登录
                  </button>
                </PopoverClose>
              </PopoverContent>
            </Popover>
          </div>
        </header>

        <nav
          aria-label="主导航"
          className="col-start-1 row-start-2 flex min-h-0 flex-col items-center gap-1 overflow-y-auto border-r border-line bg-surface-rail py-3 max-[900px]:col-start-1 max-[900px]:row-start-3 max-[900px]:w-full max-[900px]:flex-row max-[900px]:justify-start max-[900px]:overflow-x-auto max-[900px]:border-r-0 max-[900px]:border-t max-[900px]:bg-surface max-[900px]:px-2 max-[900px]:py-1.5"
        >
          {projectId ? (
            <>
              <Link
                to="/projects"
                activeOptions={{ exact: true }}
                aria-label="全部项目"
                aria-current={isProjectPage ? 'page' : undefined}
                className={cn(railItemBase, isProjectPage ? railItemActive : railItemInactive)}
              >
                <Folder className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                <span>全部项目</span>
              </Link>

              <span
                className="my-1 h-px w-8 shrink-0 bg-line max-[900px]:mx-1 max-[900px]:my-0 max-[900px]:h-6 max-[900px]:w-px"
                aria-hidden="true"
              />

              {projectNavItems.map((item) => {
                const Icon = item.icon
                const active =
                  item.section === 'chat'
                    ? projectSection === '' || projectSection === 'chat'
                    : projectSection === item.section
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    params={{ projectId }}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={cn(railItemBase, active ? railItemActive : railItemInactive)}
                  >
                    <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                )
              })}
            </>
          ) : (
            <Link
              to="/projects"
              activeOptions={{ exact: true }}
              aria-label="项目"
              aria-current={isProjectPage ? 'page' : undefined}
              className={cn(railItemBase, isProjectPage ? railItemActive : railItemInactive)}
            >
              <Folder className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span>项目</span>
            </Link>
          )}

          <div className="mt-auto flex flex-col items-center max-[900px]:ml-auto max-[900px]:mt-0">
            <Link
              to="/settings"
              aria-label="个人设置"
              aria-current={isPersonalSettings ? 'page' : undefined}
              className={cn(railItemBase, isPersonalSettings ? railItemActive : railItemInactive)}
            >
              <User className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span>个人设置</span>
            </Link>
          </div>
        </nav>

        <div className="col-start-2 row-start-2 flex min-h-0 min-w-0 flex-col max-[900px]:col-start-1 max-[900px]:row-start-2">
          <main className="min-h-0 flex-1 overflow-y-auto bg-surface">
            <Outlet />
          </main>
        </div>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </>
  )
}
