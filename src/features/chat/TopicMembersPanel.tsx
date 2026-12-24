import { UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { useAddTopicMemberMutation, useTopicMembersQuery } from '@/entities/chat'
import type { ProjectMember } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Avatar, Button, Skeleton, Tag, toast } from '@/shared/ui'

interface TopicMembersPanelProps {
  projectId: string
  topicId: string
  topicName?: string
  isRestricted: boolean
  projectMembers: readonly ProjectMember[]
  runningRuns: readonly { runId: string; agentId: string }[]
  onOpenRun: (runId: string) => void
  onClose: () => void
}

export function TopicMembersPanel({
  projectId,
  topicId,
  topicName,
  isRestricted,
  projectMembers,
  runningRuns,
  onOpenRun,
  onClose,
}: TopicMembersPanelProps) {
  const membersQuery = useTopicMembersQuery(projectId, topicId, true)
  const addMemberMutation = useAddTopicMemberMutation(projectId, topicId)
  const [selectedUserId, setSelectedUserId] = useState('')

  const topicMembers = membersQuery.data
  const members = topicMembers?.members ?? []
  const agents = topicMembers?.agents ?? []
  const runningCount = agents.reduce(
    (count, agent) =>
      runningRuns.some((run) => run.agentId === agent.agent_id) ? count + 1 : count,
    0,
  )

  const existingMemberIds = new Set(members.map((member) => member.user_id))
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
      className="flex h-full w-[340px] shrink-0 flex-col border-l border-line bg-surface-soft max-[1100px]:fixed max-[1100px]:inset-y-0 max-[1100px]:right-0 max-[1100px]:z-40 max-[1100px]:w-[min(340px,88vw)] max-[1100px]:shadow-popover"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-[14px] font-semibold text-ink-900">{topicName ?? '成员'}</h3>
          <p className="mt-0.5 text-[12px] tabular-nums text-ink-400">
            成员 {members.length} · Agent {agents.length} · 运行中 {runningCount}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭成员面板"
          title="关闭"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        {membersQuery.isLoading ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-full rounded-[8px]" />
            <Skeleton className="h-9 w-full rounded-[8px]" />
            <Skeleton className="h-9 w-full rounded-[8px]" />
          </div>
        ) : membersQuery.isError ? (
          <div className="rounded-[8px] bg-surface px-3 py-3 text-[12px] leading-relaxed text-ink-500">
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
            <section className="flex flex-col gap-2" aria-label="成员">
              <p className="text-[12px] font-medium text-ink-400">
                成员 <span className="ml-1 tabular-nums">{members.length}</span>
              </p>
              <ul className="flex flex-col gap-0.5">
                {members.map((member) => (
                  <li
                    key={member.user_id}
                    className="flex items-center gap-2.5 rounded-[8px] px-1.5 py-1.5"
                  >
                    <Avatar
                      name={member.display_name}
                      email={member.email}
                      type="user"
                      size="sm"
                      decorative
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.display_name}
                      </p>
                      <p className="truncate text-[12px] text-ink-400">{member.email}</p>
                    </div>
                    {member.role === 'PROJECT_ADMIN' ? <Tag tone="neutral">管理员</Tag> : null}
                  </li>
                ))}
              </ul>
            </section>

            <section className="flex flex-col gap-2" aria-label="Agent">
              <p className="text-[12px] font-medium text-ink-400">
                Agent <span className="ml-1 tabular-nums">{agents.length}</span>
              </p>
              {agents.length === 0 ? (
                <p className="rounded-[8px] bg-surface px-3 py-2 text-[12px] text-ink-400">
                  暂无 Agent
                </p>
              ) : (
                <ul className="flex flex-col gap-0.5">
                  {agents.map((agent) => {
                    const runningRun = runningRuns.find((run) => run.agentId === agent.agent_id)
                    return (
                      <li
                        key={agent.agent_id}
                        className="flex items-center gap-2.5 rounded-[8px] px-1.5 py-1.5"
                      >
                        <Avatar name={agent.name} type="agent" size="sm" decorative />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-ink-900">
                          {agent.name}
                        </span>
                        {agent.is_default ? <Tag tone="agent">默认</Tag> : null}
                        {runningRun ? (
                          <button
                            type="button"
                            onClick={() => onOpenRun(runningRun.runId)}
                            aria-label={`查看 ${agent.name} 运行`}
                            title={`查看 ${agent.name} 运行详情`}
                            className="rounded-[6px]"
                          >
                            <Tag tone="ok">运行中</Tag>
                          </button>
                        ) : (
                          <Tag tone="neutral">空闲</Tag>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>

      <footer className="shrink-0 border-t border-line p-4">
        {isRestricted ? (
          <div className="flex flex-col gap-2">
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
              className="h-9 w-full rounded-[8px] border border-line-strong bg-surface px-2.5 text-[13px] text-ink-900 shadow-xs focus:border-mark focus:outline-none focus:ring-[3px] focus:ring-mark-soft"
            >
              <option value="">选择项目成员</option>
              {invitableMembers.map((member) => (
                <option key={member.user_id} value={member.user_id}>
                  {member.display_name} · {member.email}
                </option>
              ))}
            </select>
            {invitableMembers.length === 0 ? (
              <p className="text-[12px] text-ink-400">所有项目成员都已在这个话题中。</p>
            ) : null}
            {addMemberMutation.error ? (
              <p role="alert" className="text-[12px] leading-snug text-danger">
                {getRequestErrorMessage(addMemberMutation.error)}
              </p>
            ) : null}
            <Button
              size="sm"
              variant="quiet"
              className="w-full"
              onClick={() => void handleAddMember()}
              disabled={!selectedUserId || addMemberMutation.isPending}
              loading={addMemberMutation.isPending}
            >
              邀请成员
            </Button>
          </div>
        ) : (
          <Button
            variant="quiet"
            size="sm"
            className="w-full"
            disabled
            title="公开话题对全部项目成员开放"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            邀请成员
          </Button>
        )}
      </footer>
    </aside>
  )
}
