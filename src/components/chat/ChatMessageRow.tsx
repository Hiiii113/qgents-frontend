import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { attachmentApi } from '@/api/attachment'
import { AuthedImage } from '@/components/AuthedImage'
import { chatMessageText, messageField, type ChatMember, type ChatMessage } from '@/types/chat'
import { Avatar, Icon, Tag } from '@/components/ui'
import { formatSize } from '@/utils/formatSize'
import { ChatCodeBlock } from './ChatMarkdown'
import { LazyChatMarkdown } from './LazyChatMarkdown'
import type { AgentPlanTarget } from './agentRunRows'
import { clampContextMenuPosition } from './agentRunRows'

interface Props {
  item: ChatMessage
  projectId?: string
  currentUserId?: string
  sender?: ChatMember
  reply?: ChatMessage
  onReply: (item: ChatMessage) => void
  onPreview: (item: ChatMessage) => void
  onLocate: (id: string) => void
  onOpenAgentPlan?: (agent: AgentPlanTarget) => void
  onMention?: (member: ChatMember) => void
  located?: boolean
}

function MessageMemberAvatar({
  member,
  onMention,
}: {
  member: ChatMember
  onMention: (member: ChatMember) => void
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const mentionRef = useRef<HTMLButtonElement>(null)

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenu(null)
    if (restoreFocus) requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const openMenu = useCallback((x: number, y: number) => {
    setMenu((current) => current ? null : { x, y })
  }, [])

  useLayoutEffect(() => {
    if (!menu) return
    const rect = menuRef.current?.getBoundingClientRect()
    setPosition(
      clampContextMenuPosition(
        menu.x,
        menu.y,
        rect?.width ?? 0,
        rect?.height ?? 0,
        window.innerWidth,
        window.innerHeight,
      ),
    )
    mentionRef.current?.focus()
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      if (triggerRef.current?.contains(event.target as Node)) return
      closeMenu()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      closeMenu(true)
    }
    const onContextMenu = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) {
        event.preventDefault()
        return
      }
      if (!triggerRef.current?.contains(event.target as Node)) closeMenu()
    }
    const onWindowChange = () => closeMenu()
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('blur', onWindowChange)
    window.addEventListener('resize', onWindowChange)
    window.addEventListener('scroll', onWindowChange, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('blur', onWindowChange)
      window.removeEventListener('resize', onWindowChange)
      window.removeEventListener('scroll', onWindowChange, true)
    }
  }, [menu, closeMenu])

  const onContextMenu = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setMenu({ x: event.clientX, y: event.clientY })
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="msg__avatar-button"
        aria-label={`成员操作：${member.displayName}`}
        aria-haspopup="menu"
        aria-expanded={Boolean(menu)}
        title={`操作 ${member.displayName}`}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          openMenu(rect.left, rect.bottom)
        }}
        onContextMenu={onContextMenu}
        onKeyDown={(event) => {
          if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
            event.preventDefault()
            const rect = event.currentTarget.getBoundingClientRect()
            setMenu({ x: rect.left, y: rect.bottom })
          }
        }}
      >
        <Avatar
          name={member.displayName}
          src={member.avatarUrl}
          type={member.memberType === 'AGENT' ? 'agent' : 'user'}
          size="md"
        />
      </button>
      {menu
        ? createPortal(
            <div
              ref={menuRef}
              className="member-menu"
              role="menu"
              aria-label={`${member.displayName} 操作`}
              style={{ left: `${position.left}px`, top: `${position.top}px` }}
            >
              <div className="member-menu__head od-truncate">{member.displayName}</div>
              <button
                ref={mentionRef}
                type="button"
                role="menuitem"
                className="member-menu__item"
                onClick={() => {
                  closeMenu()
                  onMention(member)
                }}
              >
                <Icon name="at" size={14} />
                <span>提及{member.displayName}</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

function LinkedText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s<>]+)/g).map((part, index) =>
        /^https?:\/\//.test(part) ? (
          <a href={part} key={index} target="_blank" rel="noreferrer noopener">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  )
}

