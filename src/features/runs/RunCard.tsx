import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, CircleAlert, LoaderCircle, Square } from 'lucide-react'
import { useMemo, useState } from 'react'
import {
  isTerminalRunStatus,
  type LiveRunState,
  type LiveRunToolState,
  type RunStatus,
  type RunView,
  runsKeys,
  type ToolCallView,
  useCancelRunMutation,
  useRunStreamStore,
} from '@/entities/runs'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { cn } from '@/shared/lib/cn'
import { Avatar, Tag, type TagTone, toast } from '@/shared/ui'

export interface RunCardAgentOption {
  id: string
  name: string
}

export interface RunCardProps {
  projectId: string
  runId: string
  persistedRun?: RunView
  agents: readonly RunCardAgentOption[]
}

interface DisplayTool {
  callId: string
  toolName: string
  arguments: string
  output?: string
  status: 'running' | 'done'
  isError: boolean
  durationMs?: number
}

const STATUS_META: Record<RunStatus, { label: string; tone: TagTone }> = {
  running: { label: '运行中', tone: 'agent' },
  completed: { label: '已完成', tone: 'ok' },
  canceled: { label: '已停止', tone: 'neutral' },
  failed: { label: '失败', tone: 'danger' },
}

function resolveStatus(live: LiveRunState | undefined, persisted: RunView | undefined): RunStatus {
  if (live && isTerminalRunStatus(live.status)) return live.status
  if (persisted && isTerminalRunStatus(persisted.status)) return persisted.status
  return live?.status ?? persisted?.status ?? 'running'
}

function mapPersistedTool(tool: ToolCallView): DisplayTool {
  return {
    callId: tool.call_id,
    toolName: tool.tool_name,
    arguments: tool.arguments,
    output: tool.output,
    status: 'done',
    isError: tool.is_error,
    durationMs: tool.duration_ms,
  }
}

function mergeToolFromPersisted(live: LiveRunToolState, persisted: ToolCallView): DisplayTool {
  return {
    callId: live.callId,
    toolName: live.toolName || persisted.tool_name,
    arguments: live.arguments || persisted.arguments,
    output: live.output ?? persisted.output,
    status: 'done',
    isError: persisted.is_error || live.isError,
    durationMs: live.durationMs ?? persisted.duration_ms,
  }
}

function buildDisplayTools(
  live: LiveRunState | undefined,
  persisted: RunView | undefined,
): DisplayTool[] {
  const persistedByCallId = new Map<string, ToolCallView>()
  if (persisted) {
    for (const tool of persisted.tool_calls) persistedByCallId.set(tool.call_id, tool)
  }
  const tools: DisplayTool[] = []
  const seen = new Set<string>()
  for (const liveTool of live?.tools ?? []) {
    seen.add(liveTool.callId)
    const persistedTool = persistedByCallId.get(liveTool.callId)
    if (persistedTool) {
      tools.push(mergeToolFromPersisted(liveTool, persistedTool))
      continue
    }
    tools.push({
      callId: liveTool.callId,
      toolName: liveTool.toolName,
      arguments: liveTool.arguments,
      output: liveTool.output,
      status: liveTool.status,
      isError: liveTool.isError,
      durationMs: liveTool.durationMs,
    })
  }
  if (persisted) {
    for (const persistedTool of persisted.tool_calls) {
      if (seen.has(persistedTool.call_id)) continue
      tools.push(mapPersistedTool(persistedTool))
    }
  }
  return tools
}

function formatPayload(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  try {
    const parsed: unknown = JSON.parse(trimmed)
    return JSON.stringify(parsed, null, 2) ?? raw
  } catch {
    return raw
  }
}

