import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { projectKeys } from '@/entities/project'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

const archivedProject = {
  id: 'p1',
  name: 'Release Archive',
  role: 'PROJECT_ADMIN',
  status: 'ARCHIVED',
}
const activeProject = { ...archivedProject, id: 'p10', name: 'Active Project', status: 'ACTIVE' }
const memberProject = {
  ...archivedProject,
  id: 'p2',
  name: 'Member Archive',
  role: 'PROJECT_MEMBER',
}
const deleteUrl = '/api/v1/projects/p1'

describe('Permanent project deletion', () => {
  let projects: (typeof archivedProject)[]
  const deleteRequest = vi.fn<() => Promise<Response>>()
  const socket: { onmessage?: (event: MessageEvent) => void; close: () => void } = {
    close: vi.fn(),
  }

  beforeEach(() => {
    projects = [archivedProject, activeProject, memberProject]
    deleteRequest.mockReset()
    vi.stubGlobal(
      'WebSocket',
      vi.fn(() => socket),
    )
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://localhost')
      const method = init?.method ?? 'GET'
      if (url.pathname === deleteUrl && method === 'DELETE') return deleteRequest()
      if (url.pathname === '/api/v1/me') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'admin@q.dev', displayName: 'Admin', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url.pathname === '/api/v1/notifications') return jsonResponse({ data: [] })
      if (url.pathname === '/api/v1/projects') {
        return jsonResponse({ data: projects, page: { nextCursor: null, hasMore: false } })
      }
      const project = projects.find((item) => url.pathname === `/api/v1/projects/${item.id}`)
      if (project && method === 'GET') return jsonResponse({ data: project })
      throw new Error(`Unexpected request: ${method} ${url.pathname}`)
    })
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
  })

  afterEach(() => {
    clearSessionTokens()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function openDeleteDialog(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('tab', { name: /已归档/ }))
    const heading = await screen.findByRole('heading', { name: archivedProject.name })
    const card = within(heading.closest('article') as HTMLElement)
    expect(card.getByRole('button', { name: '恢复' })).toBeInTheDocument()
    await user.click(card.getByRole('button', { name: '永久删除' }))
    return within(await screen.findByRole('dialog', { name: '永久删除项目' }))
  }

  it('requires an exact project name and clears the archived card and cached queries after deletion', async () => {
    const user = userEvent.setup()
    const showSuccess = vi.spyOn(toast, 'success')
    let completeDeletion!: (response: Response) => void
    deleteRequest.mockReturnValue(
      new Promise<Response>((resolve) => {
        completeDeletion = resolve
      }),
    )
    const { queryClient } = renderAppAt('/projects')
    queryClient.setQueryData(projectKeys.detail('p1'), archivedProject)
    queryClient.setQueryData(projectKeys.members('p1'), [])
    const dialog = await openDeleteDialog(user)

    expect(dialog.getByText(/对话.*记忆.*Skill.*附件.*工作区.*本地文件/)).toBeInTheDocument()
    expect(dialog.getByText(/无法撤销/)).toBeInTheDocument()
    expect(dialog.getByText(/个人 GitHub 授权.*不受影响/)).toBeInTheDocument()
    expect(dialog.getByText(archivedProject.name)).toBeInTheDocument()

    const input = dialog.getByRole('textbox', { name: /项目名称/ })
    const confirm = dialog.getByRole('button', { name: '确认永久删除' })
    expect(confirm).toBeDisabled()
    await user.type(input, archivedProject.name.toLowerCase())
    expect(confirm).toBeDisabled()
    await user.clear(input)
    await user.type(input, `${archivedProject.name} `)
    expect(confirm).toBeDisabled()
    expect(deleteRequest).not.toHaveBeenCalled()
    await user.keyboard('{Backspace}')
    expect(confirm).toBeEnabled()
    await user.click(confirm)
    expect(deleteRequest).toHaveBeenCalledTimes(1)
    expect(confirm).toBeDisabled()

    projects = projects.filter((project) => project.id !== 'p1')
    completeDeletion(new Response(null, { status: 204 }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(showSuccess).toHaveBeenCalledWith('已永久删除「Release Archive」')
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: archivedProject.name })).not.toBeInTheDocument()
    })
    expect(screen.getByRole('heading', { name: memberProject.name })).toBeInTheDocument()
    expect(queryClient.getQueryState(projectKeys.detail('p1'))).toBeUndefined()
    expect(queryClient.getQueryState(projectKeys.members('p1'))).toBeUndefined()
  })

  it.each([
    { project: memberProject, tab: /已归档/, description: 'an archived project member' },
    { project: activeProject, tab: /进行中/, description: 'an active project admin' },
  ])('hides permanent delete and restore for $description', async ({ project, tab }) => {
    const user = userEvent.setup()
    renderAppAt('/projects')
    await user.click(await screen.findByRole('tab', { name: tab }))
    const heading = await screen.findByRole('heading', { name: project.name })
    const card = within(heading.closest('article') as HTMLElement)
    expect(card.queryByRole('button', { name: '永久删除' })).not.toBeInTheDocument()
    expect(card.queryByRole('button', { name: '恢复' })).not.toBeInTheDocument()
  })

  it('shows the API error and keeps the project name in the open dialog for retry', async () => {
    const user = userEvent.setup()
    const showError = vi.spyOn(toast, 'error')
    const message = '项目仍有运行中的 Agent 任务，请稍后重试'
    deleteRequest.mockResolvedValue(
      jsonResponse({ error: { code: 'PROJECT_HAS_ACTIVE_RUNS', message } }, 409),
    )
    renderAppAt('/projects')
    const dialog = await openDeleteDialog(user)
    const input = dialog.getByRole('textbox', { name: /项目名称/ })
    const confirm = dialog.getByRole('button', { name: '确认永久删除' })
    await user.type(input, archivedProject.name)
    await user.click(confirm)

    await waitFor(() => expect(showError).toHaveBeenCalledWith(message))
    expect(screen.getByRole('dialog', { name: '永久删除项目' })).toBeInTheDocument()
    expect(input).toHaveValue(archivedProject.name)
    expect(confirm).toBeEnabled()
  })

  it.each([
    { projectId: 'p1', destination: '/projects' },
    { projectId: 'p10', destination: '/projects/p10/settings' },
  ])(
    'refreshes the list, evicts deleted data and routes from $projectId to $destination',
    async ({ projectId, destination }) => {
      const { router, queryClient } = renderAppAt(`/projects/${projectId}/settings`)
      await screen.findByLabelText('项目名称')
      await waitFor(() => {
        expect(queryClient.getQueryData(projectKeys.all)).toEqual(
          expect.arrayContaining([expect.objectContaining({ id: 'p1' })]),
        )
      })
      queryClient.setQueryData(projectKeys.detail('p1'), (current) => current ?? archivedProject)
      queryClient.setQueryData(projectKeys.members('p1'), [])
      expect(socket.onmessage).toBeTypeOf('function')

      projects = projects.filter((project) => project.id !== 'p1')
      act(() => {
        socket.onmessage?.(
          new MessageEvent('message', {
            data: JSON.stringify({
              type: 'project.deleted',
              scope: 'project',
              projectId: 'p1',
              resourceId: 'p1',
              payload: {
                projectId: 'p1',
                resourceType: 'PROJECT',
                resourceId: 'p1',
                eventVersion: 1,
                updatedAt: '2026-12-28T00:00:00Z',
              },
            }),
          }),
        )
      })

      await waitFor(() => {
        expect(router.state.location.pathname).toBe(destination)
        expect(queryClient.getQueryData(projectKeys.all)).toEqual([
          expect.objectContaining({ id: 'p10' }),
          expect.objectContaining({ id: 'p2' }),
        ])
        expect(queryClient.getQueryState(projectKeys.detail('p1'))).toBeUndefined()
        expect(queryClient.getQueryState(projectKeys.members('p1'))).toBeUndefined()
      })
    },
  )
})
