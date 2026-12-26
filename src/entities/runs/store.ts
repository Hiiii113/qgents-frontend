import { create } from 'zustand'
import type { AgentPlan, AgentRun } from './schemas'

interface ConversationRunBucket {
  runs: Record<string, AgentRun>
  plans: Record<string, AgentPlan>
}

interface AgentRunsStoreState {
  buckets: Record<string, ConversationRunBucket>
  setSnapshots: (key: string, runs: AgentRun[], plans: AgentPlan[]) => void
  upsertRun: (key: string, run: AgentRun) => void
  upsertPlan: (key: string, plan: AgentPlan) => void
  clearAll: () => void
}

export function runBucketKey(projectId: string, topicId: string): string {
  return `${projectId}:${topicId}`
}

export const useAgentRunsStore = create<AgentRunsStoreState>((set) => ({
  buckets: {},

  setSnapshots: (key, runs, plans) =>
    set((state) => {
      const nextRuns: Record<string, AgentRun> = {}
      for (const run of runs) nextRuns[run.runId] = run
      const nextPlans: Record<string, AgentPlan> = {}
      for (const plan of plans) nextPlans[plan.agentId] = plan
      return {
        buckets: {
          ...state.buckets,
          [key]: { runs: nextRuns, plans: nextPlans },
        },
      }
    }),

  upsertRun: (key, run) =>
    set((state) => {
      const existingBucket = state.buckets[key] ?? { runs: {}, plans: {} }
      const existingRun = existingBucket.runs[run.runId]
      if (existingRun && existingRun.revision > run.revision) {
        return state
      }
      return {
        buckets: {
          ...state.buckets,
          [key]: {
            ...existingBucket,
            runs: { ...existingBucket.runs, [run.runId]: run },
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
