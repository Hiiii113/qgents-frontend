import { useEffect, useRef, useState, type RefObject } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { App } from 'antd'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { authApi, notificationApi } from '@/api'
import { useAuth } from '@/context/AuthContext'
import { useAppUiStore } from '@/store/appUiStore'
import { PATHS } from '@/routes/paths'
import { formatApiError } from '@/utils/formatApiError'
import { formatRelativeTime } from '@/utils/formatRelativeTime'
import type { Notification, Project, Team } from '@/types'
import { Avatar, Button, Dialog, Icon, IconButton, Mark, Popover } from '@/components/ui'
import { QuickSwitch } from './QuickSwitch'

type Panel = 'project' | 'search' | 'bell' | 'me'

interface AppBarProps {
  mode: 'project' | 'team' | 'settings'
  teamId: string | null
  team: Team | undefined
  projects: Project[] | undefined
  projectsPending: boolean
  project: Project | undefined
  projectId: string | null
  chatEnabled: boolean
}

export function AppBar({
  mode,
  teamId,
  team,
  projects,
  projectsPending,
  project,
  projectId,
  chatEnabled,
}: AppBarProps) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const meTriggerRef = useRef<HTMLButtonElement>(null)
  const { user } = useAuth()
  const searchLabel = projectId ? '搜索项目、话题或私聊' : '搜索项目'
  const projectTriggerRef = useRef<HTMLButtonElement>(null)
  const close = () => setPanel(null)
  const chatOpen = useAppUiStore((state) => state.chatContextOpen)
  const setChatOpen = useAppUiStore((state) => state.setChatContextOpen)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (document.querySelector('dialog[open]')) return
        event.preventDefault()
        setPanel('search')
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <header className="appbar">
      <Link
        className="appbar__brand"
        to={teamId ? PATHS.teamDetail(teamId) : PATHS.APP}
        aria-label="回到团队首页"
        title="回到团队首页"
      >
        <Mark />
        <span>Qgents</span>
      </Link>
      {chatEnabled ? (
        <IconButton
          label={chatOpen ? '收起会话' : '会话'}
          className="ctx-toggle"
          square
          aria-expanded={chatOpen}
          onClick={() => setChatOpen(!chatOpen)}
        >
          <Icon name="panel" size={20} />
        </IconButton>
      ) : null}
      {mode === 'project' ? (
        <div className="anchored">
          <button
            type="button"
            ref={projectTriggerRef}
            className="crumb"
            title="切换项目"
            aria-haspopup="dialog"
            aria-expanded={panel === 'project'}
            onClick={() => setPanel(panel === 'project' ? null : 'project')}
          >
            <Icon name="grid" size={15} />
            <span className="crumb__value">{project?.name ?? '…'}</span>
            <Icon name="chevron" size={14} />
          </button>
          <Popover
            open={panel === 'project'}
            onClose={close}
            label="切换项目"
            anchorRef={projectTriggerRef}
            align="start"
            className="popover--wide"
          >
            <ProjectMenu
              projects={projects}
              projectsPending={projectsPending}
              currentId={projectId}
              onNavigate={close}
            />
          </Popover>
        </div>
      ) : (
        <span className="crumb__value">{mode === 'settings' ? '设置' : (team?.name ?? '…')}</span>
      )}

      <div className="appbar__right">
        <button
          type="button"
          className="searchbox"
          aria-label={searchLabel}
          aria-haspopup="dialog"
          onClick={() => setPanel('search')}
        >
          <Icon name="search" size={18} />
          <span>{searchLabel}</span>
          <kbd>{navigator.platform.startsWith('Mac') ? '⌘ K' : 'Ctrl K'}</kbd>
        </button>
        <Dialog className="switcher" open={panel === 'search'} onClose={close} title={searchLabel}>
          <QuickSwitch projectId={projectId} projects={projects} pending={projectsPending} onClose={close} />
        </Dialog>
        <div className="anchored">
          <NotificationBell
            open={panel === 'bell'}
            onToggle={() => setPanel(panel === 'bell' ? null : 'bell')}
            onClose={close}
          />
        </div>

        <button
          type="button"
          className="appbar__me"
          ref={meTriggerRef}
          aria-label="打开个人菜单"
          aria-haspopup="dialog"
          aria-expanded={panel === 'me'}
          onClick={() => setPanel(panel === 'me' ? null : 'me')}
        >
          <Avatar name={user?.displayName || '用户'} src={user?.avatarUrl} />
        </button>
        <MeMenu open={panel === 'me'} onClose={close} anchorRef={meTriggerRef} />
      </div>
    </header>
  )
}

