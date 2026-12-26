import { useParams } from '@tanstack/react-router'
import { Bot, Plus, Power } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import {
  useApplyAgentMutation,
  useProjectAgentsQuery,
  useToggleAgentStatusMutation,
} from '@/entities/agent'
import { useProjectQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import {
  Avatar,
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Tag,
  Textarea,
} from '@/shared/ui'

export function AgentsPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/agents' })
  const { data: project } = useProjectQuery(projectId)
  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'
  const {
    data: agents = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useProjectAgentsQuery(projectId, { includeDisabled: isAdmin })
  const applyAgent = useApplyAgentMutation(projectId)
  const toggleAgent = useToggleAgentStatusMutation(projectId)

  const [applyOpen, setApplyOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')

  async function handleApply(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !systemPrompt.trim()) {
      toast.error('请填写 Agent 名称与角色指令')
      return
    }
    try {
      await applyAgent.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
        systemPrompt: systemPrompt.trim(),
      })
      toast.success('已提交申请')
      setApplyOpen(false)
      setName('')
      setDescription('')
      setSystemPrompt('')
    } catch (err) {
      toast.error(getErrorMessage(err, '提交申请失败'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">Agent</h1>

        {!archived ? (
          <Button
            variant="primary"
            leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setApplyOpen(true)}
          >
            申请 Agent
          </Button>
        ) : null}
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-[116px]" />
            <Skeleton className="h-[116px]" />
          </div>
        ) : isError ? (
          <EmptyState
            title="Agent 列表加载失败"
            description={getErrorMessage(error)}
            action={
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        ) : agents.length === 0 ? (
          <EmptyState icon={<Bot className="h-6 w-6" aria-hidden="true" />} title="暂无 Agent" />
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {agents.map((agent) => (
              <article
                key={agent.id}
                className="flex flex-col justify-between rounded-[10px] border border-line bg-surface p-4"
              >
                <div className="flex items-start gap-3">
                  <Avatar name={agent.name} src={agent.avatarUrl} size="md" isAgent />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-[15px] font-semibold text-ink-900">{agent.name}</h2>
                      {agent.defaultAgent ? <Tag tone="mark">默认</Tag> : null}
                      <Tag
                        tone={
                          agent.status === 'ACTIVE'
                            ? 'ok'
                            : agent.status === 'PENDING'
                              ? 'wait'
                              : 'neutral'
                        }
                      >
                        {agent.status === 'ACTIVE'
                          ? '已启用'
                          : agent.status === 'PENDING'
                            ? '待审批'
                            : '已停用'}
                      </Tag>
                    </div>
                    {agent.description ? (
                      <p className="mt-1.5 text-[13px] text-ink-500">{agent.description}</p>
                    ) : null}
                  </div>
                </div>

                {isAdmin && !archived && !agent.defaultAgent && agent.status !== 'PENDING' ? (
                  <div className="mt-4 flex justify-end border-t border-line pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      leadingIcon={<Power className="h-3.5 w-3.5" aria-hidden="true" />}
                      disabled={toggleAgent.isPending}
                      onClick={() =>
                        toggleAgent.mutate(
                          { agentId: agent.id, enable: agent.status !== 'ACTIVE' },
                          {
                            onSuccess: () =>
                              toast.success(
                                agent.status === 'ACTIVE'
                                  ? `已停用 ${agent.name}`
                                  : `已启用 ${agent.name}`,
                              ),
                            onError: (err) => toast.error(getErrorMessage(err)),
                          },
                        )
                      }
                    >
                      {agent.status === 'ACTIVE' ? '停用' : '启用'}
                    </Button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </div>

      <Dialog open={applyOpen} onOpenChange={setApplyOpen}>
        <DialogContent title="申请自定义 Agent">
          <form onSubmit={handleApply} className="space-y-4">
            <Field label="名称" htmlFor="agent-apply-name">
              <Input
                id="agent-apply-name"
                placeholder="CodeReviewer"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Field label="简介" htmlFor="agent-apply-desc">
              <Input
                id="agent-apply-desc"
                placeholder="可选"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <Field label="系统提示词" htmlFor="agent-apply-prompt">
              <Textarea
                id="agent-apply-prompt"
                rows={5}
                placeholder="定义职责、边界与输出风格…"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setApplyOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={applyAgent.isPending}>
                {applyAgent.isPending ? '提交中…' : '提交'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
