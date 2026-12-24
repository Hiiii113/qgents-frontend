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
  BrandMark,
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
  'relative flex w-12 flex-col items-center justify-center gap-1 rounded-[10px] border py-2 text-[11px] font-medium leading-none transition-colors max-[900px]:h-8 max-[900px]:w-auto max-[900px]:flex-row max-[900px]:gap-1.5 max-[900px]:px-2.5 max-[900px]:py-0'
const railItemActive = 'border-line bg-surface text-mark shadow-xs'
const railItemInactive = 'border-transparent text-ink-500 hover:bg-surface hover:text-ink-900'

function RailIndicator({ active }: { active: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute -left-2 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-mark transition-opacity max-[900px]:hidden',
        active ? 'opacity-100' : 'opacity-0',
      )}
    />
  )
}

function ProjectSwitcher({
  currentProjectId,
  pathname,
}: {
  currentProjectId: string | undefined
  pathname: string
}) {
  const navigate = useNavigate()
  const { data: projects, isLoading } = useProjectsQuery()
  const [open, setOpen] = useState(false)
  const currentProject = currentProjectId
    ? projects?.find((project) => project.id === currentProjectId)
    : undefined
  const fallbackLabel = pathname.startsWith('/settings') ? '个人设置' : '项目'
  const triggerLabel = currentProject?.name ?? fallbackLabel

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
          className="flex h-8 min-w-0 max-w-[240px] items-center gap-1.5 rounded-[8px] border border-transparent px-2 text-[13px] font-medium text-ink-900 transition-colors hover:border-line hover:bg-surface-soft"
        >
          <Folder className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="truncate">{triggerLabel}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[284px] p-1.5">
        <p className="px-2 py-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
          切换项目
        </p>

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
                      'flex w-full items-center gap-2 rounded-[7px] px-2 py-2 text-left transition-colors',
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
                        <span className="mt-0.5 block truncate text-[11px] leading-snug text-ink-400">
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
            className="flex w-full items-center gap-2 rounded-[7px] px-2 py-2 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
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
    <div className="flex h-screen min-h-screen bg-surface text-ink-700 max-[900px]:flex-col">
      <aside className="flex w-16 shrink-0 flex-col items-center gap-1 border-r border-line bg-surface-rail px-2 py-3 max-[900px]:h-12 max-[900px]:w-full max-[900px]:flex-row max-[900px]:gap-2 max-[900px]:border-b max-[900px]:border-r-0 max-[900px]:px-3 max-[900px]:py-0">
        {projectId ? (
          <>
            <Link
              to="/projects"
              activeOptions={{ exact: true }}
              aria-label="全部项目"
              aria-current={isProjectPage ? 'page' : undefined}
              className={cn(railItemBase, isProjectPage ? railItemActive : railItemInactive)}
            >
              <RailIndicator active={isProjectPage} />
              <Folder className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              <span>全部项目</span>
            </Link>

            <span
              className="my-1 h-px w-8 bg-line max-[900px]:my-0 max-[900px]:h-6 max-[900px]:w-px"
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
                  <RailIndicator active={active} />
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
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
            <RailIndicator active={isProjectPage} />
            <Folder className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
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
            <RailIndicator active={isPersonalSettings} />
            <User className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
            <span>个人设置</span>
          </Link>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark className="h-6 w-6" />
            <span className="h-4 w-px bg-line-strong" aria-hidden="true" />
            <ProjectSwitcher currentProjectId={projectId} pathname={pathname} />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="打开命令菜单 (Cmd+K)"
              className="flex h-8 items-center gap-2 rounded-[8px] border border-line bg-surface-soft px-2.5 text-[12px] text-ink-400 transition-colors hover:border-line-strong hover:text-ink-700"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">搜索或跳转</span>
              <kbd className="rounded-[4px] border border-line bg-surface px-1.5 py-0.5 font-sans text-[11px] tabular-nums text-ink-400">
                ⌘K
              </kbd>
            </button>

            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`账户菜单：${user?.display_name ?? '账户'}`}
                  className="flex h-8 items-center gap-1.5 rounded-full border border-line bg-surface pl-1 pr-2 transition-colors hover:border-line-strong hover:bg-surface-soft"
                >
                  <Avatar name={user?.display_name} email={user?.email} size="xs" decorative />
                  <span className="hidden max-w-[120px] truncate text-[13px] text-ink-700 sm:inline">
                    {user?.display_name ?? '账户'}
                  </span>
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-64">
                <div className="flex items-center gap-2.5 px-2 py-2">
                  <Avatar name={user?.display_name} email={user?.email} size="sm" decorative />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink-900">
                      {user?.display_name ?? '账户'}
                    </p>
                    <p className="truncate text-[12px] text-ink-400">{user?.email ?? ''}</p>
                  </div>
                </div>
                <div className="my-1 h-px bg-line" />
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void navigate({ to: '/settings' })}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
                  >
                    <User className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    个人设置
                  </button>
                </PopoverClose>
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
                  >
                    <LogOut className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    退出登录
                  </button>
                </PopoverClose>
              </PopoverContent>
            </Popover>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto bg-surface">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  )
}
