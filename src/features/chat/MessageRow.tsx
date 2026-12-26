import { Activity, CornerUpLeft, FileText } from 'lucide-react'
import {
  type ChatMessage,
  getMessageField,
  getMessageNumber,
  getMessagePreviewText,
} from '@/entities/chat'
import type { AgentRun } from '@/entities/runs'
import { cn } from '@/shared/lib/cn'
import { formatBytes, formatDateTime } from '@/shared/lib/format'
import { Avatar, Markdown, Tag } from '@/shared/ui'

const RUN_STATUS_LABEL: Record<AgentRun['status'], string> = {
  RUNNING: '运行中',
  CANCELLING: '停止中',
  SUCCEEDED: '已完成',
  CANCELLED: '已停止',
  FAILED: '失败',
}

function formatShortTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export interface MessageRowProps {
  message: ChatMessage
  replyTarget?: ChatMessage
  triggeredRuns: AgentRun[]
  compact?: boolean
  onReply: (message: ChatMessage) => void
  onSelectRun: (run: AgentRun) => void
}

export function MessageRow({
  message: msg,
  replyTarget,
  triggeredRuns,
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

  return (
    <article
      className={cn(
        'group relative flex items-start gap-3 rounded-[10px] px-3 transition-colors hover:bg-surface-soft',
        compact ? 'py-1' : 'pt-3 pb-1.5',
      )}
    >
      {compact ? (
        <span className="mt-1 inline-flex w-8 shrink-0 justify-end font-mono text-[10px] text-ink-400 opacity-0 tabular-nums transition-opacity group-hover:opacity-100">
          {formatShortTime(msg.createdAt)}
        </span>
      ) : (
        <Avatar name={msg.senderName ?? 'U'} size="md" isAgent={isAgent} />
      )}

      <div className="min-w-0 flex-1">
        {!compact ? (
          <div className="flex items-baseline gap-2">
            <span className="text-[14px] font-semibold text-ink-900">
              {msg.senderName ?? (isAgent ? 'Agent' : '成员')}
            </span>
            {isAgent ? <Tag tone="mark">Agent</Tag> : null}
            <time className="font-mono text-[11px] text-ink-400 tabular-nums">
              {formatDateTime(msg.createdAt)}
            </time>
          </div>
        ) : null}

        {replyTarget ? (
          <div className="mt-1.5 inline-flex max-w-full items-center gap-1.5 rounded-[6px] border border-line bg-surface-soft px-2.5 py-1 text-[12px] text-ink-500">
            <CornerUpLeft className="h-3 w-3 shrink-0 text-mark" aria-hidden="true" />
            <span className="shrink-0 font-medium text-ink-700">
              {replyTarget.senderName ?? '消息'}:
            </span>
            <span className="truncate">{getMessagePreviewText(replyTarget)}</span>
          </div>
        ) : null}

        <div className={compact ? undefined : 'mt-1'}>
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
            <Markdown content={getMessageField(msg, 'text') || getMessageField(msg, 'code')} />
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
                <span className="text-ink-500">{run.activity || RUN_STATUS_LABEL[run.status]}</span>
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
          onClick={() => onReply(msg)}
          className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-500 hover:text-ink-900"
        >
          <CornerUpLeft className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </article>
  )
}
