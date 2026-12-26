import { Hash, Pin, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { type DirectConversation, stripMarkdownPreview, type Topic } from '@/entities/chat'
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import { Avatar, Button, Input, Skeleton, Tabs, TabsList, TabsTrigger } from '@/shared/ui'

export interface ConversationSidebarProps {
  tab: 'topics' | 'direct'
  onTabChange: (tab: 'topics' | 'direct') => void
  topics: Topic[]
  topicsLoading: boolean
  selectedTopicId?: string
  onSelectTopic: (topicId: string) => void
  onPinTopic: (topic: Topic) => void
  onNewTopic: () => void
  conversations: DirectConversation[]
  conversationsLoading: boolean
  selectedDmId?: string
  onSelectDm: (conversationId: string) => void
  onNewDm: () => void
}

export function ConversationSidebar({
  tab,
  onTabChange,
  topics,
  topicsLoading,
  selectedTopicId,
  onSelectTopic,
  onPinTopic,
  onNewTopic,
  conversations,
  conversationsLoading,
  selectedDmId,
  onSelectDm,
  onNewDm,
}: ConversationSidebarProps) {
  const [search, setSearch] = useState('')
  const keyword = search.trim().toLowerCase()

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

  return (
    <aside
      aria-label="会话列表"
      className="flex h-full w-[288px] shrink-0 flex-col border-r border-line bg-surface-soft"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2.5">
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

        <Button
          variant="secondary"
          size="icon"
          aria-label={tab === 'topics' ? '新建话题' : '发起私聊'}
          title={tab === 'topics' ? '新建话题' : '发起私聊'}
          onClick={tab === 'topics' ? onNewTopic : onNewDm}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </Button>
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
        {tab === 'topics' ? (
          topicsLoading ? (
            <div className="space-y-2 p-1">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : sortedTopics.length === 0 ? (
            <p className="py-10 text-center text-[13px] text-ink-400">暂无匹配的话题</p>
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
                    'group relative flex items-start gap-2 rounded-[8px] border px-2.5 py-2 transition-colors',
                    active
                      ? 'border-line bg-surface shadow-[var(--shadow-xs)]'
                      : 'border-transparent hover:bg-surface-sunken/80',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTopic(topic.id)}
                    className="flex min-w-0 flex-1 flex-col text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1 text-[13px] font-semibold text-ink-900">
                        <Hash className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                        <span className="truncate">{topic.title}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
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
                      'mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] transition-opacity',
                      topic.pinned
                        ? 'text-mark opacity-100 hover:bg-mark-soft'
                        : 'text-ink-400 opacity-0 hover:bg-surface hover:text-ink-900 group-hover:opacity-100',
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
          <p className="py-10 text-center text-[13px] text-ink-400">还没有私聊会话</p>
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
                    ? 'border-line bg-surface shadow-[var(--shadow-xs)]'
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
                      {stripMarkdownPreview(dm.lastMessage?.text) ||
                        (dm.peer.type === 'AGENT' ? '与 Agent 私聊' : '开始对话')}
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
