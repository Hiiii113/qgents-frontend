import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import { useOpenDirectConversationMutation, useRenameTopicMutation } from '@/entities/chat'
import { useProjectMembersQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Dialog, DialogContent, Field, Input } from '@/shared/ui'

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
      toast.success('已重命名')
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
      <DialogContent title="发起私聊">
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
