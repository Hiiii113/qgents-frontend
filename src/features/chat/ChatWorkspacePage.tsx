import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { MessageSquare } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { ChatSearch } from '@/app/router'
import { useMeQuery } from '@/entities/auth'
import {
  type ChatMember,
  useCreateTopicMutation,
  useDirectConversationsQuery,
  usePinTopicMutation,
  useTopicMembersQuery,
  useTopicsQuery,
} from '@/entities/chat'
import { useProjectQuery } from '@/entities/project'
import {
  type AgentPlan,
  type AgentRun,
  runBucketKey,
  runsApi,
  useAgentRunsStore,
} from '@/entities/runs'
import { getErrorMessage } from '@/shared/api/http'
import { Dialog, DialogContent, EmptyState } from '@/shared/ui'
import { AgentRunPanel } from './AgentRunPanel'
import { ConversationCanvas } from './ConversationCanvas'
import { RenameTopicDialog, StartDirectDialog } from './ConversationDialogs'
import { ConversationSidebar } from './ConversationSidebar'
import { TopicMembersPanel } from './TopicMembersPanel'

type RightPanelState =
  { mode: 'none' } | { mode: 'members' } | { mode: 'run'; runId?: string; agentId?: string }

const EMPTY_BUCKET: { runs: Record<string, AgentRun>; plans: Record<string, AgentPlan> } = {
  runs: {},
  plans: {},
}

