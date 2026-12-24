import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useMeQuery } from '@/entities/auth'
import {
  type ConversationType,
  type DirectConversation,
  type Message,
  type Topic,
  useDMsQuery,
  useMarkReadMutation,
  useMessagesQuery,
  usePinTopicMutation,
  useTopicMembersQuery,
  useTopicsQuery,
} from '@/entities/chat'
import type { ProjectMember } from '@/entities/project'
import { useProjectAgentsQuery, useProjectMembersQuery, useProjectQuery } from '@/entities/project'
import {
  type RunView,
  useCancelRunMutation,
  useConversationRunsQuery,
  useRunStreamStore,
} from '@/entities/runs'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { AgentRunPanel } from '@/features/runs/AgentRunPanel'
import { RunStopBar } from '@/features/runs/RunStopBar'
import {
  buildConversationRunEntries,
  buildLiveRunMetaKey,
  parseLiveRunMetaKey,
} from '@/features/runs/runEntries'
import { getSessionEpoch } from '@/shared/api/http'
import { Button, EmptyState, Skeleton, toast } from '@/shared/ui'
import { ChatHeader, type RightPanelMode } from './ChatHeader'
import {
  type ActiveConversationRef,
  ConversationSidebar,
  useCompactViewport,
} from './ConversationSidebar'
import type { DirectoryAgent, DirectoryMember } from './identity'
import { resolvePeerName } from './identity'
import { MessageComposer } from './MessageComposer'
import { MessageTimeline } from './MessageTimeline'
import { PinnedMessagesPanel } from './PinnedMessagesPanel'
import { RenameTopicDialog } from './RenameTopicDialog'
import { type ChatSearch, type ChatTab, makeChatSearch } from './search'
import { TopicMembersPanel } from './TopicMembersPanel'
import { useChatRealtime } from './useChatRealtime'

const EMPTY_TOPICS: Topic[] = []
const EMPTY_DMS: DirectConversation[] = []
const EMPTY_MESSAGES: Message[] = []
const EMPTY_RUNS: RunView[] = []
const EMPTY_PROJECT_MEMBERS: ProjectMember[] = []
const EMPTY_AGENTS: DirectoryAgent[] = []

