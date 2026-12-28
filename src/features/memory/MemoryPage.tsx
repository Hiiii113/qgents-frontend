import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { BookOpen, Hash } from 'lucide-react'
import { useMemo } from 'react'
import type { MemorySearch } from '@/app/router'
import { useTopicsQuery } from '@/entities/chat'
import { useProjectMemoryQuery, useTopicMemoryQuery } from '@/entities/memory'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatDateTime } from '@/shared/lib/format'
import { Button, EmptyState, extractHeadings, Markdown, Skeleton } from '@/shared/ui'

export function MemoryPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/memory' })
  const search = useSearch({ from: '/_app/projects/$projectId/memory' }) as MemorySearch
  const navigate = useNavigate()

  const activeTopicId = search.topicId ?? ''
  const isProjectScope = !activeTopicId

  const { data: topics = [] } = useTopicsQuery(projectId)
  const projectMem = useProjectMemoryQuery(projectId, isProjectScope)
  const topicMem = useTopicMemoryQuery(projectId, activeTopicId, !isProjectScope)

  const query = isProjectScope ? projectMem : topicMem
  const content = query.data?.content?.trim() ? query.data.content : ''
  const headings = useMemo(() => (content ? extractHeadings(content) : []), [content])
  const selectedTopic = topics.find((t) => t.id === activeTopicId)
  const hasToc = headings.length > 0

  function selectScope(topicId?: string) {
    void navigate({
      to: '/projects/$projectId/memory',
      params: { projectId },
      search: topicId ? { topicId } : {},
      replace: true,
    })
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <h1 className="mb-5 text-[20px] font-semibold tracking-[-0.02em] text-ink-900">记忆</h1>

      <div
        className={cn(
          'grid grid-cols-1 gap-6',
          hasToc
            ? 'lg:grid-cols-[210px_minmax(0,1fr)_184px]'
            : 'lg:grid-cols-[210px_minmax(0,1fr)]',
        )}
      >
        <aside className="space-y-1">
          <button
            type="button"
            onClick={() => selectScope(undefined)}
            className={cn(
              'flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[13px] font-medium transition-colors',
              isProjectScope
                ? 'bg-mark-soft text-mark-strong'
                : 'text-ink-700 hover:bg-surface-soft',
            )}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>项目记忆</span>
          </button>

          {topics.length > 0 ? (
            <div className="pt-3">
              <p className="px-2.5 pb-1.5 text-[11px] font-medium text-ink-400">话题</p>
              <div className="space-y-0.5">
                {topics.map((topic) => {
                  const active = activeTopicId === topic.id
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => selectScope(topic.id)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] transition-colors',
                        active
                          ? 'bg-mark-soft font-medium text-mark-strong'
                          : 'text-ink-700 hover:bg-surface-soft',
                      )}
                    >
                      <Hash className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                      <span className="truncate">{topic.title}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </aside>

        <section
          className={cn(
            'min-w-0 rounded-[10px] border border-line bg-surface-elevated p-7',
            query.isPlaceholderData && 'opacity-70',
          )}
        >
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-line pb-3">
            <h2 className="truncate text-[15px] font-semibold text-ink-900">
              {isProjectScope ? '项目记忆' : (selectedTopic?.title ?? '话题记忆')}
            </h2>
            {query.data?.updatedAt ? (
              <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
                {formatDateTime(query.data.updatedAt)}
              </span>
            ) : null}
          </div>

          {query.isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : query.isError ? (
            <EmptyState
              title="记忆加载失败"
              description={getErrorMessage(query.error)}
              action={
                <Button variant="secondary" onClick={() => void query.refetch()}>
                  重试
                </Button>
              }
            />
          ) : !content ? (
            <EmptyState
              icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
              title={isProjectScope ? '暂无项目记忆' : '暂无话题记忆'}
            />
          ) : (
            <Markdown content={content} className="max-w-[72ch]" />
          )}
        </section>

        {hasToc ? (
          <aside className="hidden lg:block">
            <div className="sticky top-6">
              <p className="mb-2 text-[11px] font-medium text-ink-400">目录</p>
              <nav className="space-y-1 border-l border-line pl-3">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className={cn(
                      'block truncate text-[12px] text-ink-500 hover:text-mark',
                      h.level === 3 && 'pl-2.5',
                    )}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </div>
          </aside>
        ) : null}
      </div>
    </div>
  )
}
