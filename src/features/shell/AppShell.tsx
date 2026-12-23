import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { Folder, LogOut, Search, Settings, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useMeQuery } from '@/entities/auth'
import { useSignOut } from '@/features/auth/useSignOut'
import { cn } from '@/shared/lib/cn'
import {
  Avatar,
  BrandMark,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@/shared/ui'
import { CommandPalette } from './CommandPalette'

const navItems = [
  { to: '/projects', label: '项目', ariaLabel: '项目', icon: Folder },
  { to: '/settings', label: '设置', ariaLabel: '个人设置', icon: Settings },
] as const

export function AppShell() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const navigate = useNavigate()
  const { data: user } = useMeQuery()
  const { signOut } = useSignOut()
  const [commandOpen, setCommandOpen] = useState(false)

  const sectionTitle = pathname.startsWith('/settings') ? '个人设置' : '项目'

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
        {navItems.map((item) => {
          const active = pathname.startsWith(item.to)
          const Icon = item.icon
          return (
            <button
              key={item.to}
              type="button"
              onClick={() => void navigate({ to: item.to })}
              aria-label={item.ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex w-12 flex-col items-center justify-center gap-1 rounded-[10px] border py-2 text-[11px] font-medium transition-colors max-[900px]:h-8 max-[900px]:w-auto max-[900px]:flex-row max-[900px]:gap-1.5 max-[900px]:px-2.5 max-[900px]:py-0',
                active
                  ? 'border-line bg-surface text-mark shadow-xs'
                  : 'border-transparent text-ink-500 hover:bg-surface hover:text-ink-900',
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark className="h-6 w-6" />
            <span className="h-4 w-px bg-line-strong" aria-hidden="true" />
            <span className="truncate text-[14px] font-medium text-ink-900">{sectionTitle}</span>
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