export function ChatWorkspacePage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/chat' })
  const search = useSearch({ from: '/_app/projects/$projectId/chat' })
  const navigate = useNavigate()

  const topicsQuery = useTopicsQuery(projectId)
  const dmsQuery = useDMsQuery(projectId)
  const projectQuery = useProjectQuery(projectId)
  const projectMembersQuery = useProjectMembersQuery(projectId)
  const projectAgentsQuery = useProjectAgentsQuery(projectId)
  const meQuery = useMeQuery()

  const topics = topicsQuery.data ?? EMPTY_TOPICS
  const dms = dmsQuery.data ?? EMPTY_DMS
  const projectMembers = projectMembersQuery.data ?? EMPTY_PROJECT_MEMBERS
  const projectAgents = projectAgentsQuery.data ?? EMPTY_AGENTS
  const currentUser = meQuery.data

  const showingDMList = search.tab === 'dms' && !search.dm
  let activeTopic: Topic | undefined
  let activeDM: DirectConversation | undefined
  let activeConversation: ActiveConversationRef | null = null
  if (search.dm) {
    activeDM = dms.find((dm) => dm.id === search.dm)
    if (activeDM) {
      activeConversation = { conversationType: 'dm', conversationId: activeDM.id }
    }
  } else if (!showingDMList && search.topicId) {
    activeTopic = topics.find((topic) => topic.id === search.topicId)
    if (activeTopic) {
      activeConversation = { conversationType: 'topic', conversationId: activeTopic.id }
    }
  } else if (!showingDMList) {
    const defaultTopic = topics.find((topic) => topic.is_default) ?? topics[0]
    if (defaultTopic) {
      activeTopic = defaultTopic
      activeConversation = {
        conversationType: 'topic',
        conversationId: defaultTopic.id,
      }
    }
  }

  const activeConversationType: ConversationType = activeConversation?.conversationType ?? 'topic'
  const activeConversationId = activeConversation?.conversationId ?? ''
  const activeTopicId = activeTopic?.id ?? ''

  const topicMembersQuery = useTopicMembersQuery(projectId, activeTopicId, Boolean(activeTopic))
  const messagesQuery = useMessagesQuery(
    projectId,
    activeConversationType,
    activeConversationId,
    Boolean(activeConversation),
  )
  const runsQuery = useConversationRunsQuery(
    projectId,
    activeConversationType,
    activeConversationId,
    Boolean(activeConversation),
  )
  const markReadMutation = useMarkReadMutation(
    projectId,
    activeConversationType,
    activeConversationId,
  )
  const pinTopicMutation = usePinTopicMutation(projectId)
  const cancelRunMutation = useCancelRunMutation(projectId)

  const [searchValue, setSearchValue] = useState('')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [rightPanel, setRightPanel] = useState<RightPanelMode>(null)
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [replyTarget, setReplyTarget] = useState<Message | null>(null)
  const [renameOpen, setRenameOpen] = useState(false)
  const [stoppingRunIds, setStoppingRunIds] = useState<Set<string>>(() => new Set())
  const isCompactViewport = useCompactViewport()
  const [pageVisible, setPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  )
  const attemptedReadRef = useRef<{ conversationKey: string; messageId: string } | null>(null)
  const rightPanelRef = useRef<HTMLElement | null>(null)
  const rightPanelTriggerRef = useRef<HTMLElement | null>(null)
  const previousRightPanelRef = useRef<RightPanelMode>(null)
  const previousCompactRef = useRef(isCompactViewport)

  const topicMembers = topicMembersQuery.data

  const projectDirectoryMembers = useMemo<DirectoryMember[]>(
    () =>
      projectMembers.map((member) => ({
        user_id: member.user_id,
        display_name: member.display_name,
        email: member.email,
        role: member.role,
      })),
    [projectMembers],
  )

  const projectDirectoryAgents = useMemo<DirectoryAgent[]>(
    () =>
      projectAgents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        is_default: agent.is_default,
      })),
    [projectAgents],
  )

  const topicDirectoryMembers = useMemo<DirectoryMember[] | null>(() => {
    if (!activeTopic || !topicMembers) return null
    return topicMembers.members.map((member) => ({
      user_id: member.user_id,
      display_name: member.display_name,
      email: member.email,
      role: member.role,
    }))
  }, [activeTopic, topicMembers])

  const topicDirectoryAgents = useMemo<DirectoryAgent[] | null>(() => {
    if (!activeTopic || !topicMembers) return null
    return topicMembers.agents.map((agent) => ({
      id: agent.agent_id,
      name: agent.name,
      is_default: agent.is_default,
    }))
  }, [activeTopic, topicMembers])

  const composerMembers =
    activeConversation?.conversationType === 'topic' && topicDirectoryMembers
      ? topicDirectoryMembers
      : projectDirectoryMembers
  const composerAgents =
    activeConversation?.conversationType === 'topic' && topicDirectoryAgents
      ? topicDirectoryAgents
      : projectDirectoryAgents

  const messages = messagesQuery.data ?? EMPTY_MESSAGES
  const runs = runsQuery.data ?? EMPTY_RUNS
  const latestMessage = useMemo(() => {
    let latest: Message | undefined
    for (const message of messages) {
      if (!latest || message.seq > latest.seq) latest = message
    }
    return latest
  }, [messages])

  const liveRunMetaKey = useRunStreamStore((state) =>
    buildLiveRunMetaKey(state.runs, projectId, activeConversationType, activeConversationId),
  )
  const liveRunMetas = useMemo(() => parseLiveRunMetaKey(liveRunMetaKey), [liveRunMetaKey])
  const runEntries = useMemo(
    () => buildConversationRunEntries(runs, liveRunMetas),
    [runs, liveRunMetas],
  )
  const agentNameById = useMemo(
    () => new Map(projectDirectoryAgents.map((agent) => [agent.id, agent.name])),
    [projectDirectoryAgents],
  )
  const activeRuns = useMemo(
    () =>
      runEntries
        .filter((entry) => entry.status === 'running')
        .map((entry) => ({
          runId: entry.runId,
          agentId: entry.agentId,
          agentName: agentNameById.get(entry.agentId) ?? 'Agent',
        })),
    [runEntries, agentNameById],
  )
  const selectedRunEntry = selectedRunId
    ? runEntries.find((entry) => entry.runId === selectedRunId)
    : undefined

  const activeTab: ChatTab = search.tab ?? (search.dm ? 'dms' : 'topics')
  const isAgentDM = Boolean(
    activeConversation?.conversationType === 'dm' && activeDM?.peer_agent_id,
  )
  const isProjectAdmin =
    projectQuery.data?.role === 'PROJECT_ADMIN' ||
    projectDirectoryMembers.some(
      (member) => member.user_id === currentUser?.id && member.role === 'PROJECT_ADMIN',
    )

  const activeKey = activeConversation
    ? `${activeConversation.conversationType}:${activeConversation.conversationId}`
    : ''

  useEffect(() => {
    if (!projectId || search.dm || search.topicId) return
    if (search.tab === 'dms') return
    if (topicsQuery.isLoading) return
    const defaultTopic = topics.find((topic) => topic.is_default) ?? topics[0]
    if (!defaultTopic) return
    const nextTab: ChatTab = search.tab ?? 'topics'
    void navigate({
      to: '/projects/$projectId/chat',
      params: { projectId },
      search: makeChatSearch({ topicId: defaultTopic.id, tab: nextTab }),
      replace: true,
    })
  }, [projectId, search.dm, search.topicId, search.tab, topics, topicsQuery.isLoading, navigate])

  useEffect(() => {
    void activeKey
    setReplyTarget(null)
    setRenameOpen(false)
    attemptedReadRef.current = null
    setSelectedRunId(null)
    setRightPanel(null)
    rightPanelTriggerRef.current = null
  }, [activeKey])

  useEffect(() => {
    if (!rightPanel) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="dialog"], dialog[open], [role="alertdialog"]')) return
      setRightPanel(null)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [rightPanel])

  useEffect(() => {
    const previousPanel = previousRightPanelRef.current
    const wasCompact = previousCompactRef.current
    previousRightPanelRef.current = rightPanel
    previousCompactRef.current = isCompactViewport

    if (!isCompactViewport) return

    if (rightPanel) {
      if (previousPanel === rightPanel && wasCompact) return
      const panel = rightPanelRef.current
      if (!panel) return
      const focusTarget =
        panel.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? panel
      focusTarget.focus()
      return
    }

    if (previousPanel) {
      const trigger = rightPanelTriggerRef.current
      rightPanelTriggerRef.current = null
      if (trigger?.isConnected) trigger.focus()
    }
  }, [rightPanel, isCompactViewport])

  useEffect(() => {
    if (typeof document === 'undefined') return
    const handleVisibilityChange = () => {
      setPageVisible(document.visibilityState === 'visible')
    }
    handleVisibilityChange()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])

  useChatRealtime({
    projectId,
    activeConversation,
    currentUserId: currentUser?.id,
  })

  useEffect(() => {
    if (!runsQuery.data) return
    useRunStreamStore.getState().hydrateFromRunViews(runsQuery.data)
  }, [runsQuery.data])

  useEffect(() => {
    if (!activeConversation || !latestMessage) return
    if (!pageVisible) return
    const currentConversation =
      activeConversation.conversationType === 'topic' ? activeTopic : activeDM
    if (currentConversation && currentConversation.last_read_seq >= latestMessage.seq) {
      return
    }
    const attempted = attemptedReadRef.current
    if (attempted?.conversationKey === activeKey && attempted.messageId === latestMessage.id) {
      return
    }
    attemptedReadRef.current = { conversationKey: activeKey, messageId: latestMessage.id }
    void markReadMutation.mutateAsync(latestMessage.id).catch(() => {
      // Keep the attempted marker so a failing PUT /read does not retry forever.
      // It resets on conversation change or when a newer message arrives.
    })
  }, [
    activeConversation,
    activeDM,
    activeKey,
    activeTopic,
    latestMessage,
    markReadMutation,
    pageVisible,
  ])

  function goToChatSearch(next: ChatSearch, replace = false) {
    void navigate({
      to: '/projects/$projectId/chat',
      params: { projectId },
      search: next,
      replace,
    })
  }

  function handleSelectTopic(topicId: string) {
    setSidebarOpen(false)
    setReplyTarget(null)
    goToChatSearch(makeChatSearch({ tab: 'topics', topicId }))
  }

  function handleSelectDM(dmId: string) {
    setSidebarOpen(false)
    setReplyTarget(null)
    goToChatSearch(makeChatSearch({ tab: 'dms', dm: dmId }))
  }

  function handleTabChange(tab: ChatTab) {
    if (tab === 'topics') {
      goToChatSearch(
        makeChatSearch({
          tab,
          topicId: search.topicId,
        }),
      )
    } else {
      goToChatSearch(
        makeChatSearch({
          tab,
          dm: search.dm,
        }),
      )
    }
  }

  function handleCreated(next: ChatSearch) {
    setSidebarOpen(false)
    goToChatSearch(next)
  }

  async function handleToggleTopicPin(topic: Topic) {
    try {
      await pinTopicMutation.mutateAsync({
        topicId: topic.id,
        pinned: !topic.pinned,
      })
    } catch (error) {
      toast({
        title: '置顶话题失败',
        description: getRequestErrorMessage(error),
        tone: 'danger',
      })
    }
  }

  function rememberRightPanelTrigger() {
    if (typeof document === 'undefined') return
    if (rightPanel !== null) return
    const activeElement = document.activeElement
    rightPanelTriggerRef.current = activeElement instanceof HTMLElement ? activeElement : null
  }

  function handleOpenRun(runId: string) {
    rememberRightPanelTrigger()
    setSelectedRunId(runId)
    setRightPanel('run')
    setSidebarOpen(false)
  }

  function handleOpenRuns() {
    if (runEntries.length === 0) return
    if (rightPanel === 'run') {
      setRightPanel(null)
      return
    }
    const nextRunId =
      selectedRunId && runEntries.some((entry) => entry.runId === selectedRunId)
        ? selectedRunId
        : (activeRuns[0]?.runId ?? runEntries[0]?.runId ?? null)
    if (!nextRunId) return
    rememberRightPanelTrigger()
    setSelectedRunId(nextRunId)
    setRightPanel('run')
  }

  async function handleStopRun(runId: string) {
    const initiatingEpoch = getSessionEpoch()
    setStoppingRunIds((current) => {
      if (current.has(runId)) return current
      const next = new Set(current)
      next.add(runId)
      return next
    })
    try {
      await cancelRunMutation.mutateAsync(runId)
    } catch (error) {
      if (getSessionEpoch() === initiatingEpoch) {
        toast({
          title: '停止运行失败',
          description: getRequestErrorMessage(error),
          tone: 'danger',
        })
      }
    } finally {
      setStoppingRunIds((current) => {
        if (!current.has(runId)) return current
        const next = new Set(current)
        next.delete(runId)
        return next
      })
    }
  }

  if (projectQuery.isError) {
    return (
      <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:px-8">
        <EmptyState
          title="无法加载项目"
          description={getRequestErrorMessage(projectQuery.error)}
          action={
            <Button variant="quiet" size="sm" onClick={() => void projectQuery.refetch()}>
              重试
            </Button>
          }
        />
      </div>
    )
  }

  const dmPeer = activeDM
    ? resolvePeerName(
        activeDM.peer_user_id,
        activeDM.peer_agent_id,
        projectDirectoryMembers,
        projectDirectoryAgents,
      )
    : undefined
  const headerTitle = activeTopic?.name ?? dmPeer?.name ?? '对话'
  const headerMembers =
    activeTopic && topicDirectoryMembers ? topicDirectoryMembers : projectDirectoryMembers
  const headerAgents =
    activeTopic && topicDirectoryAgents ? topicDirectoryAgents : projectDirectoryAgents
  const memberCount =
    activeTopic && topicMembers
      ? topicMembers.members.length + topicMembers.agents.length
      : undefined
  const agentCount = activeTopic && topicMembers ? topicMembers.agents.length : undefined
  const showMembersPanel = rightPanel === 'members' && Boolean(activeTopic)
  const showPinnedPanel = rightPanel === 'pinned' && Boolean(activeConversation)
  const showRunPanel = rightPanel === 'run' && Boolean(selectedRunId)
  const hasRightPanel = showMembersPanel || showPinnedPanel || showRunPanel
  const selectedRunAgentName = selectedRunEntry
    ? (agentNameById.get(selectedRunEntry.agentId) ?? 'Agent')
    : 'Agent'
  const rightPanelLabel = showMembersPanel
    ? '话题成员'
    : showPinnedPanel
      ? '置顶消息'
      : showRunPanel
        ? `${selectedRunAgentName} 运行详情`
        : ''

  return (
    <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-surface">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label="关闭会话列表浮层"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-[rgba(16,17,20,0.24)] min-[1100px]:hidden"
        />
      ) : null}

      <ConversationSidebar
        projectId={projectId}
        topics={topics}
        dms={dms}
        topicsLoading={topicsQuery.isLoading}
        dmsLoading={dmsQuery.isLoading}
        active={activeConversation}
        activeTab={activeTab}
        searchValue={searchValue}
        onSearchChange={setSearchValue}
        onTabChange={handleTabChange}
        onSelectTopic={handleSelectTopic}
        onSelectDM={handleSelectDM}
        onToggleTopicPin={(topic) => void handleToggleTopicPin(topic)}
        onCreated={handleCreated}
        members={projectDirectoryMembers}
        agents={projectDirectoryAgents}
        currentUserId={currentUser?.id}
        mobileOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
      />

      <section className="@container flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
        <ChatHeader
          title={headerTitle}
          topic={activeTopic}
          isAgentDM={isAgentDM}
          hasConversation={Boolean(activeConversation)}
          memberCount={memberCount}
          agentCount={agentCount}
          members={headerMembers}
          agents={headerAgents}
          isProjectAdmin={isProjectAdmin}
          rightPanel={rightPanel}
          runCount={runEntries.length}
          onOpenSidebar={() => setSidebarOpen(true)}
          onToggleMembers={() => {
            if (rightPanel === 'members') {
              setRightPanel(null)
              return
            }
            rememberRightPanelTrigger()
            setRightPanel('members')
          }}
          onTogglePinnedMessages={() => {
            if (rightPanel === 'pinned') {
              setRightPanel(null)
              return
            }
            rememberRightPanelTrigger()
            setRightPanel('pinned')
          }}
          onToggleTopicPin={() => {
            if (activeTopic) void handleToggleTopicPin(activeTopic)
          }}
          onOpenRename={() => setRenameOpen(true)}
          onOpenRuns={handleOpenRuns}
        />

        {activeConversation ? (
          <>
            <MessageTimeline
              projectId={projectId}
              conversationType={activeConversation.conversationType}
              conversationId={activeConversation.conversationId}
              messages={messages}
              runEntries={runEntries}
              isLoading={messagesQuery.isLoading}
              isError={messagesQuery.isError}
              error={messagesQuery.error}
              onRetry={() => void messagesQuery.refetch()}
              members={projectDirectoryMembers}
              agents={projectDirectoryAgents}
              onReply={(message) => setReplyTarget(message)}
              onOpenRun={handleOpenRun}
            />
            <MessageComposer
              key={activeKey}
              projectId={projectId}
              conversationType={activeConversation.conversationType}
              conversationId={activeConversation.conversationId}
              currentUserId={currentUser?.id}
              isProjectAdmin={isProjectAdmin}
              isAgentDM={isAgentDM}
              members={composerMembers}
              agents={composerAgents}
              replyTarget={replyTarget}
              dock={
                <RunStopBar
                  runs={activeRuns}
                  selectedRunId={rightPanel === 'run' ? selectedRunId : null}
                  stoppingRunIds={stoppingRunIds}
                  onSelect={handleOpenRun}
                  onStop={(runId) => void handleStopRun(runId)}
                />
              }
              onCancelReply={() => setReplyTarget(null)}
              onSent={() => setReplyTarget(null)}
            />
          </>
        ) : topicsQuery.isLoading || dmsQuery.isLoading ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-8">
            <Skeleton className="h-10 w-10 rounded-[10px]" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
              title={
                showingDMList
                  ? dms.length === 0
                    ? '还没有私聊'
                    : '选择一个私聊'
                  : topics.length === 0
                    ? '还没有话题'
                    : '选择会话开始对话'
              }
              description={
                showingDMList
                  ? dms.length === 0
                    ? '点击左侧 + 发起与项目成员或 Agent 的私聊。'
                    : '从左侧选择私聊查看消息。'
                  : topics.length === 0
                    ? '点击左侧 + 新建话题，或发起与项目成员、Agent 的私聊。'
                    : '从左侧选择话题或私聊查看消息。'
              }
              className="w-full max-w-[520px]"
            />
          </div>
        )}
      </section>

      {hasRightPanel ? (
        <button
          type="button"
          aria-label="关闭侧栏"
          onClick={() => setRightPanel(null)}
          className="fixed inset-0 z-30 bg-[rgba(16,17,20,0.24)] min-[1100px]:hidden"
        />
      ) : null}

      {hasRightPanel ? (
        <aside
          ref={rightPanelRef}
          id={showRunPanel ? 'agent-run-panel' : undefined}
          aria-label={rightPanelLabel}
          tabIndex={-1}
          className="flex h-full w-[340px] shrink-0 flex-col border-l border-line bg-surface-soft outline-none max-[1100px]:fixed max-[1100px]:inset-y-0 max-[1100px]:right-0 max-[1100px]:z-40 max-[1100px]:w-[min(340px,88vw)] max-[1100px]:shadow-popover"
        >
          {showMembersPanel && activeTopic ? (
            <TopicMembersPanel
              projectId={projectId}
              topicId={activeTopic.id}
              topicName={activeTopic.name}
              isRestricted={activeTopic.is_restricted}
              projectMembers={projectMembers}
              runningRuns={activeRuns}
              onOpenRun={handleOpenRun}
              onClose={() => setRightPanel(null)}
            />
          ) : null}

          {showPinnedPanel && activeConversation ? (
            <PinnedMessagesPanel
              projectId={projectId}
              conversationType={activeConversation.conversationType}
              conversationId={activeConversation.conversationId}
              onClose={() => setRightPanel(null)}
            />
          ) : null}

          {showRunPanel && selectedRunId ? (
            <AgentRunPanel
              key={selectedRunId}
              projectId={projectId}
              runId={selectedRunId}
              persistedRun={selectedRunEntry?.persistedRun}
              runs={runEntries}
              agents={projectDirectoryAgents}
              stoppingRunIds={stoppingRunIds}
              onSelectRun={setSelectedRunId}
              onStop={(runId) => void handleStopRun(runId)}
              onClose={() => setRightPanel(null)}
            />
          ) : null}
        </aside>
      ) : null}

      {renameOpen && activeTopic ? (
        <RenameTopicDialog
          open={renameOpen}
          onOpenChange={setRenameOpen}
          projectId={projectId}
          topic={activeTopic}
        />
      ) : null}
    </div>
  )
}
