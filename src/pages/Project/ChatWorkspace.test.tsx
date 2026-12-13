import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { AuthProvider } from '@/context/AuthProvider'
import { chatKeys } from '@/query/chatKeys'
import { useAppUiStore } from '@/store/appUiStore'
import { renderWorkspace } from '@/test/renderWorkspace'
import ChatWorkspace from './ChatWorkspace'

afterEach(cleanup)

it('keeps the conversation drawer open while browsing tabs and leaves the current view on dismissal', () => {
  renderWorkspace(
    <AuthProvider><ChatWorkspace /></AuthProvider>,
    '/app/projects/p1/chat?view=direct',
    '/app/projects/:projectId/chat',
    (client) => {
      client.setQueryData(['projects', 'p1'], { id: 'p1', teamId: 't1' })
      client.setQueryData(chatKeys.topics('p1'), [{ id: 'g1', title: '设计评审' }])
      client.setQueryData(chatKeys.conversations('p1'), [])
      useAppUiStore.getState().setChatContextOpen(true)
    },
  )

  fireEvent.click(screen.getByRole('tab', { name: '话题' }))
  const drawer = screen.getByRole('dialog', { name: '会话列表' })
  expect(within(drawer).getByText('设计评审')).toBeInTheDocument()
  fireEvent.click(within(drawer).getByRole('button', { name: '关闭会话列表' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByText('选择一条私聊')).toBeInTheDocument()
})
