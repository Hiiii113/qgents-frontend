import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import type { McpAuthMode, McpConnection } from '@/entities/mcp'
import { cn } from '@/shared/lib/cn'
import { Button, Dialog, DialogContent, Field, Input } from '@/shared/ui'

export function CreateMcpDialog({
  open,
  pending,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  pending: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (input: { name: string; url: string; authMode: McpAuthMode }) => Promise<boolean>
}) {
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [authMode, setAuthMode] = useState<McpAuthMode>('BEARER')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim() || !url.trim()) {
      toast.error('请填写连接名称与服务地址')
      return
    }
    const ok = await onSubmit({ name: name.trim(), url: url.trim(), authMode })
    if (ok) {
      setName('')
      setUrl('')
      setAuthMode('BEARER')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="新增 MCP 连接">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Field label="连接名称" htmlFor="mcp-create-name">
            <Input
              id="mcp-create-name"
              placeholder="Linear"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </Field>

          <Field label="服务端点 URL" htmlFor="mcp-create-url">
            <Input
              id="mcp-create-url"
              type="url"
              placeholder="https://mcp.example.com/sse"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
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
                  onClick={() => setAuthMode(mode)}
                  className={cn(
                    'h-[34px] rounded-[8px] border text-[13px] font-medium transition-colors',
                    authMode === mode
                      ? 'border-mark bg-mark-soft text-mark-strong'
                      : 'border-line-strong bg-surface text-ink-500 hover:text-ink-900',
                  )}
                >
                  {mode === 'BEARER' ? 'Bearer Token' : 'OAuth 2.0'}
                </button>
              ))}
            </div>
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? '创建中…' : '创建连接'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function BearerTokenDialog({
  conn,
  pending,
  onClose,
  onSave,
}: {
  conn: McpConnection | null
  pending: boolean
  onClose: () => void
  onSave: (conn: McpConnection, token: string) => Promise<boolean>
}) {
  const [token, setToken] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!conn || !token.trim()) {
      toast.error('请输入有效的 Bearer Token')
      return
    }
    const ok = await onSave(conn, token.trim())
    if (ok) {
      setToken('')
    }
  }

  return (
    <Dialog
      open={Boolean(conn)}
      onOpenChange={(open) => {
        if (!open) {
          setToken('')
          onClose()
        }
      }}
    >
      <DialogContent title={`配置凭证 · ${conn?.name ?? ''}`}>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Field label="Bearer Token" htmlFor="mcp-bearer-token">
            <Input
              id="mcp-bearer-token"
              type="password"
              placeholder="粘贴 API Key 或访问令牌"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="font-mono text-[13px]"
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? '保存中…' : '保存凭证'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function DeleteMcpDialog({
  conn,
  pending,
  onClose,
  onConfirm,
}: {
  conn: McpConnection | null
  pending: boolean
  onClose: () => void
  onConfirm: (conn: McpConnection) => Promise<boolean>
}) {
  return (
    <Dialog open={Boolean(conn)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent title="删除 MCP 连接" description={`确认删除「${conn?.name ?? ''}」？`}>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button variant="danger" disabled={pending} onClick={() => conn && void onConfirm(conn)}>
            {pending ? '删除中…' : '确认删除'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
