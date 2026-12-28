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

  it('uploads and edits Skills without tags, retries failed edits, and toggles status', async () => {
    const user = userEvent.setup()
    let failNextPatch = true
    let skills: MockSkill[] = [
      {
        id: 's1',
        projectId: 'p1',
        name: '部署检查',
        description: '上线前核对清单',
        content: '# 部署检查\n- 检查环境变量',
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
        return jsonResponse({
          data: skills.map((skill) => (skill.id === 's1' ? { ...skill, tags: ['deploy'] } : skill)),
        })
      }
      if (url === '/api/v1/projects/p1/skills/preview' && method === 'POST') {
        return jsonResponse({
          data: { name: '代码评审规范', description: 'PR 审查指南', content: '# 规范' },
        })
      }
      if (url === '/api/v1/projects/p1/skills' && method === 'POST') {
        const created: MockSkill = {
          id: 's2',
          projectId: 'p1',
          name: '代码评审规范',
          description: 'PR 审查指南',
          content: '# 代码评审规范\n先看测试再看实现',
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
        const body = JSON.parse(String(init?.body)) as { content: string }
        skills = skills.map((s) => (s.id === 's1' ? { ...s, content: body.content } : s))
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
    expect(screen.queryByText('#deploy')).not.toBeInTheDocument()
    expect(screen.queryByText(/^(仅自己可见|项目共享)$/)).not.toBeInTheDocument()

    // 1. Upload a new Skill
    await user.click(screen.getByRole('button', { name: '上传 Skill' }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).queryByLabelText('标签')).not.toBeInTheDocument()
    expect(within(dialog).queryByText('可见范围')).not.toBeInTheDocument()
    expect(
      within(dialog).queryByRole('button', { name: /^(仅自己可见|项目共享)$/ }),
    ).not.toBeInTheDocument()
    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['# 代码评审规范\n先看测试再看实现'], 'SKILL.md', {
      type: 'text/markdown',
    })
    fireEvent.change(fileInput, { target: { files: [file] } })
    expect(await within(dialog).findByText('代码评审规范')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: '上传' }))
    expect(await screen.findByText('代码评审规范')).toBeInTheDocument()
    const createRequest = fetchMock.mock.calls.find(
      ([url, init]) => url === '/api/v1/projects/p1/skills' && init?.method === 'POST',
    )
    const formData = createRequest?.[1]?.body as FormData
    expect(Object.fromEntries(formData)).toEqual({ file })

    // 2. Edit disabled Skill — first save fails and must preserve edits + keep dialog open
    const deployCard = screen.getByText('部署检查').closest('article') as HTMLElement
    await user.click(within(deployCard).getByRole('button', { name: '编辑' }))
    const editDialog = await screen.findByRole('dialog')
    expect(within(editDialog).queryByLabelText('标签')).not.toBeInTheDocument()
    const contentArea = within(editDialog).getByLabelText('SKILL.md 内容')
    const updatedContent = '# 部署检查\n- 检查环境变量\n- 确认回滚脚本'
    await user.clear(contentArea)
    await user.type(contentArea, updatedContent)
    await user.click(within(editDialog).getByRole('button', { name: '保存修改' }))

    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })
    expect(contentArea).toHaveValue(updatedContent)

    // Retry save -> succeeds and closes dialog; inspect shows updated content
    await user.click(within(editDialog).getByRole('button', { name: '保存修改' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    const patchBodies = fetchMock.mock.calls
      .filter(([url, init]) => url === '/api/v1/projects/p1/skills/s1' && init?.method === 'PATCH')
      .map(([, init]) => JSON.parse(String(init?.body)))
    expect(patchBodies).toEqual([{ content: updatedContent }, { content: updatedContent }])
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

  it.each([
    { role: 'PROJECT_MEMBER', projectStatus: 'ACTIVE', skillStatus: 'ACTIVE' },
    { role: 'PROJECT_ADMIN', projectStatus: 'ARCHIVED', skillStatus: 'DISABLED' },
  ] as const)(
    'allows read-only inspection for $role in an $projectStatus project',
    async ({ role, projectStatus, skillStatus }) => {
      const user = userEvent.setup()
      let skills: MockSkill[] = [
        {
          id: 's-extra',
          projectId: 'p1',
          name: 'grill-with-docs',
          description: 'A relentless interview to sharpen a plan or design.',
          content: [
            '---',
            'name: grill-with-docs',
            'description: A relentless interview to sharpen a plan or design.',
            'disable-model-invocation: true',
            '---',
            '',
            'Call the Skill tool twice, for "grilling" and "domain-modeling".',
          ].join('\n'),
          status: skillStatus,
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
              role,
              status: projectStatus,
              memberCount: 2,
              avatarUrl: null,
            },
          })
        }
        if (url === '/api/v1/projects/p1/skills' && method === 'GET') {
          return jsonResponse({ data: skills })
        }
        throw new Error(`Unexpected request: ${method} ${url}`)
      })

      const { queryClient } = renderAppAt('/projects/p1/skills')

      await screen.findByRole('heading', { name: 'grill-with-docs' })
      const extraCard = screen.getByRole('article')
      expect(screen.queryByRole('button', { name: '上传 Skill' })).not.toBeInTheDocument()
      expect(
        within(extraCard).queryAllByRole('button', { name: /^(编辑|启用|停用)$/ }),
      ).toHaveLength(0)
      if (role === 'PROJECT_MEMBER') {
        expect(screen.queryByRole('tab', { name: /已停用/ })).not.toBeInTheDocument()
      }

      const file = new File(['# Skill'], 'SKILL.md', { type: 'text/markdown' })
      fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
        dataTransfer: { files: [file] },
      })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(
        fetchMock.mock.calls.some(([url]) => url === '/api/v1/projects/p1/skills/preview'),
      ).toBe(false)

      await user.click(within(extraCard).getByRole('button', { name: '查看' }))

      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('名称')).toBeInTheDocument()
      expect(within(dialog).getByText('描述')).toBeInTheDocument()
      expect(within(dialog).getByText('正文')).toBeInTheDocument()
      expect(within(dialog).getByText('grill-with-docs')).toBeInTheDocument()
      expect(
        within(dialog).getByText('A relentless interview to sharpen a plan or design.'),
      ).toBeInTheDocument()
      expect(within(dialog).queryByText(/disable-model-invocation/)).not.toBeInTheDocument()
      expect(within(dialog).queryByText(/name: grill-with-docs/)).not.toBeInTheDocument()
      expect(
        within(dialog).getByText(
          'Call the Skill tool twice, for "grilling" and "domain-modeling".',
        ),
      ).toBeInTheDocument()
      expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument()
      expect(
        within(dialog).queryAllByRole('button', { name: /^(编辑|启用|停用|保存修改)$/ }),
      ).toHaveLength(0)

      await user.keyboard('{Escape}')
      skills = []
      await queryClient.invalidateQueries({ queryKey: ['projects', 'p1', 'skills'] })
      expect(await screen.findByText('暂无 Skill')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '上传 SKILL.md' })).not.toBeInTheDocument()
    },
  )
})
