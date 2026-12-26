import { useQueryClient } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2Off,
  Loader2,
  Pencil,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wrench,
} from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useProjectAgentsQuery } from '@/entities/agent'
import {
  type McpAuthMode,
  type McpConnection,
  type McpCredentialStatus,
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
import { cn } from '@/shared/lib/cn'
import {
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Tag,
  type TagTone,
} from '@/shared/ui'

const CREDENTIAL_BADGE: Record<McpCredentialStatus, { label: string; tone: TagTone }> = {
  CONNECTED: { label: '已连接', tone: 'ok' },
  MISSING: { label: '未配置凭证', tone: 'wait' },
  REAUTH_REQUIRED: { label: '需重新授权', tone: 'danger' },
}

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
  const { data: agents = [] } = useProjectAgentsQuery(projectId)

  const createMcp = useCreateMcpMutation(projectId)
  const updateMcp = useUpdateMcpMutation(projectId)
  const deleteMcp = useDeleteMcpMutation(projectId)
  const saveBearer = useSaveMcpBearerMutation(projectId)
  const disconnectCred = useDisconnectMcpCredentialMutation(projectId)
  const assignAgents = useAssignMcpAgentsMutation(projectId)
  const testConn = useTestMcpConnectionMutation(projectId)

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'
  const canEdit = isAdmin && !archived

  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newUrl, setNewUrl] = useState('')
  const [newAuthMode, setNewAuthMode] = useState<McpAuthMode>('BEARER')

  const [editingConn, setEditingConn] = useState<McpConnection | null>(null)
  const [editName, setEditName] = useState('')

  const [bearerConn, setBearerConn] = useState<McpConnection | null>(null)
  const [bearerToken, setBearerToken] = useState('')

  const [assignConn, setAssignConn] = useState<McpConnection | null>(null)
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([])

  const [deleteTarget, setDeleteTarget] = useState<McpConnection | null>(null)
  const [startingOAuthId, setStartingOAuthId] = useState<string | null>(null)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [toolsByConn, setToolsByConn] = useState<Record<string, string[]>>({})
  const handledHashRef = useRef<string | null>(null)

  const agentNameById = useMemo(
    () => new Map(agents.map((agent) => [agent.id, agent.name])),
    [agents],
  )

  useEffect(() => {
    const rawHash = window.location.hash
    if (!rawHash?.includes('mcpState=')) return
    if (handledHashRef.current === rawHash) return
    handledHashRef.current = rawHash

    const params = new URLSearchParams(rawHash.replace(/^#/, ''))
    const state = params.get('mcpState')
    const code = params.get('mcpCode')
    window.history.replaceState(null, '', window.location.pathname + window.location.search)

    if (!state) return
    void (async () => {
      try {
        await mcpApi.completeOAuth(projectId, { state, code })
        toast.success(code ? 'MCP OAuth 授权已完成' : '已取消 OAuth 授权')
        void queryClient.invalidateQueries({ queryKey: mcpKeys.list(projectId) })
      } catch (err) {
        toast.error(getErrorMessage(err, '完成 OAuth 授权失败'))
      }
    })()
  }, [projectId, queryClient])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!newName.trim() || !newUrl.trim()) {
      toast.error('请填写连接名称与服务地址')
      return
    }
    try {
      await createMcp.mutateAsync({
        name: newName.trim(),
        url: newUrl.trim(),
        authMode: newAuthMode,
      })
      toast.success(`已添加 MCP 连接「${newName.trim()}」`)
      setCreateOpen(false)
      setNewName('')
      setNewUrl('')
      setNewAuthMode('BEARER')
    } catch (err) {
      toast.error(getErrorMessage(err, '添加 MCP 连接失败'))
    }
  }

  async function handleSaveRename(event: FormEvent) {
    event.preventDefault()
    if (!editingConn || !editName.trim()) return
    try {
      await updateMcp.mutateAsync({
        id: editingConn.id,
        name: editName.trim(),
        enabled: editingConn.enabled,
      })
      toast.success('连接名称已更新')
      setEditingConn(null)
    } catch (err) {
      toast.error(getErrorMessage(err, '更新失败'))
    }
  }

  async function handleToggleEnabled(conn: McpConnection) {
    try {
      await updateMcp.mutateAsync({
        id: conn.id,
        name: conn.name,
        enabled: !conn.enabled,
      })
      toast.success(conn.enabled ? `已停用「${conn.name}」` : `已启用「${conn.name}」`)
    } catch (err) {
      toast.error(getErrorMessage(err, '切换状态失败'))
    }
  }

  async function handleSaveBearer(event: FormEvent) {
    event.preventDefault()
    if (!bearerConn || !bearerToken.trim()) {
      toast.error('请输入有效的 Bearer Token')
      return
    }
    try {
      await saveBearer.mutateAsync({ id: bearerConn.id, token: bearerToken.trim() })
      toast.success('凭证已保存')
      setBearerConn(null)
      setBearerToken('')
    } catch (err) {
      toast.error(getErrorMessage(err, '保存凭证失败'))
    }
  }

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

  async function handleDisconnect(conn: McpConnection) {
    try {
      await disconnectCred.mutateAsync(conn.id)
      setToolsByConn((prev) => {
        const next = { ...prev }
        delete next[conn.id]
        return next
      })
      toast.success(`已断开「${conn.name}」的凭证`)
    } catch (err) {
      toast.error(getErrorMessage(err, '断开凭证失败'))
    }
  }

  async function handleAssignAgents(event: FormEvent) {
    event.preventDefault()
    if (!assignConn) return
    try {
      await assignAgents.mutateAsync({ id: assignConn.id, agentIds: selectedAgentIds })
      toast.success('已更新已分配 Agent')
      setAssignConn(null)
    } catch (err) {
      toast.error(getErrorMessage(err, '分配 Agent 失败'))
    }
  }

  async function handleTestConnection(conn: McpConnection) {
    setTestingId(conn.id)
    try {
      const res = await testConn.mutateAsync(conn.id)
      setToolsByConn((prev) => ({ ...prev, [conn.id]: res.tools }))
      toast.success(`连接正常，共发现 ${res.tools.length} 个工具`)
    } catch (err) {
      toast.error(getErrorMessage(err, '连通性测试失败'))
    } finally {
      setTestingId(null)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    try {
      await deleteMcp.mutateAsync(deleteTarget.id)
      toast.success(`已删除「${deleteTarget.name}」`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(getErrorMessage(err, '删除连接失败'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">MCP 连接</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            由项目管理员配置项目共享 MCP 服务凭证并分配给指定 Agent；成员通过已分配的 Agent
            共用这份连接。
          </p>
        </div>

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

      {!isAdmin && project ? (
        <div className="mt-5 flex items-center gap-2 rounded-[10px] border border-line bg-surface-soft px-4 py-3 text-[13px] text-ink-500">
          <ShieldAlert className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
          当前为只读视图，只有项目管理员可以新增、授权或分配项目共享 MCP 连接。
        </div>
      ) : null}

      <div className="mt-6">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-[136px] w-full" />
            <Skeleton className="h-[136px] w-full" />
          </div>
        ) : isError ? (
          <EmptyState
            title="MCP 连接列表加载失败"
            description={getErrorMessage(error)}
            action={
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        ) : connections.length === 0 ? (
          <EmptyState
            icon={<Plug className="h-7 w-7" aria-hidden="true" />}
            title="还没有配置 MCP 连接"
            description="接入外部 MCP 服务（如 Linear、Notion、Sentry 等），并按需授权给项目内的 Agent 使用。"
            action={
              canEdit ? (
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  新增第一个 MCP 连接
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3.5">
            {connections.map((conn) => {
              const badge = CREDENTIAL_BADGE[conn.credentialStatus]
              const discoveredTools = toolsByConn[conn.id]
              const testing = testingId === conn.id
              const startingOAuth = startingOAuthId === conn.id

              return (
                <article
                  key={conn.id}
                  className={cn(
                    'rounded-[10px] border border-line bg-surface p-5 transition-colors',
                    !conn.enabled && 'bg-surface-soft/60 opacity-80',
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-ink-900">{conn.name}</h2>
                        <Tag tone={badge.tone}>{badge.label}</Tag>
                        <Tag tone="neutral">
                          {conn.authMode === 'OAUTH' ? 'OAuth 2.0' : 'Bearer Token'}
                        </Tag>
                        {!conn.enabled ? <Tag tone="neutral">已停用</Tag> : null}
                      </div>
                      <p className="mt-1.5 truncate font-mono text-[12px] text-ink-500">
                        {conn.url}
                      </p>
                    </div>

                    {canEdit ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={
                            testing || !conn.enabled || conn.credentialStatus !== 'CONNECTED'
                          }
                          leadingIcon={
                            testing ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            )
                          }
                          onClick={() => void handleTestConnection(conn)}
                        >
                          {testing ? '测试中…' : '测试连通'}
                        </Button>

                        {conn.authMode === 'BEARER' ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            leadingIcon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => {
                              setBearerConn(conn)
                              setBearerToken('')
                            }}
                          >
                            {conn.credentialStatus === 'CONNECTED' ? '更新 Token' : '配置 Token'}
                          </Button>
                        ) : (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!conn.enabled || startingOAuth}
                            leadingIcon={
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            }
                            onClick={() => void handleStartOAuth(conn)}
                          >
                            {startingOAuth
                              ? '跳转中…'
                              : conn.credentialStatus === 'CONNECTED'
                                ? '重新授权'
                                : 'OAuth 授权'}
                          </Button>
                        )}

                        {conn.credentialStatus !== 'MISSING' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            leadingIcon={<Link2Off className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => void handleDisconnect(conn)}
                          >
                            断开凭证
                          </Button>
                        ) : null}

                        <Button
                          variant="ghost"
                          size="sm"
                          leadingIcon={<Bot className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() => {
                            setAssignConn(conn)
                            setSelectedAgentIds([...conn.agentIds])
                          }}
                        >
                          分配 Agent
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`编辑 ${conn.name}`}
                          onClick={() => {
                            setEditingConn(conn)
                            setEditName(conn.name)
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToggleEnabled(conn)}
                        >
                          {conn.enabled ? '停用' : '启用'}
                        </Button>

                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`删除 ${conn.name}`}
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                          onClick={() => setDeleteTarget(conn)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[12px]">
                    <span className="text-ink-400">已分配 Agent：</span>
                    {conn.agentIds.length === 0 ? (
                      <span className="text-ink-400">暂未分配（所有 Agent 均不可调用）</span>
                    ) : (
                      conn.agentIds.map((agentId) => (
                        <Tag key={agentId} tone="mark">
                          <Bot className="h-3 w-3" aria-hidden="true" />
                          {agentNameById.get(agentId) ?? `Agent #${agentId}`}
                        </Tag>
                      ))
                    )}
                  </div>

                  {discoveredTools ? (
                    <div className="mt-3 rounded-[8px] border border-line bg-surface-soft p-3">
                      <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ok">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>已发现 {discoveredTools.length} 个可用工具</span>
                      </div>
                      {discoveredTools.length === 0 ? (
                        <p className="text-[12px] text-ink-400">该服务未暴露工具。</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {discoveredTools.map((tool) => (
                            <span
                              key={tool}
                              className="inline-flex items-center gap-1 rounded-[5px] border border-line bg-surface px-2 py-0.5 font-mono text-[11px] text-ink-700"
                            >
                              <Wrench className="h-3 w-3 text-ink-400" aria-hidden="true" />
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Create MCP Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="新增 MCP 连接"
          description="填写远程 MCP 服务端点与认证方式，创建后再配置凭证并分配给 Agent。"
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <Field label="连接名称" htmlFor="mcp-create-name">
              <Input
                id="mcp-create-name"
                placeholder="例如：Linear Issues"
                maxLength={120}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </Field>

            <Field
              label="服务端点 URL"
              htmlFor="mcp-create-url"
              hint="支持 HTTPS Streamable HTTP / SSE MCP Endpoint"
            >
              <Input
                id="mcp-create-url"
                type="url"
                placeholder="https://mcp.example.com/sse"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                className="font-mono text-[13px]"
                required
              />
            </Field>

            <Field label="认证方式">
              <div className="grid grid-cols-2 gap-2">
                {(['BEARER', 'OAUTH'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setNewAuthMode(mode)}
                    className={cn(
                      'rounded-[8px] border px-3 py-2.5 text-left transition-colors',
                      newAuthMode === mode
                        ? 'border-mark bg-mark-soft/60 text-ink-900'
                        : 'border-line bg-surface text-ink-500 hover:border-line-strong',
                    )}
                  >
                    <p className="text-[13px] font-semibold">
                      {mode === 'BEARER' ? 'Bearer Token' : 'OAuth 2.0'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-ink-500">
                      {mode === 'BEARER' ? '填入 API Key / 访问令牌' : '跳转第三方授权并自动刷新'}
                    </p>
                  </button>
                ))}
              </div>
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={createMcp.isPending}>
                {createMcp.isPending ? '创建中…' : '创建连接'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Name Dialog */}
      <Dialog open={Boolean(editingConn)} onOpenChange={(o) => !o && setEditingConn(null)}>
        <DialogContent title="编辑连接名称">
          <form onSubmit={handleSaveRename} className="space-y-4">
            <Field label="连接名称" htmlFor="mcp-edit-name">
              <Input
                id="mcp-edit-name"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={120}
                required
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingConn(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={updateMcp.isPending}>
                保存
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bearer Token Dialog */}
      <Dialog open={Boolean(bearerConn)} onOpenChange={(o) => !o && setBearerConn(null)}>
        <DialogContent
          title={`配置凭证 · ${bearerConn?.name ?? ''}`}
          description="Token 将加密存储，保存后不会再次明文展示。"
        >
          <form onSubmit={handleSaveBearer} className="space-y-4">
            <Field label="Bearer Token" htmlFor="mcp-bearer-token">
              <Input
                id="mcp-bearer-token"
                type="password"
                placeholder="粘贴 API Key 或访问令牌"
                value={bearerToken}
                onChange={(e) => setBearerToken(e.target.value)}
                className="font-mono text-[13px]"
                required
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setBearerConn(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={saveBearer.isPending}>
                {saveBearer.isPending ? '保存中…' : '保存凭证'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Assign Agents Dialog */}
      <Dialog open={Boolean(assignConn)} onOpenChange={(o) => !o && setAssignConn(null)}>
        <DialogContent
          title={`分配 Agent · ${assignConn?.name ?? ''}`}
          description="勾选可以使用此 MCP 连接的项目 Agent。"
        >
          <form onSubmit={handleAssignAgents} className="space-y-4">
            <div className="max-h-[260px] space-y-1.5 overflow-y-auto rounded-[8px] border border-line p-2.5">
              {agents.filter((a) => a.status === 'ACTIVE').length === 0 ? (
                <p className="py-6 text-center text-[13px] text-ink-400">暂无已启用的项目 Agent</p>
              ) : (
                agents
                  .filter((a) => a.status === 'ACTIVE')
                  .map((agent) => {
                    const checked = selectedAgentIds.includes(agent.id)
                    return (
                      <label
                        key={agent.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-2 hover:bg-surface-soft"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedAgentIds((prev) =>
                              prev.includes(agent.id)
                                ? prev.filter((id) => id !== agent.id)
                                : [...prev, agent.id],
                            )
                          }
                        />
                        <Bot className="h-4 w-4 text-mark" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-ink-900">{agent.name}</p>
                          {agent.description ? (
                            <p className="truncate text-[11px] text-ink-400">{agent.description}</p>
                          ) : null}
                        </div>
                      </label>
                    )
                  })
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAssignConn(null)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={assignAgents.isPending}>
                {assignAgents.isPending ? '保存中…' : '保存分配'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title="删除 MCP 连接"
          description={`确认删除「${deleteTarget?.name ?? ''}」吗？其存储的凭证与 Agent 分配关系将一并清除。`}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              取消
            </Button>
            <Button
              variant="danger"
              disabled={deleteMcp.isPending}
              onClick={() => void handleDelete()}
            >
              {deleteMcp.isPending ? '删除中…' : '确认删除'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