/** 正文按类型分流：只有 Agent 的文字按 Markdown 渲染，图片用带鉴权地址。 */
function MessageBody({
  item,
  projectId,
  agent,
  onPreview,
}: {
  item: ChatMessage
  projectId?: string
  agent: boolean
  onPreview: (item: ChatMessage) => void
}) {
  const attachmentId = messageField(item, 'attachmentId')
  const imageUrl =
    projectId && attachmentId ? attachmentApi.contentUrl(projectId, attachmentId) : null
  if (item.type === 'CODE')
    return (
      <ChatCodeBlock language={messageField(item, 'language')} code={messageField(item, 'code')} />
    )
  if (item.type === 'IMAGE')
    return (
      <button
        type="button"
        className="msg__image"
        aria-label="预览图片"
        onClick={() => onPreview(item)}
      >
        <AuthedImage src={imageUrl} alt={messageField(item, 'name') || '聊天图片'} />
        <span className="msg__image-zoom" aria-hidden>
          <Icon name="search" size={13} />
          查看大图
        </span>
      </button>
    )
  if (item.type === 'FILE') {
    const fileName = messageField(item, 'name') || '附件'
    const badge = fileBadge(fileName, messageField(item, 'mediaType'))
    const rawSize =
      typeof item.content === 'object' && item.content !== null
        ? Reflect.get(item.content, 'size')
        : undefined
    return (
      <button
        type="button"
        className="attach-card"
        onClick={() => onPreview(item)}
        disabled={!attachmentId}
      >
        <span className="attach-card__info">
          <span className="attach-card__name" title={fileName}>
            {fileName}
          </span>
          <span className="attach-card__meta">
            {typeof rawSize === 'number' ? formatSize(rawSize) : '点击预览'}
          </span>
        </span>
        <span className={`attach-card__badge attach-card__badge--${badge.tone}`} aria-hidden>
          {badge.label}
        </span>
      </button>
    )
  }
  if (agent) return <LazyChatMarkdown text={chatMessageText(item)} />
  return (
    <div className="msg__text">
      <LinkedText text={chatMessageText(item)} />
    </div>
  )
}

function fileBadge(name: string, mediaType?: string): { label: string; tone: 'md' | 'pdf' | 'code' | 'doc' } {
  const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() ?? '' : ''
  if (ext === 'md' || ext === 'markdown' || mediaType?.includes('markdown')) {
    return { label: 'MD', tone: 'md' }
  }
  if (ext === 'pdf' || mediaType === 'application/pdf') {
    return { label: 'PDF', tone: 'pdf' }
  }
  if (
    ['ts', 'tsx', 'js', 'jsx', 'py', 'go', 'rs', 'java', 'json', 'yml', 'yaml', 'css', 'html', 'sh'].includes(
      ext,
    )
  ) {
    return { label: ext.toUpperCase().slice(0, 4), tone: 'code' }
  }
  return { label: ext ? ext.toUpperCase().slice(0, 4) : 'FILE', tone: 'doc' }
}

export const ChatMessageRow = memo(function ChatMessageRow({
  item,
  projectId,
  currentUserId,
  sender,
  reply,
  onReply,
  onPreview,
  onLocate,
  onOpenAgentPlan,
  onMention,
  located,
}: Props) {
  if (item.senderType === 'SYSTEM')
    return <div className="msg msg--system">{chatMessageText(item)}</div>
  const agent = item.senderType === 'AGENT'
  const isSelf = Boolean(currentUserId && item.senderType === 'USER' && item.senderId === currentUserId)
  const name = sender?.displayName || item.senderName || (agent ? 'Agent' : '成员')
  const senderMember = sender && !isSelf ? sender : null
  const timestamp = new Date(item.createdAt)
  const validTime = !Number.isNaN(timestamp.getTime())
  const time = validTime
    ? timestamp.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : ''
  const canOpenPlan = Boolean(agent && item.senderId && onOpenAgentPlan)

  return (
    <article
      className={`msg msg--${agent ? 'agent' : 'human'}${isSelf ? ' msg--self' : ''}${located ? ' msg--located' : ''}`}
      aria-label={`${name}的消息`}
      id={`message-${item.id}`}
    >
      <div className="msg__avatar">
        {senderMember && onMention ? (
          <MessageMemberAvatar member={senderMember} onMention={onMention} />
        ) : (
          <Avatar name={name} src={sender?.avatarUrl} type={agent ? 'agent' : 'user'} size="md" />
        )}
      </div>
      <div className="msg__body">
        <div className="msg__head">
          {canOpenPlan ? (
            <button
              type="button"
              className="msg__name msg__name--link"
              aria-label={`查看 ${name} 的计划`}
              title={`查看 ${name} 的计划`}
              onClick={() =>
                onOpenAgentPlan?.({
                  agentId: item.senderId!,
                  agentName: name,
                  agentAvatarUrl: sender?.avatarUrl ?? null,
                })
              }
            >
              {name}
            </button>
          ) : (
            <span className="msg__name">{name}</span>
          )}
          {agent ? <Tag tone="agent">Agent</Tag> : null}
          {isSelf ? <span className="msg__self">我</span> : null}
          <time
            className="msg__time"
            dateTime={item.createdAt}
            title={validTime ? timestamp.toLocaleString('zh-CN') : ''}
          >
            {time}
          </time>
          <div className="msg__actions">
            <button type="button" className="msg__reply" onClick={() => onReply(item)}>
              <Icon name="undo" size={15} />
              <span>回复</span>
            </button>
          </div>
        </div>
        <div className="msg__content-row">
          <MessageBody item={item} projectId={projectId} agent={agent} onPreview={onPreview} />
        </div>
        {item.replyToId ? (
          <button
            type="button"
            className="msg__quote"
            onClick={() => onLocate(item.replyToId ?? '')}
          >
            <strong>{reply?.senderName ? `${reply.senderName}:` : '引用:'}</strong>
            <span>{reply ? chatMessageText(reply) : '点击查看原消息'}</span>
          </button>
        ) : null}
      </div>
    </article>
  )
})
