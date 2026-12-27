import { beforeEach, describe, expect, it } from 'vitest'
import { type AgentPlan, type AgentRun, executionStepSchema } from './schemas'
import { runBucketKey, useAgentRunsStore } from './store'

function makeRun(overrides: Partial<AgentRun> = {}): AgentRun {
  return {
    runId: 'run-1',
    projectId: 'p1',
    topicId: 't1',
    agentId: 'a1',
    agentName: 'Coder',
    agentAvatarUrl: null,
    status: 'RUNNING',
    round: 1,
    rounds: 1,
    promptTokens: 100,
    cachedTokens: 0,
    cacheHitRate: 0,
    revision: 1,
    planAdopted: false,
    planCompletedCount: 0,
    planTotalCount: 0,
    steps: [],
    ...overrides,
  }
}

function makePlan(overrides: Partial<AgentPlan> = {}): AgentPlan {
  return {
    projectId: 'p1',
    topicId: 't1',
    agentId: 'a1',
    agentName: 'Coder',
    agentAvatarUrl: null,
    steps: [{ id: '1', content: 'Step 1', status: 'IN_PROGRESS' }],
    completedCount: 0,
    totalCount: 1,
    revision: 1,
    ...overrides,
  }
}

describe('agent runs store & schemas', () => {
  beforeEach(() => {
    useAgentRunsStore.getState().clearAll()
  })

  it('parses SUCCEEDED and UNKNOWN execution step statuses without coercing to RUNNING', () => {
    const succeeded = executionStepSchema.parse({
      stepId: 's1',
      sequence: 1,
      summary: 'Read file',
      status: 'SUCCEEDED',
    })
    const unknown = executionStepSchema.parse({
      stepId: 's2',
      sequence: 2,
      summary: 'Other',
      status: 'UNKNOWN',
    })
    expect(succeeded.status).toBe('SUCCEEDED')
    expect(unknown.status).toBe('UNKNOWN')
  })

  it('prevents stale REST snapshot from overwriting newer live run or reviving terminal run', () => {
    const key = runBucketKey('p1', 't1')
    const store = useAgentRunsStore.getState()

    store.upsertRun(key, makeRun({ status: 'RUNNING', revision: 5, activity: 'Live step 5' }))
    store.mergeRunsSnapshot(key, [
      makeRun({ status: 'RUNNING', revision: 2, activity: 'Stale REST step 2' }),
    ])

    expect(useAgentRunsStore.getState().buckets[key]?.runs['run-1']?.activity).toBe('Live step 5')

    // Terminal REST snapshot with revision 0 closes an active run and preserves steps
    store.upsertRun(
      key,
      makeRun({
        status: 'RUNNING',
        revision: 6,
        steps: [
          {
            stepId: 's1',
            sequence: 1,
            summary: 'Run tests',
            status: 'SUCCEEDED',
            fromSubagent: false,
          },
        ],
      }),
    )
    store.mergeRunsSnapshot(key, [makeRun({ status: 'SUCCEEDED', revision: 0, steps: [] })])

    const closed = useAgentRunsStore.getState().buckets[key]?.runs['run-1']
    expect(closed?.status).toBe('SUCCEEDED')
    expect(closed?.steps).toHaveLength(1)

    // Subsequent stale active snapshot must never revive the terminal run
    store.mergeRunsSnapshot(key, [makeRun({ status: 'RUNNING', revision: 7 })])
    expect(useAgentRunsStore.getState().buckets[key]?.runs['run-1']?.status).toBe('SUCCEEDED')
  })

  it('reconciles runs and plans independently without wiping plans when runs update', () => {
    const key = runBucketKey('p1', 't1')
    const store = useAgentRunsStore.getState()

    store.mergePlansSnapshot(key, [makePlan({ revision: 3 })])
    store.mergeRunsSnapshot(key, [makeRun({ revision: 1 })])
    store.mergePlansSnapshot(key, [makePlan({ revision: 1, completedCount: 0, totalCount: 0 })])

    const bucket = useAgentRunsStore.getState().buckets[key]
    expect(bucket?.plans.a1?.revision).toBe(3)
    expect(bucket?.runs['run-1']?.revision).toBe(1)
  })
})