function RunToolStep({
  tool,
  onRequestOutputRefresh,
}: {
  tool: DisplayTool
  onRequestOutputRefresh?: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const hasArguments = tool.arguments.trim().length > 0
  const hasOutput = Boolean(tool.output && tool.output.trim().length > 0)
  const hasDetails = hasArguments || hasOutput

  function handleToggle() {
    const nextExpanded = !expanded
    setExpanded(nextExpanded)
    if (nextExpanded && tool.status === 'done' && !hasOutput) {
      onRequestOutputRefresh?.()
    }
  }

  return (
    <div className="rounded-[8px] border border-line bg-surface">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-surface-soft"
      >
        <ChevronRight
          className={cn(
            'h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform',
            expanded && 'rotate-90',
          )}
          aria-hidden="true"
        />
        {tool.status === 'running' ? (
          <LoaderCircle
            className="h-3.5 w-3.5 shrink-0 animate-spin text-mark"
            aria-hidden="true"
          />
        ) : tool.isError ? (
          <CircleAlert className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
        ) : (
          <Check className="h-3.5 w-3.5 shrink-0 text-ok" aria-hidden="true" />
        )}
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] font-medium text-ink-900">
          {tool.toolName}
        </span>
        {tool.durationMs !== undefined ? (
          <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink-400">
            {tool.durationMs}ms
          </span>
        ) : null}
      </button>

      {expanded && hasDetails ? (
        <div className="flex flex-col gap-2 border-t border-line px-2.5 py-2">
          {hasArguments ? (
            <div>
              <p className="mb-1 text-[12px] font-medium text-ink-400">参数</p>
              <pre className="max-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-[6px] border border-line bg-surface-sunken px-2.5 py-1.5 font-mono text-[12px] leading-[1.55] text-ink-700">
                {formatPayload(tool.arguments)}
              </pre>
            </div>
          ) : null}
          {hasOutput && tool.output ? (
            <div>
              <p className="mb-1 text-[12px] font-medium text-ink-400">输出</p>
              <pre className="max-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-[6px] border border-line bg-surface-sunken px-2.5 py-1.5 font-mono text-[12px] leading-[1.55] text-ink-700">
                {formatPayload(tool.output)}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function RunCard({ projectId, runId, persistedRun, agents }: RunCardProps) {
  const queryClient = useQueryClient()
  const liveRun = useRunStreamStore((state) => state.runs[runId])
  const cancelMutation = useCancelRunMutation(projectId)
  const [thinkingOverride, setThinkingOverride] = useState<boolean | null>(null)

  const status = resolveStatus(liveRun, persistedRun)
  const isRunning = status === 'running'
  const statusMeta = STATUS_META[status]
  const agentId = liveRun?.agentId || persistedRun?.agent_id || ''
  const agentName = agents.find((agent) => agent.id === agentId)?.name ?? 'Agent'
  const reasoningContent = liveRun?.reasoningContent || persistedRun?.reasoning_content || ''
  const content = liveRun?.content || persistedRun?.final_content || ''
  const errorMessage = liveRun?.errorMessage || persistedRun?.error_message || ''
  const promptTokens = persistedRun?.prompt_tokens ?? 0
  const completionTokens = persistedRun?.completion_tokens ?? 0
  const totalTokens = persistedRun?.total_tokens ?? 0

  const tools = useMemo(() => buildDisplayTools(liveRun, persistedRun), [liveRun, persistedRun])

  const hasReasoning = reasoningContent.trim().length > 0
  const thinkingExpanded = thinkingOverride ?? (isRunning && hasReasoning)
  const showStreamingPreview = isRunning && !liveRun?.replyDelivered && content.trim().length > 0
  const showErrorBanner = status === 'failed' && errorMessage.trim().length > 0
  const hasBody = hasReasoning || showStreamingPreview || showErrorBanner || tools.length > 0

  function handleRequestToolOutputRefresh() {
    if (persistedRun) {
      void queryClient.invalidateQueries({
        queryKey: runsKeys.conversation(
          projectId,
          persistedRun.conversation_type,
          persistedRun.conversation_id,
        ),
      })
    } else if (liveRun?.conversationId) {
      void queryClient.invalidateQueries({
        queryKey: runsKeys.conversation(
          projectId,
          liveRun.conversationType,
          liveRun.conversationId,
        ),
      })
    } else {
      void queryClient.invalidateQueries({ queryKey: runsKeys.all })
    }
    void queryClient.invalidateQueries({ queryKey: runsKeys.run(projectId, runId) })
  }

  async function handleCancel() {
    try {
      await cancelMutation.mutateAsync(runId)
    } catch (error) {
      toast({
        title: '停止运行失败',
        description: getRequestErrorMessage(error),
        tone: 'danger',
      })
    }
  }

  return (
    <section
      aria-label={`${agentName} 运行`}
      className={cn(
        'overflow-hidden rounded-[10px] border bg-surface shadow-xs',
        isRunning ? 'border-mark-line' : 'border-line',
      )}
    >
      <header className="flex min-w-0 flex-wrap items-center gap-2 border-b border-line bg-surface-soft px-3 py-2">
        <Avatar name={agentName} size="xs" decorative />
        <span className="min-w-0 max-w-[180px] truncate text-[13px] font-medium text-ink-900">
          {agentName}
        </span>
        <Tag tone={statusMeta.tone} className="h-[20px] shrink-0 gap-1 px-1.5 text-[12px]">
          {isRunning ? (
            <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-mark" />
          ) : null}
          {statusMeta.label}
        </Tag>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {totalTokens > 0 ? (
            <span className="font-mono text-[12px] tabular-nums text-ink-400">
              输入 {promptTokens} · 输出 {completionTokens} · {totalTokens} tokens
            </span>
          ) : null}
          {isRunning ? (
            <button
              type="button"
              onClick={() => void handleCancel()}
              disabled={cancelMutation.isPending}
              aria-label="停止"
              title="停止"
              className="inline-flex h-6 items-center gap-1 rounded-[6px] border border-line bg-surface px-2 text-[12px] font-medium text-ink-700 shadow-xs transition-colors hover:border-line-strong hover:bg-surface-sunken hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {cancelMutation.isPending ? (
                <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <Square className="h-3 w-3" aria-hidden="true" />
              )}
              <span>停止</span>
            </button>
          ) : null}
        </div>
      </header>

      {hasBody ? (
        <div className="flex flex-col gap-2.5 px-3.5 py-3">
          {hasReasoning ? (
            <div>
              <button
                type="button"
                onClick={() =>
                  setThinkingOverride((current) => !(current ?? (isRunning && hasReasoning)))
                }
                aria-expanded={thinkingExpanded}
                className="inline-flex w-fit items-center gap-1 rounded-[6px] px-0.5 py-0.5 text-[12px] font-medium text-ink-500 transition-colors hover:text-ink-900"
              >
                <ChevronRight
                  className={cn(
                    'h-3.5 w-3.5 transition-transform',
                    thinkingExpanded && 'rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span>思考过程</span>
              </button>
              {thinkingExpanded ? (
                <div className="mt-1.5 rounded-[8px] border border-line bg-surface-soft px-3 py-2 text-[12.5px] leading-[1.6] text-ink-500">
                  <p className="whitespace-pre-wrap break-words">{reasoningContent}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          {showStreamingPreview ? (
            <p className="whitespace-pre-wrap break-words text-[14px] leading-[1.65] text-ink-700">
              {content}
            </p>
          ) : null}

          {showErrorBanner ? (
            <div
              role="alert"
              className="rounded-[8px] border border-line bg-danger-soft px-3 py-2 text-[12px] leading-snug text-danger"
            >
              {errorMessage}
            </div>
          ) : null}

          {tools.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {tools.map((tool) => (
                <RunToolStep
                  key={tool.callId}
                  tool={tool}
                  onRequestOutputRefresh={handleRequestToolOutputRefresh}
                />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
