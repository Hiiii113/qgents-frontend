import { useQueryClient } from '@tanstack/react-query'
import { Bot, ClipboardList, UserPlus, X } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import { type ChatMember, chatApi, chatKeys } from '@/entities/chat'
import { useProjectMembersQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Dialog, DialogContent, Tag } from '@/shared/ui'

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

  function toggle(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id])
  }

  async function handleInvite() {
    if (selectedUserIds.length === 0 && selectedAgentIds.length === 0) return
    setInviting(true)
    try {
      await chatApi.addTopicMembers(projectId, topicId, {
        userIds: selectedUserIds,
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
      className="flex h-full w-[320px] shrink-0 flex-col border-l border-line bg-surface-soft"
    >
      <div className="flex h-[60px] shrink-0 items-center justify-between border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2">
          <h2 className="text-[14px] font-semibold text-ink-900">成员</h2>
          <Tag tone="neutral" className="tabular-nums">
            {members.length}
          </Tag>
        </div>
        <div className="flex items-center gap-1">
          {!isDefaultTopic ? (
            <Button
              variant="ghost"
              size="sm"
              leadingIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => setInviteOpen(true)}
            >
              邀请
            </Button>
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

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent title="邀请成员或 Agent 加入 Topic">
          <div className="space-y-4">
            {invitableUsers.length > 0 ? (
              <div>
                <p className="mb-2 text-[12px] font-medium text-ink-500">项目成员</p>
                <div className="max-h-[160px] space-y-1 overflow-y-auto rounded-[8px] border border-line p-2">
                  {invitableUsers.map((user) => (
                    <label
                      key={user.userId}
                      className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] hover:bg-surface-soft"
                    >
                      <input
                        type="checkbox"
                        checked={selectedUserIds.includes(user.userId)}
                        onChange={() => toggle(selectedUserIds, user.userId, setSelectedUserIds)}
                      />
                      <span className="truncate font-medium text-ink-900">
                        {user.displayName || user.email}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {invitableAgents.length > 0 ? (
              <div>
                <p className="mb-2 text-[12px] font-medium text-ink-500">项目 Agent</p>
                <div className="max-h-[140px] space-y-1 overflow-y-auto rounded-[8px] border border-line p-2">
                  {invitableAgents.map((agent) => (
                    <label
                      key={agent.id}
                      className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] hover:bg-surface-soft"
                    >
                      <input
                        type="checkbox"
                        checked={selectedAgentIds.includes(agent.id)}
                        onChange={() => toggle(selectedAgentIds, agent.id, setSelectedAgentIds)}
                      />
                      <Bot className="h-3.5 w-3.5 text-mark" aria-hidden="true" />
                      <span className="truncate font-medium text-ink-900">{agent.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}

            {invitableUsers.length === 0 && invitableAgents.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-ink-400">
                所有项目成员与 Agent 均已在此 Topic 中。
              </p>
            ) : null}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setInviteOpen(false)}>
                取消
              </Button>
              <Button
                variant="primary"
                disabled={
                  inviting || (selectedUserIds.length === 0 && selectedAgentIds.length === 0)
                }
                onClick={handleInvite}
              >
                {inviting ? '邀请中…' : '确认邀请'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </aside>
  )
}
