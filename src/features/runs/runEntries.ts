import {
  isTerminalRunStatus,
  type LiveRunState,
  type RunConversationType,
  type RunStatus,
  type RunView,
} from '@/entities/runs'
import type { TagTone } from '@/shared/ui'

export interface LiveRunMeta {
  runId: string
  agentId: string
  triggerMessageId?: string
  status: RunStatus
}

export interface ConversationRunEntry {
  runId: string
  triggerMessageId?: string
  agentId: string
  status: RunStatus
  persistedRun?: RunView
}

export const RUN_STATUS_LABEL: Record<RunStatus, string> = {
  running: '运行中',
  completed: '已完成',
  canceled: '已停止',
  failed: '失败',
}

export const RUN_STATUS_TONE: Record<RunStatus, TagTone> = {
  running: 'agent',
  completed: 'ok',
  canceled: 'neutral',
  failed: 'danger',
}

function isRunStatus(value: string): value is RunStatus {
  return value === 'running' || value === 'completed' || value === 'failed' || value === 'canceled'
}

export function resolveRunStatus(
  liveStatus: RunStatus | undefined,
  persistedStatus: RunStatus | undefined,
): RunStatus {
  if (liveStatus && isTerminalRunStatus(liveStatus)) return liveStatus
  if (persistedStatus && isTerminalRunStatus(persistedStatus)) return persistedStatus
  return liveStatus ?? persistedStatus ?? 'running'
}

/**
 * Stable selector output for ChatWorkspacePage: only run placement / status changes
 * can trigger a page render. Streaming deltas and tool updates leave this string untouched.
 */
export function buildLiveRunMetaKey(
  runs: Record<string, LiveRunState>,
  projectId: string,
  conversationType: RunConversationType,
  conversationId: string,
): string {
  if (!projectId || !conversationId) return ''
  const rows: string[] = []
  for (const run of Object.values(runs)) {
    if (
      run.projectId === projectId &&
      run.conversationType === conversationType &&
      run.conversationId === conversationId
    ) {
      rows.push([run.runId, run.agentId, run.triggerMessageId ?? '', run.status].join('|'))
    }
  }
  rows.sort()
  return rows.join('\n')
}

export function parseLiveRunMetaKey(raw: string): LiveRunMeta[] {
  if (!raw) return []
  const metas: LiveRunMeta[] = []
  for (const line of raw.split('\n')) {
    const parts = line.split('|')
    const runId = parts[0]
    const agentId = parts[1] ?? ''
    const triggerMessageId = parts[2] ?? ''
    const status = parts[3] ?? ''
    if (!runId || !isRunStatus(status)) continue
    metas.push({
      runId,
      agentId,
      triggerMessageId: triggerMessageId || undefined,
      status,
    })
  }
  return metas
}

export function buildConversationRunEntries(
  persistedRuns: readonly RunView[],
  liveMetas: readonly LiveRunMeta[],
): ConversationRunEntry[] {
  const metaById = new Map<string, LiveRunMeta>()
  for (const meta of liveMetas) metaById.set(meta.runId, meta)
  const seen = new Set<string>()
  const entries: ConversationRunEntry[] = []

  for (const run of persistedRuns) {
    if (seen.has(run.id)) continue
    seen.add(run.id)
    const live = metaById.get(run.id)
    entries.push({
      runId: run.id,
      triggerMessageId: run.trigger_message_id || live?.triggerMessageId,
      agentId: live?.agentId || run.agent_id,
      status: resolveRunStatus(live?.status, run.status),
      persistedRun: run,
    })
  }

  for (const meta of liveMetas) {
    if (seen.has(meta.runId)) continue
    seen.add(meta.runId)
    entries.push({
      runId: meta.runId,
      triggerMessageId: meta.triggerMessageId,
      agentId: meta.agentId,
      status: meta.status,
    })
  }

  return entries
}
