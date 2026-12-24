import { Bot, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { useAddTopicMemberMutation, useTopicMembersQuery } from '@/entities/chat'
import type { ProjectMember } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Avatar, Button, Skeleton, Tag, toast } from '@/shared/ui'

interface TopicMembersPanelProps {
  projectId: string
  topicId: string
  isRestricted: boolean
  projectMembers: readonly ProjectMember[]
  onClose: () => void
}

export function TopicMembersPanel({
  projectId,
  topicId,
  isRestricted,
  projectMembers,
  onClose,
}: TopicMembersPanelProps) {
  const membersQuery = useTopicMembersQuery(projectId, topicId, true)
  const addMemberMutation = useAddTopicMemberMutation(projectId, topicId)
  const [selectedUserId, setSelectedUserId] = useState('')

  const topicMembers = membersQuery.data

  const existingMemberIds = new Set(topicMembers?.members.map((member) => member.user_id) ?? [])
  const invitableMembers = projectMembers.filter((member) => !existingMemberIds.has(member.user_id))

  async function handleAddMember() {
    if (!selectedUserId) return
    try {
      await addMemberMutation.mutateAsync(selectedUserId)
      setSelectedUserId('')
      toast({ title: '已添加话题成员', tone: 'ok' })
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  return (
    <aside
      aria-label="话题成员"
      className="flex h-full w-[320px] shrink-0 flex-col border-l border-line bg-surface max-[1100px]:fixed max-[1100px]:inset-y-0 max-[1100px]:right-0 max-[1100px]:z-40 max-[1100px]:shadow-popover"
    >
      <div className="flex h-[60px] shrink-0 items-center justify-between gap-2 border-b border-line px-4">
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold text-ink-900">成员</h3>
          <p className="mt-0.5 text-[11px] text-ink-400">可访问此话题的成员与 Agent</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭成员面板"
          className="inline-flex h-7 w-7 items-center justify-center rounded-[7px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {membersQuery.isLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-full rounded-[8px]" />
            <Skeleton className="h-9 w-full rounded-[8px]" />
            <Skeleton className="h-9 w-full rounded-[8px]" />
          </div>
        ) : membersQuery.isError ? (
          <div className="rounded-[8px] border border-line bg-surface-soft px-3 py-3 text-[12px] leading-relaxed text-ink-500">
            <p>无法加载话题成员</p>
            <p className="mt-1 text-danger">{getRequestErrorMessage(membersQuery.error)}</p>
            <button
              type="button"
              onClick={() => void membersQuery.refetch()}
              className="mt-2 font-medium text-mark hover:text-mark-strong"
            >
              重试
            </button>
          </div>
        ) : (
          <>
            <section className="flex flex-col gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
                成员 · {topicMembers?.members.length ?? 0}
              </p>
              <ul className="flex flex-col gap-1">
                {topicMembers?.members.map((member) => (
                  <li
                    key={member.user_id}
                    className="flex items-center gap-2.5 rounded-[8px] px-1.5 py-1.5"
                  >
                    <Avatar name={member.display_name} email={member.email} size="sm" decorative />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.display_name}
                      </p>
                      <p className="truncate text-[11px] text-ink-400">{member.email}</p>
                    </div>
                    {member.role === 'PROJECT_ADMIN' ? (
                      <Tag tone="neutral" className="h-[20px] px-1.5 text-[10px]">
                        管理员
                      </Tag>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-400">
                Agent · {topicMembers?.agents.length ?? 0}
              </p>
              {!topicMembers || topicMembers.agents.length === 0 ? (
                <p className="rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-400">
                  暂无 Agent
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {topicMembers.agents.map((agent) => (
                    <li
                      key={agent.agent_id}
                      className="flex items-center gap-2.5 rounded-[8px] px-1.5 py-1.5"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-mark-line bg-mark-soft text-mark">
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-900">
                        {agent.name}
                      </span>
                      {agent.is_default ? (
                        <Tag tone="agent" className="h-[20px] px-1.5 text-[10px]">
                          默认
                        </Tag>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}

        {isRestricted ? (
          <section className="flex flex-col gap-2 rounded-[10px] border border-line bg-surface-soft p-3">
            <label
              htmlFor="invite-topic-member"
              className="flex items-center gap-1.5 text-[12px] font-medium text-ink-700"
            >
              <UserPlus className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
              邀请成员
            </label>
            <select
              id="invite-topic-member"
              value={selectedUserId}
              onChange={(event) => setSelectedUserId(event.target.value)}
              className="h-[34px] w-full rounded-[8px] border border-line-strong bg-surface px-2.5 text-[13px] text-ink-900 shadow-xs focus:border-mark focus:outline-none focus:ring-[3px] focus:ring-mark-soft"
            >
              <option value="">选择项目成员</option>
              {invitableMembers.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name} · {member.email}
                </option>
              ))}
            </select>
            {invitableMembers.length === 0 ? (
              <p className="text-[11px] text-ink-400">所有项目成员都已在这个话题中。</p>
            ) : null}
            {addMemberMutation.error ? (
              <p role="alert" className="text-[12px] leading-snug text-danger">
                {getRequestErrorMessage(addMemberMutation.error)}
              </p>
            ) : null}
            <Button
              size="sm"
              variant="quiet"
              onClick={() => void handleAddMember()}
              disabled={!selectedUserId || addMemberMutation.isPending}
              loading={addMemberMutation.isPending}
            >
              添加成员
            </Button>
          </section>
        ) : null}
      </div>
    </aside>
  )
}
