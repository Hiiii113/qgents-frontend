import { Bot, LoaderCircle, Reply, SendHorizontal, X } from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import {
  type ConversationType,
  generateClientMessageId,
  type Message,
  useSendMessageMutation,
} from '@/entities/chat'
import { useRunStreamStore } from '@/entities/runs'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { getSessionEpoch } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { Avatar } from '@/shared/ui'
import type { DirectoryAgent, DirectoryMember } from './identity'
import { resolveSender } from './identity'

interface MentionTrigger {
  start: number
  end: number
  query: string
}

interface MentionOption {
  key: string
  kind: 'agent' | 'member'
  id: string
  name: string
  email?: string
}

interface SelectedMention {
  id: string
  name: string
}

interface MessageComposerProps {
  projectId: string
  conversationType: ConversationType
  conversationId: string
  currentUserId?: string
  isProjectAdmin: boolean
  isAgentDM: boolean
  members: readonly DirectoryMember[]
  agents: readonly DirectoryAgent[]
  replyTarget: Message | null
  onCancelReply: () => void
  onSent: () => void
}

const MENTION_PREFIX_SYMBOLS = new Set(['_', '.', '-', '+', '%', "'", '@'])

function isMentionWordChar(char: string): boolean {
  return /[\p{L}\p{N}\p{M}]/u.test(char)
}

function isMentionPrefixBlocked(char: string): boolean {
  return isMentionWordChar(char) || MENTION_PREFIX_SYMBOLS.has(char)
}

function isMentionSuffixBlocked(chars: readonly string[], pos: number): boolean {
  if (pos >= chars.length) return false
  const char = chars[pos]
  if (char === undefined) return false
  if (isMentionWordChar(char) || char === '_' || char === '-') return true
  if (char === '.') {
    const next = chars[pos + 1]
    if (next === undefined) return false
    return /[\p{L}\p{N}]/u.test(next)
  }
  return false
}

function containsExactMention(content: string, name: string): boolean {
  const trimmedName = name.trim()
  if (!content || !trimmedName) return false
  const contentChars = Array.from(content)
  const nameChars = Array.from(trimmedName)
  const foldedName = trimmedName.toLowerCase()
  for (let index = 0; index < contentChars.length; index += 1) {
    if (contentChars[index] !== '@') continue
    if (index > 0) {
      const prefix = contentChars[index - 1]
      if (prefix !== undefined && isMentionPrefixBlocked(prefix)) continue
    }
    const start = index + 1
    const end = start + nameChars.length
    if (end > contentChars.length) continue
    if (contentChars.slice(start, end).join('').toLowerCase() !== foldedName) continue
    if (isMentionSuffixBlocked(contentChars, end)) continue
    return true
  }
  return false
}

function findMentionTrigger(value: string, caret: number): MentionTrigger | null {
  const before = value.slice(0, caret)
  const match = /(?:^|\s)@([^\s@]*)$/.exec(before)
  if (!match) return null
  const query = match[1] ?? ''
  const start = caret - query.length - 1
  if (start < 0) return null
  return { start, end: caret, query }
}

