import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { App } from 'antd'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { chatApi } from '@/api/chat'
import { projectApi } from '@/api/project'
import { useAuth } from '@/context/AuthContext'
import { cancelAgentRun, useAgentRuns, type AgentRun } from '@/features/agent-runs'
import { subscribeRealtimeReconnect } from '@/realtime/realtimeClient'
import { formatApiError } from '@/utils/formatApiError'
import type { Page } from '@/types/api'
import {
  messageField,
  type ChatMember,
  type ChatTopic,
  type ChatMessage,
  type SendChatMessage,
} from '@/types/chat'
import type { InfiniteData } from '@tanstack/react-query'
import { chatKeys, mergeChatMessages, useChatMessages } from './useChatMessages'
import { ChatComposer, type ChatComposerHandle } from './ChatComposer'
import { ChatMessageList } from './ChatMessageList'
import {
  agentRunStates,
  buildWorkBarRuns,
  canStopRun,
  type AgentPlanTarget,
} from './agentRunRows'
import { AgentRunPanel } from './AgentRunPanel'
import { RunStopBar } from './RunStopBar'
import { TopicMembersDialog } from './TopicMembersDialog'
import { MembersPanel } from './MembersPanel'
import { Avatar, Button, Icon } from '@/components/ui'
import './chat.css'

const AttachmentPreviewLazy = lazy(async () => ({
  default: (await import('./AttachmentPreview')).AttachmentPreview,
}))

/**
 * Topic 聊天工作区：左侧话题列 + 整条交付的消息画布 + 输入框上方工作状态条 + 右侧成员/运行计划面板。
 */
