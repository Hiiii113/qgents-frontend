import { MessageSquare, Pin, Reply } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import {
  type ConversationType,
  type Message,
  usePinMessageMutation,
  useUnpinMessageMutation,
} from '@/entities/chat'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { type ConversationRunEntry, RUN_STATUS_LABEL } from '@/features/runs/runEntries'
import { cn } from '@/shared/lib/cn'
import { Avatar, Button, EmptyState, Markdown, Skeleton, Tag, toast } from '@/shared/ui'
import { formatMessageTime } from './format'
import type { DirectoryAgent, DirectoryMember } from './identity'
import { resolveSender } from './identity'

const EMPTY_RUN_ENTRIES: readonly ConversationRunEntry[] = []

interface MessageTimelineProps {
  projectId: string
  conversationType: ConversationType
  conversationId: string
  messages: readonly Message[]
  runEntries?: readonly ConversationRunEntry[]
  isLoading: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  onReply: (message: Message) => void
  onOpenRun: (runId: string) => void
}

function formatDayLabel(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) return '今天'
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function RunChip({
  entry,
  agents,
  onOpenRun,
}: {
  entry: ConversationRunEntry
  agents: readonly DirectoryAgent[]
  onOpenRun: (runId: string) => void
}) {
  const agentName = agents.find((agent) => agent.id === entry.agentId)?.name ?? 'Agent'
  const stepCount = entry.persistedRun?.tool_calls.length ?? 0
  const statusLabel = RUN_STATUS_LABEL[entry.status]

  return (
    <button
      type="button"
      onClick={() => onOpenRun(entry.runId)}
      aria-label={`查看 ${agentName} 运行详情`}
      title={`查看 ${agentName} 运行详情`}
      className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-line bg-surface-soft px-2.5 py-1 text-[12px] font-medium text-ink-700 transition-colors hover:border-mark-line hover:bg-mark-soft hover:text-mark-strong"
    >
      {entry.status === 'running' ? (
        <span
          className="relative inline-grid h-2.5 w-2.5 shrink-0 place-items-center"
          aria-hidden="true"
        >
          <span className="absolute h-2.5 w-2.5 animate-ping rounded-full bg-mark/20" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-mark" />
        </span>
      ) : (
        <span
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            entry.status === 'completed'
              ? 'bg-ok'
              : entry.status === 'failed'
                ? 'bg-danger'
                : 'bg-ink-300',
          )}
          aria-hidden="true"
        />
      )}
      <span className="truncate">{agentName}</span>
      <span className="text-ink-400" aria-hidden="true">
        ·
      </span>
      <span>{statusLabel}</span>
      {stepCount > 0 ? (
        <>
          <span className="text-ink-400" aria-hidden="true">
            ·
          </span>
          <span className="tabular-nums">{stepCount} 步</span>
        </>
      ) : null}
      <span className="text-ink-400" aria-hidden="true">
        ·
      </span>
      <span>查看详情</span>
    </button>
  )
}

