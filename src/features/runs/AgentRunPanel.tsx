import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Folder, LoaderCircle, Square, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  type LiveRunState,
  type LiveRunToolState,
  type RunStatus,
  type RunView,
  runsApi,
  runsKeys,
  type ToolCallView,
  useRunStreamStore,
} from '@/entities/runs'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { cn } from '@/shared/lib/cn'
import { Avatar, Tag } from '@/shared/ui'
import {
  type ConversationRunEntry,
  RUN_STATUS_LABEL,
  RUN_STATUS_TONE,
  resolveRunStatus,
} from './runEntries'

export interface AgentRunPanelProps {
  projectId: string
  runId: string
  persistedRun?: RunView
  runs: readonly ConversationRunEntry[]
  agents: readonly { id: string; name: string }[]
  stoppingRunIds?: ReadonlySet<string>
  onSelectRun: (runId: string) => void
  onStop: (runId: string) => void
  onClose: () => void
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

function formatDuration(startIso: string, endMs: number): string {
  const startedMs = Date.parse(startIso)
  if (Number.isNaN(startedMs) || Number.isNaN(endMs)) return '0s'
  const totalSeconds = Math.max(0, Math.floor((endMs - startedMs) / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  if (minutes === 0) return `${seconds}s`
  const hours = Math.floor(minutes / 60)
  const remMinutes = minutes % 60
  if (hours === 0) return `${minutes}m ${String(seconds).padStart(2, '0')}s`
  return `${hours}h ${String(remMinutes).padStart(2, '0')}m`
}

function useElapsedLabel(
  createdAt: string | null,
  finishedAt: string | null,
  running: boolean,
): string | null {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    if (!createdAt || !running) return
    setNowMs(Date.now())
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [createdAt, running])

  if (!createdAt) return null
  if (!running) {
    const endMs = finishedAt ? Date.parse(finishedAt) : Date.parse(createdAt)
    return formatDuration(createdAt, endMs)
  }
  return formatDuration(createdAt, nowMs)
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

function formatRunTime(value?: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

interface ToolRefreshFeedback {
  loading: boolean
  error?: string
}

function RunToolStep({
  tool,
  onRequestOutputRefresh,
  refreshFeedback,
}: {
  tool: DisplayTool
  onRequestOutputRefresh?: () => void
  refreshFeedback?: ToolRefreshFeedback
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
        className="flex w-full items-center gap-2 rounded-[8px] px-2.5 py-2 text-left transition-colors hover:bg-surface-soft"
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
          <X className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden="true" />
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

      {expanded ? (
        <div className="flex flex-col gap-2 border-t border-line px-2.5 py-2">
          {hasArguments ? (
            <div>
              <p className="mb-1 text-[12px] font-medium text-ink-400">参数</p>
              <pre className="max-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-[6px] bg-surface-sunken px-2.5 py-2 font-mono text-[12px] leading-[1.55] text-ink-700">
                {formatPayload(tool.arguments)}
              </pre>
            </div>
          ) : null}
          {hasOutput && tool.output ? (
            <div>
              <p className="mb-1 text-[12px] font-medium text-ink-400">输出</p>
              <pre className="max-h-[200px] overflow-auto whitespace-pre-wrap break-words rounded-[6px] bg-surface-sunken px-2.5 py-2 font-mono text-[12px] leading-[1.55] text-ink-700">
                {formatPayload(tool.output)}
              </pre>
            </div>
          ) : null}
          {!hasDetails && !refreshFeedback?.loading && !refreshFeedback?.error ? (
            <p className="text-[12px] text-ink-400">暂无参数与输出</p>
          ) : null}
          {refreshFeedback?.loading ? (
            <p className="text-[12px] text-ink-400">正在刷新工具输出…</p>
          ) : null}
          {refreshFeedback?.error ? (
            <p role="alert" className="text-[12px] leading-snug text-danger">
              刷新输出失败：{refreshFeedback.error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

export function AgentRunPanel({
  projectId,
  runId,
  persistedRun,
  runs,
  agents,
  stoppingRunIds,
  onSelectRun,
  onStop,
  onClose,
}: AgentRunPanelProps) {
  const queryClient = useQueryClient()
  const liveRun = useRunStreamStore((state) => state.runs[runId])
  const [thinkingOverride, setThinkingOverride] = useState<boolean | null>(null)
  const [fetchedRun, setFetchedRun] = useState<RunView | null>(null)
  const [toolRefresh, setToolRefresh] = useState<{
    callId: string
    loading: boolean
    error?: string
  } | null>(null)
  const effectivePersistedRun = persistedRun ?? fetchedRun ?? undefined

  const status: RunStatus = resolveRunStatus(liveRun?.status, effectivePersistedRun?.status)
  const isRunning = status === 'running'
  const stopping = stoppingRunIds?.has(runId) ?? false
  const agentId = liveRun?.agentId || effectivePersistedRun?.agent_id || ''
  const agentName = agents.find((agent) => agent.id === agentId)?.name ?? 'Agent'
  const reasoningContent =
    liveRun?.reasoningContent || effectivePersistedRun?.reasoning_content || ''
  const content = liveRun?.content || effectivePersistedRun?.final_content || ''
  const errorMessage = liveRun?.errorMessage || effectivePersistedRun?.error_message || ''
  const workspaceRoot = effectivePersistedRun?.workspace_root?.trim() ?? ''
  const promptTokens = effectivePersistedRun?.prompt_tokens ?? 0
  const completionTokens = effectivePersistedRun?.completion_tokens ?? 0
  const totalTokens = effectivePersistedRun?.total_tokens ?? 0
  const hasReasoning = reasoningContent.trim().length > 0
  const thinkingExpanded = thinkingOverride ?? (isRunning && hasReasoning)
  const showStreamingPreview = isRunning && !liveRun?.replyDelivered && content.trim().length > 0
  const showErrorBanner = status === 'failed' && errorMessage.trim().length > 0

  const createdAt = effectivePersistedRun?.created_at ?? liveRun?.startedAt ?? null
  const elapsed = useElapsedLabel(createdAt, effectivePersistedRun?.finished_at ?? null, isRunning)
  const tools = useMemo(
    () => buildDisplayTools(liveRun, effectivePersistedRun),
    [liveRun, effectivePersistedRun],
  )

  async function handleRequestToolOutputRefresh(callId: string) {
    setToolRefresh({ callId, loading: true })
    try {
      const view = await runsApi.getRun(projectId, runId)
      setFetchedRun(view)
      queryClient.setQueryData(runsKeys.run(projectId, runId), view)
      queryClient.setQueryData<RunView[]>(
        runsKeys.conversation(projectId, view.conversation_type, view.conversation_id),
        (current) => {
          if (!current) return current
          let found = false
          const next = current.map((run) => {
            if (run.id !== view.id) return run
            found = true
            return view
          })
          return found ? next : current
        },
      )
      setToolRefresh(null)
    } catch (error) {
      setToolRefresh({
        callId,
        loading: false,
        error: getRequestErrorMessage(error),
      })
    }
  }

  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={agentName} type="agent" size="sm" decorative />
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold leading-tight text-ink-900">
              {agentName}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <Tag tone={RUN_STATUS_TONE[status]}>{RUN_STATUS_LABEL[status]}</Tag>
              {elapsed ? (
                <span
                  className="font-mono text-[12px] tabular-nums text-ink-400"
                  title={`耗时 ${elapsed}`}
                >
                  {elapsed}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isRunning ? (
            <button
              type="button"
              onClick={() => onStop(runId)}
              disabled={stopping}
              aria-label={`停止 ${agentName} 的运行`}
              title="停止运行"
              className="inline-flex h-6 items-center gap-1 rounded-full border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink-500 transition-colors hover:border-danger hover:bg-danger-soft hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              {stopping ? '停止中' : '停止'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭运行详情"
            title="关闭"
            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {runs.length > 1 ? (
          <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1">
            {runs.map((entry, index) => {
              const active = entry.runId === runId
              const entryName = agents.find((agent) => agent.id === entry.agentId)?.name ?? 'Agent'
              const timeLabel = formatRunTime(entry.persistedRun?.created_at)
              return (
                <button
                  key={entry.runId}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectRun(entry.runId)}
                  className={cn(
                    'inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors',
                    active
                      ? 'border-ink-900 bg-ink-900 text-white'
                      : 'border-line bg-surface text-ink-500 hover:border-line-strong hover:text-ink-900',
                  )}
                >
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      entry.status === 'running'
                        ? 'bg-mark'
                        : entry.status === 'completed'
                          ? 'bg-ok'
                          : entry.status === 'failed'
                            ? 'bg-danger'
                            : 'bg-ink-300',
                    )}
                    aria-hidden="true"
                  />
                  {entryName}
                  {timeLabel ? ` · ${timeLabel}` : ` · #${index + 1}`}
                </button>
              )
            })}
          </div>
        ) : null}

        {workspaceRoot ? (
          <section className="flex flex-col gap-2" aria-label="工作区">
            <p className="text-[12px] font-medium text-ink-400">工作区</p>
            <div className="flex items-center gap-2 rounded-[8px] border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink-700">
              <Folder className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
              <span className="min-w-0 truncate">{workspaceRoot}</span>
            </div>
          </section>
        ) : null}

        {hasReasoning ? (
          <section className="flex flex-col gap-2" aria-label="思考过程">
            <button
              type="button"
              onClick={() => setThinkingOverride(!thinkingExpanded)}
              aria-expanded={thinkingExpanded}
              className="inline-flex w-fit items-center gap-1 rounded-[6px] px-0.5 py-0.5 text-[12px] font-medium text-ink-500 transition-colors hover:text-ink-900"
            >
              <ChevronRight
                className={cn('h-3.5 w-3.5 transition-transform', thinkingExpanded && 'rotate-90')}
                aria-hidden="true"
              />
              思考过程
            </button>
            {thinkingExpanded ? (
              <div className="rounded-[8px] border border-line bg-surface px-3 py-2 text-[13px] leading-[1.65] text-ink-500">
                <p className="whitespace-pre-wrap break-words">{reasoningContent}</p>
              </div>
            ) : null}
          </section>
        ) : null}

        {showStreamingPreview ? (
          <section className="flex flex-col gap-2" aria-label="实时回复">
            <p className="text-[12px] font-medium text-ink-400">实时回复</p>
            <p className="whitespace-pre-wrap break-words rounded-[8px] border border-line bg-surface px-3 py-2.5 text-[14px] leading-[1.65] text-ink-700">
              {content}
            </p>
          </section>
        ) : null}

        {showErrorBanner ? (
          <div
            role="alert"
            className="rounded-[8px] border border-danger/20 bg-danger-soft px-3 py-2 text-[12px] leading-snug text-danger"
          >
            {errorMessage}
          </div>
        ) : null}

        <section className="flex flex-col gap-2" aria-label="执行步骤">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium text-ink-400">执行步骤</p>
            {tools.length > 0 ? (
              <span className="font-mono text-[12px] tabular-nums text-ink-500">
                {tools.length}
              </span>
            ) : null}
          </div>
          {tools.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              {tools.map((tool) => (
                <RunToolStep
                  key={tool.callId}
                  tool={tool}
                  onRequestOutputRefresh={() => void handleRequestToolOutputRefresh(tool.callId)}
                  refreshFeedback={toolRefresh?.callId === tool.callId ? toolRefresh : undefined}
                />
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-ink-400">
              {isRunning ? '正在准备执行…' : '暂无执行步骤'}
            </p>
          )}
        </section>

        {totalTokens > 0 ? (
          <footer className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-3 font-mono text-[12px] tabular-nums text-ink-400">
            <span>输入 {promptTokens}</span>
            <span>输出 {completionTokens}</span>
            <span>总计 {totalTokens} tokens</span>
          </footer>
        ) : null}
      </div>
    </div>
  )
}
