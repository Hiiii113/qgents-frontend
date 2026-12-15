import { lazy, Suspense, useCallback, useMemo, useState } from 'react'
import { App } from 'antd'
import { useQueryClient, type InfiniteData } from '@tanstack/react-query'
import { directMessageApi } from '@/api/directMessage'
import { useAuth } from '@/context/AuthContext'
import type { Page } from '@/types/api'
import { messageField, type ChatMember, type ChatMessage, type SendChatMessage } from '@/types/chat'
import type { DirectConversation } from '@/types/directMessage'
import { formatApiError } from '@/utils/formatApiError'
import { Avatar, Button, Icon, Tag } from '@/components/ui'
import { AgentRunPanel } from './AgentRunPanel'
import { ChatComposer } from './ChatComposer'
import { ChatMessageList } from './ChatMessageList'
import { canStopRun } from './agentRunRows'
import { useAgentRunPanel } from './useAgentRunPanel'
import { RunStopBar } from './RunStopBar'
import { chatKeys, mergeChatMessages, useDirectMessages } from './useChatMessages'
import './chat.css'

const AttachmentPreviewLazy = lazy(async () => ({
  default: (await import('./AttachmentPreview')).AttachmentPreview,
}))

/**
 * 一对一私聊画布：与 Topic 共用整条消息列表、工作状态条和右侧 Agent 运行/计划面板。
 */
