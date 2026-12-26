import { ArrowUp, Paperclip, X } from 'lucide-react'
import {
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { toast } from 'sonner'
import {
  type ChatMember,
  type ChatMention,
  type ChatMessage,
  chatApi,
  generateClientMessageId,
  getMessagePreviewText,
  type SendMessagePayload,
} from '@/entities/chat'
import { type AgentRun, isRunActive, runBucketKey, useAgentRunsStore } from '@/entities/runs'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Tag } from '@/shared/ui'
import { RunStopBar } from './RunStopBar'

const MAX_TEXTAREA_HEIGHT = 180
const EMPTY_RUNS_RECORD: Record<string, AgentRun> = {}

function payloadFingerprint(text: string, mentions: ChatMention[], replyToId?: string): string {
  const mentionKey = mentions
    .map((m) => `${m.type}:${m.id}`)
    .sort()
    .join(',')
  return `${replyToId ?? ''}|${mentionKey}|${text}`
}

export interface MessageComposerProps {
  projectId: string
  conversationId: string
  kind: 'topic' | 'dm'
  members: ChatMember[]
  archived: boolean
  sending: boolean
  replyTo: ChatMessage | null
  onClearReply: () => void
  onSend: (payload: SendMessagePayload) => Promise<unknown>
  onAfterSend?: () => void
  selectedRunId?: string | null
  currentUserId?: string | null
  isProjectAdmin?: boolean
  stoppingRunIds: ReadonlySet<string>
  onSelectRun: (run: AgentRun) => void
  onStopRun: (run: AgentRun) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
}

