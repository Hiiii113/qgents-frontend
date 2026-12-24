import { Activity, Bookmark, Hash, Lock, Menu, Pencil, Pin, PinOff, Users } from 'lucide-react'
import type { Topic } from '@/entities/chat'
import { cn } from '@/shared/lib/cn'
import { Avatar } from '@/shared/ui'
import type { DirectoryAgent, DirectoryMember } from './identity'

export type RightPanelMode = 'run' | 'members' | 'pinned' | null

interface ChatHeaderProps {
  title: string
  topic?: Topic
  isAgentDM: boolean
  hasConversation: boolean
  memberCount?: number
  agentCount?: number
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  isProjectAdmin: boolean
  rightPanel: RightPanelMode
  runCount: number
  onOpenSidebar: () => void
  onToggleMembers: () => void
  onTogglePinnedMessages: () => void
  onToggleTopicPin: () => void
  onOpenRename: () => void
  onOpenRuns: () => void
}

const iconButtonClass =
  'inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-transparent text-ink-500 transition-colors hover:bg-surface-sunken hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40'

const activeIconButtonClass =
  'bg-mark-soft text-mark-strong hover:bg-mark-soft hover:text-mark-strong'

export function ChatHeader({
  title,
  topic,
  isAgentDM,
  hasConversation,
  memberCount,
  agentCount,
  members,
  agents,
  isProjectAdmin,
  rightPanel,
  runCount,
  onOpenSidebar,
  onToggleMembers,
  onTogglePinnedMessages,
  onToggleTopicPin,
  onOpenRename,
  onOpenRuns,
}: ChatHeaderProps) {
  const HeadIcon = topic && !topic.is_restricted ? Hash : Lock
  const metaText = topic
    ? `${memberCount ?? 0} 名成员，含 ${agentCount ?? 0} 个 Agent`
    : isAgentDM
      ? 'Agent 私聊'
      : '私聊'
  const avatarStack = [
    ...members.slice(0, 3).map((member) => ({
      key: `user:${member.user_id}`,
      name: member.display_name,
      email: member.email,
      type: 'user' as const,
    })),
    ...agents.slice(0, 3).map((agent) => ({
      key: `agent:${agent.id}`,
      name: agent.name,
      email: undefined,
      type: 'agent' as const,
    })),
  ].slice(0, 3)

  return (
    <header className="flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="打开会话列表"
          title="会话列表"
          className={cn(iconButtonClass, 'min-[1100px]:hidden')}
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>
        <HeadIcon className="h-5 w-5 shrink-0 text-ink-400" aria-hidden="true" />
        <h2 className="min-w-0 truncate text-[20px] font-semibold leading-tight tracking-[-0.015em] text-ink-900">
          {title}
        </h2>
        <div className="hidden min-w-0 items-center gap-2 @min-[640px]:flex">
          <span className="h-4 w-px shrink-0 bg-line-strong" aria-hidden="true" />
          <span className="min-w-0 truncate text-[12px] tabular-nums text-ink-400">{metaText}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {topic ? (
          <button
            type="button"
            onClick={onToggleMembers}
            aria-label="成员"
            aria-expanded={rightPanel === 'members'}
            title="查看成员"
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-transparent px-2 text-[13px] font-medium text-ink-700 transition-colors hover:bg-surface-sunken hover:text-ink-900',
              rightPanel === 'members' && 'bg-surface-sunken text-ink-900',
            )}
          >
            {avatarStack.length > 0 ? (
              <span className="hidden items-center @min-[720px]:flex" aria-hidden="true">
                {avatarStack.map((person, index) => (
                  <Avatar
                    key={person.key}
                    name={person.name}
                    email={person.email}
                    type={person.type}
                    size="sm"
                    decorative
                    className={cn(
                      'h-7 w-7 rounded-full border-2 border-surface text-[12px]',
                      index > 0 && '-ml-[7px]',
                    )}
                  />
                ))}
              </span>
            ) : null}
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden @min-[560px]:inline">成员</span>
          </button>
        ) : null}

        {topic ? (
          <>
            <button
              type="button"
              onClick={onToggleTopicPin}
              aria-label={topic.pinned ? '取消置顶话题' : '置顶话题'}
              title={topic.pinned ? '取消置顶话题' : '置顶话题'}
              aria-pressed={topic.pinned}
              className={cn(iconButtonClass, topic.pinned && activeIconButtonClass)}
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
                <Pencil className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </>
        ) : null}

        {hasConversation ? (
          <>
            <button
              type="button"
              onClick={onTogglePinnedMessages}
              aria-label="置顶消息"
              title="置顶消息"
              aria-pressed={rightPanel === 'pinned'}
              className={cn(iconButtonClass, rightPanel === 'pinned' && activeIconButtonClass)}
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenRuns}
              aria-label="运行记录"
              title={runCount > 0 ? '运行记录' : '暂无运行记录'}
              aria-pressed={rightPanel === 'run'}
              disabled={runCount === 0}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-transparent px-2.5 text-[13px] font-medium text-ink-500 transition-colors hover:bg-surface-sunken hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-40',
                rightPanel === 'run' && activeIconButtonClass,
              )}
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              <span className="hidden @min-[760px]:inline">运行记录</span>
            </button>
          </>
        ) : null}
      </div>
    </header>
  )
}
