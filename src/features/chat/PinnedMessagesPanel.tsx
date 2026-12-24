import { Pin, X } from 'lucide-react'
import {
  type ConversationType,
  usePinnedMessagesQuery,
  useUnpinMessageMutation,
} from '@/entities/chat'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { toast } from '@/shared/ui'

interface PinnedMessagesPanelProps {
  projectId: string
  conversationType: ConversationType
  conversationId: string
  onClose: () => void
}

export function PinnedMessagesPanel({
  projectId,
  conversationType,
  conversationId,
  onClose,
}: PinnedMessagesPanelProps) {
  const pinnedQuery = usePinnedMessagesQuery(projectId, conversationType, conversationId, true)
  const unpinMutation = useUnpinMessageMutation(projectId, conversationType, conversationId)

  async function handleUnpin(messageId: string) {
    try {
      await unpinMutation.mutateAsync(messageId)
    } catch (error) {
      toast({
        title: '取消置顶失败',
        description: getRequestErrorMessage(error),
        tone: 'danger',
      })
    }
  }

  const pinned = pinnedQuery.data ?? []

  return (
    <aside
      aria-label="置顶消息"
      className="flex h-full w-[320px] shrink-0 flex-col border-l border-line bg-surface max-[1100px]:fixed max-[1100px]:inset-y-0 max-[1100px]:right-0 max-[1100px]:z-40 max-[1100px]:shadow-popover"
    >
      <div className="flex h-[60px] shrink-0 items-center justify-between gap-2 border-b border-line px-4">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-ink-900">置顶消息</h3>
          <p className="mt-0.5 text-[11px] text-ink-400">当前会话中标记为置顶的消息</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭置顶消息"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {pinnedQuery.isLoading ? (
          <p className="text-[12px] text-ink-400">正在加载置顶消息…</p>
        ) : pinnedQuery.isError ? (
          <div className="rounded-[8px] border border-line bg-surface-soft px-3 py-3 text-[12px] text-ink-500">
            <p>无法加载置顶消息</p>
            <p className="mt-1 text-danger">{getRequestErrorMessage(pinnedQuery.error)}</p>
            <button
              type="button"
              onClick={() => void pinnedQuery.refetch()}
              className="mt-2 font-medium text-mark hover:text-mark-strong"
            >
              重试
            </button>
          </div>
        ) : pinned.length === 0 ? (
          <p className="rounded-[8px] border border-dashed border-line px-3 py-4 text-center text-[12px] text-ink-400">
            当前会话还没有置顶消息
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {pinned.map((message) => (
              <li
                key={message.id}
                className="rounded-[10px] border border-line bg-surface-soft px-3 py-2.5"
              >
                <div className="flex items-start gap-2">
                  <Pin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                  <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink-700">
                    {message.content}
                  </p>
                </div>
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleUnpin(message.id)}
                    disabled={unpinMutation.isPending}
                    className="text-[12px] font-medium text-ink-500 transition-colors hover:text-danger disabled:opacity-50"
                  >
                    取消置顶
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </aside>
  )
}
