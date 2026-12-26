import { useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Menu, MessageSquare } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import type { ChatSearch } from '@/app/router'
import { useMeQuery } from '@/entities/auth'
import {
  type ChatMember,
  chatKeys,
  useCreateTopicMutation,
  useDirectConversationsQuery,
  usePinTopicMutation,
  useRenameTopicMutation,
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
import { realtimeClient } from '@/shared/api/ws'
import { Button, Dialog, DialogContent, EmptyState } from '@/shared/ui'
import { AgentRunPanel } from './AgentRunPanel'
import { ConversationCanvas } from './ConversationCanvas'
import { ConversationSidebar } from './ConversationSidebar'
import { TopicMembersPanel } from './TopicMembersPanel'

type RightPanelState =
  { mode: 'none' } | { mode: 'members' } | { mode: 'run'; runId?: string; agentId?: string }

const EMPTY_BUCKET: { runs: Record<string, AgentRun>; plans: Record<string, AgentPlan> } = {
  runs: {},
  plans: {},
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : true,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mql = window.matchMedia(query)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    setMatches(mql.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [query])

  return matches
}

export function ChatWorkspacePage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/chat' })
  const search = useSearch({ from: '/_app/projects/$projectId/chat' }) as ChatSearch
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const isXlUp = useMediaQuery('(min-width: 1280px)')

  useEffect(() => {
    if (!projectId) return
    const unsubFrame = realtimeClient.onFrame((frame) => {
      if (frame.scope !== 'project' || frame.projectId !== projectId) return
      if (frame.type.startsWith('topic.')) {
        void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
        return
      }
      if (frame.type === 'message.created' || frame.type === 'message.updated') {
        void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
        void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
      }
    })
    const unsubReconnect = realtimeClient.onReconnect(() => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.topics(projectId) })
      void queryClient.invalidateQueries({ queryKey: chatKeys.dms(projectId) })
    })
    return () => {
      unsubFrame()
      unsubReconnect()
    }
  }, [projectId, queryClient])

  const { data: me } = useMeQuery()
  const { data: project } = useProjectQuery(projectId)
  const topicsQuery = useTopicsQuery(projectId)
  const dmsQuery = useDirectConversationsQuery(projectId)
  const pinTopic = usePinTopicMutation(projectId)
  const createTopic = useCreateTopicMutation(projectId)
  const renameTopic = useRenameTopicMutation(projectId)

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
    if (tab !== 'topics') return []
    return topicMembersQuery.data ?? []
  }, [tab, topicMembersQuery.data])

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

  const selectTopic = useCallback(
    (topicId: string) => {
      setMobileSidebarOpen(false)
      setRightPanel({ mode: 'none' })
      void navigate({
        to: '/projects/$projectId/chat',
        params: { projectId },
        search: { topicId },
        replace: true,
      })
    },
    [navigate, projectId],
  )

  const selectDm = useCallback(
    (dmId: string) => {
      setMobileSidebarOpen(false)
      setRightPanel({ mode: 'none' })
      void navigate({
        to: '/projects/$projectId/chat',
        params: { projectId },
        search: { dm: dmId },
        replace: true,
      })
    },
    [navigate, projectId],
  )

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

  const handleStopRun = useCallback(
    async (run: AgentRun) => {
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
    },
    [projectId],
  )

  const handleSelectRun = useCallback((run: AgentRun) => {
    setRightPanel({ mode: 'run', runId: run.runId, agentId: run.agentId })
  }, [])

  const handleStopRunVoid = useCallback(
    (run: AgentRun) => {
      void handleStopRun(run)
    },
    [handleStopRun],
  )

  const handleOpenMembersPanel = useCallback(() => {
    setRightPanel((prev) => (prev.mode === 'members' ? { mode: 'none' } : { mode: 'members' }))
  }, [])

  const handleInspectAgent = useCallback((agentId: string) => {
    setRightPanel({ mode: 'run', agentId })
  }, [])

  const handleOpenSidebarDrawer = useCallback(() => {
    setMobileSidebarOpen(true)
  }, [])

  const currentUserId = me?.user.id
  const isProjectAdmin = project?.role === 'PROJECT_ADMIN'

  const sidebar = (
    <ConversationSidebar
      projectId={projectId}
      currentUserId={currentUserId}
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
          return true
        } catch (err) {
          toast.error(getErrorMessage(err, '创建话题失败'))
          return false
        }
      }}
      creatingTopic={createTopic.isPending}
      conversations={conversations}
      conversationsLoading={dmsQuery.isLoading}
      selectedDmId={selectedDm?.id}
      onSelectDm={selectDm}
    />
  )

  const membersPanel = selectedTopic ? (
    <TopicMembersPanel
      projectId={projectId}
      topicId={selectedTopic.id}
      isDefaultTopic={Boolean(selectedTopic.defaultTopic)}
      members={members}
      onInspectAgent={handleInspectAgent}
      onClose={() => setRightPanel({ mode: 'none' })}
    />
  ) : null

  const runPanel = activeConversationId ? (
    <AgentRunPanel
      runs={runs}
      selectedRun={inspectedRun}
      plan={inspectedPlan}
      currentUserId={currentUserId}
      isProjectAdmin={isProjectAdmin}
      stoppingRunIds={stoppingRunIds}
      onSelectRun={handleSelectRun}
      onStopRun={handleStopRunVoid}
      onClose={() => setRightPanel({ mode: 'none' })}
    />
  ) : null

  return (
    <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
      <div className="hidden h-full lg:block">{sidebar}</div>

      <Dialog open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <DialogContent
          title="切换会话"
          hideClose
          className="h-[80dvh] max-h-[80dvh] w-[min(92dvw,320px)] overflow-hidden p-0 [&>div:first-child]:sr-only"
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
          renamingTopic={renameTopic.isPending}
          onOpenSidebarDrawer={handleOpenSidebarDrawer}
          onOpenMembersPanel={handleOpenMembersPanel}
          onSelectRun={handleSelectRun}
          onStopRun={handleStopRunVoid}
          onInspectAgent={handleInspectAgent}
          onRenameTopic={
            selectedTopic
              ? async (title) => {
                  try {
                    await renameTopic.mutateAsync({ topicId: selectedTopic.id, title })
                    toast.success('已重命名')
                    return true
                  } catch (err) {
                    toast.error(getErrorMessage(err, '修改失败'))
                    return false
                  }
                }
              : undefined
          }
        />
      ) : (
        <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
          <header className="flex h-[52px] shrink-0 items-center gap-2.5 border-b border-line px-4 lg:hidden">
            <button
              type="button"
              onClick={handleOpenSidebarDrawer}
              aria-label="打开会话列表"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-ink-500 hover:bg-surface-sunken"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>
            <h1 className="text-[15px] font-semibold text-ink-900">
              {tab === 'topics' ? '话题' : '私聊'}
            </h1>
          </header>
          <div className="flex flex-1 items-center justify-center p-8">
            <EmptyState
              icon={<MessageSquare className="h-6 w-6" aria-hidden="true" />}
              title={tab === 'topics' ? '选择一个话题' : '选择或发起私聊'}
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  className="lg:hidden"
                  onClick={handleOpenSidebarDrawer}
                >
                  打开会话列表
                </Button>
              }
            />
          </div>
        </section>
      )}

      {rightPanel.mode === 'members' && membersPanel ? (
        isXlUp ? (
          <div className="h-full">{membersPanel}</div>
        ) : (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setRightPanel({ mode: 'none' })
            }}
          >
            <DialogContent
              title="Topic 成员"
              hideClose
              className="top-0 right-0 left-auto h-dvh max-h-dvh w-[min(100dvw,320px)] translate-x-0 translate-y-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 [&>div:first-child]:sr-only"
            >
              {membersPanel}
            </DialogContent>
          </Dialog>
        )
      ) : null}

      {rightPanel.mode === 'run' && runPanel ? (
        isXlUp ? (
          <div className="h-full">{runPanel}</div>
        ) : (
          <Dialog
            open
            onOpenChange={(open) => {
              if (!open) setRightPanel({ mode: 'none' })
            }}
          >
            <DialogContent
              title="Agent 运行与计划"
              hideClose
              className="top-0 right-0 left-auto h-dvh max-h-dvh w-[min(100dvw,340px)] translate-x-0 translate-y-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 [&>div:first-child]:sr-only"
            >
              {runPanel}
            </DialogContent>
          </Dialog>
        )
      ) : null}
    </div>
  )
}
