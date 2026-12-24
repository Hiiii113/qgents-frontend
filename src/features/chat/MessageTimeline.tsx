import { MessageSquare, Pin, Reply } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import {
  type ConversationType,
  type Message,
  usePinMessageMutation,
  useUnpinMessageMutation,
} from '@/entities/chat'
import { type RunView, useRunStreamStore } from '@/entities/runs'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { RunCard } from '@/features/runs/RunCard'
import { cn } from '@/shared/lib/cn'
import { Avatar, Button, EmptyState, Markdown, Skeleton, Tag, toast } from '@/shared/ui'
import { formatMessageTime } from './format'
import type { DirectoryAgent, DirectoryMember } from './identity'
import { resolveSender } from './identity'

const EMPTY_RUNS: readonly RunView[] = []

interface TimelineRunEntry {
  runId: string
  triggerMessageId?: string
  persistedRun?: RunView
}

interface MessageTimelineProps {
  projectId: string
  conversationType: ConversationType
  conversationId: string
  messages: readonly Message[]
  runs?: readonly RunView[]
  isLoading: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  onReply: (message: Message) => void
}

export function MessageTimeline({
  projectId,
  conversationType,
  conversationId,
  messages,
  runs = EMPTY_RUNS,
  isLoading,
  isError,
  error,
  onRetry,
  members,
  agents,
  onReply,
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

  const liveRunPlacements = useRunStreamStore((state) => {
    const placements: string[] = []
    for (const run of Object.values(state.runs)) {
      if (
        run.projectId === projectId &&
        run.conversationType === conversationType &&
        run.conversationId === conversationId
      ) {
        placements.push(`${run.runId}|${run.triggerMessageId ?? ''}`)
      }
    }
    placements.sort()
    return placements.join('\n')
  })

  const liveEntries = useMemo(() => {
    if (!liveRunPlacements) return [] as Array<{ runId: string; triggerMessageId?: string }>
    return liveRunPlacements.split('\n').flatMap((line) => {
      const separator = line.indexOf('|')
      if (separator <= 0) return []
      const runId = line.slice(0, separator)
      const triggerMessageId = line.slice(separator + 1)
      return [{ runId, triggerMessageId: triggerMessageId || undefined }]
    })
  }, [liveRunPlacements])

  const { runsByMessage, orphanRuns } = useMemo(() => {
    const liveTriggerById = new Map<string, string | undefined>()
    for (const entry of liveEntries) liveTriggerById.set(entry.runId, entry.triggerMessageId)
    const seen = new Set<string>()
    const entries: TimelineRunEntry[] = []
    for (const run of runs) {
      if (seen.has(run.id)) continue
      seen.add(run.id)
      entries.push({
        runId: run.id,
        triggerMessageId: run.trigger_message_id || liveTriggerById.get(run.id),
        persistedRun: run,
      })
    }
    for (const entry of liveEntries) {
      if (seen.has(entry.runId)) continue
      seen.add(entry.runId)
      entries.push({
        runId: entry.runId,
        triggerMessageId: entry.triggerMessageId,
      })
    }
    const grouped = new Map<string, TimelineRunEntry[]>()
    const orphans: TimelineRunEntry[] = []
    for (const entry of entries) {
      if (entry.triggerMessageId && messageById.has(entry.triggerMessageId)) {
        const list = grouped.get(entry.triggerMessageId)
        if (list) list.push(entry)
        else grouped.set(entry.triggerMessageId, [entry])
      } else {
        orphans.push(entry)
      }
    }
    return { runsByMessage: grouped, orphanRuns: orphans }
  }, [runs, liveEntries, messageById])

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
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
      {isLoading ? (
        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-5">
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex gap-3">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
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
        <div className="mx-auto flex w-full max-w-[820px] flex-col gap-1">
          {orderedMessages.map((message) => {
            const sender = resolveSender(message, members, agents)
            const replyMessage = message.reply_to_id
              ? messageById.get(message.reply_to_id)
              : undefined
            const replySender = replyMessage
              ? resolveSender(replyMessage, members, agents)
              : undefined
            const isPinned = Boolean(message.pinned_at)
            const messageRuns = runsByMessage.get(message.id) ?? []

            return (
              <article
                key={message.id}
                className="group flex gap-3 rounded-[10px] px-2 py-2.5 transition-colors hover:bg-surface-soft"
              >
                <Avatar name={sender.name} email={sender.email} size="md" decorative />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-semibold text-ink-900">{sender.name}</span>
                    {sender.isAgent ? (
                      <Tag tone="agent" className="h-[19px] px-1.5 text-[10px]">
                        Agent
                      </Tag>
                    ) : null}
                    {isPinned ? (
                      <Tag tone="neutral" className="h-[19px] gap-1 px-1.5 text-[10px]">
                        <Pin className="h-2.5 w-2.5" aria-hidden="true" />
                        已置顶
                      </Tag>
                    ) : null}
                    <time
                      dateTime={message.created_at}
                      title={message.created_at}
                      className="text-[11px] tabular-nums text-ink-400"
                    >
                      {formatMessageTime(message.created_at)}
                    </time>
                    <span className="ml-auto flex items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                      <button
                        type="button"
                        onClick={() => onReply(message)}
                        aria-label="回复"
                        title="回复"
                        className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
                      >
                        <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePin(message)}
                        aria-label={isPinned ? '取消置顶' : '置顶'}
                        title={isPinned ? '取消置顶' : '置顶'}
                        disabled={pinMutation.isPending || unpinMutation.isPending}
                        className={cn(
                          'inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900 disabled:opacity-50',
                          isPinned && 'text-mark',
                        )}
                      >
                        <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  </div>

                  {message.reply_to_id ? (
                    <div className="mt-1.5 rounded-[6px] border border-line bg-surface-soft px-2.5 py-1.5 text-[12px] text-ink-500">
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
                    <div className="mt-2.5 flex flex-col gap-2">
                      {messageRuns.map((entry) => (
                        <RunCard
                          key={entry.runId}
                          projectId={projectId}
                          runId={entry.runId}
                          persistedRun={entry.persistedRun}
                          agents={agents}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            )
          })}

          {orphanRuns.length > 0 ? (
            <div className="mt-2.5 flex flex-col gap-2">
              {orphanRuns.map((entry) => (
                <RunCard
                  key={entry.runId}
                  projectId={projectId}
                  runId={entry.runId}
                  persistedRun={entry.persistedRun}
                  agents={agents}
                />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
