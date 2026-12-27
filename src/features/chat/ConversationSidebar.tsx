import { Hash, Pin, Plus, Search, X } from 'lucide-react'
import { type FormEvent, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import {
  type DirectConversation,
  stripMarkdownPreview,
  type Topic,
  useOpenDirectConversationMutation,
} from '@/entities/chat'
import { useProjectMembersQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import {
  Avatar,
  Button,
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/shared/ui'

export interface ConversationSidebarProps {
  projectId: string
  currentUserId?: string
  tab: 'topics' | 'direct'
  onTabChange: (tab: 'topics' | 'direct') => void
  topics: Topic[]
  topicsLoading: boolean
  selectedTopicId?: string
  onSelectTopic: (topicId: string) => void
  onPinTopic: (topic: Topic) => void
  onQuickCreateTopic: (title: string) => Promise<boolean>
  creatingTopic?: boolean
  conversations: DirectConversation[]
  conversationsLoading: boolean
  selectedDmId?: string
  onSelectDm: (conversationId: string) => void
}

function StartDmPopover({
  projectId,
  currentUserId,
  onOpened,
}: {
  projectId: string
  currentUserId?: string
  onOpened: (conversationId: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const { data: agents = [] } = useProjectAgentsQuery(projectId)
  const { data: members = [] } = useProjectMembersQuery(projectId)
  const openDm = useOpenDirectConversationMutation(projectId)

  const q = query.trim().toLowerCase()
  const activeAgents = useMemo(
    () => agents.filter((a) => a.status === 'ACTIVE' && (!q || a.name.toLowerCase().includes(q))),
    [agents, q],
  )
  const otherMembers = useMemo(
    () =>
      members.filter(
        (m) =>
          m.userId !== currentUserId &&
          (!q ||
            (m.displayName || '').toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q)),
      ),
    [members, currentUserId, q],
  )

  async function handlePick(peerType: 'USER' | 'AGENT', peerId: string) {
    try {
      const conv = await openDm.mutateAsync({ peerType, peerId })
      setOpen(false)
      setQuery('')
      onOpened(conv.id)
    } catch (err) {
      toast.error(getErrorMessage(err, '发起私聊失败'))
    }
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery('')
      }}
    >
      <PopoverTrigger asChild>
        <Button variant="secondary" size="icon" aria-label="发起私聊" title="发起私聊">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[264px] p-2">
        <Input
          placeholder="搜索 Agent 或成员…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-[30px] text-[12px]"
        />
        <div className="mt-2 max-h-[280px] space-y-3 overflow-y-auto">
          {activeAgents.length > 0 ? (
            <div>
              <p className="px-1.5 pb-1 text-[11px] font-medium text-ink-400">Agent</p>
              <div className="space-y-0.5">
                {activeAgents.map((agent) => (
                  <button
                    key={agent.id}
                    type="button"
                    disabled={openDm.isPending}
                    onClick={() => void handlePick('AGENT', agent.id)}
                    className="flex w-full items-center gap-2 rounded-[7px] px-1.5 py-1.5 text-left hover:bg-surface-soft"
                  >
                    <Avatar name={agent.name} src={agent.avatarUrl} size="xs" isAgent />
                    <span className="truncate text-[13px] font-medium text-ink-900">
                      {agent.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {otherMembers.length > 0 ? (
            <div>
              <p className="px-1.5 pb-1 text-[11px] font-medium text-ink-400">项目成员</p>
              <div className="space-y-0.5">
                {otherMembers.map((member) => (
                  <button
                    key={member.userId}
                    type="button"
                    disabled={openDm.isPending}
                    onClick={() => void handlePick('USER', member.userId)}
                    className="flex w-full items-center gap-2 rounded-[7px] px-1.5 py-1.5 text-left hover:bg-surface-soft"
                  >
                    <Avatar
                      name={member.displayName || member.email}
                      src={member.avatarUrl}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.displayName || member.email}
                      </p>
                      <p className="truncate text-[11px] text-ink-400">{member.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {activeAgents.length === 0 && otherMembers.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-ink-400">无匹配对象</p>
          ) : null}
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function ConversationSidebar({
  projectId,
  currentUserId,
  tab,
  onTabChange,
  topics,
  topicsLoading,
  selectedTopicId,
  onSelectTopic,
  onPinTopic,
  onQuickCreateTopic,
  creatingTopic = false,
  conversations,
  conversationsLoading,
  selectedDmId,
  onSelectDm,
}: ConversationSidebarProps) {
  const [search, setSearch] = useState('')
  const [creatingInline, setCreatingInline] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const createInputRef = useRef<HTMLInputElement>(null)
  const keyword = search.trim().toLowerCase()

  useEffect(() => {
    if (creatingInline) {
      requestAnimationFrame(() => createInputRef.current?.focus())
    }
  }, [creatingInline])

  useEffect(() => {
    if (tab !== 'topics') {
      setCreatingInline(false)
      setNewTitle('')
    }
  }, [tab])

  const sortedTopics = useMemo(() => {
    const filtered = keyword
      ? topics.filter((t) => t.title.toLowerCase().includes(keyword))
      : topics
    return [...filtered].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned))
      if (pinDiff !== 0) return pinDiff
      const aMs = new Date(a.latestActivityAt ?? a.createdAt ?? 0).getTime() || 0
      const bMs = new Date(b.latestActivityAt ?? b.createdAt ?? 0).getTime() || 0
      return bMs - aMs || a.title.localeCompare(b.title)
    })
  }, [topics, keyword])

  const sortedDms = useMemo(() => {
    const filtered = keyword
      ? conversations.filter((c) => c.peer.displayName.toLowerCase().includes(keyword))
      : conversations
    return [...filtered].sort((a, b) => {
      const aMs = new Date(a.latestActivityAt ?? a.createdAt ?? 0).getTime() || 0
      const bMs = new Date(b.latestActivityAt ?? b.createdAt ?? 0).getTime() || 0
      return bMs - aMs
    })
  }, [conversations, keyword])

  const dmUnreadTotal = conversations.reduce((sum, item) => sum + (item.unreadCount ?? 0), 0)

  async function handleInlineCreate(event: FormEvent) {
    event.preventDefault()
    const title = newTitle.trim()
    if (!title || creatingTopic) return
    const ok = await onQuickCreateTopic(title)
    if (ok) {
      setNewTitle('')
      setCreatingInline(false)
    }
  }

  function handleInlineKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setCreatingInline(false)
      setNewTitle('')
    }
  }

  return (
    <aside
      aria-label="会话列表"
      className="flex h-full w-[276px] shrink-0 flex-col border-r border-line bg-surface-soft"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-line px-3">
        <Tabs value={tab} onValueChange={(v) => onTabChange(v === 'direct' ? 'direct' : 'topics')}>
          <TabsList>
            <TabsTrigger value="topics">话题</TabsTrigger>
            <TabsTrigger value="direct">
              私聊
              {dmUnreadTotal > 0 ? (
                <span className="rounded-full bg-ink-900 px-1.5 py-0.5 font-mono text-[10px] leading-none text-surface tabular-nums">
                  {dmUnreadTotal}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === 'topics' ? (
          <Button
            variant="secondary"
            size="icon"
            aria-label="新建话题"
            title="新建话题"
            onClick={() => setCreatingInline((v) => !v)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <StartDmPopover
            projectId={projectId}
            currentUserId={currentUserId}
            onOpened={onSelectDm}
          />
        )}
      </div>

      <div className="px-3 pt-2.5 pb-1.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <Input
            placeholder={tab === 'topics' ? '筛选话题…' : '筛选私聊…'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-[32px] bg-surface pl-8 text-[13px]"
          />
        </div>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2 py-1.5">
        {tab === 'topics' && creatingInline ? (
          <form
            onSubmit={handleInlineCreate}
            className="flex items-center gap-1.5 rounded-[8px] border border-mark bg-surface px-2.5 py-1.5 ring-2 ring-mark-soft"
          >
            <Hash className="h-3.5 w-3.5 shrink-0 text-mark" aria-hidden="true" />
            <input
              ref={createInputRef}
              type="text"
              aria-label="新话题名称"
              placeholder="话题名称，回车创建…"
              maxLength={120}
              disabled={creatingTopic}
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={handleInlineKeyDown}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-ink-900 placeholder:text-ink-400 focus:outline-none"
            />
            <button
              type="button"
              aria-label="取消新建话题"
              onClick={() => {
                setCreatingInline(false)
                setNewTitle('')
              }}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[4px] text-ink-400 hover:bg-surface-sunken hover:text-ink-900"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </form>
        ) : null}

        {tab === 'topics' ? (
          topicsLoading ? (
            <div className="space-y-2 p-1">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : sortedTopics.length === 0 ? (
            keyword ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center">
                <p className="text-[13px] text-ink-400">无匹配话题</p>
                <Button variant="secondary" size="sm" onClick={() => setSearch('')}>
                  清除搜索
                </Button>
              </div>
            ) : (
              <p className="py-10 text-center text-[13px] text-ink-400">暂无话题</p>
            )
          ) : (
            sortedTopics.map((topic) => {
              const active = topic.id === selectedTopicId
              const unread = topic.unreadCount ?? 0
              const mentioned = topic.mentionedUnread ?? 0
              const preview = topic.latestMessage?.text
                ? `${topic.latestMessage.senderName ? `${topic.latestMessage.senderName}: ` : ''}${stripMarkdownPreview(topic.latestMessage.text)}`
                : '暂无消息'

              return (
                <div
                  key={topic.id}
                  className={cn(
                    'group relative rounded-[8px] border transition-colors',
                    active
                      ? 'border-line bg-surface-elevated shadow-[var(--shadow-xs)]'
                      : 'border-transparent hover:bg-surface-sunken/80',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className="flex w-full min-w-0 flex-col px-2.5 py-2 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1 text-[13px] font-semibold text-ink-900">
                        <Hash className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                        <span className="truncate">{topic.title}</span>
                        {topic.pinned ? (
                          <Pin className="h-3 w-3 shrink-0 text-mark" aria-hidden="true" />
                        ) : null}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums transition-opacity group-hover:opacity-0">
                        {formatRelativeTime(topic.latestActivityAt)}
                      </span>
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="truncate text-[12px] text-ink-500">{preview}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        {mentioned > 0 ? (
                          <span className="rounded-full bg-mark-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-mark-strong">
                            @{mentioned}
                          </span>
                        ) : null}
                        {unread > 0 ? (
                          <span className="rounded-full bg-ink-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-surface tabular-nums">
                            {unread}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={topic.pinned ? '取消置顶话题' : '置顶话题'}
                    onClick={(e) => {
                      e.stopPropagation()
                      onPinTopic(topic)
                    }}
                    className={cn(
                      'absolute top-1.5 right-1.5 inline-flex h-6 w-6 items-center justify-center rounded-[5px] opacity-0 transition-opacity group-hover:opacity-100',
                      topic.pinned
                        ? 'text-mark hover:bg-mark-soft'
                        : 'text-ink-400 hover:bg-surface hover:text-ink-900',
                    )}
                  >
                    <Pin className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              )
            })
          )
        ) : conversationsLoading ? (
          <div className="space-y-2 p-1">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sortedDms.length === 0 ? (
          keyword ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <p className="text-[13px] text-ink-400">无匹配私聊</p>
              <Button variant="secondary" size="sm" onClick={() => setSearch('')}>
                清除搜索
              </Button>
            </div>
          ) : (
            <p className="py-10 text-center text-[13px] text-ink-400">暂无私聊</p>
          )
        ) : (
          sortedDms.map((dm) => {
            const active = dm.id === selectedDmId
            const unread = dm.unreadCount ?? 0
            return (
              <button
                key={dm.id}
                type="button"
                onClick={() => onSelectDm(dm.id)}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-[8px] border px-2.5 py-2 text-left transition-colors',
                  active
                    ? 'border-line bg-surface-elevated shadow-[var(--shadow-xs)]'
                    : 'border-transparent hover:bg-surface-sunken/80',
                )}
              >
                <Avatar
                  name={dm.peer.displayName}
                  src={dm.peer.avatarUrl}
                  size="sm"
                  isAgent={dm.peer.type === 'AGENT'}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-ink-900">
                      {dm.peer.displayName}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
                      {formatRelativeTime(dm.latestActivityAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-ink-500">
                      {stripMarkdownPreview(dm.lastMessage?.text) || '开始对话'}
                    </span>
                    {unread > 0 ? (
                      <span className="rounded-full bg-ink-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-surface tabular-nums">
                        {unread}
                      </span>
                    ) : null}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>
    </aside>
  )
}