export function ChatPanel({
  projectId,
  group,
  contextPanel,
}: {
  projectId: string
  group: ChatTopic
  contextPanel: React.ReactNode
}) {
  const { message } = App.useApp()
  const { user } = useAuth()
  const client = useQueryClient()
  const [params] = useSearchParams()
  const [reply, setReply] = useState<ChatMessage | null>(null)
  const [preview, setPreview] = useState<ChatMessage | null>(null)
  const [membersOpen, setMembersOpen] = useState(false)
  const [inspectedAgent, setInspectedAgent] = useState<AgentPlanTarget | null>(null)
  const [planLoading, setPlanLoading] = useState(false)
  const [planError, setPlanError] = useState<string | null>(null)
  const [inviteOpen, setInviteOpen] = useState(false)
  const [targetId, setTargetId] = useState<string | null>(params.get('messageId'))
  const [readingLatest, setReadingLatest] = useState(true)
  const composerRef = useRef<ChatComposerHandle>(null)
  const membersButtonRef = useRef<HTMLButtonElement>(null)
  const topicId = group.id

  const project = useQuery({
    queryKey: ['projects', projectId],
    queryFn: () => projectApi.getById(projectId),
    enabled: Boolean(projectId),
  })
  const members = useQuery({
    queryKey: chatKeys.members(projectId, topicId),
    queryFn: () => chatApi.members(projectId, topicId),
    enabled: Boolean(topicId),
  })
  const chat = useChatMessages(projectId, topicId, readingLatest)
  const agentRuns = useAgentRuns({ projectId, topicId })
  const { refresh: refreshRuns, refreshAgentPlan } = agentRuns
  const sendAsync = chat.send.mutateAsync
  const isAdmin = project.data?.role === 'PROJECT_ADMIN'
  const archived = project.data?.status === 'ARCHIVED'

  const recipients = useMemo(
    () =>
      (members.data ?? []).filter(
        (member) => member.memberType !== 'USER' || member.id !== user?.id,
      ),
    [members.data, user?.id],
  )
  const agentNames = useMemo(
    () =>
      new Map(
        (members.data ?? [])
          .filter((member) => member.memberType === 'AGENT')
          .map((member) => [member.id, member.displayName]),
      ),
    [members.data],
  )
  const membersCount = members.data?.length ?? group.memberCount ?? 0

  const loadInspectedPlan = useCallback(
    async (agentId: string) => {
      setPlanLoading(true)
      setPlanError(null)
      try {
        await refreshAgentPlan(agentId)
      } catch (error) {
        setPlanError(formatApiError(error))
      } finally {
        setPlanLoading(false)
      }
    },
    [refreshAgentPlan],
  )

  const closeMembers = useCallback(() => {
    setMembersOpen(false)
    requestAnimationFrame(() => membersButtonRef.current?.focus())
  }, [])

  const closeRunPanel = useCallback(() => {
    setInspectedAgent(null)
    setPlanError(null)
  }, [])

  const toggleMembers = useCallback(() => {
    if (membersOpen) {
      closeMembers()
    } else {
      setInspectedAgent(null)
      setMembersOpen(true)
    }
  }, [closeMembers, membersOpen])

  const openAgentPanel = useCallback(
    (target: AgentPlanTarget) => {
      setMembersOpen(false)
      setInspectedAgent(target)
      void refreshRuns()
      void loadInspectedPlan(target.agentId)
    },
    [refreshRuns, loadInspectedPlan],
  )

  const openRunPanel = useCallback(
    (run: AgentRun) => {
      openAgentPanel({
        agentId: run.agentId,
        agentName: run.agentName || agentNames.get(run.agentId) || 'Agent',
        agentAvatarUrl: run.agentAvatarUrl,
      })
    },
    [agentNames, openAgentPanel],
  )

  const stopRun = useMutation({
    mutationFn: (run: AgentRun) => cancelAgentRun(projectId, run.runId),
    onSuccess: (result) =>
      void message.success(result.cancelledRuns ? '已请求停止执行' : '当前运行已结束'),
    onError: (error) => void message.error(formatApiError(error)),
  })
  const stopAgent = useMutation({
    mutationFn: (member: ChatMember) => chatApi.cancelAgent(projectId, topicId, member.id),
    onSuccess: (result, member) => {
      if (result.cancelledRuns > 0) {
        void message.success(`已请求停止 ${member.displayName}`)
      } else {
        void message.info(`${member.displayName} 当前运行已结束`)
      }
    },
    onError: (error) => void message.error(formatApiError(error)),
  })

  const locate = useCallback(
    async (id: string) => {
      if (!id) return
      setTargetId(null)
      try {
        const item = await chatApi.message(projectId, topicId, id)
        client.setQueryData<InfiniteData<Page<ChatMessage>, string | undefined>>(
          chatKeys.messages(projectId, topicId),
          (current) => mergeChatMessages(current, [item]),
        )
        setTargetId(id)
      } catch (error) {
        void message.error(formatApiError(error))
      }
    },
    [client, projectId, topicId, message],
  )

  const linkedMessageId = params.get('messageId')
  useEffect(() => {
    if (linkedMessageId && chat.query.isSuccess) void locate(linkedMessageId)
  }, [linkedMessageId, chat.query.isSuccess, locate])

  const inspectedAgentId = inspectedAgent?.agentId ?? null
  useEffect(() => {
    if (!inspectedAgentId) return
    return subscribeRealtimeReconnect(() => {
      void loadInspectedPlan(inspectedAgentId)
    })
  }, [inspectedAgentId, loadInspectedPlan])

  const handleSend = useCallback((body: SendChatMessage) => sendAsync(body), [sendAsync])
  const handleStopRun = useCallback(
    (run: AgentRun) => {
      if (!stopRun.isPending && canStopRun(run, user?.id, isAdmin)) stopRun.mutate(run)
    },
    [stopRun, user?.id, isAdmin],
  )
  const handleStopAgent = useCallback(
    (member: ChatMember) => {
      if (!stopAgent.isPending) stopAgent.mutate(member)
    },
    [stopAgent],
  )

  const workRuns = useMemo(
    () =>
      buildWorkBarRuns(agentRuns.runs, {
        currentUserId: user?.id,
        isProjectAdmin: isAdmin,
        agentNames,
      }),
    [agentRuns.runs, user?.id, isAdmin, agentNames],
  )
  const memberAgentStates = useMemo(() => agentRunStates(agentRuns.runs), [agentRuns.runs])
  const activeInspectedRun = useMemo(
    () =>
      inspectedAgent
        ? (agentRuns.runs.find((run) => run.agentId === inspectedAgent.agentId) ?? null)
        : null,
    [agentRuns.runs, inspectedAgent],
  )
  const inspectedPlan = inspectedAgent ? (agentRuns.plans[inspectedAgent.agentId] ?? null) : null
  const sidePanelOpen = membersOpen || Boolean(inspectedAgent)

  if (chat.query.isPending) {
    return (
      <div className="body">
        {contextPanel}
        <main className="canvas">
          <div className="canvas-status">正在加载聊天…</div>
        </main>
      </div>
    )
  }
  if (chat.query.isError) {
    return (
      <div className="body">
        {contextPanel}
        <main className="canvas">
          <div className="canvas-status">
            <div className="block">
              <p className="h3">聊天加载失败</p>
              <p className="sub">{formatApiError(chat.query.error)}</p>
              <Button
                variant="link"
                onClick={() => void chat.query.refetch()}
                icon={<Icon name="refresh" size={15} />}
              >
                重试
              </Button>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="body">
      {contextPanel}
      <main className="canvas">
        <section className="view view--chat">
          <header className="chathead">
            <div className="chathead__main">
              <Icon name="hash" size={21} />
              <h1 className="h2 chathead__title" title={group.title}>{group.title}</h1>
              <p className="meta">{membersCount} 名成员，含 {agentNames.size} 个 Agent</p>
            </div>
            <div className="chathead__actions">
              <Button
                ref={membersButtonRef}
                className="chathead__members"
                variant="ghost"
                aria-label="成员"
                aria-expanded={membersOpen}
                onClick={toggleMembers}
              >
                <span className="chathead__avatars" aria-hidden>
                  {members.data?.slice(0, 3).map((member) => (
                    <Avatar
                      key={member.memberType + member.id}
                      name={member.displayName}
                      src={member.avatarUrl}
                      type={member.memberType === 'AGENT' ? 'agent' : 'user'}
                      size="sm"
                    />
                  ))}
                </span>
                <Icon name="panel" size={18} />
                成员
              </Button>
            </div>
          </header>

          {chat.syncError ? (
            <p className="chat-notice" role="status">
              消息同步暂时中断，恢复连接后会自动补齐。
            </p>
          ) : null}
          {agentRuns.error ? (
            <p className="chat-notice" role="status">
              {agentRuns.error}
              <Button
                variant="link"
                size="sm"
                onClick={agentRuns.retry}
                icon={<Icon name="refresh" size={15} />}
              >
                重试
              </Button>
            </p>
          ) : null}
          {archived ? (
            <p className="chat-notice">项目已归档，可以查看历史消息，恢复项目后可继续聊天。</p>
          ) : null}

          <ChatMessageList
            messages={chat.messages}
            projectId={projectId}
            currentUserId={user?.id}
            participants={members.data}
            loading={false}
            hasMore={Boolean(chat.query.hasNextPage)}
            loadingOlder={chat.query.isFetchingNextPage}
            targetId={targetId}
            onLoadOlder={chat.query.fetchNextPage}
            onReadingLatestChange={setReadingLatest}
            onReply={setReply}
            onPreview={setPreview}
            onLocate={(id) => void locate(id)}
            onMention={archived ? undefined : (member) => composerRef.current?.mention(member)}
            onOpenAgentPlan={openAgentPanel}
          />

          <ChatComposer
            ref={composerRef}
            key={topicId}
            draftKey={`qgents:chat-draft:${user?.id}:${projectId}:${topicId}`}
            projectId={projectId}
            reply={reply}
            recipients={recipients}
            onSend={handleSend}
            onClearReply={() => setReply(null)}
            disabled={archived}
            disabledHint={archived ? '项目已归档，恢复后可继续发送消息。' : undefined}
            dock={
              <RunStopBar
                runs={workRuns}
                selectedRunId={activeInspectedRun?.runId ?? null}
                stoppingRunId={stopRun.isPending ? stopRun.variables?.runId ?? null : null}
                onSelect={openRunPanel}
                onStop={handleStopRun}
              />
            }
          />
        </section>
      </main>

      {sidePanelOpen && (
        <button
          type="button"
          className="scrim scrim--panel"
          aria-label="关闭侧栏"
          onClick={() => {
            if (membersOpen) closeMembers()
            if (inspectedAgent) closeRunPanel()
          }}
        />
      )}

      {membersOpen ? (
        <MembersPanel
          groupTitle={group.title}
          members={members.data}
          pending={members.isPending}
          error={members.isError ? members.error : null}
          onRetry={() => void members.refetch()}
          onClose={closeMembers}
          onInvite={() => setInviteOpen(true)}
          inviteDisabled={archived}
          agentStates={memberAgentStates}
          stoppingAgentId={stopAgent.isPending ? stopAgent.variables?.id ?? null : null}
          onStopAgent={handleStopAgent}
          onOpenAgentPlan={(member) =>
            openAgentPanel({
              agentId: member.id,
              agentName: member.displayName,
              agentAvatarUrl: member.avatarUrl ?? null,
            })
          }
        />
      ) : null}

      {inspectedAgent ? (
        <AgentRunPanel
          agent={inspectedAgent}
          activeRun={activeInspectedRun}
          plan={inspectedPlan}
          planLoading={planLoading}
          planError={planError}
          onRetryPlan={() => void loadInspectedPlan(inspectedAgent.agentId)}
          canStop={
            activeInspectedRun ? canStopRun(activeInspectedRun, user?.id, isAdmin) : false
          }
          stopping={
            Boolean(activeInspectedRun && stopRun.isPending && stopRun.variables?.runId === activeInspectedRun.runId)
          }
          onStop={handleStopRun}
          onClose={closeRunPanel}
        />
      ) : null}

      {inviteOpen ? (
        <TopicMembersDialog
          projectId={projectId}
          teamId={project.data?.teamId ?? ''}
          group={group}
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
        />
      ) : null}

      {preview ? (
        <Suspense fallback={null}>
          <AttachmentPreviewLazy
            open
            projectId={projectId}
            attachmentId={messageField(preview, 'attachmentId')}
            fileName={messageField(preview, 'name') || undefined}
            isImage={preview.type === 'IMAGE'}
            onClose={() => setPreview(null)}
          />
        </Suspense>
      ) : null}
    </div>
  )
}