function ProjectMenu({
  projects,
  projectsPending,
  currentId,
  onNavigate,
}: {
  projects: Project[] | undefined
  projectsPending: boolean
  currentId: string | null
  onNavigate: () => void
}) {
  const navigate = useNavigate()
  return (
    <>
      <p className="popover__label">切换项目</p>
      {projectsPending ? (
        <p className="popover__empty">正在加载项目…</p>
      ) : !projects?.length ? (
        <p className="popover__empty">当前团队还没有项目。</p>
      ) : (
        <ul className="menu">
          {projects.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="menu__item"
                aria-current={item.id === currentId}
                onClick={() => {
                  onNavigate()
                  navigate(PATHS.projectChat(item.id))
                }}
              >
                <span>{item.name}</span>
                {item.status === 'ARCHIVED' ? <span className="meta">已归档</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function NotificationBell({
  open,
  onToggle,
  onClose,
}: {
  open: boolean
  onToggle: () => void
  onClose: () => void
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationApi.list(),
  })
  const unread = notifications.filter((item) => !item.isRead).length
  const markRead = useMutation({
    mutationFn: (id: string) => notificationApi.markRead(id),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })
  const markAll = useMutation({
    mutationFn: () => notificationApi.markAllRead(),
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  })

  const openNotification = (item: Notification) => {
    if (!item.isRead) markRead.mutate(item.id)
    onClose()
    const target = targetPath(item)
    if (target) navigate(target)
  }

  return (
    <>
      <IconButton
        ref={triggerRef}
        label="通知"
        square
        className="bellbtn"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={onToggle}
      >
        <Icon name="bell" size={19} />
        {unread > 0 ? <span className="dot dot--mark bellbtn__dot" aria-hidden /> : null}
      </IconButton>
      <Popover open={open} onClose={onClose} label="通知" anchorRef={triggerRef} align="end" className="popover--bell">
        <div className="bell__head">
          <p className="popover__label">通知</p>
          {notifications.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={unread === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
              icon={<Icon name="check" size={14} />}
            >
              全部已读
            </Button>
          ) : null}
        </div>
        {notifications.length === 0 ? (
          <div className="bell__empty">
            <span className="bell__empty-icon" aria-hidden>
              <Icon name="bell" size={20} />
            </span>
            <p className="bell__empty-title">暂无通知</p>
            <p className="bell__empty-desc">有人提到你或邀请你时会出现在这里</p>
          </div>
        ) : (
          <ul className="menu bell__list">
            {notifications.map((item) => (
              <li key={item.id}>
                <button type="button" className="menu__item" onClick={() => openNotification(item)}>
                  <span>
                    <span className="notif__title">
                      {!item.isRead ? <span className="dot dot--mark" aria-hidden /> : null}
                      {item.title}
                    </span>
                    <span className="notif__meta">
                      {item.description ? `${item.description} · ` : ''}
                      {formatRelativeTime(item.createdAt)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Popover>
    </>
  )
}

/** 通知 → 目标路由；没有对应项目时留在原页。 */
function targetPath(item: Notification): string | null {
  if (item.kind === 'INVITED') return PATHS.JOIN_TEAM
  if (!item.projectId) return null
  return PATHS.projectChat(
    item.projectId,
    item.kind === 'MESSAGE_MENTION' ? item.resourceId : undefined,
    item.topicId,
  )
}

/** 头像菜单：昵称默认是文本，点旁边的编辑图标才进入输入；底部只保留退出登录。 */
function MeMenu({ open, onClose, anchorRef }: {
  open: boolean
  onClose: () => void
  anchorRef: RefObject<HTMLElement | null>
}) {
  const navigate = useNavigate()
  const { message } = App.useApp()
  const { user, logout, updateUser } = useAuth()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user?.displayName ?? '')
  const dirty = name.trim() !== (user?.displayName ?? '')
  const save = useMutation({
    mutationFn: (displayName: string) => authApi.updateMe({ displayName }),
    onSuccess: (updated) => {
      updateUser(updated)
      setName(updated.displayName)
      setEditing(false)
      void message.success('昵称已更新')
    },
    onError: (error) => void message.error(formatApiError(error)),
  })

  useEffect(() => {
    if (!open) return
    setEditing(false)
    setName(user?.displayName ?? '')
  }, [open, user?.displayName])

  function cancelEditing() {
    setName(user?.displayName ?? '')
    setEditing(false)
  }

  function submitName() {
    const next = name.trim()
    if (!next || save.isPending) return
    if (!dirty) {
      setEditing(false)
      return
    }
    save.mutate(next)
  }

  return (
    <Popover open={open} onClose={onClose} label="账户菜单" anchorRef={anchorRef} align="end" className="popover--me">
      <div className="popover__me">
        <Avatar name={user?.displayName ?? '我'} src={user?.avatarUrl} size="lg" />
        <div className="od-fill">
          {editing ? (
            <div className="me-editor">
              <label className="sr" htmlFor="me-name">
                昵称
              </label>
              <input
                id="me-name"
                className="inline-edit"
                value={name}
                maxLength={120}
                autoFocus
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitName()
                  if (event.key === 'Escape') cancelEditing()
                }}
              />
              <IconButton
                label="保存昵称"
                square
                disabled={!dirty || !name.trim() || save.isPending}
                onClick={submitName}
              >
                <Icon name="check" size={14} />
              </IconButton>
            </div>
          ) : (
            <div className="me-name-row">
              <span className="me-name">{user?.displayName ?? '用户'}</span>
              <button
                type="button"
                className="me-edit"
                aria-label="修改昵称"
                title="修改昵称"
                onClick={() => setEditing(true)}
              >
                <Icon name="edit" size={13} />
              </button>
            </div>
          )}
          <p className="meta mono">{user?.email}</p>
        </div>
      </div>
      <div className="popover__foot">
        <button
          type="button"
          className="menu__item menu__item--quiet"
          onClick={async () => {
            await logout()
            onClose()
            navigate(PATHS.LOGIN, { replace: true })
          }}
        >
          退出登录
        </button>
      </div>
    </Popover>
  )
}
