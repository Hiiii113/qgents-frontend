import {
  Activity,
  ArrowUp,
  ClipboardList,
  CornerUpLeft,
  FileText,
  Hash,
  Menu,
  Paperclip,
  Pencil,
  Users,
  X,
} from 'lucide-react'
import { type ChangeEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  type ChatMember,
  type ChatMention,
  type ChatMessage,
  chatApi,
  type DirectConversation,
  generateClientMessageId,
  getMessageField,
  getMessageNumber,
  getMessagePreviewText,
  type Topic,
  useConversationMessagesQuery,
  useSendMessageMutation,
} from '@/entities/chat'
import {
  type AgentRun,
  isRunActive,
  runBucketKey,
  runsApi,
  useAgentRunsStore,
} from '@/entities/runs'
import { getErrorMessage } from '@/shared/api/http'
import { formatBytes, formatDateTime } from '@/shared/lib/format'
import { Avatar, Button, Markdown, Skeleton, Tag } from '@/shared/ui'
import { RunStopBar } from './RunStopBar'
import { useConversationSync } from './useConversationSync'

const EMPTY_BUCKET = { runs: {} as Record<string, AgentRun>, plans: {} }

export interface ConversationCanvasProps {
  projectId: string
  kind: 'topic' | 'dm'
  topic?: Topic
  conversation?: DirectConversation
  members: ChatMember[]
  archived: boolean
  selectedRunId?: string | null
  onOpenSidebarDrawer: () => void
  onOpenMembersPanel: () => void
  onSelectRun: (run: AgentRun) => void
  onInspectAgent: (agentId: string) => void
  onRenameTopic?: () => void
}

