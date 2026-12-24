import { z } from 'zod'
import { create } from 'zustand'
import type { RealtimeEvent } from '@/shared/api/ws'
import {
  type RunConversationType,
  type RunStatus,
  type RunView,
  runConversationTypeSchema,
  runStatusSchema,
  type ToolCallView,
} from './schemas'

export type LiveRunToolStatus = 'running' | 'done'

export interface LiveRunToolState {
  callId: string
  toolName: string
  arguments: string
  output?: string
  status: LiveRunToolStatus
  isError: boolean
  durationMs?: number
}

export interface LiveRunState {
  runId: string
  projectId: string
  conversationType: RunConversationType
  conversationId: string
  triggerMessageId?: string
  agentId: string
  startedAt: string
  status: RunStatus
  reasoningContent: string
  content: string
  replyMessageId?: string
  replyDelivered: boolean
  errorMessage?: string
  tools: LiveRunToolState[]
}

export interface TriggeredRunInput {
  runId: string
  agentId: string
}

export interface RegisterTriggeredRunsInput {
  projectId: string
  conversationType: RunConversationType
  conversationId: string
  triggerMessageId?: string
  runs: readonly TriggeredRunInput[]
}

interface RunStreamState {
  runs: Record<string, LiveRunState>
  registerTriggeredRuns: (input: RegisterTriggeredRunsInput) => void
  handleRunEvent: (event: RealtimeEvent) => void
  hydrateFromRunViews: (views: readonly RunView[]) => void
  markRunTerminal: (view: RunView) => void
  markReplyDelivered: (conversationId: string, agentId: string) => void
  removeRun: (runId: string) => void
  reset: () => void
}

const runBasePayloadSchema = z.object({
  run_id: z.string().min(1),
  agent_id: z.string().optional(),
})

const runStartedPayloadSchema = runBasePayloadSchema.extend({
  status: z.string().optional(),
})

const runDeltaPayloadSchema = runBasePayloadSchema.extend({
  content: z.string().optional(),
  reasoning_content: z.string().optional(),
})

const runToolStartPayloadSchema = runBasePayloadSchema.extend({
  call_id: z.string().min(1),
  tool_name: z.string().min(1),
  arguments: z.string().optional(),
})

const runToolFinishPayloadSchema = runBasePayloadSchema.extend({
  call_id: z.string().min(1),
  tool_name: z.string().optional(),
  is_error: z.boolean().optional(),
  duration_ms: z.number().optional(),
  output: z.string().optional(),
})

const runTerminalPayloadSchema = runBasePayloadSchema.extend({
  status: z.string().optional(),
  reply_message_id: z.string().optional(),
  final_content: z.string().optional(),
  error_message: z.string().optional(),
})

const RUN_EVENT_TYPES = new Set([
  'run.started',
  'run.delta',
  'run.tool_start',
  'run.tool_finish',
  'run.completed',
  'run.failed',
  'run.canceled',
])

const TERMINAL_RUN_STATUSES = new Set<RunStatus>(['completed', 'failed', 'canceled'])

export function isTerminalRunStatus(status: RunStatus): boolean {
  return TERMINAL_RUN_STATUSES.has(status)
}

