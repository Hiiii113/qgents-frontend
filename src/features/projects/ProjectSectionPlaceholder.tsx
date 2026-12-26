import { useParams } from '@tanstack/react-router'
import { EmptyState } from '@/shared/ui'

export function ProjectSectionPlaceholder({
  title,
  description,
}: {
  title: string
  description: string
}) {
  const { projectId } = useParams({ strict: false }) as { projectId?: string }
  return (
    <div className="mx-auto max-w-[960px] px-6 py-10">
      <h1 className="mb-4 text-[22px] font-semibold tracking-[-0.02em] text-ink-900">{title}</h1>
      <EmptyState
        title={`${title} 准备就绪`}
        description={`${description}（项目 #${projectId ?? '-'}）`}
      />
    </div>
  )
}
