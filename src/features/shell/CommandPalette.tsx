import { useNavigate } from '@tanstack/react-router'
import { Command } from 'cmdk'
import { Folder, Search, Settings } from 'lucide-react'
import { useProjectsQuery } from '@/entities/project'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/shared/ui'

export interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const navigate = useNavigate()
  const { data: projects } = useProjectsQuery()

  function goTo(to: '/projects' | '/settings') {
    onOpenChange(false)
    void navigate({ to })
  }

  function goToProject(projectId: string) {
    onOpenChange(false)
    void navigate({ to: '/projects/$projectId/chat', params: { projectId } })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="max-w-[520px] overflow-hidden p-0">
        <DialogTitle className="sr-only">命令菜单</DialogTitle>
        <DialogDescription className="sr-only">快速跳转到项目或个人设置</DialogDescription>
        <Command label="命令菜单" className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-line px-3.5">
            <Search className="h-4 w-4 text-ink-400" aria-hidden="true" />
            <Command.Input
              placeholder="搜索项目或页面..."
              className="h-11 w-full bg-transparent text-[14px] text-ink-900 outline-none placeholder:text-ink-400"
            />
          </div>
          <Command.List className="max-h-[320px] overflow-y-auto p-1.5">
            <Command.Empty className="py-7 text-center text-[13px] text-ink-400">
              没有匹配的结果
            </Command.Empty>

            {projects && projects.length > 0 ? (
              <Command.Group
                heading="项目"
                className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-400"
              >
                {projects.map((project) => (
                  <Command.Item
                    key={project.id}
                    value={`${project.name} ${project.description} ${project.id}`}
                    onSelect={() => goToProject(project.id)}
                    className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] text-ink-700 outline-none data-[selected=true]:bg-mark-soft data-[selected=true]:text-mark"
                  >
                    <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{project.name}</span>
                    {project.description ? (
                      <span className="hidden max-w-[180px] truncate text-[12px] text-ink-400 sm:inline">
                        {project.description}
                      </span>
                    ) : null}
                  </Command.Item>
                ))}
              </Command.Group>
            ) : null}

            <Command.Group
              heading="导航"
              className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[12px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-400"
            >
              <Command.Item
                value="全部项目 项目列表 projects"
                onSelect={() => goTo('/projects')}
                className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] text-ink-700 outline-none data-[selected=true]:bg-mark-soft data-[selected=true]:text-mark"
              >
                <Folder className="h-4 w-4" aria-hidden="true" />
                <span>全部项目</span>
              </Command.Item>
              <Command.Item
                value="个人设置 设置 资料 settings"
                onSelect={() => goTo('/settings')}
                className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 text-[13px] text-ink-700 outline-none data-[selected=true]:bg-mark-soft data-[selected=true]:text-mark"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                <span>个人设置</span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
