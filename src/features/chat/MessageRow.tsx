import { useQuery } from '@tanstack/react-query'
import { Activity, CornerUpLeft, FileText } from 'lucide-react'
import { memo, useState } from 'react'
import { toast } from 'sonner'
import { useShallow } from 'zustand/react/shallow'
import {
  type ChatMessage,
  chatApi,
  getMessageField,
  getMessageNumber,
  getMessagePreviewText,
} from '@/entities/chat'
import { type AgentRun, runBucketKey, useAgentRunsStore } from '@/entities/runs'
import { buildApiUrl, getErrorMessage, withQuery } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatBytes, formatDateTime } from '@/shared/lib/format'
import { Avatar, Markdown, Skeleton, Tag } from '@/shared/ui'

const RUN_STATUS_LABEL: Record<AgentRun['status'], string> = {
  RUNNING: '运行中',
  CANCELLING: '停止中',
  SUCCEEDED: '已完成',
  CANCELLED: '已停止',
  FAILED: '失败',
}

function AttachmentImage({
  projectId,
  attachmentId,
  fallbackUrl,
  name,
}: {
  projectId: string
  attachmentId: string
  fallbackUrl: string
  name: string
}) {
  const infoQuery = useQuery({
    queryKey: ['chat', projectId, 'attachment-info', attachmentId],
    queryFn: ({ signal }) => chatApi.getAttachmentInfo(projectId, attachmentId, signal),
    enabled: Boolean(projectId && attachmentId),
    staleTime: 60_000,
  })

  const resolvedUrl = infoQuery.data?.contentUrl
    ? buildApiUrl(infoQuery.data.contentUrl)
    : fallbackUrl

  if (attachmentId && infoQuery.isLoading && !resolvedUrl) {
    return <Skeleton className="h-[180px] w-[240px] rounded-[8px]" />
  }

  if (!resolvedUrl) {
    return (
      <div className="inline-flex items-center gap-2 rounded-[8px] border border-line bg-surface px-3 py-2 text-[12px] text-ink-400">
        {name || '图片暂不可用'}
      </div>
    )
  }

  return (
    <a
      href={resolvedUrl}
      target="_blank"
      rel="noreferrer noopener"
      className="inline-block overflow-hidden rounded-[8px] border border-line"
    >
      <img
        src={resolvedUrl}
        alt={name || '图片附件'}
        className="max-h-[280px] max-w-[360px] object-contain"
      />
    </a>
  )
}

function AttachmentFileButton({
  projectId,
  attachmentId,
  fallbackUrl,
  name,
  size,
}: {
  projectId: string
  attachmentId: string
  fallbackUrl: string
  name: string
  size: number
}) {
  const [opening, setOpening] = useState(false)

  async function handleOpen() {
    if (!attachmentId) {
      if (fallbackUrl) {
        window.open(fallbackUrl, '_blank', 'noopener,noreferrer')
      }
      return
    }
    setOpening(true)
    try {
      const info = await chatApi.getAttachmentInfo(projectId, attachmentId)
      const downloadUrl = buildApiUrl(withQuery(info.contentUrl, { download: 1 }))
      window.open(downloadUrl, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast.error(getErrorMessage(err, '获取附件下载链接失败'))
    } finally {
      setOpening(false)
    }
  }

  return (
    <button
      type="button"
      disabled={opening}
      onClick={() => void handleOpen()}
      className="inline-flex items-center gap-2.5 rounded-[8px] border border-line bg-surface px-3 py-2 text-[13px] text-ink-900 transition-colors hover:border-line-strong disabled:opacity-60"
    >
      <FileText className="h-4 w-4 text-mark" aria-hidden="true" />
      <span>{opening ? '正在打开…' : name || '附件'}</span>
      {size > 0 ? (
        <span className="font-mono text-[11px] text-ink-400">{formatBytes(size)}</span>
      ) : null}
    </button>
  )
}

const MessageTriggeredRuns = memo(function MessageTriggeredRuns({
  projectId,
  conversationId,
  messageId,
  alignRight = false,
  onSelectRun,
}: {
  projectId: string
  conversationId: string
  messageId: string
  alignRight?: boolean
  onSelectRun: (run: AgentRun) => void
}) {
  const bucketKey = runBucketKey(projectId, conversationId)
  const triggeredRuns = useAgentRunsStore(
    useShallow((state) => {
      const runs = state.buckets[bucketKey]?.runs
      if (!runs) return []
      const matches: AgentRun[] = []
      for (const run of Object.values(runs)) {
        if (run.triggerMessageId === messageId) {
          matches.push(run)
        }
      }
      return matches.sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      )
    }),
  )

  if (triggeredRuns.length === 0) return null

  return (
    <div className={cn('mt-1.5 flex flex-wrap gap-1.5', alignRight && 'justify-end')}>
      {triggeredRuns.map((run) => (
        <button
          key={run.runId}
          type="button"
          onClick={() => onSelectRun(run)}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-2.5 py-0.5 text-[12px] text-ink-700 transition-colors hover:border-mark-line hover:text-mark-strong"
        >
          <Activity className="h-3 w-3 text-mark" aria-hidden="true" />
          <span>{run.agentName}</span>
          <span className="text-ink-400">·</span>
          <span className="text-ink-500">{run.activity || RUN_STATUS_LABEL[run.status]}</span>
        </button>
      ))}
    </div>
  )
})

