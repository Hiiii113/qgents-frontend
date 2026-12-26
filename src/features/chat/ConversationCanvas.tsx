import { Activity, ArrowDown, ClipboardList, Hash, Menu, Pencil, Users, X } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  type ChatMember,
  type ChatMessage,
  chatApi,
  type DirectConversation,
  type Topic,
  useConversationMessagesQuery,
  useSendMessageMutation,
} from '@/entities/chat'
import { type AgentRun, isRunActive, runBucketKey, useAgentRunsStore } from '@/entities/runs'
import { Avatar, Button, Input, Skeleton, Tag } from '@/shared/ui'
import { MessageComposer } from './MessageComposer'
import { MessageRow } from './MessageRow'
import { useConversationSync } from './useConversationSync'

const EMPTY_BUCKET = { runs: {} as Record<string, AgentRun>, plans: {} }
const COMPACT_GAP_MS = 3 * 60 * 1000

function isCompactFollowup(prev: ChatMessage | undefined, curr: ChatMessage): boolean {
  if (!prev || curr.replyToId) return false
  if (prev.senderType === 'SYSTEM' || curr.senderType === 'SYSTEM') return false
  if (prev.senderType !== curr.senderType) return false
  const sameId =
    prev.senderId && curr.senderId
      ? prev.senderId === curr.senderId
      : prev.senderName === curr.senderName
  if (!sameId) return false
  const prevMs = new Date(prev.createdAt).getTime()
  const currMs = new Date(curr.createdAt).getTime()
  if (Number.isNaN(prevMs) || Number.isNaN(currMs)) return false
  return currMs - prevMs >= 0 && currMs - prevMs <= COMPACT_GAP_MS
}

export interface ConversationCanvasProps {
  projectId: string
  kind: 'topic' | 'dm'
  topic?: Topic
  conversation?: DirectConversation
  members: ChatMember[]
  archived: boolean
  currentUserId?: string | null
  isProjectAdmin?: boolean
  selectedRunId?: string | null
  stoppingRunIds: ReadonlySet<string>
  renamingTopic?: boolean
  onOpenSidebarDrawer: () => void
  onOpenMembersPanel: () => void
  onSelectRun: (run: AgentRun) => void
  onStopRun: (run: AgentRun) => void
  onInspectAgent: (agentId: string) => void
  onRenameTopic?: (title: string) => Promise<void>
}

