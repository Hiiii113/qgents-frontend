import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { setupServer } from 'msw/node'
import type { AgentPlan, AgentRun } from '@/features/agent-runs'
import { agentRunHandlers, resetAgentRunDemo } from './agentRuns'

const server = setupServer(...agentRunHandlers)

beforeAll(() => server.listen())
beforeEach(() => resetAgentRunDemo())
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const base = location.origin
const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

async function fetchDemo(activeOnly = false): Promise<AgentRun[]> {
  const response = await fetch(
    `${base}/api/projects/2/agent-runs?topicId=901${activeOnly ? '&activeOnly=true' : ''}`,
  )
  const body = (await response.json()) as { data: AgentRun[] }
  return body.data
}

async function fetchDemoPlans(): Promise<AgentPlan[]> {
  const response = await fetch(`${base}/api/projects/2/agent-plans?topicId=901`)
  const body = (await response.json()) as { data: AgentPlan[] }
  return body.data
}

async function waitForDemo(
  predicate: (runs: AgentRun[]) => boolean,
  timeoutMs = 8000,
): Promise<AgentRun[]> {
  const deadline = Date.now() + timeoutMs
  let runs = await fetchDemo()
  while (!predicate(runs)) {
    if (Date.now() > deadline)
      throw new Error(`演示运行未到达预期状态：${JSON.stringify(runs)}`)
    await wait(100)
    runs = await fetchDemo()
  }
  return runs
}

describe('Agent 运行与计划 mock（#61）', () => {
  it('演示群只返回根运行快照，不含 segments/seq，并逐步展示工作区、计划与含子 Agent 的执行步骤', async () => {
    const initial = await fetchDemo(true)
    expect(initial).toHaveLength(1)
    expect(initial[0]).toMatchObject({
      runId: '9001',
      parentRunId: null,
      rootRunId: '9001',
      status: 'RUNNING',
      canCancel: true,
    })
    expect(initial[0]).not.toHaveProperty('segments')
    expect(initial[0]).not.toHaveProperty('seq')

    const withSubagent = await waitForDemo((list) =>
      list.some((run) => run.steps.some((step) => step.fromSubagent)),
    )
    expect(withSubagent[0].workspace?.name).toBe('默认工作区')
    expect(withSubagent[0].planAdopted).toBe(true)

    const finished = await waitForDemo((list) => list[0]?.status === 'SUCCEEDED')
    expect(finished[0].activity).toBeNull()
    expect(finished[0].workspace).toBeNull()
    expect(finished[0].steps).toEqual([])
    expect(await fetchDemo(true)).toEqual([])

    // 运行结束后计划仍保留
    const plans = await fetchDemoPlans()
    expect(plans).toHaveLength(1)
    expect(plans[0].steps).toHaveLength(2)
  }, 15_000)

  it('按 runId 取消运行后置为 CANCELLED 且保留已有计划，不再推进', async () => {
    await waitForDemo((list) => list[0]?.planAdopted === true)
    const cancel = await fetch(`${base}/api/projects/2/agent-runs/9001/cancel`, {
      method: 'POST',
    })
    const cancelled = (await cancel.json()) as { data: { cancelledRuns: number } }
    expect(cancelled.data.cancelledRuns).toBe(1)

    const stopped = await fetchDemo()
    expect(stopped[0].status).toBe('CANCELLED')
    expect(stopped[0].workspace).toBeNull()
    expect(stopped[0].steps).toEqual([])

    const plans = await fetchDemoPlans()
    expect(plans).toHaveLength(1)
    expect(plans[0].steps.some((step) => step.status === 'IN_PROGRESS')).toBe(true)
  }, 15_000)
})
