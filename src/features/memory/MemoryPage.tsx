import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { FileText, Lock } from 'lucide-react'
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
import { Button, EmptyState, extractHeadings, Markdown, Skeleton } from '@/shared/ui'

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
    <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
      <header className="mb-5 border-b border-line pb-5">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          记忆
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          查看「{projectQuery.data?.name ?? '项目'}」与 Topic 共享的长期记忆文档，由 Agent
          在对话中整理维护。
        </p>
      </header>

      <section
        className="mb-5 flex w-fit max-w-full flex-wrap items-center gap-1 rounded-[10px] bg-surface-sunken p-[3px]"
        aria-label="记忆范围"
      >
        <button
          type="button"
          onClick={() => setScope({ kind: 'project' })}
          aria-label="项目记忆"
          aria-pressed={scope.kind === 'project'}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium transition-colors',
            scope.kind === 'project'
              ? 'bg-surface text-ink-900 shadow-xs'
              : 'text-ink-500 hover:text-ink-900',
          )}
        >
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          项目记忆
        </button>

        {topicsQuery.isLoading ? (
          <div className="flex items-center gap-1.5 px-2">
            <Skeleton className="h-7 w-20 rounded-[7px]" />
            <Skeleton className="h-7 w-16 rounded-[7px]" />
          </div>
        ) : topicsQuery.isError ? (
          <button
            type="button"
            onClick={() => void topicsQuery.refetch()}
            className="h-8 rounded-[7px] px-3 text-[13px] font-medium text-danger hover:bg-surface"
          >
            无法加载 Topic · 重试
          </button>
        ) : topics && topics.length > 0 ? (
          topics.map((topic) => {
            const active = scope.kind === 'topic' && scope.topicId === topic.id
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => setScope({ kind: 'topic', topicId: topic.id })}
                aria-label={topic.name}
                aria-pressed={active}
                className={cn(
                  'inline-flex h-8 max-w-[200px] items-center gap-1.5 rounded-[7px] px-3 text-[13px] font-medium transition-colors',
                  active ? 'bg-surface text-ink-900 shadow-xs' : 'text-ink-500 hover:text-ink-900',
                )}
              >
                <span className="truncate">{topic.name}</span>
                {topic.is_restricted ? (
                  <Lock className="h-3 w-3 shrink-0 text-ink-400" aria-hidden="true" />
                ) : null}
              </button>
            )
          })
        ) : (
          <span className="px-2 text-[12px] text-ink-400">暂无 Topic</span>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-5 min-[901px]:grid-cols-[210px_minmax(0,72ch)] min-[901px]:gap-8">
        <aside className="sticky top-5 flex flex-col gap-3 rounded-[10px] border border-line bg-surface p-4 max-[900px]:static">
          <p className="flex items-center gap-2 pl-0.5 text-[12px] font-medium text-ink-400">
            <span className="h-1.5 w-1.5 rounded-full bg-mark" aria-hidden="true" />
            目录
          </p>
          {headings.length > 0 ? (
            <ul className="flex flex-col gap-0.5 max-[900px]:flex-row max-[900px]:flex-wrap">
              {headings.map((heading, index) => (
                <li key={`${heading.id}-${String(index)}`}>
                  <a
                    href={`#${heading.id}`}
                    title={heading.text}
                    className="block truncate rounded-[8px] px-2 py-1.5 text-[13px] leading-snug text-ink-500 transition-colors hover:bg-mark-soft hover:text-ink-900"
                  >
                    {`${String(index + 1).padStart(2, '0')} ${heading.text}`}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-2 text-[12px] text-ink-400">当前文档暂无标题</p>
          )}
        </aside>

        <section className="min-w-0 max-w-[72ch]">
          <div className="rounded-[10px] border border-line bg-surface p-8 [overflow-wrap:anywhere] max-[900px]:p-5">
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
              <>
                <Markdown content={content} />
                <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3 font-mono text-[12px] tabular-nums text-ink-400">
                  <span>{content.length} 字符</span>
                  {document?.updated_at ? (
                    <span>最近更新 {formatDateTime(document.updated_at)}</span>
                  ) : null}
                </footer>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