export function ConversationCanvas({
  projectId,
  kind,
  topic,
  conversation,
  members,
  archived,
  currentUserId,
  isProjectAdmin,
  selectedRunId,
  stoppingRunIds,
  renamingTopic = false,
  onOpenSidebarDrawer,
  onOpenMembersPanel,
  onSelectRun,
  onStopRun,
  onInspectAgent,
  onRenameTopic,
}: ConversationCanvasProps) {
  const conversationId = kind === 'topic' ? (topic?.id ?? '') : (conversation?.id ?? '')
  const messagesQuery = useConversationMessagesQuery(projectId, kind, conversationId)
  const sendMessage = useSendMessageMutation(projectId, kind, conversationId)

  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(topic?.title ?? '')
  const [showScrollBottom, setShowScrollBottom] = useState(false)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const scrolledConvRef = useRef<string | null>(null)
  const nearBottomRef = useRef(true)

  const messages = useMemo(() => {
    const pages = messagesQuery.data?.pages ?? []
    const flat = pages.flatMap((p) => p.data)
    return flat.sort((a, b) => {
      const seqDiff = (a.sequence ?? 0) - (b.sequence ?? 0)
      if (seqDiff !== 0) return seqDiff
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    })
  }, [messagesQuery.data])

  const latestSequence = messages.reduce((max, m) => Math.max(max, m.sequence ?? 0), 0)
  const latestMessageId = messages.at(-1)?.id

  useConversationSync(projectId, kind, conversationId, latestSequence)

  const bucket = useAgentRunsStore(
    (state) => state.buckets[runBucketKey(projectId, conversationId)] ?? EMPTY_BUCKET,
  )

  const allRuns = useMemo(
    () =>
      Object.values(bucket.runs).sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      ),
    [bucket.runs],
  )
  const activeRuns = useMemo(() => allRuns.filter((r) => isRunActive(r.status)), [allRuns])

  const runsByTriggerMessage = useMemo(() => {
    const map = new Map<string, AgentRun[]>()
    for (const run of allRuns) {
      if (!run.triggerMessageId) continue
      const list = map.get(run.triggerMessageId) ?? []
      list.push(run)
      map.set(run.triggerMessageId, list)
    }
    return map
  }, [allRuns])

  const messageById = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus()
      titleInputRef.current?.select()
    }
  }, [editingTitle])

  useEffect(() => {
    if (!conversationId || !latestMessageId) return
    if (kind === 'topic') {
      void chatApi.markTopicRead(projectId, conversationId, latestMessageId).catch(() => {})
    } else {
      void chatApi.markDirectRead(projectId, conversationId, latestMessageId).catch(() => {})
    }
  }, [projectId, kind, conversationId, latestMessageId])

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior })
    nearBottomRef.current = true
    setShowScrollBottom(false)
  }, [])

  useEffect(() => {
    if (!conversationId || messages.length === 0) return
    const isFirstForConversation = scrolledConvRef.current !== conversationId
    scrolledConvRef.current = conversationId
    if (isFirstForConversation) {
      scrollToBottom('auto')
    } else if (nearBottomRef.current) {
      scrollToBottom('smooth')
    } else {
      setShowScrollBottom(true)
    }
  }, [conversationId, messages.length, scrollToBottom])

  function handleScroll() {
    const el = scrollContainerRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const near = distance < 120
    nearBottomRef.current = near
    if (near && showScrollBottom) {
      setShowScrollBottom(false)
    } else if (!near && distance > 280 && !showScrollBottom) {
      setShowScrollBottom(true)
    }
  }

  async function submitInlineRename(event: FormEvent) {
    event.preventDefault()
    const next = titleDraft.trim()
    if (!next || !topic || next === topic.title || !onRenameTopic) {
      setEditingTitle(false)
      return
    }
    await onRenameTopic(next)
    setEditingTitle(false)
  }

  const headerTitle =
    kind === 'topic' ? (topic?.title ?? '话题') : (conversation?.peer.displayName ?? '私聊')
  const canRename = kind === 'topic' && !topic?.defaultTopic && Boolean(onRenameTopic)

  return (
    <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
      <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-line px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenSidebarDrawer}
            aria-label="打开会话列表"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-500 hover:bg-surface-sunken lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          {kind === 'topic' ? (
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-surface-soft text-ink-500">
              <Hash className="h-4 w-4" aria-hidden="true" />
            </span>
          ) : (
            <Avatar
              name={conversation?.peer.displayName ?? '?'}
              src={conversation?.peer.avatarUrl}
              size="sm"
              isAgent={conversation?.peer.type === 'AGENT'}
            />
          )}

          <div className="min-w-0">
            {editingTitle && topic ? (
              <form
                onSubmit={(e) => void submitInlineRename(e)}
                className="flex items-center gap-1.5"
              >
                <Input
                  ref={titleInputRef}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setTitleDraft(topic.title)
                      setEditingTitle(false)
                    }
                  }}
                  maxLength={120}
                  aria-label="话题名称"
                  className="h-[28px] w-[200px] px-2 text-[14px] font-semibold"
                />
                <Button type="submit" variant="primary" size="sm" disabled={renamingTopic}>
                  保存
                </Button>
                <button
                  type="button"
                  aria-label="取消重命名"
                  onClick={() => {
                    setTitleDraft(topic.title)
                    setEditingTitle(false)
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface-sunken hover:text-ink-900"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2">
                <h1 className="truncate text-[15px] font-semibold text-ink-900">{headerTitle}</h1>
                {kind === 'topic' && topic?.defaultTopic ? <Tag tone="neutral">默认</Tag> : null}
                {kind === 'dm' && conversation?.peer.type === 'AGENT' ? (
                  <Tag tone="mark">Agent</Tag>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canRename && !editingTitle ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                setTitleDraft(topic?.title ?? '')
                setEditingTitle(true)
              }}
            >
              重命名
            </Button>
          ) : null}

          {allRuns.length > 0 && allRuns[0] ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => {
                const first = allRuns[0]
                if (first) onSelectRun(first)
              }}
            >
              运行 ({allRuns.length})
            </Button>
          ) : null}

          {kind === 'topic' ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Users className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onOpenMembersPanel}
            >
              成员 ({members.length})
            </Button>
          ) : conversation?.peer.type === 'AGENT' ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => onInspectAgent(conversation.peer.id)}
            >
              计划
            </Button>
          ) : null}
        </div>
      </header>

      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto px-5 py-4"
      >
        {messagesQuery.hasNextPage ? (
          <div className="mb-4 text-center">
            <Button
              variant="secondary"
              size="sm"
              disabled={messagesQuery.isFetchingNextPage}
              onClick={() => void messagesQuery.fetchNextPage()}
            >
              {messagesQuery.isFetchingNextPage ? '加载中…' : '加载更早消息'}
            </Button>
          </div>
        ) : null}

        {messagesQuery.isLoading ? (
          <div className="mx-auto max-w-[820px] space-y-4">
            <Skeleton className="h-16 w-2/3" />
            <Skeleton className="h-20 w-3/4" />
            <Skeleton className="h-16 w-1/2" />
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-[360px] py-20 text-center">
            <p className="text-[14px] font-medium text-ink-500">
              {kind === 'topic' ? '输入 @ 提及成员或 Agent' : '开始对话'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[840px]">
            {messages.map((msg, idx) => (
              <MessageRow
                key={msg.id}
                message={msg}
                replyTarget={msg.replyToId ? messageById.get(msg.replyToId) : undefined}
                triggeredRuns={runsByTriggerMessage.get(msg.id) ?? []}
                compact={isCompactFollowup(messages[idx - 1], msg)}
                onReply={(target) => {
                  setReplyTo(target)
                  textareaRef.current?.focus()
                }}
                onSelectRun={onSelectRun}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {showScrollBottom ? (
        <div className="pointer-events-none absolute right-0 bottom-[132px] left-0 z-10 flex justify-center">
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong bg-surface-elevated px-3 text-[12px] font-medium text-ink-900 shadow-[var(--shadow-popover)] transition-colors hover:bg-surface-sunken"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            回到底部
          </button>
        </div>
      ) : null}

      <MessageComposer
        projectId={projectId}
        kind={kind}
        members={members}
        archived={archived}
        sending={sendMessage.isPending}
        replyTo={replyTo}
        onClearReply={() => setReplyTo(null)}
        onSend={(payload) => sendMessage.mutateAsync(payload)}
        onAfterSend={() => scrollToBottom('smooth')}
        activeRuns={activeRuns}
        selectedRunId={selectedRunId}
        currentUserId={currentUserId}
        isProjectAdmin={isProjectAdmin}
        stoppingRunIds={stoppingRunIds}
        onSelectRun={onSelectRun}
        onStopRun={onStopRun}
        textareaRef={textareaRef}
      />
    </section>
  )
}
