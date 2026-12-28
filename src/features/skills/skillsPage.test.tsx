import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

interface MockSkill {
  id: string
  projectId: string
  name: string
  description: string
  content: string
  tags: string[]
  visibility: 'PRIVATE' | 'PROJECT_SHARED'
  status: 'ACTIVE' | 'DISABLED'
  creator: { id: string; displayName: string; avatarUrl: null }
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

  it('uploads an active Skill, retries an edit on a disabled Skill, and toggles its status', async () => {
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
        status: 'DISABLED',
        creator: { id: 'u1', displayName: 'Alice', avatarUrl: null },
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
          status: 'ACTIVE',
          creator: { id: 'u1', displayName: 'Alice', avatarUrl: null },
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
      if (url === '/api/v1/projects/p1/skills/s1/enable' && method === 'POST') {
        skills = skills.map((s) => (s.id === 's1' ? { ...s, status: 'ACTIVE' } : s))
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }
      if (url === '/api/v1/projects/p1/skills/s1/disable' && method === 'POST') {
        skills = skills.map((s) => (s.id === 's1' ? { ...s, status: 'DISABLED' } : s))
        return jsonResponse({ data: skills.find((s) => s.id === 's1') })
      }

      throw new Error(`Unexpected request: ${method} ${url}`)
    })

    renderAppAt('/projects/p1/skills')

    expect(await screen.findByText('部署检查')).toBeInTheDocument()
    expect(screen.getByText('已停用', { selector: 'article span' })).toBeInTheDocument()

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

    // 2. Edit disabled Skill — first save fails and must preserve edits + keep dialog open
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

    await user.click(within(deployCard).getByRole('button', { name: '启用' }))
    expect(await within(deployCard).findByText('启用中')).toBeInTheDocument()
    await user.click(within(deployCard).getByRole('button', { name: '停用' }))
    expect(await within(deployCard).findByText('已停用')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /启用中/ }))
    expect(screen.queryByText('部署检查')).not.toBeInTheDocument()
    expect(screen.getByText('代码评审规范')).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /已停用/ }))
    expect(screen.getByText('部署检查')).toBeInTheDocument()
    expect(screen.queryByText('代码评审规范')).not.toBeInTheDocument()
  })
})
