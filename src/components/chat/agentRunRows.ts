import { isTerminalStatus, rootRunIdFromReply, type AgentRun } from '@/features/agent-runs'
import type { ChatMessage } from '@/types/chat'

/** 后端未给出状态文案时的默认占位，与后端默认映射一致。 */
export const DEFAULT_ACTIVITY = '正在思考…'
const STOPPING_ACTIVITY = '正在停止…'

/**
 * 一个根运行和它派生出的子运行。聊天里按根运行成组：
 * 整组共用同一行动态状态，不再为每个 Agent 叠一张卡。
 */
export interface RunGroup {
  rootRunId: string
  /** 根运行的触发消息：停止按钮与“进行中行”的插入位置都按它定位。 */
  triggerMessageId: string
  /** 根运行在前，子运行按 runId 升序。 */
  runs: AgentRun[]
}

export type ChatEntry =
  | { key: string; kind: 'message'; message: ChatMessage; showDate: boolean }
  | { key: string; kind: 'run'; group: RunGroup; showDate: boolean }

function runIdOrder(runId: string): number {
  const value = Number(runId)
  return Number.isFinite(value) ? value : Number.POSITIVE_INFINITY
}

function compareRuns(left: AgentRun, right: AgentRun): number {
  // 根运行永远排第一：它带着唯一的停止按钮，也是最终消息的落点。
  const depth = Number(Boolean(left.parentRunId)) - Number(Boolean(right.parentRunId))
  if (depth !== 0) return depth
  const a = runIdOrder(left.runId)
  const b = runIdOrder(right.runId)
  return a === b ? left.runId.localeCompare(right.runId) : a - b
}

/** 按 rootRunId 归组：多个 Agent 同时运行时各自成组，互不影响交接。 */
export function groupRunsByRoot(runs: AgentRun[]): Map<string, RunGroup> {
  const groups = new Map<string, RunGroup>()
  for (const run of runs) {
    const group = groups.get(run.rootRunId)
    if (group) {
      group.runs.push(run)
      continue
    }
    groups.set(run.rootRunId, {
      rootRunId: run.rootRunId,
      triggerMessageId: run.triggerMessageId,
      runs: [run],
    })
  }
  for (const group of groups.values()) {
    group.runs.sort(compareRuns)
    group.triggerMessageId = group.runs[0]?.triggerMessageId ?? group.triggerMessageId
  }
  return groups
}

/** 已经落了最终消息的根运行：不再另起进行中行。 */
export function repliedRootRunIds(messages: ChatMessage[]): Set<string> {
  const ids = new Set<string>()
  for (const message of messages) {
    const rootRunId = rootRunIdFromReply(message.clientMessageId)
    if (rootRunId) ids.add(rootRunId)
  }
  return ids
}

/**
 * 当前轮正文：工具开始前的过渡文字已由后端 clearText 作废，剩下的就是最终正文。
 * round=0 是数据库终态快照的占位值，此时退回最后一轮分段。
 */
function lastRoundText(run: AgentRun): string {
  if (!run.segments.length) return ''
  let round = run.round
  if (round <= 0) {
    round = run.segments[0].round
    for (const segment of run.segments) if (segment.round > round) round = segment.round
  }
  const text = run.segments
    .filter((segment) => segment.round === round)
    .map((segment) => segment.text)
    .join('')
  return text.trim() ? text : ''
}

/**
 * 流式正文：新一轮开始时当前轮还没有正文，旧轮文字不会再冒充最终正文。
 * 优先还在跑且已有正文的运行；子 Agent 还没吐字时不盖掉根运行已经流出的正文。
 */
export function streamingText(group: RunGroup): string {
  const reversed = [...group.runs].reverse()
  for (const run of reversed) {
    if (isTerminalStatus(run.status)) continue
    const text = lastRoundText(run)
    if (text) return text
  }
  for (const run of reversed) {
    const text = lastRoundText(run)
    if (text) return text
  }
  return ''
}

/**
 * 整组共用的动态状态：正在停止优先，其次活跃运行里最新的非默认文案，
 * 最后回落到最新活跃运行的文案或默认“正在思考…”。全部结束时返回 null。
 */
export function groupActivity(group: RunGroup): string | null {
  const active = group.runs.filter((run) => !isTerminalStatus(run.status))
  if (!active.length) return null
  const stopping = active.find((run) => run.status === 'CANCELLING')
  if (stopping) return stopping.activity || STOPPING_ACTIVITY
  const specific = [...active]
    .reverse()
    .find((run) => run.activity && run.activity !== DEFAULT_ACTIVITY)
  if (specific?.activity) return specific.activity
  return active.at(-1)?.activity || DEFAULT_ACTIVITY
}

