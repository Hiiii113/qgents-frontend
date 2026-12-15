import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { chatMessageText, type ChatMember, type ChatMessage } from '@/types/chat'
import { Button, Icon } from '@/components/ui'
import { ChatMessageRow } from './ChatMessageRow'
import { buildChatEntries, type AgentPlanTarget } from './agentRunRows'

interface Props {
  messages: ChatMessage[]
  projectId?: string
  currentUserId?: string
  participants?: ChatMember[]
  loading: boolean
  hasMore: boolean
  loadingOlder: boolean
  targetId: string | null
  onLoadOlder: () => Promise<unknown>
  onReply: (item: ChatMessage) => void
  onPreview: (item: ChatMessage) => void
  onLocate: (id: string) => void
  onMention?: (member: ChatMember) => void
  onOpenAgentPlan?: (agent: AgentPlanTarget) => void
  onReadingLatestChange?: (reading: boolean) => void
  /** 私聊与话题的空态说明不同，默认按话题写。 */
  emptyTitle?: string
  emptyDescription?: string
}

/**
 * 虚拟消息列表：仅渲染已整条交付的正式消息，不插入过渡正文或临时运行气泡。
 */
export const ChatMessageList = memo(function ChatMessageList(props: Props) {
  const { messages, targetId, onReadingLatestChange } = props
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const anchor = useRef<{ id: string; offset: number } | null>(null)
  const locatedId = useRef<string | null>(null)
  const [awayFromBottom, setAwayFromBottom] = useState(false)
  const [seenSequence, setSeenSequence] = useState(0)
  const loadingOlderRef = useRef(false)
  const byId = useMemo(() => new Map(messages.map((item) => [item.id, item])), [messages])
  const senders = useMemo(
    () =>
      new Map(
        (props.participants ?? []).map((member) => [`${member.memberType}:${member.id}`, member]),
      ),
    [props.participants],
  )
  const agents = useMemo(
    () => (props.participants ?? []).filter((member) => member.memberType === 'AGENT').slice(0, 3),
    [props.participants],
  )
  const entries = useMemo(() => buildChatEntries(messages), [messages])
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => scrollRef.current,
    getItemKey: (index) => entries[index].key,
    estimateSize: () => 120,
    overscan: 8,
    useFlushSync: false,
    initialRect: { width: 900, height: 600 },
  })
  const welcome =
    messages.length === 1 &&
    messages[0].senderType === 'SYSTEM' &&
    !props.hasMore &&
    props.onMention
      ? messages[0]
      : null
  const latestId = messages.at(-1)?.id
  const latestSequence = messages.at(-1)?.sequence ?? 0
  const totalSize = virtualizer.getTotalSize()
  const newMessages = awayFromBottom
    ? messages.filter((item) => (item.sequence ?? 0) > seenSequence).length
    : 0

  useLayoutEffect(() => {
    if (anchor.current) {
      const index = entries.findIndex((entry) => entry.key === anchor.current?.id)
      if (index >= 0) {
        const offset = anchor.current.offset
        virtualizer.scrollToIndex(index, { align: 'start' })
        if (scrollRef.current) scrollRef.current.scrollTop += offset
      }
      anchor.current = null
    } else if (stickToBottom.current && entries.length) {
      virtualizer.scrollToIndex(entries.length - 1, { align: 'end' })
    }
  }, [latestId, entries, virtualizer, totalSize])

  useLayoutEffect(() => {
    if (!targetId) {
      locatedId.current = null
      return
    }
    if (locatedId.current === targetId) return
    const index = entries.findIndex((entry) => entry.message.id === targetId)
    if (index >= 0) {
      stickToBottom.current = false
      setAwayFromBottom(true)
      setSeenSequence(latestSequence)
      onReadingLatestChange?.(false)
      locatedId.current = targetId
      virtualizer.scrollToIndex(index, { align: 'center' })
    }
  }, [targetId, onReadingLatestChange, entries, virtualizer, latestSequence])

  async function loadOlder() {
    if (props.loadingOlder) return
    const top = virtualizer
      .getVirtualItems()
      .find((item) => item.end >= (scrollRef.current?.scrollTop ?? 0))
    if (top)
      anchor.current = {
        id: entries[top.index].key,
        offset: (scrollRef.current?.scrollTop ?? 0) - top.start,
      }
    stickToBottom.current = false
    setAwayFromBottom(true)
    setSeenSequence(latestSequence)
    props.onReadingLatestChange?.(false)
    try {
      await props.onLoadOlder()
    } catch {
      anchor.current = null
    }
  }

  function jumpToBottom() {
    stickToBottom.current = true
    setAwayFromBottom(false)
    props.onReadingLatestChange?.(true)
    if (entries.length) virtualizer.scrollToIndex(entries.length - 1, { align: 'end' })
  }

  const intro = !messages.length || welcome ? (
    <div className="chatlog__empty">
      <span className="chatlog__empty-icon"><Icon name="chat" size={25} /></span>
      <p className="chatlog__empty-title">{props.emptyTitle ?? '开始讨论'}</p>
      <p className="chatlog__empty-desc">
        {welcome ? chatMessageText(welcome) : (props.emptyDescription ??
          '在这里发消息，或 @ 一个 Agent 请它参与讨论。')}
      </p>
      {agents.length && props.onMention ? (
        <div className="row row--tight">
          {agents.map((agent) => (
            <Button
              icon={<Icon name="sparkles" size={15} />}
              key={agent.id}
              variant="quiet"
              size="sm"
              onClick={() => props.onMention?.(agent)}
            >
              @ {agent.displayName}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  ) : null

  return (
    <div className="chatlog-wrap" role="log" aria-label="聊天消息" aria-live="polite">
      <div
        className="chatlog"
        ref={scrollRef}
        onScroll={(event) => {
          const element = event.currentTarget
          const away = element.scrollHeight - element.scrollTop - element.clientHeight > 100
          stickToBottom.current = !away
          if (away !== awayFromBottom) {
            setAwayFromBottom(away)
            if (away) setSeenSequence(latestSequence)
            props.onReadingLatestChange?.(!away)
          }
          if (
            element.scrollTop <= 32 &&
            props.hasMore &&
            !loadingOlderRef.current &&
            element.scrollHeight > element.clientHeight
          ) {
            loadingOlderRef.current = true
            void loadOlder().finally(() => {
              loadingOlderRef.current = false
            })
          }
        }}
      >
        {props.loadingOlder ? (
          <div className="chatlog__history" role="status">
            正在加载更早消息…
          </div>
        ) : null}
        {props.loading ? (
          <div className="chatlog__history">正在加载消息…</div>
        ) : !messages.length ? (
          intro
        ) : (
          <div style={{ height: totalSize, position: 'relative' }}>
            {virtualizer.getVirtualItems().map((row) => {
              const entry = entries[row.index]
              const date = new Date(entry.message.createdAt)
              return (
                <div
                  key={row.key}
                  data-index={row.index}
                  ref={virtualizer.measureElement}
                  className="chatlog__row"
                  style={{
                    position: 'absolute',
                    width: '100%',
                    top: 0,
                    left: 0,
                    transform: `translateY(${row.start}px)`,
                  }}
                >
                  {entry.showDate && !Number.isNaN(date.getTime()) ? (
                    <p className="daybreak">
                      <span>
                        {date.toLocaleDateString('zh-CN', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric',
                          weekday: 'short',
                        })}
                      </span>
                    </p>
                  ) : null}
                  {welcome ? (
                    intro
                  ) : (
                    <ChatMessageRow
                      item={entry.message}
                      projectId={props.projectId}
                      currentUserId={props.currentUserId}
                      reply={
                        entry.message.replyToId ? byId.get(entry.message.replyToId) : undefined
                      }
                      sender={senders.get(
                        `${entry.message.senderType}:${entry.message.senderId}`,
                      )}
                      onReply={props.onReply}
                      onPreview={props.onPreview}
                      onLocate={props.onLocate}
                      onOpenAgentPlan={props.onOpenAgentPlan}
                      onMention={props.onMention}
                      located={props.targetId === entry.message.id}
                    />
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      {awayFromBottom ? (
        <div className="chatlog__jump">
          <button type="button" className="jump-latest" onClick={jumpToBottom}>
            <Icon name="chevron" size={14} aria-hidden />
            回到最新
            {newMessages > 0 ? <span className="tag">{newMessages}</span> : null}
          </button>
        </div>
      ) : null}
    </div>
  )
})