function parsePayloadRecord(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function parseTerminalStatus(value: string | undefined): RunStatus | undefined {
  if (!value) return undefined
  const parsed = runStatusSchema.safeParse(value)
  if (!parsed.success || !isTerminalRunStatus(parsed.data)) return undefined
  return parsed.data
}

function resolveStartedAt(timestamp?: string): string {
  if (timestamp && !Number.isNaN(Date.parse(timestamp))) return timestamp
  return new Date().toISOString()
}

function createLiveRun(partial: Partial<LiveRunState> & { runId: string }): LiveRunState {
  return {
    runId: partial.runId,
    projectId: partial.projectId ?? '',
    conversationType: partial.conversationType ?? 'topic',
    conversationId: partial.conversationId ?? '',
    triggerMessageId: partial.triggerMessageId,
    agentId: partial.agentId ?? '',
    startedAt: partial.startedAt ?? resolveStartedAt(),
    status: partial.status ?? 'running',
    reasoningContent: partial.reasoningContent ?? '',
    content: partial.content ?? '',
    replyMessageId: partial.replyMessageId,
    replyDelivered: partial.replyDelivered ?? false,
    errorMessage: partial.errorMessage,
    tools: partial.tools ?? [],
  }
}

function finalizeTerminalTools(
  tools: readonly LiveRunToolState[],
  status: RunStatus,
): LiveRunToolState[] {
  if (tools.length === 0) return []
  const isErrored = status !== 'completed'
  return tools.map((tool) =>
    tool.status === 'running'
      ? {
          ...tool,
          status: 'done',
          isError: isErrored ? true : tool.isError,
        }
      : tool,
  )
}

function liveToolFromView(tool: ToolCallView): LiveRunToolState {
  const live: LiveRunToolState = {
    callId: tool.call_id,
    toolName: tool.tool_name,
    arguments: tool.arguments,
    status: 'done',
    isError: tool.is_error,
    durationMs: tool.duration_ms,
  }
  if (tool.output) live.output = tool.output
  return live
}

function liveRunFromView(view: RunView): LiveRunState {
  return createLiveRun({
    runId: view.id,
    projectId: view.project_id,
    conversationType: view.conversation_type,
    conversationId: view.conversation_id,
    triggerMessageId: view.trigger_message_id || undefined,
    agentId: view.agent_id,
    startedAt: view.created_at,
    status: view.status,
    reasoningContent: view.reasoning_content ?? '',
    content: view.final_content ?? '',
    replyMessageId: view.reply_message_id || undefined,
    errorMessage: view.error_message || undefined,
    tools: view.tool_calls.map(liveToolFromView),
  })
}

function mergeToolLists(
  existingTools: readonly LiveRunToolState[],
  persistedTools: readonly LiveRunToolState[],
): LiveRunToolState[] {
  const persistedByCallId = new Map<string, LiveRunToolState>()
  for (const tool of persistedTools) persistedByCallId.set(tool.callId, tool)

  const merged: LiveRunToolState[] = []
  const seen = new Set<string>()
  for (const liveTool of existingTools) {
    seen.add(liveTool.callId)
    const persisted = persistedByCallId.get(liveTool.callId)
    if (!persisted) {
      merged.push(liveTool)
      continue
    }
    const tool: LiveRunToolState = {
      callId: liveTool.callId,
      toolName: persisted.toolName || liveTool.toolName,
      arguments: persisted.arguments || liveTool.arguments,
      status: 'done',
      isError: persisted.isError || liveTool.isError,
      durationMs: persisted.durationMs ?? liveTool.durationMs,
    }
    const output = persisted.output ?? liveTool.output
    if (output !== undefined) tool.output = output
    merged.push(tool)
  }
  for (const persisted of persistedTools) {
    if (!seen.has(persisted.callId)) merged.push(persisted)
  }
  return merged
}

function mergeRunView(existing: LiveRunState | undefined, view: RunView): LiveRunState {
  const incoming = liveRunFromView(view)
  if (!existing) return incoming

  const incomingTerminal = isTerminalRunStatus(incoming.status)
  const existingTerminal = isTerminalRunStatus(existing.status)
  const triggerMessageId = incoming.triggerMessageId ?? existing.triggerMessageId

  if (incomingTerminal) {
    const mergedTools =
      incoming.tools.length > 0 ? mergeToolLists(existing.tools, incoming.tools) : existing.tools
    return {
      ...incoming,
      triggerMessageId,
      reasoningContent: incoming.reasoningContent || existing.reasoningContent,
      content: incoming.content || existing.content,
      replyMessageId: incoming.replyMessageId ?? existing.replyMessageId,
      errorMessage: incoming.errorMessage ?? existing.errorMessage,
      tools: finalizeTerminalTools(mergedTools, incoming.status),
    }
  }

  return {
    ...existing,
    projectId: incoming.projectId || existing.projectId,
    conversationType: incoming.conversationType,
    conversationId: incoming.conversationId || existing.conversationId,
    triggerMessageId,
    agentId: incoming.agentId || existing.agentId,
    status: existingTerminal ? existing.status : incoming.status,
    reasoningContent: existing.reasoningContent || incoming.reasoningContent,
    content: existing.content || incoming.content,
    replyMessageId: existing.replyMessageId ?? incoming.replyMessageId,
    errorMessage: existing.errorMessage ?? incoming.errorMessage,
    tools: mergeToolLists(existing.tools, incoming.tools),
  }
}

export const useRunStreamStore = create<RunStreamState>((set, get) => ({
  runs: {},

  registerTriggeredRuns: (input) => {
    if (input.runs.length === 0) return
    set((state) => {
      const runs = { ...state.runs }
      for (const item of input.runs) {
        if (!item.runId) continue
        const existing = runs[item.runId]
        if (existing) {
          runs[item.runId] = {
            ...existing,
            projectId: input.projectId || existing.projectId,
            conversationType: input.conversationType,
            conversationId: input.conversationId || existing.conversationId,
            triggerMessageId: input.triggerMessageId ?? existing.triggerMessageId,
            agentId: item.agentId || existing.agentId,
          }
          continue
        }
        runs[item.runId] = createLiveRun({
          runId: item.runId,
          projectId: input.projectId,
          conversationType: input.conversationType,
          conversationId: input.conversationId,
          triggerMessageId: input.triggerMessageId || undefined,
          agentId: item.agentId,
          status: 'running',
        })
      }
      return { runs }
    })
  },

  handleRunEvent: (event) => {
    if (!RUN_EVENT_TYPES.has(event.type)) return
    const payloadInput = parsePayloadRecord(event.payload)
    if (!payloadInput || typeof payloadInput !== 'object') return

    const parsedConversationType = runConversationTypeSchema.safeParse(event.conversation_type)
    const eventConversationType = parsedConversationType.success
      ? parsedConversationType.data
      : undefined

    if (event.type === 'run.started') {
      const parsed = runStartedPayloadSchema.safeParse(payloadInput)
      if (!parsed.success) return
      applyRunUpdate(set, get, parsed.data.run_id, event, eventConversationType, (existing) => {
        const base =
          existing ??
          createLiveRun({
            runId: parsed.data.run_id,
            projectId: event.project_id ?? '',
            conversationType: eventConversationType ?? 'topic',
            conversationId: event.conversation_id ?? '',
            agentId: parsed.data.agent_id ?? '',
            startedAt: resolveStartedAt(event.timestamp),
          })
        return {
          ...base,
          agentId: parsed.data.agent_id || base.agentId,
          status: isTerminalRunStatus(base.status) ? base.status : 'running',
        }
      })
      return
    }

    if (event.type === 'run.delta') {
      const parsed = runDeltaPayloadSchema.safeParse(payloadInput)
      if (!parsed.success) return
      applyRunUpdate(set, get, parsed.data.run_id, event, eventConversationType, (existing) => {
        const base =
          existing ??
          createLiveRun({
            runId: parsed.data.run_id,
            projectId: event.project_id ?? '',
            conversationType: eventConversationType ?? 'topic',
            conversationId: event.conversation_id ?? '',
            agentId: parsed.data.agent_id ?? '',
          })
        if (isTerminalRunStatus(base.status)) return base
        return {
          ...base,
          agentId: parsed.data.agent_id || base.agentId,
          content: base.content + (parsed.data.content ?? ''),
          reasoningContent: base.reasoningContent + (parsed.data.reasoning_content ?? ''),
        }
      })
      return
    }

    if (event.type === 'run.tool_start') {
      const parsed = runToolStartPayloadSchema.safeParse(payloadInput)
      if (!parsed.success) return
      applyRunUpdate(set, get, parsed.data.run_id, event, eventConversationType, (existing) => {
        const base =
          existing ??
          createLiveRun({
            runId: parsed.data.run_id,
            projectId: event.project_id ?? '',
            conversationType: eventConversationType ?? 'topic',
            conversationId: event.conversation_id ?? '',
            agentId: parsed.data.agent_id ?? '',
          })
        const tools = [...base.tools]
        const index = tools.findIndex((tool) => tool.callId === parsed.data.call_id)
        if (index >= 0) {
          const current = tools[index]
          if (current) {
            if (current.status === 'done') {
              tools[index] = {
                ...current,
                toolName: current.toolName || parsed.data.tool_name,
                arguments: current.arguments || (parsed.data.arguments ?? ''),
                status: 'done',
              }
            } else {
              tools[index] = {
                ...current,
                toolName: parsed.data.tool_name || current.toolName,
                arguments: parsed.data.arguments ?? current.arguments,
                status: 'running',
              }
            }
          }
        } else {
          tools.push({
            callId: parsed.data.call_id,
            toolName: parsed.data.tool_name,
            arguments: parsed.data.arguments ?? '',
            status: 'running',
            isError: false,
          })
        }
        return {
          ...base,
          agentId: parsed.data.agent_id || base.agentId,
          tools,
        }
      })
      return
    }

    if (event.type === 'run.tool_finish') {
      const parsed = runToolFinishPayloadSchema.safeParse(payloadInput)
      if (!parsed.success) return
      applyRunUpdate(set, get, parsed.data.run_id, event, eventConversationType, (existing) => {
        const base =
          existing ??
          createLiveRun({
            runId: parsed.data.run_id,
            projectId: event.project_id ?? '',
            conversationType: eventConversationType ?? 'topic',
            conversationId: event.conversation_id ?? '',
            agentId: parsed.data.agent_id ?? '',
          })
        const tools = [...base.tools]
        const index = tools.findIndex((tool) => tool.callId === parsed.data.call_id)
        const current = index >= 0 ? tools[index] : undefined
        const finished: LiveRunToolState = {
          callId: parsed.data.call_id,
          toolName: parsed.data.tool_name || current?.toolName || '',
          arguments: current?.arguments ?? '',
          status: 'done',
          isError: parsed.data.is_error ?? false,
          durationMs: parsed.data.duration_ms ?? current?.durationMs,
        }
        const output = parsed.data.output ?? current?.output
        if (output !== undefined) finished.output = output
        if (index >= 0) tools[index] = finished
        else tools.push(finished)
        return {
          ...base,
          agentId: parsed.data.agent_id || base.agentId,
          tools,
        }
      })
      return
    }

    const parsed = runTerminalPayloadSchema.safeParse(payloadInput)
    if (!parsed.success) return
    applyRunUpdate(set, get, parsed.data.run_id, event, eventConversationType, (existing) => {
      const base =
        existing ??
        createLiveRun({
          runId: parsed.data.run_id,
          projectId: event.project_id ?? '',
          conversationType: eventConversationType ?? 'topic',
          conversationId: event.conversation_id ?? '',
          agentId: parsed.data.agent_id ?? '',
        })
      const fallbackStatus: RunStatus =
        event.type === 'run.completed'
          ? 'completed'
          : event.type === 'run.failed'
            ? 'failed'
            : 'canceled'
      const status = parseTerminalStatus(parsed.data.status) ?? fallbackStatus
      const next: LiveRunState = {
        ...base,
        agentId: parsed.data.agent_id || base.agentId,
        status,
        tools: finalizeTerminalTools(base.tools, status),
      }
      if (parsed.data.reply_message_id !== undefined && parsed.data.reply_message_id !== '') {
        next.replyMessageId = parsed.data.reply_message_id
      }
      if (parsed.data.final_content !== undefined) {
        next.content = parsed.data.final_content
      }
      if (parsed.data.error_message !== undefined) {
        next.errorMessage = parsed.data.error_message
      }
      return next
    })
  },

  hydrateFromRunViews: (views) => {
    if (views.length === 0) return
    set((state) => {
      let runs: Record<string, LiveRunState> | null = null
      for (const view of views) {
        const existing = state.runs[view.id]
        if (!existing) continue
        if (!runs) runs = { ...state.runs }
        if (isTerminalRunStatus(view.status)) {
          delete runs[view.id]
          continue
        }
        runs[view.id] = mergeRunView(existing, view)
      }
      return runs ? { runs } : state
    })
  },

  markRunTerminal: (view) => {
    set((state) => ({
      runs: {
        ...state.runs,
        [view.id]: mergeRunView(state.runs[view.id], view),
      },
    }))
  },

  markReplyDelivered: (conversationId, agentId) => {
    set((state) => {
      let runs: Record<string, LiveRunState> | null = null
      for (const run of Object.values(state.runs)) {
        if (
          run.conversationId === conversationId &&
          run.agentId === agentId &&
          run.status === 'running' &&
          !run.replyDelivered
        ) {
          if (!runs) runs = { ...state.runs }
          runs[run.runId] = { ...run, replyDelivered: true }
        }
      }
      return runs ? { runs } : state
    })
  },

  removeRun: (runId) => {
    set((state) => {
      if (!(runId in state.runs)) return state
      const runs = { ...state.runs }
      delete runs[runId]
      return { runs }
    })
  },

  reset: () => {
    set({ runs: {} })
  },
}))

type StoreSet = (
  partial: Partial<RunStreamState> | ((state: RunStreamState) => Partial<RunStreamState>),
) => void

function applyRunUpdate(
  set: StoreSet,
  get: () => RunStreamState,
  runId: string,
  event: RealtimeEvent,
  eventConversationType: RunConversationType | undefined,
  updater: (existing: LiveRunState | undefined) => LiveRunState,
): void {
  const existing = get().runs[runId]
  const next = updater(existing)
  const nextWithMeta: LiveRunState = {
    ...next,
    projectId: next.projectId || event.project_id || '',
    conversationType: eventConversationType ?? next.conversationType,
    conversationId: next.conversationId || event.conversation_id || '',
  }
  set((state) => ({
    runs: {
      ...state.runs,
      [runId]: nextWithMeta,
    },
  }))
}
