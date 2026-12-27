import {
  Bot,
  Check,
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Link2Off,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Trash2,
  Wrench,
  X,
} from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import type { Agent } from '@/entities/agent'
import type { McpConnection, McpCredentialStatus } from '@/entities/mcp'
import { cn } from '@/shared/lib/cn'
import {
  Button,
  Input,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Tag,
  type TagTone,
} from '@/shared/ui'

const CREDENTIAL_BADGE: Record<McpCredentialStatus, { label: string; tone: TagTone }> = {
  CONNECTED: { label: '已连接', tone: 'ok' },
  MISSING: { label: '未配置', tone: 'wait' },
  REAUTH_REQUIRED: { label: '需重新授权', tone: 'danger' },
}

export interface McpConnectionCardProps {
  conn: McpConnection
  canEdit: boolean
  activeAgents: Agent[]
  agentNameById: ReadonlyMap<string, string>
  discoveredTools?: string[]
  testing: boolean
  startingOAuth: boolean
  assigning: boolean
  renaming: boolean
  onConfigureBearer: (conn: McpConnection) => void
  onStartOAuth: (conn: McpConnection) => void
  onDisconnect: (conn: McpConnection) => void
  onTest: (conn: McpConnection) => void
  onRename: (conn: McpConnection, nextName: string) => Promise<void>
  onToggleEnabled: (conn: McpConnection) => void
  onToggleAgent: (conn: McpConnection, agentId: string) => void
  onDelete: (conn: McpConnection) => void
}

