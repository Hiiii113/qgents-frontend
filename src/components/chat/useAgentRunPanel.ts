import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { App } from 'antd'
import { useMutation } from '@tanstack/react-query'
import { cancelAgentRun, useAgentRuns, type AgentRun } from '@/features/agent-runs'
import { subscribeRealtimeReconnect } from '@/realtime/realtimeClient'
import { formatApiError } from '@/utils/formatApiError'
import { buildWorkBarRuns, canStopRun, type AgentPlanTarget } from './agentRunRows'

export function useAgentRunPanel({
  projectId,
  topicId,
  currentUserId,
  isProjectAdmin,
  agentNames,
}: {
  projectId: string
  topicId: string
  currentUserId?: string
  isProjectAdmin: boolean
  agentNames: Map<string, string>
}) {
  const { message } = App.useApp()
  const agentRuns = useAgentRuns({ projectId, topicId })
  const { refresh, refreshAgentPlan } = agentRuns
  const [inspectedAgent, setInspectedAgent] = useState<AgentPlanTarget | null>(null)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [planLoading, setPlanLoading] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const planRequest = useRef(0)

  const loadInspectedPlan = useCallback(async (agentId: string) => {
    const request = ++planRequest.current
    setPlanLoading(true)
    setPlanError(null)
    try {
      await refreshAgentPlan(agentId)
    } catch (error) {
      if (request === planRequest.current) setPlanError(formatApiError(error))
    } finally {
      if (request === planRequest.current) setPlanLoading(false)
    }
  }, [refreshAgentPlan])

  const closeRunPanel = useCallback(() => {
    planRequest.current++
    setInspectedAgent(null)
    setSelectedRunId(null)
    setPlanLoading(false)
    setPlanError(null)
  }, [])

  const openAgentPanel = useCallback((target: AgentPlanTarget) => {
    setInspectedAgent(target)
    setSelectedRunId(null)
    void refresh()
    void loadInspectedPlan(target.agentId)
  }, [refresh, loadInspectedPlan])

  const openRunPanel = useCallback((run: AgentRun) => {
    openAgentPanel({
      agentId: run.agentId,
      agentName: run.agentName || agentNames.get(run.agentId) || 'Agent',
      agentAvatarUrl: run.agentAvatarUrl,
    })
    setSelectedRunId(run.runId)
  }, [agentNames, openAgentPanel])

  const inspectedAgentId = inspectedAgent?.agentId
  useEffect(() => {
    if (!inspectedAgentId) return
    return subscribeRealtimeReconnect(() => void loadInspectedPlan(inspectedAgentId))
  }, [inspectedAgentId, loadInspectedPlan])

  const stopRun = useMutation({
    mutationFn: (run: AgentRun) => cancelAgentRun(projectId, run.runId),
    onSuccess: (result) =>
      void message.success(result.cancelledRuns ? '已请求停止执行' : '当前运行已结束'),
    onError: (error) => void message.error(formatApiError(error)),
  })
  const handleStopRun = useCallback((run: AgentRun) => {
    if (!stopRun.isPending && canStopRun(run, currentUserId, isProjectAdmin)) stopRun.mutate(run)
  }, [stopRun, currentUserId, isProjectAdmin])

  const workRuns = useMemo(() => buildWorkBarRuns(agentRuns.runs, {
    currentUserId,
    isProjectAdmin,
    agentNames,
  }), [agentRuns.runs, currentUserId, isProjectAdmin, agentNames])
  const activeInspectedRun = inspectedAgent
    ? agentRuns.runs.find((run) => selectedRunId
      ? run.runId === selectedRunId
      : run.agentId === inspectedAgent.agentId) ?? null
    : null
  const inspectedPlan = inspectedAgent ? agentRuns.plans[inspectedAgent.agentId] ?? null : null

  return {
    agentRuns, inspectedAgent, activeInspectedRun, inspectedPlan, planLoading, planError,
    loadInspectedPlan, openAgentPanel, openRunPanel, closeRunPanel, stopRun, handleStopRun, workRuns,
  }
}
