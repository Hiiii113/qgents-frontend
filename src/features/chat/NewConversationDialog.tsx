import { Bot, Users } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useCreateTopicMutation, useOpenDMMutation } from '@/entities/chat'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import {
  Avatar,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/shared/ui'
import type { DirectoryAgent, DirectoryMember } from './identity'
import type { ChatSearch } from './search'

type ConversationMode = 'topic' | 'dm'

interface NewConversationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  currentUserId?: string
  onCreated: (search: ChatSearch) => void
}

export function NewConversationDialog({
  open,
  onOpenChange,
  projectId,
  members,
  agents,
  currentUserId,
  onCreated,
}: NewConversationDialogProps) {
  const [mode, setMode] = useState<ConversationMode>('topic')
  const [name, setName] = useState('')
  const [restricted, setRestricted] = useState(false)
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([])
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>(() =>
    agents.filter((agent) => agent.is_default).map((agent) => agent.id),
  )
  const [selectedPeer, setSelectedPeer] = useState<string>('')
  const [nameError, setNameError] = useState<string | undefined>(undefined)
  const [peerError, setPeerError] = useState<string | undefined>(undefined)

  const createTopicMutation = useCreateTopicMutation(projectId)
  const openDMMutation = useOpenDMMutation(projectId)
  const peerCandidates = members.filter((member) => member.user_id !== currentUserId)

  function toggleMember(userId: string) {
    setSelectedMemberIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    )
  }

  function toggleAgent(agentId: string) {
    setSelectedAgentIds((current) =>
      current.includes(agentId) ? current.filter((id) => id !== agentId) : [...current, agentId],
    )
  }

  async function handleCreateTopic(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('请输入话题名称')
      return
    }
    setNameError(undefined)
    try {
      const agentIds =
        selectedAgentIds.length > 0
          ? selectedAgentIds
          : agents.filter((agent) => agent.is_default).map((agent) => agent.id)
      const topic = await createTopicMutation.mutateAsync({
        name: trimmedName,
        is_restricted: restricted,
        member_user_ids: restricted ? selectedMemberIds : [],
        agent_ids: agentIds,
      })
      onCreated({ topicId: topic.id, tab: 'topics' })
      onOpenChange(false)
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  async function handleOpenDM(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedPeer) {
      setPeerError('请选择项目成员或 Agent')
      return
    }
    setPeerError(undefined)
    const [kind, id] = selectedPeer.split(':')
    if (!id || (kind !== 'user' && kind !== 'agent')) {
      setPeerError('请选择项目成员或 Agent')
      return
    }
    try {
      const dm = await openDMMutation.mutateAsync(
        kind === 'user' ? { peer_user_id: id } : { peer_agent_id: id },
      )
      onCreated({ dm: dm.id, tab: 'dms' })
      onOpenChange(false)
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[86vh] max-w-[480px] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>新建对话</DialogTitle>
          <DialogDescription>创建一个话题，或与项目成员、Agent 发起私聊。</DialogDescription>
        </DialogHeader>

        <Tabs
          value={mode}
          onValueChange={(value) => {
            if (value === 'topic' || value === 'dm') setMode(value)
          }}
          className="mt-4"
        >
          <TabsList className="w-full">
            <TabsTrigger value="topic" className="flex-1">
              新建话题
            </TabsTrigger>
            <TabsTrigger value="dm" className="flex-1">
              发起私聊
            </TabsTrigger>
          </TabsList>

          <TabsContent value="topic" className="mt-4">
            <form onSubmit={handleCreateTopic} className="flex flex-col gap-4" noValidate>
              <Field label="名称" htmlFor="create-topic-name" error={nameError}>
                <Input
                  id="create-topic-name"
                  name="name"
                  type="text"
                  placeholder="例如：产品设计"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value)
                    if (nameError) setNameError(undefined)
                  }}
                  aria-invalid={nameError ? true : undefined}
                  autoComplete="off"
                />
              </Field>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-line bg-surface-soft px-3 py-2.5 text-[13px]">
                <input
                  type="checkbox"
                  aria-label="受限话题"
                  checked={restricted}
                  onChange={(event) => setRestricted(event.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-mark"
                />
                <span className="min-w-0">
                  <span className="block font-medium text-ink-900">受限话题</span>
                  <span className="mt-0.5 block text-[12px] leading-snug text-ink-500">
                    仅被邀请的项目成员可以查看和参与此话题。
                  </span>
                </span>
              </label>

              {restricted ? (
                <div className="flex flex-col gap-2">
                  <p className="text-[13px] font-medium text-ink-700">选择成员</p>
                  {peerCandidates.length === 0 ? (
                    <p className="rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-400">
                      项目中暂无其他成员
                    </p>
                  ) : (
                    <div className="flex max-h-[168px] flex-col gap-1 overflow-y-auto rounded-[8px] border border-line bg-surface p-1.5">
                      {peerCandidates.map((member) => (
                        <label
                          key={member.user_id}
                          className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] text-ink-700 transition-colors hover:bg-surface-soft"
                        >
                          <input
                            type="checkbox"
                            aria-label={member.display_name}
                            checked={selectedMemberIds.includes(member.user_id)}
                            onChange={() => toggleMember(member.user_id)}
                            className="h-3.5 w-3.5 accent-mark"
                          />
                          <span className="min-w-0 flex-1 truncate">{member.display_name}</span>
                          {member.email ? (
                            <span className="max-w-[180px] truncate text-[11px] text-ink-400">
                              {member.email}
                            </span>
                          ) : null}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}

              <div className="flex flex-col gap-2">
                <p className="text-[13px] font-medium text-ink-700">选择 Agent</p>
                {agents.length === 0 ? (
                  <p className="rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-400">
                    项目暂无可用 Agent
                  </p>
                ) : (
                  <div className="flex max-h-[148px] flex-col gap-1 overflow-y-auto rounded-[8px] border border-line bg-surface p-1.5">
                    {agents.map((agent) => (
                      <label
                        key={agent.id}
                        className="flex cursor-pointer items-center gap-2 rounded-[6px] px-2 py-1.5 text-[13px] text-ink-700 transition-colors hover:bg-surface-soft"
                      >
                        <input
                          type="checkbox"
                          aria-label={agent.name}
                          checked={selectedAgentIds.includes(agent.id)}
                          onChange={() => toggleAgent(agent.id)}
                          className="h-3.5 w-3.5 accent-mark"
                        />
                        <Bot className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                        {agent.is_default ? (
                          <span className="text-[11px] text-ink-400">默认</span>
                        ) : null}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {createTopicMutation.error ? (
                <div
                  role="alert"
                  className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
                >
                  {getRequestErrorMessage(createTopicMutation.error)}
                </div>
              ) : null}

              <div className="mt-1 flex items-center justify-end gap-2">
                <Button
                  variant="quiet"
                  onClick={() => onOpenChange(false)}
                  disabled={createTopicMutation.isPending}
                >
                  取消
                </Button>
                <Button type="submit" loading={createTopicMutation.isPending}>
                  创建话题
                </Button>
              </div>
            </form>
          </TabsContent>

          <TabsContent value="dm" className="mt-4">
            <form onSubmit={handleOpenDM} className="flex flex-col gap-4" noValidate>
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-700">
                  <Users className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                  项目成员
                </p>
                {peerCandidates.length === 0 ? (
                  <p className="rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-400">
                    项目中暂无其他成员
                  </p>
                ) : (
                  <div className="flex max-h-[168px] flex-col gap-1 overflow-y-auto rounded-[8px] border border-line bg-surface p-1.5">
                    {peerCandidates.map((member) => {
                      const value = `user:${member.user_id}`
                      return (
                        <label
                          key={member.user_id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-[13px] text-ink-700 transition-colors hover:bg-surface-soft"
                        >
                          <input
                            type="radio"
                            name="dm-peer"
                            aria-label={member.display_name}
                            value={value}
                            checked={selectedPeer === value}
                            onChange={() => {
                              setSelectedPeer(value)
                              if (peerError) setPeerError(undefined)
                            }}
                            className="h-3.5 w-3.5 accent-mark"
                          />
                          <Avatar
                            name={member.display_name}
                            email={member.email}
                            size="xs"
                            decorative
                          />
                          <span className="min-w-0 flex-1 truncate">{member.display_name}</span>
                          {member.email ? (
                            <span className="max-w-[170px] truncate text-[11px] text-ink-400">
                              {member.email}
                            </span>
                          ) : null}
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink-700">
                  <Bot className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                  Agent
                </p>
                {agents.length === 0 ? (
                  <p className="rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12px] text-ink-400">
                    项目暂无可用 Agent
                  </p>
                ) : (
                  <div className="flex max-h-[148px] flex-col gap-1 overflow-y-auto rounded-[8px] border border-line bg-surface p-1.5">
                    {agents.map((agent) => {
                      const value = `agent:${agent.id}`
                      return (
                        <label
                          key={agent.id}
                          className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-2 py-1.5 text-[13px] text-ink-700 transition-colors hover:bg-surface-soft"
                        >
                          <input
                            type="radio"
                            name="dm-peer"
                            aria-label={agent.name}
                            value={value}
                            checked={selectedPeer === value}
                            onChange={() => {
                              setSelectedPeer(value)
                              if (peerError) setPeerError(undefined)
                            }}
                            className="h-3.5 w-3.5 accent-mark"
                          />
                          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-mark-line bg-mark-soft text-mark">
                            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                          {agent.is_default ? (
                            <span className="text-[11px] text-ink-400">默认</span>
                          ) : null}
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>

              {peerError ? (
                <p role="alert" className="text-[12px] leading-snug text-danger">
                  {peerError}
                </p>
              ) : null}

              {openDMMutation.error ? (
                <div
                  role="alert"
                  className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
                >
                  {getRequestErrorMessage(openDMMutation.error)}
                </div>
              ) : null}

              <div className="mt-1 flex items-center justify-end gap-2">
                <Button
                  variant="quiet"
                  onClick={() => onOpenChange(false)}
                  disabled={openDMMutation.isPending}
                >
                  取消
                </Button>
                <Button type="submit" loading={openDMMutation.isPending}>
                  开始私聊
                </Button>
              </div>
            </form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
