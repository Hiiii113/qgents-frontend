import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { Plug, Plus } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import {
  type McpConnection,
  mcpApi,
  mcpKeys,
  useAssignMcpAgentsMutation,
  useCreateMcpMutation,
  useDeleteMcpMutation,
  useDisconnectMcpCredentialMutation,
  useMcpConnectionsQuery,
  useSaveMcpBearerMutation,
  useTestMcpConnectionMutation,
  useUpdateMcpMutation,
} from '@/entities/mcp'
import { useProjectQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { Button, EmptyState, Skeleton } from '@/shared/ui'
import { McpConnectionCard } from './McpConnectionCard'
import { BearerTokenDialog, CreateMcpDialog, DeleteMcpDialog } from './McpDialogs'

export function McpPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/mcp' })
  const queryClient = useQueryClient()
  const { data: project } = useProjectQuery(projectId)
  const {
    data: connections = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useMcpConnectionsQuery(projectId)
  const canEdit = project?.role === 'PROJECT_ADMIN' && project?.status !== 'ARCHIVED'
  const { data: agents = [] } = useProjectAgentsQuery(projectId, { includeDisabled: canEdit })

  const createMcp = useCreateMcpMutation(projectId)
  const updateMcp = useUpdateMcpMutation(projectId)
  const deleteMcp = useDeleteMcpMutation(projectId)
  const saveBearer = useSaveMcpBearerMutation(projectId)
  const disconnectCred = useDisconnectMcpCredentialMutation(projectId)
  const assignAgents = useAssignMcpAgentsMutation(projectId)
  const testConn = useTestMcpConnectionMutation(projectId)

  const [createOpen, setCreateOpen] = useState(false)
  const [bearerConn, setBearerConn] = useState<McpConnection | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<McpConnection | null>(null)
  const [startingOAuthId, setStartingOAuthId] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [toolsByConn, setToolsByConn] = useState<Record<string, string[]>>({})
  const handledHashRef = useRef<string | null>(null)

  const activeAgents = useMemo(() => agents.filter((a) => a.status === 'ACTIVE'), [agents])
  const agentNameById = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name])),
    [agents],
  )

  useEffect(() => {
    const rawHash = window.location.hash
    if (!rawHash?.includes('mcpState=') || handledHashRef.current === rawHash) return
    handledHashRef.current = rawHash

    const params = new URLSearchParams(rawHash.replace(/^#/, ''))
    const state = params.get('mcpState')
    const code = params.get('mcpCode')
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    if (!state) return

    void (async () => {
      try {
        await mcpApi.completeOAuth(projectId, { state, code })
        toast.success(code ? 'OAuth 授权已完成' : '已取消 OAuth 授权')
        void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
      } catch (err) {
        toast.error(getErrorMessage(err, '完成 OAuth 授权失败'))
      }
    })()
  }, [projectId, queryClient])

  async function handleStartOAuth(conn: McpConnection) {
    setStartingOAuthId(conn.id)
    try {
      const { authorizationUrl } = await mcpApi.beginOAuth(projectId, conn.id)
      window.location.assign(authorizationUrl)
    } catch (err) {
      toast.error(getErrorMessage(err, '发起 OAuth 授权失败'))
      setStartingOAuthId(null)
    }
  }

  async function handleTestConnection(conn: McpConnection) {
    setTestingId(conn.id)
    try {
      const res = await testConn.mutateAsync(conn.id)
      setToolsByConn((prev) => ({ ...prev, [conn.id]: res.tools }))
      toast.success(`连接正常，发现 ${res.tools.length} 个工具`)
    } catch (err) {
      toast.error(getErrorMessage(err, '连通性测试失败'))
    } finally {
      setTestingId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">MCP</h1>

        {canEdit ? (
          <Button
            variant="primary"
            leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setCreateOpen(true)}
          >
            新增 MCP 连接
          </Button>
        ) : null}
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-[120px] w-full" />
            <Skeleton className="h-[120px] w-full" />
          </div>
        ) : isError ? (
          <EmptyState
            title="MCP 连接加载失败"
            description={getErrorMessage(error)}
            action={
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        ) : connections.length === 0 ? (
          <EmptyState
            icon={<Plug className="h-6 w-6" aria-hidden="true" />}
            title="暂无 MCP 连接"
            action={
              canEdit ? (
                <Button variant="secondary" onClick={() => setCreateOpen(true)}>
                  新增连接
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {connections.map((conn) => (
              <McpConnectionCard
                key={conn.id}
                conn={conn}
                canEdit={canEdit}
                activeAgents={activeAgents}
                agentNameById={agentNameById}
                discoveredTools={toolsByConn[conn.id]}
                testing={testingId === conn.id}
                startingOAuth={startingOAuthId === conn.id}
                assigning={assignAgents.isPending}
                renaming={updateMcp.isPending}
                onConfigureBearer={setBearerConn}
                onStartOAuth={(target) => void handleStartOAuth(target)}
                onDisconnect={(target) =>
                  void disconnectCred
                    .mutateAsync(target.id)
                    .then(() => {
                      setToolsByConn((prev) => {
                        const next = { ...prev }
                        delete next[target.id]
                        return next
                      })
                      toast.success(`已断开「${target.name}」`)
                    })
                    .catch((err) => toast.error(getErrorMessage(err, '断开凭证失败')))
                }
                onTest={(target) => void handleTestConnection(target)}
                onRename={async (target, nextName) => {
                  try {
                    await updateMcp.mutateAsync({
                      id: target.id,
                      name: nextName,
                      enabled: target.enabled,
                    })
                    toast.success('名称已更新')
                  } catch (err) {
                    toast.error(getErrorMessage(err, '更新失败'))
                  }
                }}
                onToggleEnabled={(target) =>
                  void updateMcp
                    .mutateAsync({ id: target.id, name: target.name, enabled: !target.enabled })
                    .then(() =>
                      toast.success(
                        target.enabled ? `已停用「${target.name}」` : `已启用「${target.name}」`,
                      ),
                    )
                    .catch((err) => toast.error(getErrorMessage(err, '切换状态失败')))
                }
                onToggleAgent={(target, agentId) => {
                  const nextIds = target.agentIds.includes(agentId)
                    ? target.agentIds.filter((id) => id !== agentId)
                    : [...target.agentIds, agentId]
                  void assignAgents
                    .mutateAsync({ id: target.id, agentIds: nextIds })
                    .catch((err) => toast.error(getErrorMessage(err, '更新分配失败')))
                }}
                onDelete={setDeleteTarget}
              />
            ))}
          </div>
        )}
      </div>

      <CreateMcpDialog
        open={createOpen}
        pending={createMcp.isPending}
        onOpenChange={setCreateOpen}
        onSubmit={async (input) => {
          try {
            await createMcp.mutateAsync(input)
            toast.success(`已添加「${input.name}」`)
            setCreateOpen(false)
            return true
          } catch (err) {
            toast.error(getErrorMessage(err, '添加 MCP 连接失败'))
            return false
          }
        }}
      />

      <BearerTokenDialog
        conn={bearerConn}
        pending={saveBearer.isPending}
        onClose={() => setBearerConn(null)}
        onSave={async (target, token) => {
          try {
            await saveBearer.mutateAsync({ id: target.id, token })
            toast.success('凭证已保存')
            setBearerConn(null)
            return true
          } catch (err) {
            toast.error(getErrorMessage(err, '保存凭证失败'))
            return false
          }
        }}
      />

      <DeleteMcpDialog
        conn={deleteTarget}
        pending={deleteMcp.isPending}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async (target) => {
          try {
            await deleteMcp.mutateAsync(target.id)
            toast.success(`已删除「${target.name}」`)
            setDeleteTarget(null)
            return true
          } catch (err) {
            toast.error(getErrorMessage(err, '删除连接失败'))
            return false
          }
        }}
      />
    </div>
  )
}