export function MessageComposer({
  projectId,
  conversationType,
  conversationId,
  currentUserId,
  isProjectAdmin,
  isAgentDM,
  members,
  agents,
  replyTarget,
  onCancelReply,
  onSent,
}: MessageComposerProps) {
  const [content, setContent] = useState('')
  const [mentionTrigger, setMentionTrigger] = useState<MentionTrigger | null>(null)
  const [selectedMentions, setSelectedMentions] = useState<SelectedMention[]>([])
  const [adminConfirmed, setAdminConfirmed] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const pendingClientMessageIdRef = useRef<string | null>(null)
  const sendMutation = useSendMessageMutation(projectId, conversationType, conversationId)
  const replyTargetId = replyTarget?.id

  useEffect(() => {
    void replyTargetId
    pendingClientMessageIdRef.current = null
  }, [replyTargetId])

  const mentionOptions = useMemo<MentionOption[]>(
    () => [
      ...agents.map((agent) => ({
        key: `agent:${agent.id}`,
        kind: 'agent' as const,
        id: agent.id,
        name: agent.name,
      })),
      ...(conversationType === 'dm'
        ? []
        : members
            .filter((member) => member.user_id !== currentUserId)
            .map((member) => ({
              key: `member:${member.user_id}`,
              kind: 'member' as const,
              id: member.user_id,
              name: member.display_name,
              email: member.email,
            }))),
    ],
    [agents, members, currentUserId, conversationType],
  )

  const mentionQuery = mentionTrigger?.query.toLowerCase() ?? ''
  const filteredMentions = mentionTrigger
    ? mentionOptions
        .filter((option) => option.name.toLowerCase().includes(mentionQuery))
        .slice(0, 8)
    : []

  const hasAgentMention =
    conversationType === 'topic' &&
    agents.some((agent) => containsExactMention(content, agent.name))
  const showMemoryConfirm =
    isProjectAdmin && (conversationType === 'dm' ? isAgentDM : hasAgentMention)

  const replySender = replyTarget ? resolveSender(replyTarget, members, agents) : undefined

  function applyMention(option: MentionOption) {
    if (!mentionTrigger) return
    pendingClientMessageIdRef.current = null
    const inserted = `@${option.name} `
    const nextValue = `${content.slice(0, mentionTrigger.start)}${inserted}${content.slice(mentionTrigger.end)}`
    setContent(nextValue)
    if (option.kind === 'member') {
      setSelectedMentions((current) =>
        current.some((item) => item.id === option.id)
          ? current
          : [...current, { id: option.id, name: option.name }],
      )
    }
    setMentionTrigger(null)
    const nextCaret = mentionTrigger.start + inserted.length
    window.setTimeout(() => {
      const textarea = textareaRef.current
      if (!textarea) return
      textarea.focus()
      textarea.setSelectionRange(nextCaret, nextCaret)
    }, 0)
  }

  async function submitMessage() {
    const trimmed = content.trim()
    if (!trimmed || sendMutation.isPending) return
    const mentionedUserIds =
      conversationType === 'dm'
        ? []
        : selectedMentions
            .filter((mention) => containsExactMention(trimmed, mention.name))
            .map((mention) => mention.id)
    if (!pendingClientMessageIdRef.current) {
      pendingClientMessageIdRef.current = generateClientMessageId()
    }
    const initiatingEpoch = getSessionEpoch()
    try {
      const result = await sendMutation.mutateAsync({
        content: trimmed,
        client_message_id: pendingClientMessageIdRef.current,
        reply_to_id: replyTarget?.id,
        mentioned_user_ids: mentionedUserIds,
        admin_confirmed: showMemoryConfirm ? adminConfirmed : false,
      })
      const runIds = result.run_ids ?? []
      if (runIds.length > 0 && getSessionEpoch() === initiatingEpoch) {
        const agentIds = result.triggered_agent_ids
        useRunStreamStore.getState().registerTriggeredRuns({
          projectId,
          conversationType,
          conversationId,
          triggerMessageId: result.message.id,
          runs: runIds.map((runId, index) => ({
            runId,
            agentId: agentIds[index] ?? agentIds[0] ?? '',
          })),
        })
      }
      pendingClientMessageIdRef.current = null
      setContent('')
      setSelectedMentions([])
      setAdminConfirmed(false)
      setMentionTrigger(null)
      onSent()
    } catch {
      // The request error is rendered from mutation state below. Keep the pending
      // client_message_id so retrying the same draft stays idempotent.
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitMessage()
  }

  function handleTextareaChange(value: string, caret: number) {
    pendingClientMessageIdRef.current = null
    setContent(value)
    setMentionTrigger(findMentionTrigger(value, caret))
  }

  return (
    <div className="shrink-0 px-4 pb-4 pt-2 sm:px-6">
      <div className="relative mx-auto w-full max-w-[820px] rounded-[14px] border border-line bg-surface shadow-card transition-[border-color,box-shadow] duration-150 focus-within:border-mark-line focus-within:ring-[3px] focus-within:ring-mark-soft">
        {mentionTrigger && filteredMentions.length > 0 ? (
          <div
            role="listbox"
            aria-label="提及成员或 Agent"
            className="absolute bottom-full left-3 right-3 z-30 mb-2 max-h-[232px] overflow-y-auto rounded-[10px] border border-line bg-surface p-1.5 shadow-popover"
          >
            <p className="px-2 py-1 text-[11px] font-medium uppercase tracking-[0.1em] text-ink-400">
              提及成员或 Agent
            </p>
            {filteredMentions.map((option) => (
              <button
                key={option.key}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => applyMention(option)}
                className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13px] text-ink-700 transition-colors hover:bg-surface-soft hover:text-ink-900"
              >
                {option.kind === 'agent' ? (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-mark-line bg-mark-soft text-mark">
                    <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                ) : (
                  <Avatar name={option.name} email={option.email} size="xs" decorative />
                )}
                <span className="min-w-0 flex-1 truncate">{option.name}</span>
                <span className="shrink-0 text-[11px] text-ink-400">
                  {option.kind === 'agent' ? 'Agent' : '成员'}
                </span>
              </button>
            ))}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          {replyTarget ? (
            <div className="flex items-center gap-2 rounded-t-[13px] border-b border-line bg-surface-soft px-3.5 py-2">
              <Reply className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-ink-700">
                  回复 {replySender?.name ?? '消息'}
                </p>
                <p className="truncate text-[12px] text-ink-500">{replyTarget.content}</p>
              </div>
              <button
                type="button"
                onClick={onCancelReply}
                aria-label="取消回复"
                title="取消回复"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-ink-400 transition-colors hover:bg-surface-sunken hover:text-ink-900"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <textarea
            ref={textareaRef}
            value={content}
            rows={1}
            placeholder="发送消息..."
            aria-label="发送消息"
            onChange={(event) => {
              const target = event.target
              handleTextareaChange(target.value, target.selectionStart ?? target.value.length)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                if (event.nativeEvent.isComposing) return
                event.preventDefault()
                void submitMessage()
              }
            }}
            className="min-h-[48px] w-full resize-none border-0 bg-transparent px-3.5 pt-3 text-[15px] leading-[1.65] text-ink-900 placeholder:text-ink-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 pl-3.5 pt-1">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {showMemoryConfirm ? (
                <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[12px] text-ink-500">
                  <input
                    type="checkbox"
                    checked={adminConfirmed}
                    onChange={(event) => setAdminConfirmed(event.target.checked)}
                    className="h-3.5 w-3.5 accent-mark"
                  />
                  允许更新项目记忆
                </label>
              ) : (
                <span className="text-[11px] text-ink-400">Enter 发送 · Shift+Enter 换行</span>
              )}
            </div>

            <button
              type="submit"
              aria-label="发送"
              title="发送"
              disabled={!content.trim() || sendMutation.isPending}
              className={cn(
                'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-900 text-white shadow-xs transition-colors hover:bg-[#232429] disabled:cursor-not-allowed disabled:opacity-40',
              )}
            >
              {sendMutation.isPending ? (
                <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <SendHorizontal className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>

          {sendMutation.error ? (
            <p role="alert" className="px-3.5 pb-2.5 text-[12px] leading-snug text-danger">
              {getRequestErrorMessage(sendMutation.error)}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  )
}
