import { useQueryClient } from '@tanstack/react-query'
import { Link, Outlet, useNavigate, useParams, useRouterState } from '@tanstack/react-router'
import {
  BookOpen,
  Bot,
  Check,
  ChevronsUpDown,
  Folder,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Monitor,
  Moon,
  Plug,
  Plus,
  Settings,
  Sparkles,
  Sun,
  User,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMeQuery, useSignOut } from '@/entities/auth'
import { githubKeys } from '@/entities/github'
import { memoryKeys } from '@/entities/memory'
import { notificationKeys } from '@/entities/notification'
import { projectKeys, useProjectsQuery } from '@/entities/project'
import { skillKeys } from '@/entities/skill'
import { getSessionTokens, setOnSessionExpired } from '@/shared/api/http'
import { realtimeClient } from '@/shared/api/ws'
import { captureReturnTarget } from '@/shared/lib/authRedirect'
import { cn } from '@/shared/lib/cn'
import { type ThemeMode, useTheme } from '@/shared/theme'
import {
  Avatar,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
} from '@/shared/ui'
import { NotificationsPopover } from './NotificationsPopover'

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
    </svg>
  )
}

const PROJECT_NAV = [
  { key: 'chat', label: '对话', to: '/projects/$projectId/chat', icon: MessageSquare },
  { key: 'agents', label: 'Agent', to: '/projects/$projectId/agents', icon: Bot },
  { key: 'memory', label: '记忆', to: '/projects/$projectId/memory', icon: BookOpen },
  { key: 'skills', label: 'Skill', to: '/projects/$projectId/skills', icon: Sparkles },
  { key: 'github', label: 'GitHub', to: '/projects/$projectId/github', icon: GitHubIcon },
  { key: 'mcp', label: 'MCP', to: '/projects/$projectId/mcp', icon: Plug },
] as const

const railItemBase =
  'flex w-[50px] shrink-0 flex-col items-center justify-center gap-1 rounded-[8px] py-2 text-[11px] font-medium leading-none transition-colors max-[900px]:h-8 max-[900px]:w-auto max-[900px]:flex-row max-[900px]:gap-1.5 max-[900px]:px-2.5 max-[900px]:py-0'
const railItemActive =
  'bg-surface-elevated font-semibold text-mark-strong shadow-[var(--shadow-xs)] ring-1 ring-line max-[900px]:bg-mark-soft max-[900px]:shadow-none max-[900px]:ring-0'
const railItemInactive = 'text-ink-500 hover:bg-surface-sunken hover:text-ink-900'

function ProjectSwitcher({ currentProjectId }: { currentProjectId?: string }) {
  const navigate = useNavigate()
  const { data: projects = [], isLoading } = useProjectsQuery()
  const [open, setOpen] = useState(false)
  const currentProject = projects.find((item) => item.id === currentProjectId)
  const label = currentProject?.name ?? '全部项目'

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`切换项目：${label}`}
          className="flex h-[32px] max-w-[260px] items-center gap-1.5 rounded-[8px] px-2 text-[14px] font-medium text-ink-900 transition-colors hover:bg-surface-sunken data-[state=open]:bg-surface-sunken"
        >
          <Folder className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
          <span className="truncate">{label}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[264px] p-1.5">
        <p className="px-2 py-1 text-[11px] font-medium text-ink-400">切换项目</p>
        {isLoading ? (
          <div className="space-y-1.5 p-1">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
          </div>
        ) : projects.length === 0 ? (
          <p className="px-2 py-3 text-[12px] text-ink-400">还没有项目</p>
        ) : (
          <div className="max-h-[260px] space-y-0.5 overflow-y-auto">
            {projects.map((project) => {
              const active = project.id === currentProjectId
              return (
                <PopoverClose key={project.id} asChild>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                      void navigate({
                        to: '/projects/$projectId/chat',
                        params: { projectId: project.id },
                      })
                    }}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13px] transition-colors',
                      active
                        ? 'bg-mark-soft font-medium text-mark-strong'
                        : 'text-ink-700 hover:bg-surface-soft hover:text-ink-900',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    {active ? <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
                  </button>
                </PopoverClose>
              )
            })}
          </div>
        )}
        <div className="mt-1.5 border-t border-line pt-1.5">
          <PopoverClose asChild>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                void navigate({ to: '/projects', search: { create: true } })
              }}
              className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
            >
              <Plus className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
              新建项目
            </button>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  )
}

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: 'light', label: '浅色', icon: Sun },
  { mode: 'dark', label: '深色', icon: Moon },
  { mode: 'system', label: '跟随系统', icon: Monitor },
]