export function DirectMessagePanel({
  projectId,
  projectName: _projectName,
  conversation,
  archived,
  contextPanel,
}: {
  projectId: string
  projectName: string
  conversation: DirectConversation
  archived: boolean
  contextPanel: React.ReactNode
}) {
  const { message } = App.useApp()
  const { user } = useAuth()
  const client = useQueryClient()
  const [reply, setReply] = useState<ChatMessage | null>(null)
  const [preview, setPreview] = useState<ChatMessage | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [readingLatest, setReadingLatest] = useState(true)
  const chat = useDirectMessages(projectId, conversation.id, readingLatest)
  const peer = conversation.peer
  const isAgentPeer = peer.type === 'AGENT'

  const participants = useMemo<ChatMember[]>(
    () => [
      {
        id: peer.id,
        displayName: peer.displayName,
        avatarUrl: peer.avatarUrl,
        memberType: peer.type,
      },
    ],
    [peer],
  )
  const agentNames = useMemo(
    () => new Map<string, string>(isAgentPeer ? [[peer.id, peer.displayName]] : []),
    [isAgentPeer, peer.id, peer.displayName],
  )

  const {
    agentRuns, inspectedAgent, activeInspectedRun, inspectedPlan, planLoading, planError,
    loadInspectedPlan, openAgentPanel, openRunPanel, closeRunPanel, stopRun, handleStopRun, workRuns,
  } = useAgentRunPanel({
    projectId, topicId: conversation.id, currentUserId: user?.id, isProjectAdmin: false, agentNames,
  })

  const togglePeerPlanPanel = useCallback(() => {
    if (!isAgentPeer) return
    if (inspectedAgent) {
      closeRunPanel()
    } else {
      openAgentPanel({
        agentId: peer.id,
        agentName: peer.displayName,
        agentAvatarUrl: peer.avatarUrl ?? null,
      })
    }
  }, [inspectedAgent, closeRunPanel, isAgentPeer, openAgentPanel, peer.avatarUrl, peer.displayName, peer.id])

  const locate = useCallback(
    async (id: string) => {
      if (!id) return
      setTargetId(null)
      try {
        const item = await directMessageApi.message(projectId, conversation.id, id)
        client.setQueryData<InfiniteData<Page<ChatMessage>, string | undefined>>(
          chatKeys.conversationMessages(projectId, conversation.id),
          (current) => mergeChatMessages(current, [item]),
        )
        setTargetId(id)
      } catch (error) {
        void message.error(formatApiError(error))
      }
    },
    [client, projectId, conversation.id, message],
  )

  const send = useCallback((body: SendChatMessage) => chat.send.mutateAsync(body), [chat.send])


  if (chat.query.isPending) {
    return (
      <div className="body">
        {contextPanel}
        <main className="canvas">
          <div className="canvas-status">正在加载私聊…</div>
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
              <p className="h3">私聊暂时无法显示</p>
              <p className="err" role="alert">{formatApiError(chat.query.error)}</p>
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
              <Avatar name={peer.displayName} src={peer.avatarUrl} type={isAgentPeer ? 'agent' : 'user'} />
              <div className="chathead__peer">
                <h1 className="h2 chathead__title">{peer.displayName}</h1>
                {isAgentPeer ? <Tag tone="agent">Agent</Tag> : null}
              </div>
            </div>
            {isAgentPeer ? (
              <div className="chathead__actions">
                <Button
                  className="chathead__members"
                  variant="ghost"
                  aria-label="计划"
                  aria-expanded={Boolean(inspectedAgent)}
                  onClick={togglePeerPlanPanel}
                >
                  <Icon name="panel" size={18} />
                  计划
                </Button>
              </div>
            ) : null}
          </header>

          {chat.syncError || agentRuns.error ? (
            <p className="chat-notice chat-notice--error" role="alert">
              <Icon name="alert" size={16} aria-hidden />
              <span>聊天状态暂时不可用，连接恢复后会自动更新。</span>
              {agentRuns.error ? (
                <Button
                  variant="link"
                  size="sm"
                  onClick={agentRuns.retry}
                  icon={<Icon name="refresh" size={15} />}
                >
                  重试
                </Button>
              ) : null}
            </p>
          ) : null}
          {archived ? (
            <p className="chat-notice">项目已归档，可以查看历史消息，恢复项目后可继续聊天。</p>
          ) : null}

          <ChatMessageList
            messages={chat.messages}
            projectId={projectId}
            currentUserId={user?.id}
            participants={participants}
            loading={false}
            hasMore={Boolean(chat.query.hasNextPage)}
            loadingOlder={chat.query.isFetchingNextPage}
            targetId={targetId}
            onLoadOlder={chat.query.fetchNextPage}
            onReadingLatestChange={setReadingLatest}
            onReply={setReply}
            onPreview={setPreview}
            onLocate={(id) => void locate(id)}
            onOpenAgentPlan={isAgentPeer ? openAgentPanel : undefined}
            emptyTitle="还没有消息"
            emptyDescription={
              isAgentPeer
                ? `给 ${peer.displayName} 发消息就会开始处理，回复会出现在这里。`
                : `这里只有你和 ${peer.displayName} 能看到，说点什么开始吧。`
            }
          />

          <ChatComposer
            key={conversation.id}
            draftKey={`qgents:dm-draft:${user?.id}:${projectId}:${conversation.id}`}
            projectId={projectId}
            reply={reply}
            recipients={[]}
            allowMentions={false}
            placeholder={
              isAgentPeer
                ? `给 ${peer.displayName} 发消息，它会直接开始处理`
                : `给 ${peer.displayName} 发消息`
            }
            onSend={send}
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

      {inspectedAgent ? (
        <>
          <button
            type="button"
            className="scrim scrim--panel"
            aria-label="关闭侧栏"
            onClick={closeRunPanel}
          />
          <AgentRunPanel
            agent={inspectedAgent}
            activeRun={activeInspectedRun}
            plan={inspectedPlan}
            planLoading={planLoading}
            planError={planError}
            onRetryPlan={() => void loadInspectedPlan(inspectedAgent.agentId)}
            canStop={
              activeInspectedRun ? canStopRun(activeInspectedRun, user?.id, false) : false
            }
            stopping={
              Boolean(
                activeInspectedRun &&
                  stopRun.isPending &&
                  stopRun.variables?.runId === activeInspectedRun.runId,
              )
            }
            onStop={handleStopRun}
            onClose={closeRunPanel}
          />
        </>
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