/** 输入坞停止条的一行：还在跑的根运行、它的触发消息和托管它的 Agent 名字。 */
export interface StoppableRun {
  group: RunGroup
  trigger: ChatMessage
  agentName: string
}

/** 成员列表中某个 Agent 在当前 Topic 的实时运行状态。 */
export interface AgentMemberRunState {
  status: 'RUNNING' | 'CANCELLING'
  activity: string
}

/**
 * 汇总当前 Topic 中仍在运行的 Agent 状态，供成员侧栏展示与右键停止使用。
 * 已落最终消息的根运行视为已结束，不再显示为运行中。
 */
export function agentRunStates(
  messages: ChatMessage[],
  groups: Map<string, RunGroup>,
): Map<string, AgentMemberRunState> {
  const replied = repliedRootRunIds(messages)
  const states = new Map<string, AgentMemberRunState>()
  for (const group of groups.values()) {
    if (replied.has(group.rootRunId)) continue
    const active = group.runs.filter((run) => !isTerminalStatus(run.status))
    if (!active.length) continue
    const agentId = group.runs[0]?.agentId
    if (!agentId) continue
    const cancelling = active.some((run) => run.status === 'CANCELLING')
    const activity = groupActivity(group) ?? (cancelling ? STOPPING_ACTIVITY : DEFAULT_ACTIVITY)
    const previous = states.get(agentId)
    if (!previous || cancelling) {
      states.set(agentId, {
        status: cancelling ? 'CANCELLING' : 'RUNNING',
        activity,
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

/**
 * 停止条要列出的运行：还在跑、最终消息还没落库、且当前用户有权停止。
 * 与「进行中行」用的是同一套判定，保证按钮出现时对话里确实有一轮在跑。
 */
export function stoppableRuns(
  messages: ChatMessage[],
  groups: Map<string, RunGroup>,
  canStop?: (item: ChatMessage) => boolean,
  agentNames?: Map<string, string>,
): StoppableRun[] {
  const byId = new Map(messages.map((message) => [message.id, message]))
  const replied = repliedRootRunIds(messages)
  const result: StoppableRun[] = []
  for (const group of groups.values()) {
    if (replied.has(group.rootRunId)) continue
    if (!group.runs.some((run) => !isTerminalStatus(run.status))) continue
    const trigger = byId.get(group.triggerMessageId)
    if (!trigger) continue
    if (canStop && !canStop(trigger)) continue
    result.push({ group, trigger, agentName: agentNames?.get(group.runs[0].agentId) ?? 'Agent' })
  }
  return result
}

/**
 * 渲染条目：普通消息按顺序排；没有最终消息、且触发消息在场的根运行
 * 以 `run:<rootRunId>` 紧跟触发消息插入，所以多个 Agent 各自待在自己的触发消息下方，
 * 单 Agent / 私聊时它就在列表末尾，交接时位置不动。
 */
export function buildChatEntries(
  messages: ChatMessage[],
  groups: Map<string, RunGroup>,
): ChatEntry[] {
  const replied = repliedRootRunIds(messages)
  const pending = new Map<string, RunGroup[]>()
  const visible = new Set(messages.map((message) => message.id))
  for (const group of groups.values()) {
    if (replied.has(group.rootRunId)) continue
    if (!visible.has(group.triggerMessageId)) continue
    const bucket = pending.get(group.triggerMessageId)
    if (bucket) bucket.push(group)
    else pending.set(group.triggerMessageId, [group])
  }
  for (const bucket of pending.values()) {
    bucket.sort((left, right) => {
      const a = runIdOrder(left.rootRunId)
      const b = runIdOrder(right.rootRunId)
      return a === b ? left.rootRunId.localeCompare(right.rootRunId) : a - b
    })
  }

  const entries: ChatEntry[] = []
  messages.forEach((message, index) => {
    const previous = index > 0 ? new Date(messages[index - 1].createdAt) : null
    const date = new Date(message.createdAt)
    entries.push({
      key: message.id,
      kind: 'message',
      message,
      showDate: !Number.isNaN(date.getTime()) && date.toDateString() !== previous?.toDateString(),
    })
    for (const group of pending.get(message.id) ?? []) {
      entries.push({ key: `run:${group.rootRunId}`, kind: 'run', group, showDate: false })
    }
  })
  return entries
}
