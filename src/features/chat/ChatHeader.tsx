import { Lock, Menu, PanelRight, Pencil, Pin, PinOff, Users } from 'lucide-react'
import type { Topic } from '@/entities/chat'
import { cn } from '@/shared/lib/cn'
import { Tag } from '@/shared/ui'

export type RightPanelMode = 'members' | 'pinned' | null

interface ChatHeaderProps {
  title: string
  topic?: Topic
  isAgentDM: boolean
  hasConversation: boolean
  memberCount?: number
  isProjectAdmin: boolean
  rightPanel: RightPanelMode
  onOpenSidebar: () => void
  onToggleMembers: () => void
  onTogglePinnedMessages: () => void
  onToggleTopicPin: () => void
  onOpenRename: () => void
}

const iconButtonClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-line bg-surface text-ink-700 shadow-xs transition-colors hover:border-line-strong hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-55'

const activeIconButtonClass = 'border-mark-line bg-mark-soft text-mark-strong'

export function ChatHeader({
  title,
  topic,
  isAgentDM,
  hasConversation,
  memberCount,
  isProjectAdmin,
  rightPanel,
  onOpenSidebar,
  onToggleMembers,
  onTogglePinnedMessages,
  onToggleTopicPin,
  onOpenRename,
}: ChatHeaderProps) {
  return (
    <header className="flex h-[60px] shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="打开会话列表"
          title="会话列表"
          className={cn(iconButtonClass, 'min-[1101px]:hidden')}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        <h2 className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.01em] text-ink-900">
          {title}
        </h2>
        {topic?.is_restricted ? (
          <Tag tone="neutral" className="h-[22px] shrink-0 gap-1 px-2 text-[11px]">
            <Lock className="h-3 w-3" aria-hidden="true" />
            受限话题
          </Tag>
        ) : null}
        {isAgentDM ? (
          <Tag tone="agent" className="h-[22px] shrink-0 px-2 text-[11px]">
            Agent 私聊
          </Tag>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {topic ? (
          <>
            <button
              type="button"
              onClick={onToggleMembers}
              aria-label={`成员${memberCount !== undefined ? ` ${memberCount}` : ''}`}
              aria-pressed={rightPanel === 'members'}
              title="查看成员"
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-700 shadow-xs transition-colors hover:border-line-strong hover:text-ink-900',
                rightPanel === 'members' && activeIconButtonClass,
              )}
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              <span>成员</span>
              {memberCount !== undefined ? (
                <span className="tabular-nums text-ink-400">{memberCount}</span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={onToggleTopicPin}
              aria-label={topic.pinned ? '取消置顶话题' : '置顶话题'}
              title={topic.pinned ? '取消置顶话题' : '置顶话题'}
              aria-pressed={topic.pinned}
              className={cn(
                iconButtonClass,
                topic.pinned && 'border-mark-line bg-mark-soft text-mark-strong',
              )}
            >
              {topic.pinned ? (
                <PinOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Pin className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            {isProjectAdmin ? (
              <button
                type="button"
                onClick={onOpenRename}
                aria-label="重命名话题"
                title="重命名话题"
                className={iconButtonClass}
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </>
        ) : null}

        {hasConversation ? (
          <button
            type="button"
            onClick={onTogglePinnedMessages}
            aria-label="置顶消息"
            title="置顶消息"
            aria-pressed={rightPanel === 'pinned'}
            className={cn(iconButtonClass, rightPanel === 'pinned' && activeIconButtonClass)}
          >
            <PanelRight className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </header>
  )
}
