import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { BookOpen, FileText, Lock } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import {
  memoryKeys,
  useProjectMemoryQuery,
  useProjectTopicsQuery,
  useTopicMemoryQuery,
} from '@/entities/memory'
import { useProjectQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { ApiError } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { Button, EmptyState, extractHeadings, Markdown, Skeleton, Tag } from '@/shared/ui'

type MemoryScope = { kind: 'project' } | { kind: 'topic'; topicId: string }

function formatDateTime(value?: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function MemoryPage() {
  const params = useParams({ strict: false })
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const projectId = typeof params.projectId === 'string' ? params.projectId : ''
  const topicIdParam =
    'topicId' in search && typeof search.topicId === 'string' && search.topicId
      ? search.topicId
      : undefined
  const scope: MemoryScope = topicIdParam
    ? { kind: 'topic', topicId: topicIdParam }
    : { kind: 'project' }
  const activeTopicId = scope.kind === 'topic' ? scope.topicId : ''

  function setScope(nextScope: MemoryScope) {
    void navigate({
      to: '/projects/$projectId/memory',
      params: { projectId },
      search: nextScope.kind === 'topic' ? { topicId: nextScope.topicId } : {},
    })
  }

  const projectQuery = useProjectQuery(projectId)
  const topicsQuery = useProjectTopicsQuery(projectId)
  const projectMemoryQuery = useProjectMemoryQuery(projectId, scope.kind === 'project')
  const topicMemoryQuery = useTopicMemoryQuery(projectId, activeTopicId, scope.kind === 'topic')

  const activeQuery = scope.kind === 'project' ? projectMemoryQuery : topicMemoryQuery
  const { data: document, isLoading, isError, error, refetch } = activeQuery
  const topics = topicsQuery.data
  const activeTopic =
    scope.kind === 'topic' ? topics?.find((topic) => topic.id === scope.topicId) : undefined
  const isForbidden = isError && error instanceof ApiError && error.status === 403

  useEffect(() => {
    if (!isForbidden) return
    const queryKey = activeTopicId
      ? memoryKeys.topic(projectId, activeTopicId)
      : memoryKeys.project(projectId)
    const cachedQuery = queryClient.getQueryCache().find({ queryKey, exact: true })
    if (cachedQuery && cachedQuery.state.data !== undefined) {
      cachedQuery.setState({ data: undefined, dataUpdatedAt: 0 })
    }
  }, [activeTopicId, isForbidden, projectId, queryClient])

  const content = isError ? '' : (document?.content ?? '')
  const headings = useMemo(() => extractHeadings(content), [content])

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <header className="mb-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-400">
          {projectQuery.data?.name ?? '项目'}
        </p>
        <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          记忆
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          查看项目与 Topic 共享的长期记忆文档，由 Agent 在对话中整理维护。
        </p>
      </header>

      <div
        className={cn(
          'grid gap-5 lg:grid-cols-[216px_minmax(0,1fr)]',
          headings.length > 0 && 'xl:grid-cols-[216px_minmax(0,1fr)_176px]',
        )}
      >
        <aside className="flex h-fit flex-col gap-3 rounded-[12px] border border-line bg-surface-soft p-2.5">
          <div>
            <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
              记忆范围
            </p>
            <button
              type="button"
              onClick={() => setScope({ kind: 'project' })}
              aria-label="项目记忆"
              aria-pressed={scope.kind === 'project'}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-[8px] border px-2.5 py-2 text-left transition-colors',
                scope.kind === 'project'
                  ? 'border-mark-line bg-mark-soft text-mark-strong'
                  : 'border-transparent text-ink-700 hover:bg-surface hover:text-ink-900',
              )}
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">项目记忆</span>
                <span className="mt-0.5 block font-mono text-[11px] text-ink-400">memory.md</span>
              </span>
            </button>
          </div>

          <div className="h-px bg-line" aria-hidden="true" />

          <div>
            <p className="px-2 pb-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
              Topic 记忆
            </p>

            {topicsQuery.isLoading ? (
              <div className="flex flex-col gap-1.5 px-1 py-1">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
              </div>
            ) : topicsQuery.isError ? (
              <div className="px-2 py-1.5 text-[12px] leading-relaxed text-ink-500">
                <p>无法加载 Topic</p>
                <button
                  type="button"
                  onClick={() => void topicsQuery.refetch()}
                  className="mt-1 text-mark hover:text-mark-strong"
                >
                  重试
                </button>
              </div>
            ) : !topics || topics.length === 0 ? (
              <p className="px-2 py-1.5 text-[12px] text-ink-400">暂无 Topic</p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {topics.map((topic) => {
                  const active = scope.kind === 'topic' && scope.topicId === topic.id
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => setScope({ kind: 'topic', topicId: topic.id })}
                      aria-label={topic.name}
                      aria-pressed={active}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-[8px] border px-2.5 py-2 text-left text-[13px] transition-colors',
                        active
                          ? 'border-mark-line bg-mark-soft font-medium text-mark-strong'
                          : 'border-transparent text-ink-700 hover:bg-surface hover:text-ink-900',
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{topic.name}</span>
                      {topic.is_restricted ? (
                        <>
                          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                          <span className="sr-only">受限 Topic</span>
                        </>
                      ) : null}
                      {topic.is_default ? (
                        <Tag tone="neutral" className="h-[18px] px-1.5 text-[10px]">
                          默认
                        </Tag>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </aside>

        <section className="min-w-0">
          <div className="overflow-hidden rounded-[12px] border border-line bg-surface shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-soft/60 px-5 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <BookOpen className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                <span className="truncate font-mono text-[12px] text-ink-500">
                  {scope.kind === 'project'
                    ? '项目记忆 · memory.md'
                    : `${activeTopic?.name ?? 'Topic'} · memory.md`}
                </span>
              </div>
              {!isError && document?.updated_at ? (
                <span className="text-[12px] tabular-nums text-ink-400">
                  最近更新 {formatDateTime(document.updated_at)}
                </span>
              ) : null}
            </div>

            <div className="px-5 py-6 sm:px-7 sm:py-7">
              {isLoading ? (
                <div className="flex flex-col gap-3">
                  <Skeleton className="h-7 w-56" />
                  <Skeleton className="h-4 w-full max-w-[520px]" />
                  <Skeleton className="h-4 w-full max-w-[440px]" />
                  <Skeleton className="h-4 w-full max-w-[480px]" />
                </div>
              ) : isError ? (
                <EmptyState
                  title="无法加载记忆文档"
                  description={getRequestErrorMessage(error)}
                  action={
                    <Button variant="quiet" size="sm" onClick={() => void refetch()}>
                      重试
                    </Button>
                  }
                />
              ) : content.trim().length === 0 ? (
                <EmptyState
                  icon={<FileText className="h-5 w-5" aria-hidden="true" />}
                  title={scope.kind === 'project' ? '暂无项目记忆' : '暂无 Topic 记忆'}
                  description={
                    scope.kind === 'project'
                      ? '在对话中 @Qgent 并确认更新项目记忆后，长期约定与决策会整理显示在这里。'
                      : '在 Topic 对话中 @Qgent 并确认更新记忆后，阶段性结论会显示在这里。'
                  }
                />
              ) : (
                <Markdown content={content} />
              )}
            </div>
          </div>
        </section>

        {headings.length > 0 ? (
          <nav aria-label="文档大纲" className="hidden xl:block">
            <div className="sticky top-6 flex flex-col gap-2">
              <p className="px-2 text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
                大纲
              </p>
              <ul className="flex flex-col gap-0.5 border-l border-line pl-2">
                {headings.map((heading, index) => (
                  <li key={`${heading.id}-${String(index)}`}>
                    <a
                      href={`#${heading.id}`}
                      title={heading.text}
                      className="block truncate rounded-[5px] px-2 py-1 text-[12px] leading-snug text-ink-500 transition-colors hover:bg-surface-soft hover:text-ink-900"
                    >
                      {`${String(index + 1).padStart(2, '0')} ${heading.text}`}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        ) : null}
      </div>
    </div>
  )
}