export function ChatWorkspacePage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/chat' })
  const search = useSearch({ from: '/_app/projects/$projectId/chat' }) as ChatSearch
  const navigate = useNavigate()

  const { data: me } = useMeQuery()
  const { data: project } = useProjectQuery(projectId)
  const topicsQuery = useTopicsQuery(projectId)
  const dmsQuery = useDirectConversationsQuery(projectId)
  const pinTopic = usePinTopicMutation(projectId)
  const createTopic = useCreateTopicMutation(projectId)

  const [renameOpen, setRenameOpen] = useState(false)
  const [startDmOpen, setStartDmOpen] = useState(false)
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [rightPanel, setRightPanel] = useState<RightPanelState>({ mode: 'none' })
  const [stoppingRunIds, setStoppingRunIds] = useState<Set<string>>(() => new Set())

  const topics = topicsQuery.data ?? []
  const conversations = dmsQuery.data ?? []

  const tab: 'topics' | 'direct' = search.dm || search.view === 'direct' ? 'direct' : 'topics'

  const selectedTopic = useMemo(() => {
    if (tab !== 'topics') return undefined
    if (search.topicId) {
      const match = topics.find((t) => t.id === search.topicId)
      if (match) return match
    }
    return topics.find((t) => t.defaultTopic) ?? topics[0]
  }, [tab, search.topicId, topics])

  const selectedDm = useMemo(
    () => (tab === 'direct' ? conversations.find((c) => c.id === search.dm) : undefined),
    [tab, search.dm, conversations],
  )

  const activeConversationId = tab === 'topics' ? (selectedTopic?.id ?? '') : (selectedDm?.id ?? '')
  const topicMembersQuery = useTopicMembersQuery(
    projectId,
    selectedTopic?.id ?? '',
    tab === 'topics' && Boolean(selectedTopic?.id),
  )

  const members: ChatMember[] = useMemo(() => {
    if (tab === 'topics') return topicMembersQuery.data ?? []
    if (!selectedDm) return []
    return [
      {
        id: selectedDm.peer.id,
        displayName: selectedDm.peer.displayName,
        avatarUrl: selectedDm.peer.avatarUrl,
        memberType: selectedDm.peer.type,
        email: null,
        description: null,
      },
    ]
  }, [tab, topicMembersQuery.data, selectedDm])

  const bucket = useAgentRunsStore(
    (state) => state.buckets[runBucketKey(projectId, activeConversationId)] ?? EMPTY_BUCKET,
  )

  const runs = useMemo(
    () =>
      Object.values(bucket.runs).sort(
        (a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      ),
    [bucket.runs],
  )

  const inspectedRun = useMemo(() => {
    if (rightPanel.mode !== 'run') return null
    if (rightPanel.runId && bucket.runs[rightPanel.runId]) {
      return bucket.runs[rightPanel.runId] ?? null
    }
    if (rightPanel.agentId) {
      return runs.find((r) => r.agentId === rightPanel.agentId) ?? null
    }
    return runs[0] ?? null
  }, [rightPanel, bucket.runs, runs])

  const inspectedPlan = useMemo(() => {
    if (rightPanel.mode !== 'run') return null
    const agentId = rightPanel.agentId ?? inspectedRun?.agentId
    if (!agentId) return null
    return bucket.plans[agentId] ?? null
  }, [rightPanel, inspectedRun, bucket.plans])

  function selectTopic(topicId: string) {
    setMobileSidebarOpen(false)
    setRightPanel({ mode: 'none' })
    void navigate({
      to: '/projects/$projectId/chat',
      params: { projectId },
      search: { topicId },
      replace: true,
    })
  }

  function selectDm(dmId: string) {
    setMobileSidebarOpen(false)
    setRightPanel({ mode: 'none' })
    void navigate({
      to: '/projects/$projectId/chat',
      params: { projectId },
      search: { dm: dmId },
      replace: true,
    })
  }

  function switchTab(next: 'topics' | 'direct') {
    if (next === 'topics') {
      const targetId = selectedTopic?.id ?? topics[0]?.id
      void navigate({
        to: '/projects/$projectId/chat',
        params: { projectId },
        search: targetId ? { topicId: targetId } : {},
        replace: true,
      })
    } else {
      void navigate({
        to: '/projects/$projectId/chat',
        params: { projectId },
        search: { view: 'direct' },
        replace: true,
      })
    }
  }

  async function handleStopRun(run: AgentRun) {
    setStoppingRunIds((prev) => new Set(prev).add(run.runId))
    try {
      await runsApi.cancelRun(projectId, run.runId)
      toast.success(`已请求停止 ${run.agentName}`)
    } catch (err) {
      toast.error(getErrorMessage(err, '停止运行失败'))
    } finally {
      setStoppingRunIds((prev) => {
        const next = new Set(prev)
        next.delete(run.runId)
        return next
      })
    }
  }

  const currentUserId = me?.user.id
  const isProjectAdmin = project?.role === 'PROJECT_ADMIN'

  const sidebar = (
    <ConversationSidebar
      tab={tab}
      onTabChange={switchTab}
      topics={topics}
      topicsLoading={topicsQuery.isLoading}
      selectedTopicId={selectedTopic?.id}
      onSelectTopic={selectTopic}
      onPinTopic={(t) =>
        pinTopic.mutate(
          { topicId: t.id, pinned: !t.pinned },
          { onError: (err) => toast.error(getErrorMessage(err)) },
        )
      }
      onQuickCreateTopic={async (title) => {
        try {
          const created = await createTopic.mutateAsync({ title })
          toast.success(`已创建「${created.title}」`)
          selectTopic(created.id)
        } catch (err) {
          toast.error(getErrorMessage(err, '创建话题失败'))
        }
      }}
      creatingTopic={createTopic.isPending}
      conversations={conversations}
      conversationsLoading={dmsQuery.isLoading}
      selectedDmId={selectedDm?.id}
      onSelectDm={selectDm}
      onNewDm={() => setStartDmOpen(true)}
    />
  )

  return (
    <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
      <div className="hidden h-full lg:block">{sidebar}</div>

      <Dialog open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <DialogContent
          title="切换会话"
          className="h-[80vh] w-[320px] p-0 [&>div:first-child]:sr-only"
        >
          {sidebar}
        </DialogContent>
      </Dialog>

      {(tab === 'topics' && selectedTopic) || (tab === 'direct' && selectedDm) ? (
        <ConversationCanvas
          key={`${tab}-${activeConversationId}`}
          projectId={projectId}
          kind={tab === 'topics' ? 'topic' : 'dm'}
          topic={selectedTopic}
          conversation={selectedDm}
          members={members}
          archived={project?.status === 'ARCHIVED'}
          currentUserId={currentUserId}
          isProjectAdmin={isProjectAdmin}
          selectedRunId={inspectedRun?.runId}
          stoppingRunIds={stoppingRunIds}
          onOpenSidebarDrawer={() => setMobileSidebarOpen(true)}
          onOpenMembersPanel={() =>
            setRightPanel((prev) =>
              prev.mode === 'members' ? { mode: 'none' } : { mode: 'members' },
            )
          }
          onSelectRun={(run) =>
            setRightPanel({ mode: 'run', runId: run.runId, agentId: run.agentId })
          }
          onStopRun={(run) => void handleStopRun(run)}
          onInspectAgent={(agentId) => setRightPanel({ mode: 'run', agentId })}
          onRenameTopic={() => setRenameOpen(true)}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-8">
          <EmptyState
            icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />}
            title={tab === 'topics' ? '选择一个话题' : '选择或发起私聊'}
          />
        </div>
      )}

      {rightPanel.mode === 'members' && selectedTopic ? (
        <>
          <div className="hidden h-full xl:block">
            <TopicMembersPanel
              projectId={projectId}
              topicId={selectedTopic.id}
              isDefaultTopic={Boolean(selectedTopic.defaultTopic)}
              members={members}
              onInspectAgent={(agentId) => setRightPanel({ mode: 'run', agentId })}
              onClose={() => setRightPanel({ mode: 'none' })}
            />
          </div>
          <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[1px] xl:hidden">
            <button
              type="button"
              aria-label="关闭成员面板"
              className="flex-1"
              onClick={() => setRightPanel({ mode: 'none' })}
            />
            <TopicMembersPanel
              projectId={projectId}
              topicId={selectedTopic.id}
              isDefaultTopic={Boolean(selectedTopic.defaultTopic)}
              members={members}
              onInspectAgent={(agentId) => setRightPanel({ mode: 'run', agentId })}
              onClose={() => setRightPanel({ mode: 'none' })}
            />
          </div>
        </>
      ) : null}

      {rightPanel.mode === 'run' && activeConversationId ? (
        <>
          <div className="hidden h-full xl:block">
            <AgentRunPanel
              runs={runs}
              selectedRun={inspectedRun}
              plan={inspectedPlan}
              currentUserId={currentUserId}
              isProjectAdmin={isProjectAdmin}
              stoppingRunIds={stoppingRunIds}
              onSelectRun={(run) =>
                setRightPanel({ mode: 'run', runId: run.runId, agentId: run.agentId })
              }
              onStopRun={(run) => void handleStopRun(run)}
              onClose={() => setRightPanel({ mode: 'none' })}
            />
          </div>
          <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[1px] xl:hidden">
            <button
              type="button"
              aria-label="关闭运行面板"
              className="flex-1"
              onClick={() => setRightPanel({ mode: 'none' })}
            />
            <AgentRunPanel
              runs={runs}
              selectedRun={inspectedRun}
              plan={inspectedPlan}
              currentUserId={currentUserId}
              isProjectAdmin={isProjectAdmin}
              stoppingRunIds={stoppingRunIds}
              onSelectRun={(run) =>
                setRightPanel({ mode: 'run', runId: run.runId, agentId: run.agentId })
              }
              onStopRun={(run) => void handleStopRun(run)}
              onClose={() => setRightPanel({ mode: 'none' })}
            />
          </div>
        </>
      ) : null}

      {selectedTopic ? (
        <RenameTopicDialog
          key={selectedTopic.id}
          projectId={projectId}
          topicId={selectedTopic.id}
          initialTitle={selectedTopic.title}
          open={renameOpen}
          onOpenChange={setRenameOpen}
        />
      ) : null}

      <StartDirectDialog
        projectId={projectId}
        currentUserId={me?.user.id}
        open={startDmOpen}
        onOpenChange={setStartDmOpen}
        onOpened={selectDm}
      />
    </div>
  )
}
