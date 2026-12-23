import { Folder } from 'lucide-react'
import { useProjectsQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Button, EmptyState, Skeleton, Tag } from '@/shared/ui'

const roleLabels: Record<string, string> = {
  PROJECT_ADMIN: '管理员',
  MEMBER: '成员',
}

function roleTone(role: string): 'agent' | 'neutral' {
  return role === 'PROJECT_ADMIN' ? 'agent' : 'neutral'
}

export function ProjectsPlaceholderPage() {
  const { data: projects, isLoading, isError, error, refetch } = useProjectsQuery()

  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          项目
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          管理团队项目，与成员和 AI 代理在同一个空间协作。
        </p>
      </header>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-[104px] w-full rounded-[12px]" />
          <Skeleton className="h-[104px] w-full rounded-[12px]" />
        </div>
      ) : isError ? (
        <EmptyState
          title="无法加载项目"
          description={getRequestErrorMessage(error)}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      ) : !projects || projects.length === 0 ? (
        <EmptyState
          icon={<Folder className="h-5 w-5" aria-hidden="true" />}
          title="还没有项目"
          description="创建或加入项目后，就可以在这里与团队和 Qgent 一起推进工作。"
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {projects.map((project) => (
            <li
              key={project.id}
              className="rounded-[12px] border border-line bg-surface p-4 shadow-xs transition-colors hover:border-line-strong"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[14px] font-semibold text-ink-900">
                    {project.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-500">
                    {project.description || '暂无项目描述'}
                  </p>
                </div>
                <Tag tone={roleTone(project.role)}>{roleLabels[project.role] ?? project.role}</Tag>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
