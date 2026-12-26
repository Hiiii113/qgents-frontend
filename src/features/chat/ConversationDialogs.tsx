import { Bot } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import {
  useCreateTopicMutation,
  useOpenDirectConversationMutation,
  useRenameTopicMutation,
} from '@/entities/chat'
import { useProjectMembersQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Dialog, DialogContent, Field, Input } from '@/shared/ui'

export function NewTopicDialog({
  projectId,
  open,
  onOpenChange,
  onCreated,
}: {
  projectId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: (topicId: string) => void
}) {
  const [title, setTitle] = useState('')
  const [userIds, setUserIds] = useState<string[]>([])
  const [agentIds, setAgentIds] = useState<string[]>([])
  const { data: members = [] } = useProjectMembersQuery(projectId)
  const { data: agents = [] } = useProjectAgentsQuery(projectId)
  const createTopic = useCreateTopicMutation(projectId)

  function toggle(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((i) => i !== id) : [...list, id])
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) {
      toast.error('请输入话题名称')
      return
    }
    try {
      const created = await createTopic.mutateAsync({
        title: title.trim(),
        userIds,
        agentIds,
      })
      toast.success(`已创建话题「${created.title}」`)
      setTitle('')
      setUserIds([])
      setAgentIds([])
      onOpenChange(false)
      onCreated(created.id)
    } catch (err) {
      toast.error(getErrorMessage(err, '创建话题失败'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="新建话题" description="围绕特定事项组织成员与 Agent 讨论。">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="话题名称" htmlFor="new-topic-title">
            <Input
              id="new-topic-title"
              placeholder="例如：支付回调幂等排查"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
            />
          </Field>

          {agents.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[12px] font-medium text-ink-500">邀请 Agent（可选）</p>
              <div className="max-h-[120px] space-y-1 overflow-y-auto rounded-[8px] border border-line p-2">
                {agents
                  .filter((a) => a.status === 'ACTIVE')
                  .map((agent) => (
                    <label
                      key={agent.id}
                      className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1 text-[13px] hover:bg-surface-soft"
                    >
                      <input
                        type="checkbox"
                        checked={agentIds.includes(agent.id)}
                        onChange={() => toggle(agentIds, agent.id, setAgentIds)}
                      />
                      <Bot className="h-3.5 w-3.5 text-mark" aria-hidden="true" />
                      <span>{agent.name}</span>
                    </label>
                  ))}
              </div>
            </div>
          ) : null}

          {members.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[12px] font-medium text-ink-500">邀请成员（可选）</p>
              <div className="max-h-[140px] space-y-1 overflow-y-auto rounded-[8px] border border-line p-2">
                {members.map((member) => (
                  <label
                    key={member.userId}
                    className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1 text-[13px] hover:bg-surface-soft"
                  >
                    <input
                      type="checkbox"
                      checked={userIds.includes(member.userId)}
                      onChange={() => toggle(userIds, member.userId, setUserIds)}
                    />
                    <span className="truncate">{member.displayName || member.email}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={createTopic.isPending}>
              {createTopic.isPending ? '创建中…' : '创建话题'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function RenameTopicDialog({
  projectId,
  topicId,
  initialTitle,
  open,
  onOpenChange,
}: {
  projectId: string
  topicId: string
  initialTitle: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [title, setTitle] = useState(initialTitle)
  const rename = useRenameTopicMutation(projectId)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    try {
      await rename.mutateAsync({ topicId, title: title.trim() })
      toast.success('话题名称已更新')
      onOpenChange(false)
    } catch (err) {
      toast.error(getErrorMessage(err, '修改失败'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="重命名话题">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="话题名称" htmlFor="rename-topic-title">
            <Input
              id="rename-topic-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={rename.isPending}>
              保存
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function StartDirectDialog({
  projectId,
  currentUserId,
  open,
  onOpenChange,
  onOpened,
}: {
  projectId: string
  currentUserId?: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpened: (conversationId: string) => void
}) {
  const { data: agents = [] } = useProjectAgentsQuery(projectId)
  const { data: members = [] } = useProjectMembersQuery(projectId)
  const openDm = useOpenDirectConversationMutation(projectId)

  async function handlePick(peerType: 'USER' | 'AGENT', peerId: string) {
    try {
      const conv = await openDm.mutateAsync({ peerType, peerId })
      onOpenChange(false)
      onOpened(conv.id)
    } catch (err) {
      toast.error(getErrorMessage(err, '发起私聊失败'))
    }
  }

  const otherMembers = members.filter((m) => m.userId !== currentUserId)
  const activeAgents = agents.filter((a) => a.status === 'ACTIVE')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="发起私聊" description="选择项目内的 Agent 或成员开始一对一会话。">
        <div className="max-h-[360px] space-y-4 overflow-y-auto">
          <div>
            <p className="mb-1.5 text-[11px] font-medium text-ink-400">Agent</p>
            <div className="space-y-1">
              {activeAgents.map((agent) => (
                <button
                  key={agent.id}
                  type="button"
                  disabled={openDm.isPending}
                  onClick={() => void handlePick('AGENT', agent.id)}
                  className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left hover:bg-surface-soft"
                >
                  <Avatar name={agent.name} src={agent.avatarUrl} size="sm" isAgent />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-ink-900">{agent.name}</p>
                    {agent.description ? (
                      <p className="truncate text-[11px] text-ink-400">{agent.description}</p>
                    ) : null}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {otherMembers.length > 0 ? (
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-ink-400">项目成员</p>
              <div className="space-y-1">
                {otherMembers.map((member) => (
                  <button
                    key={member.userId}
                    type="button"
                    disabled={openDm.isPending}
                    onClick={() => void handlePick('USER', member.userId)}
                    className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left hover:bg-surface-soft"
                  >
                    <Avatar
                      name={member.displayName || member.email}
                      src={member.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.displayName || member.email}
                      </p>
                      <p className="truncate text-[11px] text-ink-400">{member.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
