import { create } from 'zustand'
import { type AgentPlan, type AgentRun, isRunActive } from './schemas'

interface ConversationRunBucket {
  runs: Record<string, AgentRun>
  plans: Record<string, AgentPlan>
}

interface AgentRunsStoreState {
  buckets: Record<string, ConversationRunBucket>
  setSnapshots: (key: string, runs: AgentRun[], plans: AgentPlan[]) => void
  mergeRunsSnapshot: (key: string, runs: AgentRun[]) => void
  mergePlansSnapshot: (key: string, plans: AgentPlan[]) => void
  upsertRun: (key: string, run: AgentRun) => void
  upsertPlan: (key: string, plan: AgentPlan) => void
  clearAll: () => void
}

export function runBucketKey(projectId: string, topicId: string): string {
  return `${projectId}:${topicId}`
}

function shouldAcceptRun(existing: AgentRun | undefined, incoming: AgentRun): boolean {
  if (!existing) return true
  const existingActive = isRunActive(existing.status)
  const incomingActive = isRunActive(incoming.status)

  if (!existingActive && incomingActive) {
    return false
  }
  if (existingActive && !incomingActive) {
    return true
  }
  if (incoming.revision > existing.revision) {
    return true
  }
  if (incoming.revision < existing.revision) {
    return false
  }
  return true
}

function mergeRunRecord(existing: AgentRun | undefined, incoming: AgentRun): AgentRun {
  if (!existing) return incoming
  if (!shouldAcceptRun(existing, incoming)) return existing
  if (!isRunActive(incoming.status) && incoming.steps.length === 0 && existing.steps.length > 0) {
    return { ...incoming, steps: existing.steps }
  }
  return incoming
}

function mergeRunsMap(
  existingRuns: Record<string, AgentRun>,
  incomingRuns: AgentRun[],
): Record<string, AgentRun> {
  const nextRuns: Record<string, AgentRun> = { ...existingRuns }
  for (const run of incomingRuns) {
    nextRuns[run.runId] = mergeRunRecord(existingRuns[run.runId], run)
  }
  return nextRuns
}

function mergePlansMap(
  existingPlans: Record<string, AgentPlan>,
  incomingPlans: AgentPlan[],
): Record<string, AgentPlan> {
  const nextPlans: Record<string, AgentPlan> = { ...existingPlans }
  for (const plan of incomingPlans) {
    const existing = existingPlans[plan.agentId]
    if (!existing || plan.revision >= existing.revision) {
      nextPlans[plan.agentId] = plan
    }
  }
  return nextPlans
}

export const useAgentRunsStore = create<AgentRunsStoreState>((set) => ({
  buckets: {},

  setSnapshots: (key, runs, plans) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            runs: mergeRunsMap(existingBucket.runs, runs),
            plans: mergePlansMap(existingBucket.plans, plans),
          },
        },
      }
    }),

  mergeRunsSnapshot: (key, runs) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            ...existingBucket,
            runs: mergeRunsMap(existingBucket.runs, runs),
          },
        },
      }
    }),

  mergePlansSnapshot: (key, plans) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            ...existingBucket,
            plans: mergePlansMap(existingBucket.plans, plans),
          },
        },
      }
    }),

  upsertRun: (key, run) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      const existingRun = existingBucket.runs[run.runId]
      if (!shouldAcceptRun(existingRun, run)) {
        return state
      }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            ...existingBucket,
            runs: {
              ...existingBucket.runs,
              [run.runId]: mergeRunRecord(existingRun, run),
            },
          },
        },
      }
    }),

  upsertPlan: (key, plan) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      const existingPlan = existingBucket.plans[plan.agentId]
      if (existingPlan && existingPlan.revision > plan.revision) {
        return state
      }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            ...existingBucket,
            plans: { ...existingBucket.plans, [plan.agentId]: plan },
          },
        },
      }
    }),

  clearAll: () => set({ buckets: {} }),
}))