export function MessageComposer({
  projectId,
  conversationId,
  kind,
  members,
  archived,
  sending,
  replyTo,
  onClearReply,
  onSend,
  onAfterSend,
  selectedRunId,
  currentUserId,
  isProjectAdmin,
  stoppingRunIds,
  onSelectRun,
  onStopRun,
  textareaRef,
}: MessageComposerProps) {
  const [draft, setDraft] = useState('')
  const [mentions, setMentions] = useState<ChatMention[]>([])
  const [mentionQuery, setMentionQuery] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const retryIdRef = useRef<{ fingerprint: string; clientMessageId: string } | null>(null)
  const composingRef = useRef(false)

  const mentionsEnabled = kind === 'topic'

  const runsRecord = useAgentRunsStore(
    (state) => state.buckets[runBucketKey(projectId, conversationId)]?.runs ?? EMPTY_RUNS_RECORD,
  )
  const activeRuns = useMemo(
    () =>
      Object.values(runsRecord)
        .filter((r) => isRunActive(r.status))
        .sort(
          (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
        ),
    [runsRecord],
  )

  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    const nextHeight = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)
    if (nextHeight > 0) {
      el.style.height = `${nextHeight}px`
    }
  }, [draft, textareaRef])

  const mentionCandidates = useMemo(() => {
    if (!mentionsEnabled || mentionQuery === null) return []
    const q = mentionQuery.toLowerCase()
    return members.filter((m) => m.displayName.toLowerCase().includes(q)).slice(0, 6)
  }, [mentionsEnabled, members, mentionQuery])

  function handleDraftChange(value: string) {
    setDraft(value)
    if (!mentionsEnabled) {
      setMentionQuery(null)
      return
    }
    const match = /@([^\s@]*)$/.exec(value)
    setMentionQuery(match ? (match[1] ?? '') : null)
  }

  function insertMention(member: ChatMember) {
    if (!mentionsEnabled) return
    const replaced = draft.replace(/@[^\s@]*$/, `@${member.displayName} `)
    setDraft(replaced)
    setMentionQuery(null)
    if (!mentions.some((m) => m.id === member.id && m.type === member.memberType)) {
      setMentions((prev) => [...prev, { type: member.memberType, id: member.id }])
    }
    textareaRef.current?.focus()
  }

  async function handleSend() {
    const text = draft.trim()
    if (!text || sending || archived) return

    const activeMentions = mentionsEnabled
      ? mentions.filter((m) => {
          const target = members.find((item) => item.id === m.id && item.memberType === m.type)
          return target ? text.includes(`@${target.displayName}`) : true
        })
      : []

    const fingerprint = payloadFingerprint(text, activeMentions, replyTo?.id)
    const clientMessageId =
      retryIdRef.current?.fingerprint === fingerprint
        ? retryIdRef.current.clientMessageId
        : generateClientMessageId()
    retryIdRef.current = { fingerprint, clientMessageId }

    setMentionQuery(null)

    try {
      await onSend({
        type: 'TEXT',
        content: { text },
        mentions: activeMentions.length > 0 ? activeMentions : undefined,
        replyToId: replyTo?.id,
        clientMessageId,
      })
      retryIdRef.current = null
      setDraft('')
      setMentions([])
      onClearReply()
      onAfterSend?.()
    } catch (err) {
      toast.error(getErrorMessage(err, '发送消息失败'))
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || archived) return
    setUploading(true)
    try {
      const uploaded = await chatApi.uploadAttachment(projectId, file)
      const isImage = file.type.startsWith('image/')
      await onSend({
        type: isImage ? 'IMAGE' : 'FILE',
        content: uploaded,
        replyToId: replyTo?.id,
        clientMessageId: generateClientMessageId(),
      })
      onClearReply()
      onAfterSend?.()
      toast.success(`已发送「${file.name}」`)
    } catch (err) {
      toast.error(getErrorMessage(err, '附件发送失败'))
    } finally {
      setUploading(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (composingRef.current || event.nativeEvent.isComposing || event.keyCode === 229) {
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      if (mentionsEnabled && mentionCandidates.length > 0 && mentionCandidates[0]) {
        event.preventDefault()
        insertMention(mentionCandidates[0])
        return
      }
      event.preventDefault()
      void handleSend()
    } else if (event.key === 'Escape' && mentionQuery !== null) {
      setMentionQuery(null)
    }
  }

  return (
    <div className="shrink-0 px-5 pb-4">
      <div className="mx-auto max-w-[840px]">
        <RunStopBar
          runs={activeRuns}
          selectedRunId={selectedRunId}
          currentUserId={currentUserId}
          isProjectAdmin={isProjectAdmin}
          stoppingRunIds={stoppingRunIds}
          onSelect={onSelectRun}
          onStop={onStopRun}
        />

        <div className="relative rounded-[14px] border border-line-strong bg-surface shadow-[var(--shadow-xs)] transition-shadow focus-within:border-mark focus-within:ring-3 focus-within:ring-mark-soft">
          {mentionsEnabled && mentionCandidates.length > 0 ? (
            <div
              role="listbox"
              aria-label="提及成员补全"
              className="absolute right-0 bottom-full left-0 mb-1.5 overflow-hidden rounded-[10px] border border-line bg-surface-elevated p-1 shadow-[var(--shadow-popover)]"
            >
              {mentionCandidates.map((member) => (
                <button
                  key={`${member.memberType}-${member.id}`}
                  type="button"
                  onClick={() => insertMention(member)}
                  className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] text-ink-700 hover:bg-mark-soft hover:text-mark-strong"
                >
                  <Avatar
                    name={member.displayName}
                    src={member.avatarUrl}
                    size="xs"
                    isAgent={member.memberType === 'AGENT'}
                  />
                  <span className="font-medium text-ink-900">{member.displayName}</span>
                  {member.memberType === 'AGENT' ? <Tag tone="mark">Agent</Tag> : null}
                </button>
              ))}
            </div>
          ) : null}

          {replyTo ? (
            <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2 text-[12px] text-ink-500">
              <span className="truncate">
                回复 <strong className="text-ink-900">{replyTo.senderName}</strong>：
                {getMessagePreviewText(replyTo)}
              </span>
              <button
                type="button"
                aria-label="取消回复"
                disabled={sending}
                onClick={onClearReply}
                className="text-ink-400 hover:text-ink-900 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <textarea
            ref={textareaRef}
            rows={2}
            disabled={archived || sending}
            value={draft}
            onChange={(e) => handleDraftChange(e.target.value)}
            onCompositionStart={() => {
              composingRef.current = true
            }}
            onCompositionEnd={() => {
              composingRef.current = false
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              archived ? '项目已归档' : kind === 'topic' ? '发消息，输入 @ 提及…' : '发私聊消息…'
            }
            className="max-h-[180px] min-h-[54px] w-full resize-none overflow-y-auto bg-transparent px-3.5 pt-3 pb-1 text-[14px] leading-[1.6] text-ink-900 placeholder:text-ink-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-70"
          />

          <div className="flex items-center justify-between px-2.5 pb-2.5">
            <div className="flex items-center gap-1">
              <input ref={fileRef} type="file" className="hidden" onChange={handleFileUpload} />
              <Button
                variant="ghost"
                size="sm"
                disabled={archived || uploading || sending}
                leadingIcon={<Paperclip className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileRef.current?.click()}
              >
                {uploading ? '上传中…' : '附件'}
              </Button>
            </div>

            <button
              type="button"
              aria-label="发送消息"
              disabled={archived || !draft.trim() || sending}
              onClick={() => void handleSend()}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-surface transition-opacity hover:opacity-90 disabled:bg-surface-sunken disabled:text-ink-300"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
