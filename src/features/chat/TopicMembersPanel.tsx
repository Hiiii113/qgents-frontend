import { useQueryClient } from '@tanstack/react-query'
import { Bot, Check, ClipboardList, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import { type ChatMember, chatApi, chatKeys } from '@/entities/chat'
import { useProjectMembersQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Popover, PopoverContent, PopoverTrigger, Tag } from '@/shared/ui'

export interface TopicMembersPanelProps {
  projectId: string
  topicId: string
  isDefaultTopic: boolean
  members: ChatMember[]
  onInspectAgent: (agentId: string) => void
  onClose: () => void
}

export function TopicMembersPanel({
  projectId,
  topicId,
  isDefaultTopic,
  members,
  onInspectAgent,
  onClose,
}: TopicMembersPanelProps) {
  const queryClient = useQueryClient()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([])
  const [inviting, setInviting] = useState(false)

  const { data: projectMembers = [] } = useProjectMembersQuery(projectId)
  const { data: projectAgents = [] } = useProjectAgentsQuery(projectId)

  const existingUserIds = new Set(members.filter((m) => m.memberType === 'USER').map((m) => m.id))
  const existingAgentIds = new Set(members.filter((m) => m.memberType === 'AGENT').map((m) => m.id))

  const invitableUsers = projectMembers.filter((m) => !existingUserIds.has(m.userId))
  const invitableAgents = projectAgents.filter(
    (a) => a.status === 'ACTIVE' && !existingAgentIds.has(a.id),
  )

  const agents = members.filter((m) => m.memberType === 'AGENT')
  const users = members.filter((m) => m.memberType === 'USER')

  const canInviteUsers = !isDefaultTopic
  const canShowInvite = canInviteUsers || invitableAgents.length > 0

  function toggle(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  }

  async function handleInvite() {
    const userIds = canInviteUsers ? selectedUserIds : []
    if (userIds.length === 0 && selectedAgentIds.length === 0) return
    setInviting(true)
    try {
      await chatApi.addTopicMembers(projectId, topicId, {
        userIds,
        agentIds: selectedAgentIds,
      })
      toast.success('已邀请加入 Topic')
      setSelectedUserIds([])
      setSelectedAgentIds([])
      setInviteOpen(false)
      void queryClient.invalidateQueries({ queryKey: chatKeys.topicMembers(projectId, topicId) })
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
    } catch (err) {
      toast.error(getErrorMessage(err, '邀请失败'))
    } finally {
      setInviting(false)
    }
  }

  return (
    <aside
      aria-label="Topic 成员"
      className="flex h-full w-full max-w-[320px] shrink-0 flex-col border-l border-line bg-surface-soft xl:w-[320px]"
    >
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[14px] font-semibold text-ink-900">成员</h2>
          <Tag tone="neutral" className="tabular-nums">
            {members.length}
          </Tag>
        </div>
        <div className="flex items-center gap-1">
          {canShowInvite ? (
            <Popover
              open={inviteOpen}
              onOpenChange={(next) => {
                setInviteOpen(next)
                if (!next) {
                  setSelectedUserIds([])
                  setSelectedAgentIds([])
                }
              }}
            >
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  leadingIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {canInviteUsers ? '邀请' : '添加 Agent'}
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[260px] p-2">
                {(!canInviteUsers || invitableUsers.length === 0) &&
                invitableAgents.length === 0 ? (
                  <p className="py-4 text-center text-[12px] text-ink-400">
                    {canInviteUsers ? '全部成员均已加入' : '全部 Agent 均已加入'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="max-h-[240px] space-y-2.5 overflow-y-auto">
                      {invitableAgents.length > 0 ? (
                        <div>
                          <p className="px-1.5 pb-1 text-[11px] font-medium text-ink-400">Agent</p>
                          <div className="space-y-0.5">
                            {invitableAgents.map((agent) => {
                              const picked = selectedAgentIds.includes(agent.id)
                              return (
                                <button
                                  key={agent.id}
                                  type="button"
                                  onClick={() =>
                                    toggle(selectedAgentIds, agent.id, setSelectedAgentIds)
                                  }
                                  className="flex w-full items-center gap-2 rounded-[7px] px-1.5 py-1.5 text-left text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                                >
                                  <Bot
                                    className="h-3.5 w-3.5 shrink-0 text-mark"
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                                  {picked ? (
                                    <Check
                                      className="h-3.5 w-3.5 shrink-0 text-mark"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}

                      {canInviteUsers && invitableUsers.length > 0 ? (
                        <div>
                          <p className="px-1.5 pb-1 text-[11px] font-medium text-ink-400">
                            项目成员
                          </p>
                          <div className="space-y-0.5">
                            {invitableUsers.map((user) => {
                              const picked = selectedUserIds.includes(user.userId)
                              return (
                                <button
                                  key={user.userId}
                                  type="button"
                                  onClick={() =>
                                    toggle(selectedUserIds, user.userId, setSelectedUserIds)
                                  }
                                  className="flex w-full items-center gap-2 rounded-[7px] px-1.5 py-1.5 text-left text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                                >
                                  <Avatar
                                    name={user.displayName || user.email}
                                    src={user.avatarUrl}
                                    size="xs"
                                  />
                                  <span className="min-w-0 flex-1 truncate">
                                    {user.displayName || user.email}
                                  </span>
                                  {picked ? (
                                    <Check
                                      className="h-3.5 w-3.5 shrink-0 text-mark"
                                      aria-hidden="true"
                                    />
                                  ) : null}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    <div className="flex justify-end gap-1.5 border-t border-line pt-2">
                      <Button variant="secondary" size="sm" onClick={() => setInviteOpen(false)}>
                        取消
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={
                          inviting ||
                          ((canInviteUsers ? selectedUserIds.length : 0) === 0 &&
                            selectedAgentIds.length === 0)
                        }
                        onClick={() => void handleInvite()}
                      >
                        {inviting ? '添加中…' : canInviteUsers ? '邀请' : '添加'}
                      </Button>
                    </div>
                  </div>
                )}
              </PopoverContent>
            </Popover>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭成员面板"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface-sunken hover:text-ink-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        <div>
          <p className="mb-2 text-[11px] font-medium text-ink-400">Agent ({agents.length})</p>
          <div className="space-y-1.5">
            {agents.map((agent) => (
              <div
                key={agent.id}
                className="flex items-center gap-2.5 rounded-[8px] border border-line bg-surface px-2.5 py-2"
              >
                <Avatar name={agent.displayName} src={agent.avatarUrl} size="sm" isAgent />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink-900">
                    {agent.displayName}
                  </p>
                  {agent.description ? (
                    <p className="truncate text-[11px] text-ink-400">{agent.description}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  title="查看计划"
                  onClick={() => onInspectAgent(agent.id)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface-sunken hover:text-mark"
                >
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-[11px] font-medium text-ink-400">项目成员 ({users.length})</p>
          <div className="space-y-1">
            {users.map((member) => (
              <div
                key={member.id}
                className="flex items-center gap-2.5 rounded-[8px] px-2 py-1.5 hover:bg-surface"
              >
                <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink-900">
                    {member.displayName}
                  </p>
                  {member.email ? (
                    <p className="truncate text-[11px] text-ink-400">{member.email}</p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  )
}