export function McpConnectionCard({
  conn,
  canEdit,
  activeAgents,
  agentNameById,
  discoveredTools,
  testing,
  startingOAuth,
  assigning,
  renaming,
  onConfigureBearer,
  onStartOAuth,
  onDisconnect,
  onTest,
  onRename,
  onToggleEnabled,
  onToggleAgent,
  onDelete,
}: McpConnectionCardProps) {
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState(conn.name)
  const nameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus()
      nameInputRef.current?.select()
    }
  }, [editingName])

  const badge = CREDENTIAL_BADGE[conn.credentialStatus]
  const needsCred = conn.credentialStatus !== 'CONNECTED'
  const activeAgentIds = new Set(activeAgents.map((agent) => agent.id))
  const inactiveAssignedIds = conn.agentIds.filter((id) => !activeAgentIds.has(id))

  async function submitRename(event: FormEvent) {
    event.preventDefault()
    const trimmed = nameDraft.trim()
    if (!trimmed || trimmed === conn.name) {
      setEditingName(false)
      return
    }
    await onRename(conn, trimmed)
    setEditingName(false)
  }

  return (
    <article
      className={cn(
        'rounded-[10px] border border-line bg-surface p-4 transition-colors',
        !conn.enabled && 'bg-surface-soft',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {editingName ? (
              <form onSubmit={(e) => void submitRename(e)} className="flex items-center gap-1.5">
                <Input
                  ref={nameInputRef}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNameDraft(conn.name)
                      setEditingName(false)
                    }
                  }}
                  maxLength={120}
                  aria-label="连接名称"
                  className="h-[28px] w-[200px] px-2 text-[14px] font-semibold"
                />
                <Button type="submit" variant="primary" size="sm" disabled={renaming}>
                  保存
                </Button>
                <button
                  type="button"
                  aria-label="取消重命名"
                  onClick={() => {
                    setNameDraft(conn.name)
                    setEditingName(false)
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface-sunken hover:text-ink-900"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </form>
            ) : (
              <h2 className="text-[15px] font-semibold text-ink-900">{conn.name}</h2>
            )}
            <Tag tone={badge.tone}>{badge.label}</Tag>
            <Tag tone="neutral">{conn.authMode === 'OAUTH' ? 'OAuth 2.0' : 'Bearer'}</Tag>
            {!conn.enabled ? <Tag tone="neutral">已停用</Tag> : null}
          </div>
          <p className="mt-1 truncate font-mono text-[12px] text-ink-400">{conn.url}</p>
        </div>

        {canEdit ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {needsCred ? (
              conn.authMode === 'BEARER' ? (
                <Button
                  variant="primary"
                  size="sm"
                  leadingIcon={<KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onConfigureBearer(conn)}
                >
                  配置 Token
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!conn.enabled || startingOAuth}
                  leadingIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                  onClick={() => onStartOAuth(conn)}
                >
                  {startingOAuth ? '跳转中…' : 'OAuth 授权'}
                </Button>
              )
            ) : (
              <Button
                variant="secondary"
                size="sm"
                disabled={testing || !conn.enabled}
                leadingIcon={
                  testing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )
                }
                onClick={() => onTest(conn)}
              >
                {testing ? '测试中…' : '测试连通'}
              </Button>
            )}

            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={`${conn.name} 更多操作`}>
                  <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[172px] p-1">
                {conn.authMode === 'BEARER' ? (
                  <PopoverClose asChild>
                    <button
                      type="button"
                      onClick={() => onConfigureBearer(conn)}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                    >
                      <KeyRound className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                      {needsCred ? '配置 Token' : '更新 Token'}
                    </button>
                  </PopoverClose>
                ) : (
                  <PopoverClose asChild>
                    <button
                      type="button"
                      disabled={!conn.enabled || startingOAuth}
                      onClick={() => onStartOAuth(conn)}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900 disabled:opacity-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                      重新授权
                    </button>
                  </PopoverClose>
                )}

                {conn.credentialStatus !== 'MISSING' ? (
                  <PopoverClose asChild>
                    <button
                      type="button"
                      onClick={() => onDisconnect(conn)}
                      className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                    >
                      <Link2Off className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                      断开凭证
                    </button>
                  </PopoverClose>
                ) : null}

                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(conn.name)
                      setEditingName(true)
                    }}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                  >
                    <Pencil className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                    重命名
                  </button>
                </PopoverClose>

                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => onToggleEnabled(conn)}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                  >
                    <Power className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
                    {conn.enabled ? '停用' : '启用'}
                  </button>
                </PopoverClose>

                <div className="my-1 border-t border-line" />

                <PopoverClose asChild>
                  <button
                    type="button"
                    onClick={() => onDelete(conn)}
                    className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    删除连接
                  </button>
                </PopoverClose>
              </PopoverContent>
            </Popover>
          </div>
        ) : null}
      </div>

      <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-3 text-[12px]">
        <span className="text-ink-400">Agent</span>
        {conn.agentIds.length === 0 ? (
          <span className="text-ink-400">未分配</span>
        ) : (
          conn.agentIds.map((agentId) => {
            const inactive = !activeAgentIds.has(agentId)
            return (
              <Tag key={agentId} tone={inactive ? 'neutral' : 'mark'}>
                <Bot className="h-3 w-3" aria-hidden="true" />
                {agentNameById.get(agentId) ?? `Agent #${agentId}`}
                {inactive ? '（已停用）' : ''}
              </Tag>
            )
          })
        )}

        {canEdit ? (
          <Popover>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="inline-flex h-[22px] items-center gap-1 rounded-[5px] border border-dashed border-line-strong px-2 text-[11px] font-medium text-ink-500 transition-colors hover:border-mark hover:text-mark-strong"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                分配
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[240px] p-1.5">
              {activeAgents.length === 0 && inactiveAssignedIds.length === 0 ? (
                <p className="px-2 py-3 text-center text-[12px] text-ink-400">暂无已启用 Agent</p>
              ) : (
                <div className="max-h-[220px] space-y-0.5 overflow-y-auto">
                  {activeAgents.map((agent) => {
                    const assigned = conn.agentIds.includes(agent.id)
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        disabled={assigning}
                        onClick={() => onToggleAgent(conn, agent.id)}
                        className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13px] text-ink-700 hover:bg-surface-soft hover:text-ink-900"
                      >
                        <Bot className="h-3.5 w-3.5 shrink-0 text-mark" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">{agent.name}</span>
                        {assigned ? (
                          <Check className="h-3.5 w-3.5 shrink-0 text-mark" aria-hidden="true" />
                        ) : null}
                      </button>
                    )
                  })}
                  {inactiveAssignedIds.length > 0 ? (
                    <div className="mt-1 border-t border-line pt-1">
                      <p className="px-2 pb-1 text-[11px] font-medium text-ink-400">已停用绑定</p>
                      {inactiveAssignedIds.map((agentId) => (
                        <button
                          key={agentId}
                          type="button"
                          disabled={assigning}
                          onClick={() => onToggleAgent(conn, agentId)}
                          className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13px] text-ink-500 hover:bg-surface-soft hover:text-ink-900"
                        >
                          <Bot className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
                          <span className="min-w-0 flex-1 truncate">
                            {agentNameById.get(agentId) ?? `Agent #${agentId}`}
                          </span>
                          <X className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </PopoverContent>
          </Popover>
        ) : null}
      </div>

      {discoveredTools ? (
        <div className="mt-3 rounded-[8px] border border-line bg-surface-soft p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-ok">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{discoveredTools.length} 个可用工具</span>
          </div>
          {discoveredTools.length === 0 ? (
            <p className="text-[12px] text-ink-400">未暴露工具</p>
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
}
