import { useNavigate, useParams } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useOpenDMMutation } from '@/entities/chat'
import { useProjectAgentsQuery, useProjectQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { Avatar, Button, EmptyState, Skeleton, Tag, toast } from '@/shared/ui'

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
    <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
      <header className="mb-6 border-b border-line pb-5">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          Agent
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          {projectQuery.data?.name
            ? `「${projectQuery.data.name}」内的 AI 协作成员，拥有独立身份与系统提示词。`
            : 'Project 内的 AI 协作成员，拥有独立身份与系统提示词。'}
        </p>
      </header>

      {isLoading ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[188px] w-full rounded-[14px]" />
          <Skeleton className="h-[188px] w-full rounded-[14px]" />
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
          icon={<Avatar name="Q" type="agent" size="sm" decorative />}
          title="还没有 Agent"
          description="新建项目时会自动创建默认 Agent，用于在对话中协助团队推进工作。"
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {agents.map((agent) => (
            <li
              key={agent.id}
              className="grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-5 rounded-[14px] border border-line bg-[linear-gradient(110deg,var(--color-surface-soft),var(--color-surface))] p-5 shadow-sm max-[760px]:grid-cols-[48px_minmax(0,1fr)]"
            >
              <Avatar
                name={agent.name}
                type="agent"
                size="lg"
                decorative
                className="h-14 w-14 rounded-[32%] text-[20px]"
              />

              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="truncate text-[20px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
                    {agent.name}
                  </h2>
                  {agent.is_default ? <Tag tone="agent">默认 Agent</Tag> : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-[22px] items-center rounded-[6px] border border-line bg-surface-sunken px-2 font-mono text-[12px] tabular-nums text-ink-500">
                    {agent.id}
                  </span>
                  <span className="text-[12px] tabular-nums text-ink-400">
                    创建于 {formatDate(agent.created_at)}
                  </span>
                </div>

                <p className="max-w-[64ch] whitespace-pre-wrap text-[14px] leading-[1.65] text-ink-500">
                  {agent.system_prompt}
                </p>
              </div>

              <div className="flex items-center gap-2 max-[760px]:col-span-full">
                <Button
                  loading={
                    openDMMutation.isPending && openDMMutation.variables?.peer_agent_id === agent.id
                  }
                  disabled={openDMMutation.isPending}
                  onClick={() => void handleOpenAgentDM(agent.id)}
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  发起私聊
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
