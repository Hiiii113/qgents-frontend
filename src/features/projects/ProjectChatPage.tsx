import { useParams } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useProjectQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Button, EmptyState, Skeleton } from '@/shared/ui'

export function ProjectChatPage() {
  const params = useParams({ strict: false })
  const projectId = typeof params.projectId === 'string' ? params.projectId : ''
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(projectId)

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="mt-2 h-4 w-72" />
        <Skeleton className="mt-6 h-[320px] w-full rounded-[12px]" />
      </div>
    )
  }

  if (isError || !project) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8">
        <EmptyState
          title="无法加载项目"
          description={error ? getRequestErrorMessage(error) : '项目不存在或你没有访问权限。'}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col px-5 py-8 sm:px-8">
      <header className="mb-6">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          {project.name}
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          {project.description || '进入对话，与团队成员和 @Qgent 一起协作。'}
        </p>
      </header>

      <div className="flex flex-1 items-center justify-center rounded-[12px] border border-line bg-surface-soft px-6 py-16">
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
          title="对话画布已就绪"
          description="消息流、@Agent 协作与实时运行将在下一阶段接入。"
          className="w-full max-w-[520px] border-solid bg-surface"
        />
      </div>
    </div>
  )
}
