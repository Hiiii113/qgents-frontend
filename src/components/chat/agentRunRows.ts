import { isTerminalStatus, type AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'

/** 后端未给出实际活动文案时的默认占位，与 Spec #61 契约一致。 */
export const DEFAULT_WORK_ACTIVITY = '正在工作'
const STOPPING_ACTIVITY = '正在停止…'

export interface ChatEntry {
  key: string
  message: ChatMessage
  showDate: boolean
}

export interface AgentPlanTarget {
  agentId: string
  agentName: string
  agentAvatarUrl?: string | null
}

export interface WorkProgress {
  completed: number
  total: number
}

/** 输入框上方工作状态条的一行（每个活跃根运行占一行；子 Agent 不另占行）。 */
export interface WorkBarRun {
  run: AgentRun
  agentName: string
  summary: string
  progress: WorkProgress | null
  canStop: boolean
}

/** 成员列表中某个 Agent 在当前 Topic 的实时运行状态。 */
export interface AgentMemberRunState {
  status: 'RUNNING' | 'CANCELLING'
  activity: string
  canStop: boolean
}

/**
 * 根运行工作状态文案优先级（Spec #61）：
 * 1. CANCELLING -> "正在停止…"
 * 2. 本次运行采用了计划且有进行中步骤 -> currentPlanStep
 * 3. 否则 -> activity || "正在工作"
 */
export function workSummary(run: AgentRun): string {
  if (run.status === 'CANCELLING') return run.activity || STOPPING_ACTIVITY
  if (run.planAdopted && run.currentPlanStep) return run.currentPlanStep
  return run.activity || DEFAULT_WORK_ACTIVITY
}

/** 仅在本次运行采用了非空计划时展示进度（已完成数 / 总数）。 */
export function workProgress(run: AgentRun): WorkProgress | null {
  if (!run.planAdopted || run.planTotalCount <= 0) return null
  return {
    completed: run.planCompletedCount,
    total: run.planTotalCount,
  }
}

/** 停止权限独立于可见性判定：优先用服务端 canCancel，否则按发起人或项目管理员判定。 */
export function canStopRun(
  run: AgentRun,
  currentUserId?: string | null,
  isProjectAdmin?: boolean,
): boolean {
  if (typeof run.canCancel === 'boolean') return run.canCancel
  return Boolean((currentUserId && run.createdBy === currentUserId) || isProjectAdmin)
}

/** 构造输入框上方工作状态条条目：对会话全员可见，停止权限逐条独立判定。 */
export function buildWorkBarRuns(
  runs: AgentRun[],
  options: {
    currentUserId?: string | null
    isProjectAdmin?: boolean
    agentNames?: Map<string, string>
  } = {},
): WorkBarRun[] {
  const result: WorkBarRun[] = []
  for (const run of runs) {
    if (isTerminalStatus(run.status)) continue
    result.push({
      run,
      agentName: run.agentName || options.agentNames?.get(run.agentId) || 'Agent',
      summary: workSummary(run),
      progress: workProgress(run),
      canStop: canStopRun(run, options.currentUserId, options.isProjectAdmin),
    })
  }
  return result
}

/** 汇总当前会话中仍在运行的 Agent 状态，供成员侧栏展示与操作使用。 */
export function agentRunStates(
  runs: AgentRun[], currentUserId?: string, isProjectAdmin = false,
): Map<string, AgentMemberRunState> {
  const states = new Map<string, AgentMemberRunState>()
  for (const run of runs) {
    if (isTerminalStatus(run.status)) continue
    const cancelling = run.status === 'CANCELLING'
    const previous = states.get(run.agentId)
    if (!previous || cancelling) {
      states.set(run.agentId, {
        status: cancelling ? 'CANCELLING' : 'RUNNING',
        activity: workSummary(run),
        canStop: !cancelling && canStopRun(run, currentUserId, isProjectAdmin),
      })
    }
  }
  return states
}

const CONTEXT_MENU_MARGIN = 8
const FALLBACK_CONTEXT_MENU_WIDTH = 180
const FALLBACK_CONTEXT_MENU_HEIGHT = 76

/** 根据菜单实际尺寸避开视口边缘，避免右侧栏内右键时菜单被截断。 */
export function clampContextMenuPosition(
  anchorX: number,
  anchorY: number,
  menuWidth: number,
  menuHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): { left: number; top: number } {
  const width = menuWidth > 0 ? menuWidth : FALLBACK_CONTEXT_MENU_WIDTH
  const height = menuHeight > 0 ? menuHeight : FALLBACK_CONTEXT_MENU_HEIGHT
  const maxLeft = Math.max(CONTEXT_MENU_MARGIN, viewportWidth - width - CONTEXT_MENU_MARGIN)
  const maxTop = Math.max(CONTEXT_MENU_MARGIN, viewportHeight - height - CONTEXT_MENU_MARGIN)
  const left =
    anchorX + width > viewportWidth - CONTEXT_MENU_MARGIN
      ? Math.max(CONTEXT_MENU_MARGIN, Math.min(anchorX - width, maxLeft))
      : Math.max(CONTEXT_MENU_MARGIN, anchorX)
  const top =
    anchorY + height > viewportHeight - CONTEXT_MENU_MARGIN
      ? Math.max(CONTEXT_MENU_MARGIN, Math.min(anchorY - height, maxTop))
      : Math.max(CONTEXT_MENU_MARGIN, anchorY)
  return { left, top }
}

/** 整条消息列表：只输出已落库的正式消息，过渡正文与运行状态不进入消息流。 */
export function buildChatEntries(messages: ChatMessage[]): ChatEntry[] {
  return messages.map((message, index) => {
    const previous = index > 0 ? new Date(messages[index - 1].createdAt) : null
    const date = new Date(message.createdAt)
    return {
      key: message.id,
      message,
      showDate: !Number.isNaN(date.getTime()) && date.toDateString() !== previous?.toDateString(),
    }
  })
}