export interface MessageRowProps {
  projectId: string
  conversationId: string
  message: ChatMessage
  replyTarget?: ChatMessage
  isOwn?: boolean
  showSenderName?: boolean
  avatarUrl?: string | null
  compact?: boolean
  onReply: (message: ChatMessage) => void
  onSelectRun: (run: AgentRun) => void
}

export const MessageRow = memo(function MessageRow({
  projectId,
  conversationId,
  message: msg,
  replyTarget,
  isOwn = false,
  showSenderName = false,
  avatarUrl,
  compact = false,
  onReply,
  onSelectRun,
}: MessageRowProps) {
  const isAgent = msg.senderType === 'AGENT'
  const isSystem = msg.senderType === 'SYSTEM'

  if (isSystem) {
    return (
      <div className="py-2 text-center text-[12px] text-ink-400">
        {getMessageField(msg, 'text') || '系统通知'}
      </div>
    )
  }

  const attachmentId = getMessageField(msg, 'attachmentId')
  const fallbackUrl = getMessageField(msg, 'url')
  const fileName = getMessageField(msg, 'name') || getMessageField(msg, 'fileName')
  const fileSize = getMessageNumber(msg, 'size') || getMessageNumber(msg, 'sizeBytes')
  const senderLabel = msg.senderName ?? (isAgent ? 'Agent' : '成员')
  const align = isOwn ? 'self' : isAgent ? 'agent' : 'other'

  const contentNode =
    msg.type === 'IMAGE' ? (
      <AttachmentImage
        projectId={projectId}
        attachmentId={attachmentId}
        fallbackUrl={fallbackUrl}
        name={fileName}
      />
    ) : msg.type === 'FILE' ? (
      <AttachmentFileButton
        projectId={projectId}
        attachmentId={attachmentId}
        fallbackUrl={fallbackUrl}
        name={fileName}
        size={fileSize}
      />
    ) : (
      <div
        className={cn(
          'w-fit max-w-full rounded-[12px] border px-3.5 py-2',
          isOwn
            ? 'rounded-tr-[4px] border-bubble-self-border bg-bubble-self text-ink-900'
            : isAgent
              ? 'rounded-tl-[4px] border-line bg-bubble-agent text-ink-700'
              : 'rounded-tl-[4px] border-line bg-bubble-other text-ink-900',
        )}
      >
        <Markdown
          content={getMessageField(msg, 'text') || getMessageField(msg, 'code')}
          className={cn('text-[14.5px]', !isAgent && 'text-ink-900')}
        />
      </div>
    )

  return (
    <article
      data-align={align}
      title={formatDateTime(msg.createdAt)}
      className={cn(
        'group flex items-start gap-2.5',
        isOwn && 'flex-row-reverse',
        compact ? 'pt-1.5' : 'pt-3',
      )}
    >
      <Avatar name={senderLabel} src={avatarUrl} size="md" isAgent={isAgent} className="mt-0.5" />

      <div
        className={cn(
          'flex min-w-0 flex-col',
          isOwn
            ? 'max-w-[72%] items-end'
            : isAgent
              ? 'max-w-[82%] items-start'
              : 'max-w-[72%] items-start',
        )}
      >
        {showSenderName && !isOwn ? (
          <div className="mb-1 flex items-center gap-1.5 px-0.5">
            <span className="text-[12px] font-medium text-ink-400">{senderLabel}</span>
            {isAgent ? <Tag tone="mark">Agent</Tag> : null}
          </div>
        ) : null}

        <div className={cn('flex max-w-full items-center gap-1.5', isOwn && 'flex-row-reverse')}>
          {contentNode}
          <button
            type="button"
            title="回复消息"
            aria-label="回复消息"
            onClick={() => onReply(msg)}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-400 opacity-0 transition-opacity group-hover:opacity-100 hover:border-line-strong hover:text-ink-900 focus-visible:opacity-100"
          >
            <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {replyTarget ? (
          <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-[6px] border-l-2 border-line-strong bg-surface-soft px-2.5 py-1 text-[12px] text-ink-500">
            <span className="shrink-0 font-medium text-ink-700">
              {replyTarget.senderName ?? '消息'}:
            </span>
            <span className="truncate">{getMessagePreviewText(replyTarget)}</span>
          </div>
        ) : null}

        <MessageTriggeredRuns
          projectId={projectId}
          conversationId={conversationId}
          messageId={msg.id}
          alignRight={isOwn}
          onSelectRun={onSelectRun}
        />
      </div>
    </article>
  )
})
