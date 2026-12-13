import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { ApiError } from '@/api/client'
import {
  subscribeAgentRunFrames,
  subscribeRealtimeReconnect,
  useRealtimeConnectionStatus,
  type RealtimeConnectionStatus,
} from '@/realtime/realtimeClient'
import { fetchAgentPlan, fetchAgentPlans, fetchAgentRunSnapshots } from './agentRunsApi'
import {
  agentRunsReducer,
  initialAgentRunsState,
  listActiveRuns,
  parseAgentRunFrame,
} from './agentRunState'
import type { AgentPlan, AgentRun, AgentRunConnectionStatus } from './types'

/** WS 断开期间的快照兜底间隔；连接恢复后立即停止轮询。 */
export const AGENT_RUN_POLL_INTERVAL_MS = 1000

export interface UseAgentRunsOptions {
  projectId: string
  topicId: string
}

export interface UseAgentRunsResult {
  /** 当前会话仍在工作中的根运行（RUNNING / CANCELLING），按 runId 升序。 */
  runs: AgentRun[]
  /** 当前会话内已知的 Agent 计划（按 agentId 索引）。 */
  plans: Record<string, AgentPlan>
  connectionStatus: AgentRunConnectionStatus
  error: string | null
  retry: () => void
  /** 重新同步活跃运行与当前会话计划（打开面板/手动刷新时调用）。 */
  refresh: () => Promise<void>
  /** 拉取单个 Agent 在当前会话的最新计划（空计划时返回空 steps）。 */
  refreshAgentPlan: (agentId: string) => Promise<AgentPlan | null>
}

function snapshotFailureMessage(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 401) return '登录已过期，请重新登录'
    if (cause.status === 403) return '没有查看该会话 Agent 运行的权限'
    if (cause.status === 404) return '该会话不存在或已不可访问'
    return `获取 Agent 运行状态失败（HTTP ${cause.status}），正在自动重试`
  }
  return '获取 Agent 运行状态失败，正在自动重试'
}

function connectionStatusOf(status: RealtimeConnectionStatus): AgentRunConnectionStatus {
  if (status === 'connected') return 'connected'
  if (status === 'connecting') return 'connecting'
  if (status === 'disconnected') return 'reconnecting'
  return 'idle'
}

/**
 * 会话级 Agent 运行与计划同步（Topic 与私聊共用）：
 * - 挂载、重连或刷新时拉取 activeOnly 活跃根运行与当前会话计划；
 * - 增量更新经全局 WebSocket 的 agent-run.updated / agent-plan.updated 推送；
 * - 仅在 WS 断开期间以 1s 轮询兜底。
 */
export function useAgentRuns({ projectId, topicId }: UseAgentRunsOptions): UseAgentRunsResult {
  const [state, dispatch] = useReducer(agentRunsReducer, undefined, initialAgentRunsState)
  const [snapshotError, setSnapshotError] = useState<string | null>(null)
  const [retryNonce, setRetryNonce] = useState(0)
  const stateRef = useRef(state)
  stateRef.current = state
  const loadSnapshotRef = useRef<() => Promise<void>>(async () => {})
  const abortRef = useRef<AbortController | null>(null)
  const realtimeStatus = useRealtimeConnectionStatus()

  useEffect(() => {
    dispatch({ type: 'reset' })
  }, [projectId, topicId])

  useEffect(() => {
    if (!projectId || !topicId) return
    let stopped = false
    let snapshotInFlight = false
    const snapshotAbort = new AbortController()
    abortRef.current = snapshotAbort

    async function loadSnapshot(): Promise<void> {
      if (stopped || snapshotInFlight) return
      snapshotInFlight = true
      const knownRunIds = Object.keys(stateRef.current.runs)
      const knownAgentIds = Object.keys(stateRef.current.plans)
      try {
        const [runs, plans] = await Promise.allSettled([
          fetchAgentRunSnapshots(projectId, topicId, snapshotAbort.signal),
          fetchAgentPlans(projectId, topicId, snapshotAbort.signal),
        ])
        if (stopped || snapshotAbort.signal.aborted) return
        if (runs.status === 'fulfilled') {
          dispatch({ type: 'snapshots', snapshots: runs.value, activeOnly: true, knownRunIds })
        }
        if (plans.status === 'fulfilled') {
          dispatch({ type: 'plans', plans: plans.value, knownAgentIds })
        }
        if (runs.status === 'rejected') setSnapshotError(snapshotFailureMessage(runs.reason))
        else if (plans.status === 'rejected') setSnapshotError('获取 Agent 计划失败，请重试')
        else setSnapshotError(null)
      } finally {
        snapshotInFlight = false
      }
    }
    loadSnapshotRef.current = loadSnapshot

    const unsubscribeFrames = subscribeAgentRunFrames((frame, target) => {
      if (stopped) return
      if (target.projectId !== projectId || target.topicId !== topicId) return
      const event = parseAgentRunFrame(frame.type, frame.payload)
      if (event) dispatch({ type: 'stream', event })
    })
    const unsubscribeReconnect = subscribeRealtimeReconnect(() => void loadSnapshot())

    setSnapshotError(null)
    void loadSnapshot()

    return () => {
      stopped = true
      unsubscribeFrames()
      unsubscribeReconnect()
      snapshotAbort.abort()
      if (abortRef.current === snapshotAbort) abortRef.current = null
    }
  }, [projectId, topicId, retryNonce])

  useEffect(() => {
    if (!projectId || !topicId || realtimeStatus === 'connected') return
    const timer = setInterval(() => void loadSnapshotRef.current(), AGENT_RUN_POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [projectId, topicId, realtimeStatus])

  const retry = useCallback(() => {
    setSnapshotError(null)
    setRetryNonce((value) => value + 1)
  }, [])

  const refresh = useCallback(async () => {
    await loadSnapshotRef.current()
  }, [])

  const refreshAgentPlan = useCallback(
    async (agentId: string): Promise<AgentPlan | null> => {
      if (!projectId || !topicId || !agentId) return null
      const signal = abortRef.current?.signal
      const plan = await fetchAgentPlan(projectId, topicId, agentId, signal)
      if (signal?.aborted) return null
      dispatch({ type: 'plan', plan })
      return plan
    },
    [projectId, topicId],
  )

  const runs = useMemo(() => listActiveRuns(state), [state])

  return {
    runs,
    plans: state.plans,
    connectionStatus: connectionStatusOf(realtimeStatus),
    error: snapshotError,
    retry,
    refresh,
    refreshAgentPlan,
  }
}
