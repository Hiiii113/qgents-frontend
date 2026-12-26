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
  const { data: agents = [], isLoading, isError, error, refetch } = useProjectAgentsQuery(projectId)
  const applyAgent = useApplyAgentMutation(projectId)
  const toggleAgent = useToggleAgentStatusMutation(projectId)

  const [applyOpen, setApplyOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [systemPrompt, setSystemPrompt] = useState('')

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'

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
      toast.success('已提交 Agent 申请，请在默认 Topic 中完成审批')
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">Agent</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            Agent 是项目内的一等协作伙伴，拥有独立职责与私有记忆，在 Topic 中被 @
            提及或在私聊中直接响应。
          </p>
        </div>

        {!archived ? (
          <Button
            variant="primary"
            leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setApplyOpen(true)}
          >
            申请自定义 Agent
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <Skeleton className="h-[132px]" />
            <Skeleton className="h-[132px]" />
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
          <EmptyState
            icon={<Bot className="h-7 w-7" aria-hidden="true" />}
            title="暂无 Agent"
            description="申请一个面向测试、评审或文档维护的项目 Agent。"
          />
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
                      {agent.defaultAgent ? <Tag tone="mark">默认 Agent</Tag> : null}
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
                    <p className="mt-1.5 text-[13px] text-ink-500">
                      {agent.description || '项目协作 Agent'}
                    </p>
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
        <DialogContent
          title="申请自定义 Agent"
          description="提交后将在默认 Topic 发起审批流程，项目管理员批准后自动启用。"
        >
          <form onSubmit={handleApply} className="space-y-4">
            <Field label="Agent 名称" htmlFor="agent-apply-name">
              <Input
                id="agent-apply-name"
                placeholder="例如：CodeReviewer"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Field label="职责简介（可选）" htmlFor="agent-apply-desc">
              <Input
                id="agent-apply-desc"
                placeholder="例如：负责 PR 安全与性能审查"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <Field label="系统提示词（职责与行为规范）" htmlFor="agent-apply-prompt">
              <Textarea
                id="agent-apply-prompt"
                rows={5}
                placeholder="描述该 Agent 的工作边界、输出风格与协作要求…"
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                required
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setApplyOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={applyAgent.isPending}>
                {applyAgent.isPending ? '提交中…' : '提交申请'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