export function ConversationCanvas({
  projectId,
  kind,
  topic,
  conversation,
  members,
  archived,
  selectedRunId,
  onOpenSidebarDrawer,
  onOpenMembersPanel,
  onSelectRun,
  onInspectAgent,
  onRenameTopic,
}: ConversationCanvasProps) {
  const conversationId = kind === 'topic' ? (topic?.id ?? '') : (conversation?.id ?? '')
  const messagesQuery = useConversationMessagesQuery(projectId, kind, conversationId)
  const sendMessage = useSendMessageMutation(projectId, kind, conversationId)

  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [mentions, setMentions] = useState<ChatMention[]>([])
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [stoppingRunIds, setStoppingRunIds] = useState<Set<string>>(() => new Set())

  const bottomRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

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
    if (!conversationId || !latestMessageId) return
    if (kind === 'topic') {
      void chatApi.markTopicRead(projectId, conversationId, latestMessageId).catch(() => {})
    } else {
      void chatApi.markDirectRead(projectId, conversationId, latestMessageId).catch(() => {})
    }
  }, [projectId, kind, conversationId, latestMessageId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return []
    const q = mentionQuery.toLowerCase()
    return members.filter((m) => m.displayName.toLowerCase().includes(q)).slice(0, 6)
  }, [members, mentionQuery])

  function handleDraftChange(value: string) {
    setDraft(value)
    const match = /@([^\s@]*)$/.exec(value)
    setMentionQuery(match ? (match[1] ?? '') : null)
  }

  function insertMention(member: ChatMember) {
    const replaced = draft.replace(/@[^\s@]*$/, `@${member.displayName} `)
    setDraft(replaced)
    setMentionQuery(null)
    if (!mentions.some((m) => m.id === member.id && m.type === member.memberType)) {
      setMentions((prev) => [...prev, { type: member.memberType, id: member.id }])
    }
    textareaRef.current?.focus()
  }

  async function handleSend() {
    const text = draft.trim()
    if (!text || sendMessage.isPending || archived) return
    const activeMentions = mentions.filter((m) => {
      const target = members.find((item) => item.id === m.id && item.memberType === m.type)
      return target ? text.includes(`@${target.displayName}`) : true
    })

    setDraft('')
    setMentions([])
    setMentionQuery(null)
    const replyTarget = replyTo
    setReplyTo(null)

    try {
      await sendMessage.mutateAsync({
        type: 'TEXT',
        content: { text },
        mentions: activeMentions.length > 0 ? activeMentions : undefined,
        replyToId: replyTarget?.id,
        clientMessageId: generateClientMessageId(),
      })
    } catch (err) {
      setDraft(text)
      toast.error(getErrorMessage(err, '发送消息失败'))
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || archived) return
    setUploading(true)
    try {
      const uploaded = await chatApi.uploadAttachment(projectId, file)
      const isImage = file.type.startsWith('image/')
      await sendMessage.mutateAsync({
        type: isImage ? 'IMAGE' : 'FILE',
        content: uploaded,
        replyToId: replyTo?.id,
        clientMessageId: generateClientMessageId(),
      })
      setReplyTo(null)
      toast.success(`已发送「${file.name}」`)
    } catch (err) {
      toast.error(getErrorMessage(err, '附件发送失败'))
    } finally {
      setUploading(false)
    }
  }

  async function handleStopRun(run: AgentRun) {
    setStoppingRunIds((prev) => new Set(prev).add(run.runId))
    try {
      await runsApi.cancelRun(projectId, run.runId)
      toast.success(`已请求停止 ${run.agentName}`)
    } catch (err) {
      toast.error(getErrorMessage(err, '停止运行失败'))
    } finally {
      setStoppingRunIds((prev) => {
        const next = new Set(prev)
        next.delete(run.runId)
        return next
      })
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      if (mentionCandidates.length > 0 && mentionCandidates[0]) {
        event.preventDefault()
        insertMention(mentionCandidates[0])
        return
      }
      event.preventDefault()
      void handleSend()
    } else if (event.key === 'Escape' && mentionQuery !== null) {
      setMentionQuery(null)
    }
  }

  const headerTitle =
    kind === 'topic' ? (topic?.title ?? '话题') : (conversation?.peer.displayName ?? '私聊')

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
      <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-line px-4">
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
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[15px] font-semibold text-ink-900">{headerTitle}</h1>
              {kind === 'topic' && topic?.defaultTopic ? <Tag tone="neutral">默认</Tag> : null}
              {kind === 'dm' && conversation?.peer.type === 'AGENT' ? (
                <Tag tone="mark">Agent</Tag>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {kind === 'topic' && !topic?.defaultTopic && onRenameTopic ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onRenameTopic}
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

      <div className="flex-1 overflow-y-auto px-5 py-4">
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
          <div className="mx-auto max-w-[460px] py-20 text-center">
            <p className="text-[15px] font-medium text-ink-900">开始对话</p>
            <p className="mt-1 text-[13px] text-ink-500">
              {kind === 'topic'
                ? '在消息中输入 @ 提及项目成员或 Agent（例如 @Qgent）发起协作。'
                : '直接发送消息即可与对方展开一对一协作。'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-[840px] space-y-1">
            {messages.map((msg) => {
              const replyMsg = msg.replyToId ? messageById.get(msg.replyToId) : undefined
              const triggeredRuns = runsByTriggerMessage.get(msg.id) ?? []
              const isAgent = msg.senderType === 'AGENT'
              const isSystem = msg.senderType === 'SYSTEM'

              if (isSystem) {
                return (
                  <div key={msg.id} className="py-2 text-center text-[12px] text-ink-400">
                    {getMessageField(msg, 'text') || '系统通知'}
                  </div>
                )
              }

              return (
                <article
                  key={msg.id}
                  className="group relative flex items-start gap-3 rounded-[10px] px-3 py-2.5 transition-colors hover:bg-surface-soft"
                >
                  <Avatar name={msg.senderName ?? 'U'} size="md" isAgent={isAgent} />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[14px] font-semibold text-ink-900">
                        {msg.senderName ?? (isAgent ? 'Agent' : '成员')}
                      </span>
                      {isAgent ? <Tag tone="mark">Agent</Tag> : null}
                      <time className="font-mono text-[11px] text-ink-400 tabular-nums">
                        {formatDateTime(msg.createdAt)}
                      </time>
                    </div>

                    {replyMsg ? (
                      <div className="mt-1.5 flex items-center gap-1.5 rounded-[6px] border-l-2 border-line-strong bg-surface-soft px-2.5 py-1 text-[12px] text-ink-500">
                        <CornerUpLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="font-medium text-ink-700">
                          {replyMsg.senderName ?? '消息'}:
                        </span>
                        <span className="truncate">{getMessagePreviewText(replyMsg)}</span>
                      </div>
                    ) : null}

                    <div className="mt-1">
                      {msg.type === 'IMAGE' ? (
                        <a
                          href={getMessageField(msg, 'url')}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-block overflow-hidden rounded-[8px] border border-line"
                        >
                          <img
                            src={getMessageField(msg, 'url')}
                            alt={getMessageField(msg, 'name') || '图片附件'}
                            className="max-h-[280px] max-w-[360px] object-contain"
                          />
                        </a>
                      ) : msg.type === 'FILE' ? (
                        <a
                          href={getMessageField(msg, 'url')}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="inline-flex items-center gap-2.5 rounded-[8px] border border-line bg-surface px-3 py-2 text-[13px] text-ink-900 hover:border-line-strong"
                        >
                          <FileText className="h-4 w-4 text-mark" aria-hidden="true" />
                          <span>{getMessageField(msg, 'name') || '附件'}</span>
                          <span className="font-mono text-[11px] text-ink-400">
                            {formatBytes(getMessageNumber(msg, 'size'))}
                          </span>
                        </a>
                      ) : (
                        <Markdown
                          content={getMessageField(msg, 'text') || getMessageField(msg, 'code')}
                        />
                      )}
                    </div>

                    {triggeredRuns.length > 0 ? (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {triggeredRuns.map((run) => (
                          <button
                            key={run.runId}
                            type="button"
                            onClick={() => onSelectRun(run)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-0.5 text-[12px] text-ink-700 transition-colors hover:border-mark-line hover:text-mark-strong"
                          >
                            <Activity className="h-3 w-3 text-mark" aria-hidden="true" />
                            <span>{run.agentName}</span>
                            <span className="text-ink-400">·</span>
                            <span className="text-ink-500">{run.activity || run.status}</span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <div className="opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      type="button"
                      title="回复消息"
                      aria-label="回复消息"
                      onClick={() => {
                        setReplyTo(msg)
                        textareaRef.current?.focus()
                      }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-500 hover:text-ink-900"
                    >
                      <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              )
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div className="shrink-0 px-5 pb-4">
        <div className="mx-auto max-w-[840px]">
          <RunStopBar
            runs={activeRuns}
            selectedRunId={selectedRunId}
            stoppingRunIds={stoppingRunIds}
            onSelect={onSelectRun}
            onStop={(run) => void handleStopRun(run)}
          />

          <div className="relative rounded-[14px] border border-line-strong bg-surface shadow-[var(--shadow-xs)] transition-shadow focus-within:border-mark focus-within:ring-3 focus-within:ring-mark-soft">
            {mentionCandidates.length > 0 ? (
              <div
                role="listbox"
                aria-label="提及成员补全"
                className="absolute right-0 bottom-full left-0 mb-1.5 overflow-hidden rounded-[10px] border border-line bg-surface p-1 shadow-[var(--shadow-popover)]"
              >
                {mentionCandidates.map((member) => (
                  <button
                    key={`${member.memberType}-${member.id}`}
                    type="button"
                    onClick={() => insertMention(member)}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] text-ink-700 hover:bg-mark-soft hover:text-mark-strong"
                  >
                    <Avatar
                      name={member.displayName}
                      src={member.avatarUrl}
                      size="xs"
                      isAgent={member.memberType === 'AGENT'}
                    />
                    <span className="font-medium text-ink-900">{member.displayName}</span>
                    {member.memberType === 'AGENT' ? <Tag tone="mark">Agent</Tag> : null}
                  </button>
                ))}
              </div>
            ) : null}

            {replyTo ? (
              <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2 text-[12px] text-ink-500">
                <span className="truncate">
                  回复 <strong className="text-ink-900">{replyTo.senderName}</strong>：
                  {getMessagePreviewText(replyTo)}
                </span>
                <button
                  type="button"
                  aria-label="取消回复"
                  onClick={() => setReplyTo(null)}
                  className="text-ink-400 hover:text-ink-900"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            <textarea
              ref={textareaRef}
              rows={2}
              disabled={archived}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                archived
                  ? '项目已归档，当前会话只读'
                  : kind === 'topic'
                    ? '输入消息，使用 @ 提及 Agent 或成员（Enter 发送，Shift+Enter 换行）'
                    : '输入私聊消息（Enter 发送，Shift+Enter 换行）'
              }
              className="w-full resize-none bg-transparent px-3.5 pt-3 pb-1 text-[14px] leading-[1.6] text-ink-900 placeholder:text-ink-400 focus:outline-none disabled:cursor-not-allowed"
            />

            <div className="flex items-center justify-between px-2.5 pb-2.5">
              <div className="flex items-center gap-1">
                <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={archived || uploading}
                  leadingIcon={<Paperclip className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? '上传中…' : '附件'}
                </Button>
              </div>

              <button
                type="button"
                aria-label="发送消息"
                disabled={archived || !draft.trim() || sendMessage.isPending}
                onClick={() => void handleSend()}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-surface transition-colors hover:bg-[#272A30] disabled:bg-surface-sunken disabled:text-ink-300"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
