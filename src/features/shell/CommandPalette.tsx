import { useNavigate } from '@tanstack/react-router'
import { Command } from 'cmdk'
import {
  BookOpen,
  Bot,
  Folder,
  FolderPlus,
  GitBranch,
  MessageSquare,
  Plug,
  Search,
  Settings,
  Sparkles,
  User,
} from 'lucide-react'
import { useEffect } from 'react'
import { useProjectsQuery } from '@/entities/project'
import { Dialog, DialogContent } from '@/shared/ui'

export interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentProjectId?: string
}

export function CommandPalette({ open, onOpenChange, currentProjectId }: CommandPaletteProps) {
  const navigate = useNavigate()
  const { data: projects = [] } = useProjectsQuery()

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  function runAndClose(action: () => void | Promise<void>) {
    onOpenChange(false)
    void action()
  }

  const itemClass =
    'flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] text-ink-700 aria-selected:bg-mark-soft aria-selected:text-mark-strong'

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="快速跳转"
        hideClose
        className="w-[min(92vw,540px)] overflow-hidden p-0 [&>div:first-child]:sr-only"
      >
        <Command label="全局命令面板" className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
            <Search className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
            <Command.Input
              placeholder="搜索项目、模块或快捷操作…"
              className="w-full bg-transparent text-[14px] text-ink-900 placeholder:text-ink-400 focus:outline-none"
            />
            <kbd className="rounded-[5px] border border-line bg-surface-soft px-1.5 py-0.5 font-mono text-[11px] text-ink-400">
              ESC
            </kbd>
          </div>

          <Command.List className="max-h-[360px] overflow-y-auto p-2">
            <Command.Empty className="py-8 text-center text-[13px] text-ink-400">
              没有找到匹配项
            </Command.Empty>

            {currentProjectId ? (
              <Command.Group
                heading="当前项目"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-400"
              >
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/chat',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  对话（Topic 与私聊）
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/agents',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <Bot className="h-4 w-4" aria-hidden="true" />
                  Agent 管理
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/memory',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" />
                  项目与 Topic 记忆
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/skills',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Skill 目录
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/code',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <GitBranch className="h-4 w-4" aria-hidden="true" />
                  代码与 GitHub
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/mcp',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <Plug className="h-4 w-4" aria-hidden="true" />
                  MCP 连接配置
                </Command.Item>
                <Command.Item
                  className={itemClass}
                  onSelect={() =>
                    runAndClose(() =>
                      navigate({
                        to: '/projects/$projectId/settings',
                        params: { projectId: currentProjectId },
                      }),
                    )
                  }
                >
                  <Settings className="h-4 w-4" aria-hidden="true" />
                  项目设置与成员
                </Command.Item>
              </Command.Group>
            ) : null}

            {projects.length > 0 ? (
              <Command.Group
                heading="切换项目"
                className="mt-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-400"
              >
                {projects.map((project) => (
                  <Command.Item
                    key={project.id}
                    value={`project ${project.name} ${project.description}`}
                    className={itemClass}
                    onSelect={() =>
                      runAndClose(() =>
                        navigate({
                          to: '/projects/$projectId/chat',
                          params: { projectId: project.id },
                        }),
                      )
                    }
                  >
                    <Folder className="h-4 w-4 text-ink-400" aria-hidden="true" />
                    <span className="truncate">{project.name}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            <Command.Group
              heading="工作台"
              className="mt-1 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-400"
            >
              <Command.Item
                className={itemClass}
                onSelect={() =>
                  runAndClose(() => navigate({ to: '/projects', search: { create: true } }))
                }
              >
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                新建项目
              </Command.Item>
              <Command.Item
                className={itemClass}
                onSelect={() => runAndClose(() => navigate({ to: '/settings' }))}
              >
                <User className="h-4 w-4" aria-hidden="true" />
                个人设置
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
