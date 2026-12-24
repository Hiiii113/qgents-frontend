import { useNavigate, useParams } from '@tanstack/react-router'
import { Bot, MessageSquare } from 'lucide-react'
import { useOpenDMMutation } from '@/entities/chat'
import { useProjectAgentsQuery, useProjectQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Button, EmptyState, Skeleton, Tag, toast } from '@/shared/ui'

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function AgentsPage() {
  const params = useParams({ strict: false })
  const projectId = typeof params.projectId === 'string' ? params.projectId : ''
  const navigate = useNavigate()
  const projectQuery = useProjectQuery(projectId)
  const agentsQuery = useProjectAgentsQuery(projectId)
  const openDMMutation = useOpenDMMutation(projectId)
  const { data: agents, isLoading, isError, error, refetch } = agentsQuery

  async function handleOpenAgentDM(agentId: string) {
    try {
      const dm = await openDMMutation.mutateAsync({ peer_agent_id: agentId })
      await navigate({
        to: '/projects/$projectId/chat',
        params: { projectId },
        search: { dm: dm.id, tab: 'dms' },
      })
    } catch (mutationError) {
      toast({
        title: '无法打开 Agent 私聊',
        description: getRequestErrorMessage(mutationError),
        tone: 'danger',
      })
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-5 py-8 sm:px-8">
      <header className="mb-6">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-400">
          {projectQuery.data?.name ?? '项目'}
        </p>
        <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          Agent
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          Project 内的 AI 协作成员，拥有独立身份与系统提示词。
        </p>
      </header>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-[168px] w-full rounded-[12px]" />
          <Skeleton className="h-[168px] w-full rounded-[12px]" />
        </div>
      ) : isError ? (
        <EmptyState
          title="无法加载 Agent"
          description={getRequestErrorMessage(error)}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      ) : !agents || agents.length === 0 ? (
        <EmptyState
          icon={<Bot className="h-5 w-5" aria-hidden="true" />}
          title="还没有 Agent"
          description="新建项目时会自动创建默认 Agent，用于在对话中协助团队推进工作。"
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {agents.map((agent) => (
            <li
              key={agent.id}
              className="rounded-[12px] border border-line bg-surface shadow-xs transition-colors hover:border-line-strong"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface-soft/60 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-surface text-ink-700 shadow-xs">
                    <Bot className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-[14px] font-semibold text-ink-900">
                        {agent.name}
                      </h2>
                      {agent.is_default ? <Tag tone="agent">默认 Agent</Tag> : null}
                    </div>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-400">
                      {agent.id}
                    </p>
                  </div>
                </div>

                <Button
                  variant="quiet"
                  size="sm"
                  loading={
                    openDMMutation.isPending && openDMMutation.variables?.peer_agent_id === agent.id
                  }
                  disabled={openDMMutation.isPending}
                  onClick={() => void handleOpenAgentDM(agent.id)}
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  私聊 Agent
                </Button>
              </div>

              <div className="px-4 py-4">
                <p className="mb-2 text-[12px] font-medium text-ink-400">系统提示词</p>
                <div className="rounded-[10px] border border-line bg-surface-sunken px-3.5 py-3">
                  <p className="whitespace-pre-wrap font-mono text-[12.5px] leading-[1.65] text-ink-700">
                    {agent.system_prompt}
                  </p>
                </div>
                <p className="mt-3 text-[12px] tabular-nums text-ink-400">
                  创建于 {formatDate(agent.created_at)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
