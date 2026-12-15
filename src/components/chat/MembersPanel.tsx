import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '@/context/AuthContext'
import type { ChatMember } from '@/types/chat'
import { formatApiError } from '@/utils/formatApiError'
import { Avatar, Button, Icon, IconButton, Skeleton, Tag } from '@/components/ui'
import { clampContextMenuPosition, type AgentMemberRunState } from './agentRunRows'

interface AgentContextMenuState {
  member: ChatMember
  anchorX: number
  anchorY: number
  triggerEl: HTMLElement | null
  stopAvailable: boolean
}

/** 话题成员侧栏：展示当前 Topic 的人与 Agent 实时运行状态，点按状态或右键可打开运行菜单。 */
export function MembersPanel({
  groupTitle,
  members,
  pending,
  error,
  onRetry,
  onClose,
  onInvite,
  inviteDisabled,
  agentStates,
  stoppingAgentId,
  onStopAgent,
  onOpenAgentPlan,
  onMention,
}: {
  groupTitle: string
  members: ChatMember[] | undefined
  pending: boolean
  error: unknown
  onRetry: () => void
  onClose: () => void
  onInvite: () => void
  inviteDisabled: boolean
  agentStates?: Map<string, AgentMemberRunState>
  stoppingAgentId?: string | null
  onStopAgent?: (member: ChatMember) => void
  onOpenAgentPlan?: (member: ChatMember) => void
  onMention?: (member: ChatMember) => void
}) {
  const { user } = useAuth()
  const users = (members ?? []).filter((member) => member.memberType === 'USER')
  const agents = (members ?? []).filter((member) => member.memberType === 'AGENT')
  const runningCount = agents.reduce((count, agent) => {
    const state = agentStates?.get(agent.id)
    return state ? count + 1 : count
  }, 0)

  const [menu, setMenu] = useState<AgentContextMenuState | null>(null)
  const [menuPos, setMenuPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 })
  const menuRef = useRef<HTMLDivElement>(null)
  const stopButtonRef = useRef<HTMLButtonElement>(null)
  const firstActionRef = useRef<HTMLButtonElement>(null)

  const closeMenu = useCallback((restoreFocus = false) => {
    setMenu((current) => {
      if (restoreFocus && current?.triggerEl) {
        requestAnimationFrame(() => current.triggerEl?.focus())
      }
      return null
    })
  }, [])

  // 目标 Agent 结束或进入停止中时自动关闭右键菜单。
  const menuTargetId = menu?.member.id
  const menuAgentRunning = Boolean(
    menu?.member.memberType === 'AGENT' &&
      menuTargetId &&
      agentStates?.get(menuTargetId)?.status === 'RUNNING' &&
      agentStates?.get(menuTargetId)?.canStop &&
      stoppingAgentId !== menuTargetId,
  )
  useEffect(() => {
    if (menu?.stopAvailable && !menuAgentRunning) setMenu(null)
  }, [menu, menuAgentRunning])

  useLayoutEffect(() => {
    if (!menu) return
    const rect = menuRef.current?.getBoundingClientRect()
    setMenuPos(
      clampContextMenuPosition(
        menu.anchorX,
        menu.anchorY,
        rect?.width ?? 0,
        rect?.height ?? 0,
        window.innerWidth,
        window.innerHeight,
      ),
    )
    ;(stopButtonRef.current ?? firstActionRef.current)?.focus()
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) return
      if (menu.triggerEl instanceof HTMLButtonElement && menu.triggerEl.contains(event.target as Node)) return
      closeMenu(false)
    }
    const onContextMenu = (event: MouseEvent) => {
      if (menuRef.current?.contains(event.target as Node)) {
        event.preventDefault()
      }
    }
    const onWindowChange = () => closeMenu(false)
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('contextmenu', onContextMenu)
    window.addEventListener('blur', onWindowChange)
    window.addEventListener('resize', onWindowChange)
    window.addEventListener('scroll', onWindowChange, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('contextmenu', onContextMenu)
      window.removeEventListener('blur', onWindowChange)
      window.removeEventListener('resize', onWindowChange)
      window.removeEventListener('scroll', onWindowChange, true)
    }
  }, [menu, closeMenu])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (menu) {
        event.preventDefault()
        closeMenu(true)
        return
      }
      // 邀请成员弹窗打开时，Esc 先交给原生 dialog。
      if (document.querySelector('dialog[open]')) return
      onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menu, closeMenu, onClose])

  const openAgentMenu = useCallback(
    (member: ChatMember, anchorX: number, anchorY: number, triggerEl: HTMLElement | null) => {
      const stopAvailable =
        member.memberType === 'AGENT' &&
        agentStates?.get(member.id)?.status === 'RUNNING' &&
        agentStates?.get(member.id)?.canStop === true &&
        stoppingAgentId !== member.id
      setMenu((current) => current?.triggerEl === triggerEl && triggerEl instanceof HTMLButtonElement
        ? null
        : { member, anchorX, anchorY, triggerEl, stopAvailable })
    },
    [agentStates, stoppingAgentId],
  )

  const handleStopClick = useCallback(() => {
    if (!menu || !onStopAgent) return
    const target = menu.member
    closeMenu(true)
    onStopAgent(target)
  }, [menu, onStopAgent, closeMenu])

  const handleMentionClick = useCallback(() => {
    if (!menu || !onMention) return
    const member = menu.member
    closeMenu(false)
    onMention(member)
  }, [menu, onMention, closeMenu])

  return (
    <aside id="group-members-panel" className="sidepanel members-panel is-open" aria-label="话题成员">
      <header className="sidepanel__head members-panel__head">
        <div className="members-panel__head-main">
          <p className="sidepanel__title od-truncate">{groupTitle}</p>
          <p className="members-panel__stats">
            {pending
              ? '正在加载'
              : `成员 ${members?.length ?? 0} · Agent ${agents.length}${runningCount ? ` · 运行中 ${runningCount}` : ''}`}
          </p>
        </div>
        <IconButton label="收起成员列表" square onClick={onClose}>
          <Icon name="close" size={18} />
        </IconButton>
      </header>

      <div className="members-panel__body">
        {pending ? <Skeleton rows={4} /> : null}
        {!pending && error ? (
          <div className="err-block">
            <p className="err">{formatApiError(error)}</p>
            <Button
              variant="link"
              size="sm"
              onClick={onRetry}
              icon={<Icon name="refresh" size={15} />}
            >
              重试
            </Button>
          </div>
        ) : null}
        {!pending && !error ? (
          users.length || agents.length ? (
            <>
              {users.length ? (
                <MemberGroup
                  label="成员"
                  members={users}
                  selfId={user?.id}
                  onMention={onMention}
                  onOpenAgentMenu={openAgentMenu}
                  menuMemberId={menu?.member.id ?? null}
                />
              ) : null}
              {agents.length ? (
                <MemberGroup
                  label="Agent"
                  members={agents}
                  agent
                  agentStates={agentStates}
                  stoppingAgentId={stoppingAgentId}
                  menuAgentId={menu?.member.id ?? null}
                  canStopAgent={Boolean(onStopAgent)}
                  onOpenAgentMenu={openAgentMenu}
                  onOpenAgentPlan={onOpenAgentPlan}
                  onMention={onMention}
                />
              ) : null}
            </>
          ) : (
            <p className="meta">这个 Topic 还没有成员。</p>
          )
        ) : null}
      </div>

      <footer className="sidepanel__foot">
        <Button
          variant="quiet"
          block
          icon={<Icon name="plus" size={14} />}
          disabled={inviteDisabled}
          onClick={onInvite}
        >
          邀请成员 / Agent
        </Button>
      </footer>

      {menu && (onStopAgent || onMention)
        ? createPortal(
            <div
              ref={menuRef}
              className="member-menu"
              role="menu"
              aria-label={`${menu.member.displayName} 操作`}
              style={{ left: `${menuPos.left}px`, top: `${menuPos.top}px` }}
            >
              <div className="member-menu__head od-truncate">{menu.member.displayName}</div>
              {onMention && menu.member.id !== user?.id ? (
                <button
                  ref={firstActionRef}
                  type="button"
                  role="menuitem"
                  className="member-menu__item"
                  onClick={handleMentionClick}
                >
                  <Icon name="at" size={14} />
                  <span>提及{menu.member.displayName}</span>
                </button>
              ) : null}
              {menu.stopAvailable && onStopAgent && menuAgentRunning ? (
                <button
                  ref={stopButtonRef}
                  type="button"
                  role="menuitem"
                  className="member-menu__item member-menu__item--danger"
                  onClick={handleStopClick}
                >
                  <Icon name="stop" size={13} />
                  <span>停止运行</span>
                </button>
              ) : null}
              {!onMention && !menu.stopAvailable ? (
                <span className="member-menu__empty">暂无可用操作</span>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </aside>
  )
}

function MemberGroup({
  label,
  members,
  agent,
  selfId,
  agentStates,
  stoppingAgentId,
  menuAgentId,
  menuMemberId,
  canStopAgent,
  onOpenAgentMenu,
  onOpenAgentPlan,
  onMention,
}: {
  label: string
  members: ChatMember[]
  agent?: boolean
  selfId?: string
  agentStates?: Map<string, AgentMemberRunState>
  stoppingAgentId?: string | null
  menuAgentId?: string | null
  menuMemberId?: string | null
  canStopAgent?: boolean
  onMention?: (member: ChatMember) => void
  onOpenAgentMenu?: (
    member: ChatMember,
    anchorX: number,
    anchorY: number,
    triggerEl: HTMLElement | null,
  ) => void
  onOpenAgentPlan?: (member: ChatMember) => void
}) {
  return (
    <section className="members-panel__group" aria-label={label}>
      <p className="members-panel__label">
        {label}
        <span className="meta">{members.length}</span>
      </p>
      <ul className="members-panel__list">
        {members.map((member) => {
          const runState = agent ? agentStates?.get(member.id) : undefined
          const status =
            agent && (stoppingAgentId === member.id || runState?.status === 'CANCELLING')
              ? 'CANCELLING'
              : agent && runState?.status === 'RUNNING'
                ? 'RUNNING'
                : 'IDLE'
          const stoppable = Boolean(agent && canStopAgent && runState?.canStop && status === 'RUNNING')
          const menuOpen = menuMemberId === member.id || Boolean(agent && menuAgentId === member.id)
          const secondaryText = agent
            ? status === 'CANCELLING'
              ? '正在停止…'
              : status === 'RUNNING'
                ? runState?.activity || '正在运行'
                : member.description || null
            : member.email || null

          const canMention = Boolean(onMention && member.id !== selfId)
          const hasMemberActions = canMention || stoppable

          const handleContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
            if (!hasMemberActions || !onOpenAgentMenu) return
            event.preventDefault()
            const trigger = event.currentTarget
            onOpenAgentMenu(member, event.clientX, event.clientY, trigger)
          }

          const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
            if (!hasMemberActions || !onOpenAgentMenu) return
            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
              event.preventDefault()
              const rect = event.currentTarget.getBoundingClientRect()
              onOpenAgentMenu(
                member,
                rect.left + rect.width / 2,
                rect.bottom,
                event.currentTarget,
              )
            }
          }

          return (
            <li
              className={`member-row${stoppable ? ' member-row--stoppable' : ''}${menuOpen ? ' member-row--menu-open' : ''}`}
              key={`${member.memberType}:${member.id}`}
              data-member-id={member.id}
              data-member-type={member.memberType}
              data-agent-status={agent ? status : undefined}
            >
              <button
                type="button"
                className="member-row__avatar-button"
                aria-label={`成员操作：${member.displayName}`}
                aria-haspopup={hasMemberActions ? 'menu' : undefined}
                aria-expanded={menuOpen}
                disabled={!hasMemberActions}
                title={hasMemberActions ? `操作 ${member.displayName}` : member.displayName}
                onClick={(event) => {
                  if (!hasMemberActions || !onOpenAgentMenu) return
                  const rect = event.currentTarget.getBoundingClientRect()
                  onOpenAgentMenu(member, rect.left, rect.bottom, event.currentTarget)
                }}
                onContextMenu={canMention || stoppable ? handleContextMenu : undefined}
                onKeyDown={handleKeyDown}
              >
                <Avatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  type={agent ? 'agent' : 'user'}
                  size="sm"
                />
              </button>
              {agent && onOpenAgentPlan ? (
                <button
                  type="button"
                  className="member-row__plan-trigger"
                  aria-label={`查看 ${member.displayName} 的计划`}
                  onClick={() => onOpenAgentPlan(member)}
                >
                  <span className="od-fill member-row__body">
                    <span className="member-row__name">{member.displayName}</span>
                    {secondaryText ? (
                      <span
                        className={`meta od-truncate${status === 'RUNNING' ? ' member-row__activity' : ''}`}
                      >
                        {secondaryText}
                      </span>
                    ) : null}
                  </span>
                </button>
              ) : (
                <>
                                    <span className="od-fill member-row__body">
                    <span className="member-row__name">{member.displayName}</span>
                    {secondaryText ? (
                      <span
                        className={`meta od-truncate${status === 'RUNNING' ? ' member-row__activity' : ''}`}
                      >
                        {secondaryText}
                      </span>
                    ) : null}
                  </span>
                </>
              )}
              {stoppable && onOpenAgentMenu ? (
                <button
                  type="button"
                  className="member-row__run"
                  aria-label={`${member.displayName} 运行中`}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  onClick={(event) => {
                    const trigger = event.currentTarget
                    const rect = trigger.getBoundingClientRect()
                    onOpenAgentMenu(member, rect.left, rect.bottom, trigger)
                  }}
                >
                  <Tag tone="ok">运行中<Icon name="chevron" size={13} /></Tag>
                </button>
              ) : agent ? (
                status === 'RUNNING' ? (
                  <Tag tone="ok" icon="activity">
                    运行中
                  </Tag>
                ) : status === 'CANCELLING' ? (
                  <Tag tone="wait" icon="stop">
                    停止中
                  </Tag>
                ) : (
                  <Tag tone="agent">空闲</Tag>
                )
              ) : member.id === selfId ? (
                <Tag tone="readonly">你</Tag>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