export function MessageTimeline({
  projectId,
  conversationType,
  conversationId,
  messages,
  runEntries = EMPTY_RUN_ENTRIES,
  isLoading,
  isError,
  error,
  onRetry,
  members,
  agents,
  onReply,
  onOpenRun,
}: MessageTimelineProps) {
  const pinMutation = usePinMessageMutation(projectId, conversationType, conversationId)
  const unpinMutation = useUnpinMessageMutation(projectId, conversationType, conversationId)
  const scrollRef = useRef<HTMLDivElement>(null)

  const orderedMessages = useMemo(
    () => [...messages].sort((a, b) => a.seq - b.seq || a.id.localeCompare(b.id)),
    [messages],
  )
  const messageById = useMemo(() => {
    const map = new Map<string, Message>()
    for (const message of orderedMessages) map.set(message.id, message)
    return map
  }, [orderedMessages])

  const { runsByMessage, orphanRuns } = useMemo(() => {
    const grouped = new Map<string, ConversationRunEntry[]>()
    const orphans: ConversationRunEntry[] = []
    for (const entry of runEntries) {
      if (entry.triggerMessageId && messageById.has(entry.triggerMessageId)) {
        const list = grouped.get(entry.triggerMessageId)
        if (list) list.push(entry)
        else grouped.set(entry.triggerMessageId, [entry])
      } else {
        orphans.push(entry)
      }
    }
    return { runsByMessage: grouped, orphanRuns: orphans }
  }, [runEntries, messageById])

  const lastMessageId = orderedMessages[orderedMessages.length - 1]?.id

  useEffect(() => {
    const container = scrollRef.current
    if (!container || !lastMessageId) return
    container.scrollTop = container.scrollHeight
  }, [lastMessageId])

  async function handlePin(message: Message) {
    try {
      if (message.pinned_at) {
        await unpinMutation.mutateAsync(message.id)
      } else {
        await pinMutation.mutateAsync(message.id)
      }
    } catch (mutationError) {
      toast({
        title: message.pinned_at ? '取消置顶失败' : '置顶失败',
        description: getRequestErrorMessage(mutationError),
        tone: 'danger',
      })
    }
  }

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6">
      {isLoading ? (
        <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex gap-3">
              <Skeleton className="h-[34px] w-[34px] shrink-0 rounded-[10px]" />
              <div className="flex-1">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="mt-2 h-4 w-full max-w-[420px]" />
                <Skeleton className="mt-1.5 h-4 w-2/3 max-w-[300px]" />
              </div>
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="mx-auto flex h-full max-w-[520px] items-center justify-center">
          <EmptyState
            title="无法加载消息"
            description={getRequestErrorMessage(error)}
            action={
              <Button variant="quiet" size="sm" onClick={onRetry}>
                重试
              </Button>
            }
          />
        </div>
      ) : orderedMessages.length === 0 && orphanRuns.length === 0 ? (
        <div className="mx-auto flex h-full max-w-[520px] items-center justify-center">
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="还没有消息"
            description="发送第一条消息，@Agent 或项目成员开始协作。"
          />
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[760px] flex-col">
          {orderedMessages.map((message, index) => {
            const sender = resolveSender(message, members, agents)
            const replyMessage = message.reply_to_id
              ? messageById.get(message.reply_to_id)
              : undefined
            const replySender = replyMessage
              ? resolveSender(replyMessage, members, agents)
              : undefined
            const isPinned = Boolean(message.pinned_at)
            const messageRuns = runsByMessage.get(message.id) ?? []
            const previousMessage = index > 0 ? orderedMessages[index - 1] : undefined
            const dayLabel = formatDayLabel(message.created_at)
            const showDay =
              !previousMessage || formatDayLabel(previousMessage.created_at) !== dayLabel

            return (
              <div key={message.id}>
                {showDay ? (
                  <div className="my-2 flex items-center gap-3 text-[12px] tabular-nums tracking-[0.02em] text-ink-400">
                    <span className="h-px flex-1 bg-line" />
                    <span>{dayLabel}</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                ) : null}

                <article className="group -mx-2 grid grid-cols-[34px_minmax(0,1fr)] items-start gap-3 rounded-[10px] p-2 pb-3 transition-colors hover:bg-surface-soft">
                  <Avatar
                    name={sender.name}
                    email={sender.email}
                    type={sender.isAgent ? 'agent' : 'user'}
                    size="md"
                    decorative
                    className="h-[34px] w-[34px] text-[12px]"
                  />
                  <div className="min-w-0">
                    <div className="flex min-h-[24px] flex-wrap items-center gap-2">
                      <span className="truncate text-[14px] font-semibold text-ink-900">
                        {sender.name}
                      </span>
                      {sender.isAgent ? <Tag tone="agent">Agent</Tag> : null}
                      {isPinned ? (
                        <Tag tone="neutral">
                          <Pin className="h-3 w-3" aria-hidden="true" />
                          已置顶
                        </Tag>
                      ) : null}
                      <time
                        dateTime={message.created_at}
                        title={message.created_at}
                        className="shrink-0 text-[12px] tabular-nums text-ink-400"
                      >
                        {formatMessageTime(message.created_at)}
                      </time>
                      <span className="ml-auto flex shrink-0 items-center gap-0.5 rounded-[8px] border border-line bg-surface p-0.5 opacity-0 shadow-xs transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
                        <button
                          type="button"
                          onClick={() => onReply(message)}
                          aria-label="回复"
                          title="回复"
                          className="inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-ink-500 transition-colors hover:bg-mark-soft hover:text-mark-strong"
                        >
                          <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                          回复
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePin(message)}
                          aria-label={isPinned ? '取消置顶' : '置顶'}
                          title={isPinned ? '取消置顶' : '置顶'}
                          disabled={pinMutation.isPending || unpinMutation.isPending}
                          className={cn(
                            'inline-flex h-6 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-ink-500 transition-colors hover:bg-mark-soft hover:text-mark-strong disabled:opacity-50',
                            isPinned && 'text-mark',
                          )}
                        >
                          <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          {isPinned ? '取消置顶' : '置顶'}
                        </button>
                      </span>
                    </div>

                    {message.reply_to_id ? (
                      <div className="mt-1.5 rounded-[8px] border border-line bg-surface-soft px-3 py-1.5 text-[12px] text-ink-500">
                        <p className="truncate font-medium text-ink-700">
                          {replyMessage && replySender ? `回复 ${replySender.name}` : '回复的消息'}
                        </p>
                        <p className="mt-0.5 line-clamp-2 break-words">
                          {replyMessage?.content ?? '原消息不可见'}
                        </p>
                      </div>
                    ) : null}

                    <Markdown content={message.content} className="mt-1" />

                    {messageRuns.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {messageRuns.map((entry) => (
                          <RunChip
                            key={entry.runId}
                            entry={entry}
                            agents={agents}
                            onOpenRun={onOpenRun}
                          />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </article>
              </div>
            )
          })}

          {orphanRuns.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {orphanRuns.map((entry) => (
                <RunChip key={entry.runId} entry={entry} agents={agents} onOpenRun={onOpenRun} />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
