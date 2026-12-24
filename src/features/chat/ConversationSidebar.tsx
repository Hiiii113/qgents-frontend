import { Lock, Pin, Plus, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { DirectConversation, Topic } from '@/entities/chat'
import { cn } from '@/shared/lib/cn'
import { Avatar, Input, Skeleton, Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui'
import { formatPreview, formatRelativeTime } from './format'
import type { DirectoryAgent, DirectoryMember } from './identity'
import { resolvePeerName } from './identity'
import { NewConversationDialog } from './NewConversationDialog'
import type { ChatSearch, ChatTab } from './search'

export interface ActiveConversationRef {
  conversationType: 'topic' | 'dm'
  conversationId: string
}

interface ConversationSidebarProps {
  projectId: string
  topics: Topic[]
  dms: DirectConversation[]
  topicsLoading: boolean
  dmsLoading: boolean
  active: ActiveConversationRef | null
  activeTab: ChatTab
  searchValue: string
  onSearchChange: (value: string) => void
  onTabChange: (tab: ChatTab) => void
  onSelectTopic: (topicId: string) => void
  onSelectDM: (dmId: string) => void
  onToggleTopicPin: (topic: Topic) => void
  onCreated: (search: ChatSearch) => void
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  currentUserId?: string
  mobileOpen: boolean
  onCloseMobile: () => void
}

function timestampValue(value: string): number {
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? 0 : parsed
}

function ConversationPreview({ preview, active }: { preview: string; active: boolean }) {
  if (active) {
    return (
      <span
        title={preview}
        data-preview={preview}
        className="min-w-0 flex-1 truncate text-[12px] leading-snug text-ink-500 before:content-[attr(data-preview)]"
      />
    )
  }
  return (
    <span className="min-w-0 flex-1 truncate text-[12px] leading-snug text-ink-500">{preview}</span>
  )
}

const COMPACT_VIEWPORT_QUERY = '(max-width: 1099.98px)'

function detectCompactViewport(): boolean {
  if (typeof window === 'undefined') return false
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia(COMPACT_VIEWPORT_QUERY).matches
  }
  return window.innerWidth < 1100
}

export function useCompactViewport(): boolean {
  const [isCompact, setIsCompact] = useState(detectCompactViewport)

  useEffect(() => {
    if (typeof window === 'undefined') return
    if (typeof window.matchMedia === 'function') {
      const mediaQuery = window.matchMedia(COMPACT_VIEWPORT_QUERY)
      const handleChange = () => setIsCompact(mediaQuery.matches)
      handleChange()
      mediaQuery.addEventListener('change', handleChange)
      return () => mediaQuery.removeEventListener('change', handleChange)
    }
    const handleResize = () => setIsCompact(window.innerWidth < 1100)
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  return isCompact
}

export function ConversationSidebar({
  projectId,
  topics,
  dms,
  topicsLoading,
  dmsLoading,
  active,
  activeTab,
  searchValue,
  onSearchChange,
  onTabChange,
  onSelectTopic,
  onSelectDM,
  onToggleTopicPin,
  onCreated,
  members,
  agents,
  currentUserId,
  mobileOpen,
  onCloseMobile,
}: ConversationSidebarProps) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const isCompact = useCompactViewport()
  const isDrawerHidden = isCompact && !mobileOpen
  const normalizedQuery = searchValue.trim().toLowerCase()

  const sortedTopics = [...topics].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return timestampValue(b.latest_activity_at) - timestampValue(a.latest_activity_at)
  })
  const sortedDMs = [...dms].sort(
    (a, b) => timestampValue(b.latest_activity_at) - timestampValue(a.latest_activity_at),
  )

  const filteredTopics = normalizedQuery
    ? sortedTopics.filter((topic) => {
        const preview = topic.latest_message_preview ?? ''
        return (
          topic.name.toLowerCase().includes(normalizedQuery) ||
          preview.toLowerCase().includes(normalizedQuery)
        )
      })
    : sortedTopics

  const filteredDMs = normalizedQuery
    ? sortedDMs.filter((dm) => {
        const peer = resolvePeerName(dm.peer_user_id, dm.peer_agent_id, members, agents)
        const preview = dm.latest_message_preview ?? ''
        return (
          peer.name.toLowerCase().includes(normalizedQuery) ||
          (peer.email ?? '').toLowerCase().includes(normalizedQuery) ||
          preview.toLowerCase().includes(normalizedQuery)
        )
      })
    : sortedDMs

  return (
    <aside
      aria-label="会话列表"
      aria-hidden={isDrawerHidden ? true : undefined}
      inert={isDrawerHidden ? true : undefined}
      className={cn(
        'flex h-full w-[clamp(272px,21vw,312px)] shrink-0 flex-col border-r border-line bg-surface-soft',
        'max-[1100px]:fixed max-[1100px]:inset-y-0 max-[1100px]:left-0 max-[1100px]:z-40 max-[1100px]:w-[min(320px,90vw)] max-[1100px]:shadow-popover max-[1100px]:transition-transform',
        !mobileOpen &&
          'max-[1100px]:pointer-events-none max-[1100px]:invisible max-[1100px]:-translate-x-full',
      )}
    >
      <h1 className="sr-only">对话</h1>
      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          if (value === 'topics' || value === 'dms') onTabChange(value)
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-center gap-2 px-3.5 pb-3 pt-4">
          <TabsList className="min-w-0 flex-1">
            <TabsTrigger value="topics" className="flex-1">
              话题
            </TabsTrigger>
            <TabsTrigger value="dms" className="flex-1">
              私聊
            </TabsTrigger>
          </TabsList>
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            aria-label="新建对话"
            title="新建对话"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] border border-line bg-surface text-ink-700 shadow-xs transition-colors hover:border-mark-line hover:bg-mark-soft hover:text-mark"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="关闭会话列表"
            className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[8px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900 min-[1100px]:hidden"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-3.5 pb-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchValue}
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="搜索话题或私聊"
              aria-label="搜索话题或私聊"
              className="h-[34px] border-line pl-8 text-[13px]"
            />
          </div>
        </div>

        <TabsContent
          value="topics"
          className="mt-0 min-h-0 flex-1 overflow-y-auto px-2 pb-3 outline-none"
        >
          {topicsLoading ? (
            <div className="flex flex-col gap-1.5 px-1 pt-1">
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
            </div>
          ) : filteredTopics.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12px] text-ink-400">
              {normalizedQuery ? '没有匹配的话题' : '还没有话题，点击 + 新建'}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {filteredTopics.map((topic) => {
                const isActive =
                  active?.conversationType === 'topic' && active.conversationId === topic.id
                return (
                  <div key={topic.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelectTopic(topic.id)}
                      aria-current={isActive ? 'true' : undefined}
                      className={cn(
                        'flex w-full flex-col gap-1 rounded-[10px] border px-2.5 py-2 text-left transition-colors',
                        isActive
                          ? 'border-line bg-surface shadow-xs'
                          : 'border-transparent hover:bg-surface-sunken',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 pr-6">
                        {topic.is_restricted ? (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                        ) : null}
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-900">
                          {topic.name}
                        </span>
                        <span className="shrink-0 text-[12px] tabular-nums text-ink-400">
                          {formatRelativeTime(topic.latest_activity_at)}
                        </span>
                      </span>
                      <span className="flex min-w-0 items-center gap-1.5">
                        <ConversationPreview
                          preview={formatPreview(topic.latest_message_preview)}
                          active={isActive}
                        />
                        {topic.unread_mention_count > 0 ? (
                          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-mark-soft px-1.5 text-[12px] font-medium tabular-nums leading-none text-mark-strong">
                            @{topic.unread_mention_count}
                          </span>
                        ) : null}
                        {topic.unread_count > 0 ? (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ink-900 px-1.5 text-[12px] font-medium tabular-nums leading-none text-white">
                            {topic.unread_count > 99 ? '99+' : topic.unread_count}
                          </span>
                        ) : null}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleTopicPin(topic)}
                      aria-label={topic.pinned ? `取消置顶 ${topic.name}` : `置顶 ${topic.name}`}
                      title={topic.pinned ? '取消置顶' : '置顶'}
                      aria-pressed={topic.pinned}
                      className={cn(
                        'absolute right-2 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-[6px] border transition-all focus-visible:opacity-100 group-hover:opacity-100',
                        topic.pinned
                          ? 'border-mark-line bg-mark-soft text-mark opacity-100'
                          : 'border-transparent text-ink-400 opacity-0 hover:border-mark-line hover:bg-mark-soft hover:text-mark-strong',
                      )}
                    >
                      <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent
          value="dms"
          className="mt-0 min-h-0 flex-1 overflow-y-auto px-2 pb-3 outline-none"
        >
          {dmsLoading ? (
            <div className="flex flex-col gap-1.5 px-1 pt-1">
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
            </div>
          ) : filteredDMs.length === 0 ? (
            <p className="px-3 py-6 text-center text-[12px] text-ink-400">
              {normalizedQuery ? '没有匹配的私聊' : '还没有私聊，点击 + 发起私聊'}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {filteredDMs.map((dm) => {
                const peer = resolvePeerName(dm.peer_user_id, dm.peer_agent_id, members, agents)
                const isActive =
                  active?.conversationType === 'dm' && active.conversationId === dm.id
                return (
                  <button
                    key={dm.id}
                    type="button"
                    onClick={() => onSelectDM(dm.id)}
                    aria-current={isActive ? 'true' : undefined}
                    className={cn(
                      'flex w-full items-start gap-2 rounded-[10px] border px-2.5 py-2 text-left transition-colors',
                      isActive
                        ? 'border-line bg-surface shadow-xs'
                        : 'border-transparent hover:bg-surface-sunken',
                    )}
                  >
                    <Avatar
                      name={peer.name}
                      email={peer.email}
                      type={peer.isAgent ? 'agent' : 'user'}
                      size="sm"
                      decorative
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-900">
                          {peer.name}
                        </span>
                        <span className="shrink-0 text-[12px] tabular-nums text-ink-400">
                          {formatRelativeTime(dm.latest_activity_at)}
                        </span>
                      </span>
                      <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
                        <ConversationPreview
                          preview={formatPreview(dm.latest_message_preview)}
                          active={isActive}
                        />
                        {dm.unread_count > 0 ? (
                          <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-ink-900 px-1.5 text-[12px] font-medium tabular-nums leading-none text-white">
                            {dm.unread_count > 99 ? '99+' : dm.unread_count}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {dialogOpen ? (
        <NewConversationDialog
          open={dialogOpen}
          onOpenChange={(nextOpen) => setDialogOpen(nextOpen)}
          projectId={projectId}
          members={members}
          agents={agents}
          currentUserId={currentUserId}
          onCreated={onCreated}
        />
      ) : null}
    </aside>
  )
}
