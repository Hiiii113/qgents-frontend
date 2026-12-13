import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { chatApi } from '@/api/chat'
import { directMessageApi } from '@/api/directMessage'
import { Icon, IconButton, type IconName } from '@/components/ui'
import { chatKeys } from '@/query/chatKeys'
import { PATHS } from '@/routes/paths'
import type { Project } from '@/types'

interface Destination {
  title: string
  description?: string | null
  current?: boolean
  archived?: boolean
  kind: '话题' | '私聊' | '项目'
  to: string
}

const icons: Record<Destination['kind'], IconName> = { 话题: 'hash', 私聊: 'chat', 项目: 'grid' }

export function QuickSwitch({ projectId, projects, pending, onClose }: {
  projectId: string | null
  projects?: Project[]
  pending: boolean
  onClose: () => void
}) {
  const navigate = useNavigate()
  const [term, setTerm] = useState('')
  const [index, setIndex] = useState(0)
  const selected = useRef<HTMLButtonElement>(null)
  const id = projectId ?? ''
  const topics = useQuery({
    queryKey: chatKeys.topics(id),
    queryFn: () => chatApi.topics(id),
    enabled: Boolean(id),
  })
  const direct = useQuery({
    queryKey: chatKeys.conversations(id),
    queryFn: () => directMessageApi.conversations(id),
    enabled: Boolean(id),
  })
  const items: Destination[] = [
    ...(topics.data ?? []).map((topic) => ({
      title: topic.title,
      kind: '话题' as const,
      to: PATHS.projectChat(id, undefined, topic.id),
    })),
    ...(direct.data ?? []).map((item) => ({
      title: item.peer.displayName,
      kind: '私聊' as const,
      to: PATHS.projectChat(id) + '?dm=' + encodeURIComponent(item.id),
    })),
    ...(projects ?? []).map((project) => ({
      title: project.name,
      description: project.description,
      current: project.id === id,
      archived: project.status === 'ARCHIVED',
      kind: '项目' as const,
      to: PATHS.projectChat(project.id),
    })),
  ]
  const keyword = term.trim().toLowerCase()
  const matches = items.filter((item) =>
    item.title.toLowerCase().includes(keyword) || item.description?.toLowerCase().includes(keyword),
  )
  const active = Math.min(index, matches.length - 1)

  useEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest' })
  }, [active, term])

  function choose(item: Destination) {
    onClose()
    navigate(item.to)
  }

  return (
    <>
      <div className="switcher__field">
        <Icon name="search" size={21} />
        <input
          role="combobox"
          aria-label="快速切换"
          aria-expanded
          aria-controls="destinations"
          aria-activedescendant={active >= 0 ? 'destination-' + active : undefined}
          placeholder={id ? '项目名、话题或私聊对象' : '输入项目名称或描述'}
          value={term}
          onChange={(event) => {
            setTerm(event.target.value)
            setIndex(0)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || !matches.length) return
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              const delta = event.key === 'ArrowDown' ? 1 : -1
              setIndex((active + delta + matches.length) % matches.length)
            } else if (event.key === 'Enter') {
              event.preventDefault()
              choose(matches[active])
            }
          }}
        />
        <IconButton square label="关闭搜索" onClick={onClose}><Icon name="close" /></IconButton>
      </div>
      <div className="switcher__list" id="destinations" role="listbox" aria-label="搜索结果">
        {matches.map((item, row) => (
          <button
            key={item.to}
            ref={active === row ? selected : undefined}
            className="switcher__item"
            role="option"
            id={'destination-' + row}
            aria-selected={active === row}
            aria-current={item.current ? 'page' : undefined}
            type="button"
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(item)}
          >
            <Icon name={icons[item.kind]} size={17} />
            <span className="od-truncate od-fill">{item.title}</span>
            <span className="meta">{item.archived ? '项目 · 已归档' : item.kind}</span>
            <Icon name="arrow-right" />
          </button>
        ))}
        {!matches.length && (
          <p className="popover__empty">
            {pending || topics.isLoading || direct.isLoading ? '正在加载…' : '没有匹配的结果'}
          </p>
        )}
      </div>
      {topics.isError || direct.isError ? <p className="err">部分会话加载失败</p> : null}
      <div className="switcher__keys" aria-hidden>
        <kbd>↑ ↓</kbd>选择 <kbd>Enter</kbd>打开 <kbd>Esc</kbd>关闭
      </div>
    </>
  )
}
