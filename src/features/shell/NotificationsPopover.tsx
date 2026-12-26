import { useNavigate } from '@tanstack/react-router'
import { Bell, CheckCheck } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  type NotificationItem,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from '@/entities/notification'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import { Button, Popover, PopoverContent, PopoverTrigger } from '@/shared/ui'

export function NotificationsPopover() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const { data: items = [], isLoading, isError, error, refetch } = useNotificationsQuery()
  const markRead = useMarkNotificationReadMutation()
  const markAllRead = useMarkAllNotificationsReadMutation()

  const unreadCount = items.filter((item) => !item.isRead).length

  function handleSelect(item: NotificationItem) {
    if (!item.isRead) {
      markRead.mutate(item.id, {
        onError: (err) => toast.error(getErrorMessage(err, '标记已读失败')),
      })
    }
    setOpen(false)
    if (item.projectId) {
      void navigate({
        to: '/projects/$projectId/chat',
        params: { projectId: item.projectId },
        search: item.topicId ? { topicId: item.topicId } : {},
      })
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `通知中心（${unreadCount} 条未读）` : '通知中心'}
          className="relative inline-flex h-[32px] w-[32px] items-center justify-center rounded-[8px] text-ink-500 transition-colors hover:bg-surface-sunken hover:text-ink-900"
        >
          <Bell className="h-[17px] w-[17px]" aria-hidden="true" />
          {unreadCount > 0 ? (
            <span className="absolute top-1 right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-mark px-1 font-mono text-[10px] font-semibold text-surface tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[340px] p-0">
        <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
          <span className="text-[13px] font-semibold text-ink-900">通知</span>
          {unreadCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() =>
                markAllRead.mutate(undefined, {
                  onError: (err) => toast.error(getErrorMessage(err, '全部已读失败')),
                })
              }
              disabled={markAllRead.isPending}
            >
              全部已读
            </Button>
          ) : null}
        </div>

        <div className="max-h-[360px] overflow-y-auto p-1.5">
          {isLoading ? (
            <p className="py-8 text-center text-[13px] text-ink-400">正在加载通知…</p>
          ) : isError ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <p className="text-[13px] text-ink-500">{getErrorMessage(error, '通知加载失败')}</p>
              <Button variant="secondary" size="sm" onClick={() => void refetch()}>
                重试
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-400">暂无通知</p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item)}
                className={cn(
                  'flex w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-surface-soft',
                  !item.isRead && 'bg-mark-soft/45',
                )}
              >
                <span
                  className={cn(
                    'mt-1.5 h-2 w-2 shrink-0 rounded-full',
                    item.isRead ? 'bg-transparent' : 'bg-mark',
                  )}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-ink-900">
                      {item.title}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-ink-400 tabular-nums">
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </div>
                  {item.description ? (
                    <p className="mt-0.5 line-clamp-2 text-[12px] text-ink-500">
                      {item.description}
                    </p>
                  ) : null}
                </div>
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
