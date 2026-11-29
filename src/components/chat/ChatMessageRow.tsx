import { memo } from 'react'
import { attachmentApi } from '@/api/attachment'
import { AuthedImage } from '@/components/AuthedImage'
import { chatMessageText, messageField, type ChatMember, type ChatMessage } from '@/types/chat'
import { isTerminalStatus } from '@/features/agent-runs'
import { Avatar, Button, Icon, Tag } from '@/components/ui'
import { formatSize } from '@/utils/formatSize'
import { ChatCodeBlock } from './ChatMarkdown'
import { LazyChatMarkdown } from './LazyChatMarkdown'
import { RunStatusLine } from './RunCard'
import { streamingText, type RunGroup } from './agentRunRows'

interface Props {
  item: ChatMessage
  projectId?: string
  currentUserId?: string
  sender?: ChatMember
  reply?: ChatMessage
  onReply: (item: ChatMessage) => void
  onPreview: (item: ChatMessage) => void
  onLocate: (id: string) => void
  located?: boolean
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
  // 不信任消息内容里的 url：用当前项目与附件 ID 重建内容地址。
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
  located,
}: Props) {
  if (item.senderType === 'SYSTEM')
    return <div className="msg msg--system">{chatMessageText(item)}</div>
  const agent = item.senderType === 'AGENT'
  const isSelf = Boolean(currentUserId && item.senderType === 'USER' && item.senderId === currentUserId)
  const name = sender?.displayName || item.senderName || (agent ? 'Agent' : '成员')
  const timestamp = new Date(item.createdAt)
  const validTime = !Number.isNaN(timestamp.getTime())
  const time = validTime
    ? timestamp.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : ''

  return (
    <article
      className={`msg msg--${agent ? 'agent' : 'human'}${isSelf ? ' msg--self' : ''}${located ? ' msg--located' : ''}`}
      aria-label={`${name}的消息`}
      id={`message-${item.id}`}
    >
      <div className="msg__avatar">
        <Avatar name={name} src={sender?.avatarUrl} type={agent ? 'agent' : 'user'} size="md" />
      </div>
      <div className="msg__body">
        <div className="msg__head">
          <span className="msg__name">{name}</span>
          {agent ? <Tag tone="agent">Agent</Tag> : null}
          <time
            className="msg__time"
            dateTime={item.createdAt}
            title={validTime ? timestamp.toLocaleString('zh-CN') : ''}
          >
            {time}
          </time>
        </div>
        {/* 已落库的消息永远只有正文：运行状态与停止按钮只出现在未交接的进行中行。 */}
        <div className="msg__content-row">
          <MessageBody item={item} projectId={projectId} agent={agent} onPreview={onPreview} />
          <div className="msg__actions">
            <button type="button" className="msg__reply" onClick={() => onReply(item)}>
              <Icon name="chat" size={12} aria-hidden />
              <span>回复</span>
            </button>
          </div>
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

/**
 * 进行中的 Agent 行：最终消息还没入库时，动态状态或流式正文落在这里。
 * 整组根/子运行只共用一行状态；一旦有正文，状态占位藏起来，只留正文。
 */
export function AgentRunRow({
  group,
  agentName,
  trigger,
  canStop,
  stopping,
  onStop,
}: {
  group: RunGroup
  agentName?: string
  trigger?: ChatMessage
  canStop?: boolean
  stopping?: boolean
  onStop?: (item: ChatMessage) => void
}) {
  const root = group.runs[0]
  const name = agentName || 'Agent'
  const text = streamingText(group)
  const active = group.runs.some((run) => !isTerminalStatus(run.status))
  const failure = group.runs.find((run) => run.status === 'FAILED')
  const cancelled = group.runs.some((run) => run.status === 'CANCELLED')
  const timestamp = root?.createdAt ? new Date(root.createdAt) : null
  const validTime = timestamp !== null && !Number.isNaN(timestamp.getTime())
  return (
    <article className="msg msg--agent" aria-label={active ? `${name}正在回复` : `${name}的运行`}>
      <div className="msg__avatar">
        <Avatar name={name} type="agent" size="md" />
      </div>
      <div className="msg__body">
        <div className="msg__head">
          <span className="msg__name">{name}</span>
          <Tag tone="agent">Agent</Tag>
          {validTime ? (
            <time className="msg__time" dateTime={root.createdAt ?? undefined}>
              {timestamp.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}
            </time>
          ) : null}
          {/* 流式正文出现后状态行隐去，但停止按钮始终在消息头里，随时可以叫停。 */}
          {active && canStop && trigger && onStop ? (
            <Button
              variant="quiet"
              size="sm"
              className="msg__stop"
              icon={<Icon name="stop" size={11} />}
              onClick={() => onStop(trigger)}
              disabled={stopping}
            >
              {stopping ? '停止中' : '停止'}
            </Button>
          ) : null}
        </div>
        {!text ? <RunStatusLine group={group} /> : null}
        {text ? (
          <div className="msg__content-row">
            <LazyChatMarkdown text={text} />
          </div>
        ) : null}
        {!active && failure ? (
          <p className="run-status run-status--fail">
            <span className="run-status__beacon" aria-hidden>
              <span className="run-status__core" />
            </span>
            <span className="run-status__text">{failure.result || '运行失败'}</span>
          </p>
        ) : null}
        {!active && !failure && cancelled ? (
          <p className="run-status run-status--stopped">
            <span className="run-status__beacon" aria-hidden>
              <span className="run-status__core" />
            </span>
            <span className="run-status__text">已停止</span>
          </p>
        ) : null}
      </div>
    </article>
  )
}
