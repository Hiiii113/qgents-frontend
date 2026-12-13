import { cleanup, fireEvent, screen } from '@testing-library/react'
import { useLocation } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { chatKeys } from '@/query/chatKeys'
import { useAppUiStore } from '@/store/appUiStore'
import { renderWorkspace } from '@/test/renderWorkspace'
import { AppShell } from './AppShell'

function Address() {
  const { pathname, search } = useLocation()
  return <output>{pathname}{search}</output>
}

afterEach(() => {
  cleanup()
  useAppUiStore.getState().clearContext()
})

it('switches to a conversation with the keyboard without navigating during IME composition', () => {
  useAppUiStore.getState().setCurrentTeam('t1')
  renderWorkspace(
    <AuthProvider><AppShell /><Address /></AuthProvider>,
    '/app/projects/p1/agents',
    '/app/projects/:projectId/*',
    (client) => {
      client.setQueryData(['projects', 'p1'], { id: 'p1', name: '官网', teamId: 't1' })
      client.setQueryData(['teams', 't1'], { id: 't1', name: '团队' })
      client.setQueryData(['teams', 't1', 'projects'], [
        { id: 'p1', name: '官网' },
        { id: 'p2', name: '旧版', status: 'ARCHIVED' },
      ])
      client.setQueryData(['github', 'connections', 't1'], [])
      client.setQueryData(['notifications'], [])
      client.setQueryData(chatKeys.topics('p1'), [{ id: 'g1', title: '设计评审' }])
      client.setQueryData(chatKeys.conversations('p1'), [{ id: 'd1', peer: { displayName: '设计助手' } }])
    },
  )

  fireEvent.keyDown(window, { ctrlKey: true, key: 'k' })
  expect(screen.getByRole('option', { name: /官网/ })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('option', { name: /旧版/ })).toHaveTextContent('已归档')
  const search = screen.getByRole('combobox')
  fireEvent.change(search, { target: { value: '设计' } })
  expect(screen.getAllByRole('option')).toHaveLength(2)
  fireEvent.keyDown(search, { key: 'Enter', isComposing: true })
  expect(screen.getByText('/app/projects/p1/agents')).toBeInTheDocument()
  fireEvent.keyDown(search, { key: 'ArrowDown' })
  fireEvent.keyDown(search, { key: 'Enter' })
  expect(screen.getByText('/app/projects/p1/chat?dm=d1')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  fireEvent.keyDown(window, { metaKey: true, key: 'k' })
  fireEvent.click(screen.getByRole('option', { name: /设计评审/ }))
  expect(screen.getByText('/app/projects/p1/chat?topicId=g1')).toBeInTheDocument()
})
