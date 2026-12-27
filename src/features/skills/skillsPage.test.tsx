import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppRouter } from '@/app/router'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function renderSkills(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const baseRouter = createAppRouter()
  const router = createRouter({
    routeTree: baseRouter.routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

interface MockSkill {
  id: string
  projectId: string
  name: string
  description: string
  content: string
  tags: string[]
  visibility: 'PRIVATE' | 'PROJECT_SHARED'
  status: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED' | 'REJECTED' | 'ARCHIVED'
  creator: { id: string; displayName: string; avatarUrl: null }
  rejectionReason: string | null
}

describe('SkillsPage external workflow', () => {
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it('uploads, edits (retaining draft on failure), submits for review, rejects, and approves a Skill', async () => {
    const user = userEvent.setup()
    let failNextPatch = true
    let skills: MockSkill[] = [
      {
        id: 's1',
        projectId: 'p1',
        name: '部署检查',
        description: '上线前核对清单',
        content: '# 部署检查\n- 检查环境变量',
        tags: ['deploy'],
        visibility: 'PROJECT_SHARED',
        status: 'REJECTED',
        creator: { id: 'u1', displayName: 'Alice', avatarUrl: null },
        rejectionReason: '请补充回滚步骤',
      },
    ]

    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input)
      const method = (init?.method ?? 'GET').toUpperCase()

      if (url === '/api/v1/me' && method === 'GET') {
        return jsonResponse({
          data: {
            user: { id: 'u1', email: 'alice@qgents.dev', displayName: 'Alice', avatarUrl: null },
            projects: [],
          },
        })
      }
      if (url === '/api/v1/notifications' && method === 'GET') return jsonResponse({ data: [] })
      if (url.startsWith('/api/v1/projects?') && method === 'GET') {
        return jsonResponse({ data: [], page: { nextCursor: null, hasMore: false } })
      }
      if (url === '/api/v1/projects/p1' && method === 'GET') {
        return jsonResponse({
          data: {
            id: 'p1',
            name: '核心项目',
            description: '',
            role: 'PROJECT_ADMIN',
            status: 'ACTIVE',
            memberCount: 2,
            avatarUrl: null,
          },
        })
      }
      if (url === '/api/v1/projects/p1/skills' && method === 'GET') {
        return jsonResponse({ data: skills })
      }
      if (url === '/api/v1/projects/p1/skills/preview' && method === 'POST') {
        return jsonResponse({
          data: { name: '代码评审规范', description: 'PR 审查指南', content: '# 规范' },
        })
      }
      if (url === '/api/v1/projects/p1/skills' && method === 'POST') {
        const formData = init?.body as FormData
        const tags = JSON.parse(String(formData.get('tags') ?? '[]')) as string[]
        const created: MockSkill = {
          id: 's2',
          projectId: 'p1',
          name: '代码评审规范',
          description: 'PR 审查指南',
          content: '# 代码评审规范\n先看测试再看实现',
          tags,
          visibility: 'PROJECT_SHARED',
          status: 'DRAFT',
          creator: { id: 'u1', displayName: 'Alice', avatarUrl: null },
          rejectionReason: null,
        }
        skills = [created, ...skills]
        return jsonResponse({ data: created }, 201)
      }
      if (url === '/api/v1/projects/p1/skills/s1' && method === 'PATCH') {
        if (failNextPatch) {
          failNextPatch = false
          return jsonResponse({ error: { code: 'CONFLICT', message: '版本冲突' } }, 409)
        }
        const body = JSON.parse(String(init?.body)) as { content: string; tags: string[] }
        skills = skills.map((s) =>
          s.id === 's1' ? { ...s, content: body.content, tags: body.tags } : s,
        )
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }
      if (url === '/api/v1/projects/p1/skills/s1/submit-review' && method === 'POST') {
        skills = skills.map((s) =>
          s.id === 's1' ? { ...s, status: 'PENDING_REVIEW', rejectionReason: null } : s,
        )
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }
      if (url === '/api/v1/projects/p1/skills/s1/reject' && method === 'POST') {
        const body = JSON.parse(String(init?.body)) as { reason: string }
        skills = skills.map((s) =>
          s.id === 's1' ? { ...s, status: 'REJECTED', rejectionReason: body.reason } : s,
        )
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }
      if (url === '/api/v1/projects/p1/skills/s1/approve' && method === 'POST') {
        skills = skills.map((s) => (s.id === 's1' ? { ...s, status: 'PUBLISHED' } : s))
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }

      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    renderSkills('/projects/p1/skills')

    expect(await screen.findByText('部署检查')).toBeInTheDocument()
    expect(screen.getByText(/请补充回滚步骤/)).toBeInTheDocument()

    // 1. Upload a new Skill
    await user.click(screen.getByRole('button', { name: '上传 Skill' }))
    const dialog = await screen.findByRole('dialog')
    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['# 代码评审规范\n先看测试再看实现'], 'SKILL.md', {
      type: 'text/markdown',
    })
    fireEvent.change(fileInput, { target: { files: [file] } })
    expect(await within(dialog).findByText('代码评审规范')).toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('标签'), 'review, quality')
    await user.click(within(dialog).getByRole('button', { name: '上传' }))
    expect(await screen.findByText('代码评审规范')).toBeInTheDocument()
    expect(screen.getByText('#review')).toBeInTheDocument()

    // 2. Edit rejected Skill — first save fails and must preserve edits + keep dialog open
    const deployCard = screen.getByText('部署检查').closest('article') as HTMLElement
    await user.click(within(deployCard).getByRole('button', { name: '编辑' }))
    const editDialog = await screen.findByRole('dialog')
    const contentArea = within(editDialog).getByLabelText('SKILL.md 内容')
    await user.clear(contentArea)
    await user.type(contentArea, '# 部署检查\n- 检查环境变量\n- 确认回滚脚本')
    await user.click(within(editDialog).getByRole('button', { name: '保存修改' }))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
    expect(contentArea).toHaveValue('# 部署检查\n- 检查环境变量\n- 确认回滚脚本')

    // Retry save -> succeeds and closes dialog; inspect shows updated content
    await user.click(within(editDialog).getByRole('button', { name: '保存修改' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    await user.click(within(deployCard).getByRole('button', { name: '查看' }))
    expect(await screen.findByText(/确认回滚脚本/)).toBeInTheDocument()
    await user.keyboard('{Escape}')

    // 3. Submit for review -> Pending -> Reject -> Resubmit -> Approve -> Published
    await user.click(within(deployCard).getByRole('button', { name: '提交审核' }))
    expect(await within(deployCard).findByRole('button', { name: '通过' })).toBeInTheDocument()

    await user.click(within(deployCard).getByRole('button', { name: '驳回' }))
    const rejectDialog = await screen.findByRole('dialog')
    await user.type(within(rejectDialog).getByLabelText('驳回原因'), '还需补充灰度比例')
    await user.click(within(rejectDialog).getByRole('button', { name: '确认驳回' }))
    expect(await screen.findByText(/还需补充灰度比例/)).toBeInTheDocument()

    await user.click(within(deployCard).getByRole('button', { name: '提交审核' }))
    await user.click(await within(deployCard).findByRole('button', { name: '通过' }))
    expect(await within(deployCard).findByText('已发布')).toBeInTheDocument()
  })
})