export function AppShell() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const signOut = useSignOut()
  const params = useParams({ strict: false })
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const projectId = typeof params.projectId === 'string' ? params.projectId : undefined

  const { data: me } = useMeQuery()
  const {
    mode: themeMode,
    resolved: resolvedTheme,
    setMode: setThemeMode,
    toggle: toggleTheme,
  } = useTheme()

  useEffect(() => {
    setOnSessionExpired(() => {
      realtimeClient.disconnect()
      queryClient.clear()
      const returnTo =
        typeof window !== 'undefined'
          ? captureReturnTarget({
              pathname: window.location.pathname,
              searchStr: window.location.search,
              hash: window.location.hash,
            })
          : undefined
      void navigate({ to: '/login', search: returnTo ? { redirect: returnTo } : {} })
    })
    return () => setOnSessionExpired(null)
  }, [navigate, queryClient])

  useEffect(() => {
    if (!getSessionTokens()) return
    realtimeClient.connect()
    const unsubFrame = realtimeClient.onFrame((frame) => {
      if (frame.scope === 'notification') {
        void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
        return
      }
      if (!frame.projectId) return
      if (frame.type.startsWith('project.')) {
        void queryClient.invalidateQueries({ queryKey: projectKeys.detail(frame.projectId) })
        void queryClient.invalidateQueries({ queryKey: projectKeys.all })
        return
      }
      if (frame.type.startsWith('memory.')) {
        void queryClient.invalidateQueries({ queryKey: memoryKeys.project(frame.projectId) })
        if (frame.topicId) {
          void queryClient.invalidateQueries({
            queryKey: memoryKeys.topic(frame.projectId, frame.topicId),
          })
        }
        return
      }
      if (frame.type.startsWith('skill.')) {
        void queryClient.invalidateQueries({ queryKey: skillKeys.project(frame.projectId) })
        return
      }
      if (frame.type.startsWith('repository.')) {
        void queryClient.invalidateQueries({ queryKey: githubKeys.repos(frame.projectId) })
      }
    })
    const unsubReconnect = realtimeClient.onReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    })
    return () => {
      unsubFrame()
      unsubReconnect()
      realtimeClient.disconnect()
    }
  }, [queryClient])

  const user = me?.user

  return (
    <div className="grid h-screen grid-cols-[64px_minmax(0,1fr)] grid-rows-[52px_minmax(0,1fr)] bg-surface max-[900px]:grid-cols-1 max-[900px]:grid-rows-[52px_44px_minmax(0,1fr)]">
      <header className="col-span-full flex items-center justify-between gap-3 border-b border-line bg-surface px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to="/projects"
            className="text-[15px] font-semibold tracking-[-0.03em] text-ink-900 hover:text-ink-700"
          >
            Qgents
          </Link>
          <span className="text-ink-300 select-none" aria-hidden="true">
            /
          </span>
          <ProjectSwitcher currentProjectId={projectId} />
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === 'dark' ? '切换浅色模式' : '切换黑夜模式'}
            title={resolvedTheme === 'dark' ? '切换浅色模式' : '切换黑夜模式'}
            className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[8px] text-ink-500 transition-colors hover:bg-surface-sunken hover:text-ink-900"
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-[16px] w-[16px]" aria-hidden="true" />
            ) : (
              <Moon className="h-[16px] w-[16px]" aria-hidden="true" />
            )}
          </button>

          <NotificationsPopover />

          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="用户菜单"
                className="inline-flex h-[32px] w-[32px] items-center justify-center rounded-[8px] transition-colors hover:bg-surface-sunken"
              >
                <Avatar name={user?.displayName ?? 'U'} src={user?.avatarUrl} size="sm" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[232px] p-1.5">
              <div className="border-b border-line px-2.5 py-2">
                <p className="truncate text-[13px] font-semibold text-ink-900">
                  {user?.displayName ?? '加载中…'}
                </p>
                <p className="truncate text-[12px] text-ink-400">{user?.email ?? ''}</p>
              </div>

              <div className="border-b border-line px-2 py-2">
                <div className="grid grid-cols-3 gap-1 rounded-[7px] bg-surface-sunken p-0.5">
                  {THEME_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const active = themeMode === opt.mode
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => setThemeMode(opt.mode)}
                        className={cn(
                          'flex h-[26px] items-center justify-center gap-1 rounded-[5px] text-[11px] font-medium transition-colors',
                          active
                            ? 'bg-surface-elevated text-ink-900 shadow-[var(--shadow-xs)]'
                            : 'text-ink-500 hover:text-ink-900',
                        )}
                      >
                        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{opt.label === '跟随系统' ? '自动' : opt.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="mt-1 space-y-0.5">
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void navigate({ to: '/projects' })}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                  >
                    <LayoutGrid className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                    全部项目
                  </button>
                </PopoverClose>
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void navigate({ to: '/settings' })}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                  >
                    <User className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                    个人设置
                  </button>
                </PopoverClose>
                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => void signOut().then(() => navigate({ to: '/login' }))}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-danger hover:bg-danger-soft"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    退出登录
                  </button>
                </PopoverClose>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </header>

      <nav
        aria-label="主导航"
        className="flex flex-col items-center justify-between border-r border-line bg-surface-rail py-2.5 max-[900px]:flex-row max-[900px]:overflow-x-auto max-[900px]:border-r-0 max-[900px]:border-b max-[900px]:px-3 max-[900px]:py-1"
      >
        <div className="flex flex-col items-center gap-1 max-[900px]:flex-row">
          {projectId ? (
            PROJECT_NAV.map((item) => {
              const Icon = item.icon
              const active = pathname.startsWith(`/projects/${projectId}/${item.key}`)
              return (
                <Link
                  key={item.key}
                  to={item.to}
                  params={{ projectId }}
                  aria-current={active ? 'page' : undefined}
                  className={cn(railItemBase, active ? railItemActive : railItemInactive)}
                >
                  <Icon className="h-[17px] w-[17px]" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              )
            })
          ) : (
            <Link
              to="/projects"
              aria-current={pathname === '/projects' ? 'page' : undefined}
              className={cn(
                railItemBase,
                pathname === '/projects' ? railItemActive : railItemInactive,
              )}
            >
              <LayoutGrid className="h-[17px] w-[17px]" aria-hidden="true" />
              <span>项目</span>
            </Link>
          )}
        </div>

        <div className="flex flex-col items-center gap-1 max-[900px]:flex-row">
          {projectId ? (
            <Link
              to="/projects/$projectId/settings"
              params={{ projectId }}
              aria-current={
                pathname.startsWith(`/projects/${projectId}/settings`) ? 'page' : undefined
              }
              className={cn(
                railItemBase,
                pathname.startsWith(`/projects/${projectId}/settings`)
                  ? railItemActive
                  : railItemInactive,
              )}
            >
              <Settings className="h-[17px] w-[17px]" aria-hidden="true" />
              <span>设置</span>
            </Link>
          ) : (
            <Link
              to="/settings"
              aria-current={pathname === '/settings' ? 'page' : undefined}
              className={cn(
                railItemBase,
                pathname === '/settings' ? railItemActive : railItemInactive,
              )}
            >
              <Settings className="h-[17px] w-[17px]" aria-hidden="true" />
              <span>设置</span>
            </Link>
          )}
        </div>
      </nav>

      <main className="min-h-0 min-w-0 overflow-auto bg-surface">
        <Outlet />
      </main>
    </div>
  )
}
