import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSessionTokens, setSessionTokens } from '@/shared/api/http'
import { jsonResponse, renderAppAt } from '@/test/renderApp'

const skillsUrl = '/api/v1/projects/p1/skills'

function skillSummary(id: string, name: string, status: 'ACTIVE' | 'DISABLED' = 'ACTIVE') {
  return {
    id,
    projectId: 'p1',
    directoryName: name,
    name,
    description: '上线前核对清单',
    fileCount: 1,
    status,
    creator: { id: 'u1', displayName: 'Alice', avatarUrl: null },
    createdAt: '2026-12-28T10:00:00',
    updatedAt: '2026-12-28T10:00:00',
  }
}

const fetchMock = vi.fn<typeof fetch>()

function renderSkillsPage(
  handleSkills: (url: string, method: string, body: RequestInit['body']) => Response | undefined,
  status: 'ACTIVE' | 'ARCHIVED' = 'ACTIVE',
  role: 'PROJECT_MEMBER' | 'PROJECT_ADMIN' = 'PROJECT_MEMBER',
) {
  fetchMock.mockImplementation(async (input, init) => {
    const url = String(input)
    const method = init?.method ?? 'GET'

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
          status,
          memberCount: 2,
          avatarUrl: null,
        },
      })
    }

    const response = handleSkills(url, method, init?.body)
    if (response) return response
    throw new Error(`Unexpected request: ${method} ${url}`)
  })

  return renderAppAt('/projects/p1/skills')
}

describe('SkillsPage external workflow', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    setSessionTokens({ accessToken: 'atk', refreshToken: 'rtk' })
  })

  afterEach(() => {
    clearSessionTokens()
    vi.unstubAllGlobals()
  })

  it.each([
    { filename: 'SKILL.md', archive: false, summary: '成功 1 个，失败 0 个' },
    { filename: 'skills.zip', archive: true, summary: '成功 1 个，失败 1 个' },
  ])('lets a member preview and import $filename', async ({ filename, archive, summary }) => {
    const user = userEvent.setup()
    const file = new File(['skill package'], filename)
    const importedSkill = skillSummary('s2', '代码评审规范')
    const validItem = {
      sourcePath: archive ? 'review' : '.',
      name: importedSkill.name,
      description: importedSkill.description,
      fileCount: 1,
      valid: true,
      errorCode: null,
      errorMessage: null,
    }
    const invalidItem = {
      sourcePath: 'broken',
      name: null,
      description: null,
      fileCount: 1,
      valid: false,
      errorCode: 'INVALID_SKILL_DOCUMENT',
      errorMessage: '缺少 description',
    }
    const uploadedFiles: Record<string, FormDataEntryValue>[] = []
    let imported = false

    renderSkillsPage((url, method, body) => {
      if (url === skillsUrl && method === 'GET') {
        return jsonResponse({ data: imported ? [importedSkill] : [] })
      }
      if (url === `${skillsUrl}/preview` && method === 'POST' && body instanceof FormData) {
        uploadedFiles.push(Object.fromEntries(body))
        return jsonResponse({
          data: {
            items: archive ? [validItem, invalidItem] : [validItem],
            validCount: 1,
            invalidCount: archive ? 1 : 0,
          },
        })
      }
      if (url === skillsUrl && method === 'POST' && body instanceof FormData) {
        uploadedFiles.push(Object.fromEntries(body))
        imported = true
        return jsonResponse(
          {
            data: {
              succeeded: [importedSkill],
              failed: archive
                ? [
                    {
                      sourcePath: 'broken',
                      name: null,
                      code: 'INVALID_SKILL_DOCUMENT',
                      message: '缺少 description',
                    },
                  ]
                : [],
              succeededCount: 1,
              failedCount: archive ? 1 : 0,
            },
          },
          201,
        )
      }
    })

    const upload = await screen.findByRole('button', { name: '上传 Skill' })
    if (archive) {
      fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
        dataTransfer: { files: [file] },
      })
    } else {
      await user.click(upload)
      const input = within(
        screen.getByRole('dialog', { name: '上传 Skill' }),
      ).getByLabelText<HTMLInputElement>('选择 Skill 文件')
      expect(input.accept.split(',')).toContain('.zip')
      await user.upload(input, file)
    }

    const dialog = within(await screen.findByRole('dialog', { name: '上传 Skill' }))
    expect(await dialog.findByText(importedSkill.name)).toBeInTheDocument()
    expect(dialog.getByText(importedSkill.description)).toBeInTheDocument()
    expect(
      dialog.getByText(archive ? '可导入 1 个，无法导入 1 个' : '可导入 1 个，无法导入 0 个'),
    ).toBeInTheDocument()
    if (archive) {
      expect(dialog.getByText('broken')).toBeInTheDocument()
      expect(dialog.getByText('缺少 description')).toBeInTheDocument()
    }
    expect(imported).toBe(false)

    await user.click(dialog.getByRole('button', { name: '上传' }))
    expect(await dialog.findByText(summary)).toBeInTheDocument()
    if (archive) {
      expect(dialog.getByText('broken')).toBeInTheDocument()
      expect(dialog.getByText('缺少 description')).toBeInTheDocument()
    }
    expect(uploadedFiles).toEqual([{ file }, { file }])
    await user.click(dialog.getByRole('button', { name: '完成' }))
    expect(await screen.findByRole('heading', { name: importedSkill.name })).toBeInTheDocument()
  })

  it('shows an archive-level preview rejection and disables upload', async () => {
    const message = '无法读取上传文件或 ZIP 已损坏'
    renderSkillsPage((url, method) => {
      if (url === skillsUrl && method === 'GET') return jsonResponse({ data: [] })
      if (url === `${skillsUrl}/preview` && method === 'POST') {
        return jsonResponse({ error: { code: 'INVALID_SKILL_ARCHIVE', message } }, 422)
      }
    })

    await screen.findByRole('button', { name: '上传 Skill' })
    fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
      dataTransfer: { files: [new File(['invalid archive'], 'skills.zip')] },
    })

    const dialog = within(await screen.findByRole('dialog', { name: '上传 Skill' }))
    expect(await dialog.findByRole('alert')).toHaveTextContent(message)
    expect(dialog.getByRole('button', { name: '上传' })).toBeDisabled()
  })

  it('uses the selected filename for an unnamed root Skill in preview', async () => {
    const message = '必须包含 frontmatter 和非空正文'
    renderSkillsPage((url, method) => {
      if (url === skillsUrl && method === 'GET') return jsonResponse({ data: [] })
      if (url === `${skillsUrl}/preview` && method === 'POST') {
        return jsonResponse({
          data: {
            items: [
              {
                sourcePath: '.',
                name: null,
                description: null,
                fileCount: 1,
                valid: false,
                errorCode: 'INVALID_SKILL_DOCUMENT',
                errorMessage: message,
              },
            ],
            validCount: 0,
            invalidCount: 1,
          },
        })
      }
    })

    await screen.findByRole('button', { name: '上传 Skill' })
    fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
      dataTransfer: { files: [new File(['archive'], 'root-skill.zip')] },
    })

    const dialog = within(await screen.findByRole('dialog', { name: '上传 Skill' }))
    const row = within(await dialog.findByRole('listitem'))
    expect(row.getByText('root-skill.zip')).toBeInTheDocument()
    expect(row.getByText(message)).toBeInTheDocument()
    expect(row.queryByText('.')).not.toBeInTheDocument()
    expect(dialog.getByRole('button', { name: '上传' })).toBeDisabled()
  })

  it('shows a failed root import by name without a path subtitle', async () => {
    const user = userEvent.setup()
    const skill = skillSummary('s1', '部署检查')
    const message = '项目内已存在同名 Skill'
    renderSkillsPage((url, method) => {
      if (url === skillsUrl && method === 'GET') return jsonResponse({ data: [] })
      if (url === `${skillsUrl}/preview` && method === 'POST') {
        return jsonResponse({
          data: {
            items: [
              {
                sourcePath: '.',
                name: skill.name,
                description: skill.description,
                fileCount: 1,
                valid: true,
                errorCode: null,
                errorMessage: null,
              },
            ],
            validCount: 1,
            invalidCount: 0,
          },
        })
      }
      if (url === skillsUrl && method === 'POST') {
        return jsonResponse({
          data: {
            succeeded: [],
            failed: [{ sourcePath: '.', name: skill.name, code: 'SKILL_NAME_CONFLICT', message }],
            succeededCount: 0,
            failedCount: 1,
          },
        })
      }
    })

    await screen.findByRole('button', { name: '上传 Skill' })
    fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
      dataTransfer: { files: [new File(['skill'], 'SKILL.md')] },
    })

    const dialog = within(await screen.findByRole('dialog', { name: '上传 Skill' }))
    expect(await dialog.findByText(skill.description)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', { name: '上传' }))

    expect(await dialog.findByText('成功 0 个，失败 1 个')).toBeInTheDocument()
    const row = within(dialog.getByRole('listitem'))
    expect(row.getByText(skill.name)).toBeInTheDocument()
    expect(row.getByText(message)).toBeInTheDocument()
    expect(row.queryByText('.')).not.toBeInTheDocument()
  })

  it('lets a member filter, enable, disable and confirm deletion of a Skill', async () => {
    const user = userEvent.setup()
    let deployment = skillSummary('s1', '部署检查', 'DISABLED')
    const review = skillSummary('s2', '代码评审')
    let deleted = false

    renderSkillsPage((url, method) => {
      if (url === skillsUrl && method === 'GET') {
        return jsonResponse({ data: deleted ? [review] : [deployment, review] })
      }
      if (url === `${skillsUrl}/s1/enable` && method === 'POST') {
        deployment = { ...deployment, status: 'ACTIVE' }
        return jsonResponse({ data: deployment })
      }
      if (url === `${skillsUrl}/s1/disable` && method === 'POST') {
        deployment = { ...deployment, status: 'DISABLED' }
        return jsonResponse({ data: deployment })
      }
      if (url === `${skillsUrl}/s1` && method === 'DELETE') {
        deleted = true
        return jsonResponse({ data: null })
      }
    })

    expect(await screen.findByRole('heading', { name: '部署检查' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '编辑' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: /启用中/ }))
    expect(screen.queryByRole('heading', { name: '部署检查' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '代码评审' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /已停用/ }))
    expect(screen.queryByRole('heading', { name: '代码评审' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '部署检查' })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /全部/ }))

    const deployCard = screen.getByRole('heading', { name: '部署检查' }).closest('article')
    assert.exists(deployCard)
    const card = within(deployCard)
    const toggle = card.getByRole('switch', { name: '启用 部署检查' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    await user.click(toggle)
    expect(await card.findByText('启用中')).toBeInTheDocument()
    expect(card.getByRole('switch', { name: '停用 部署检查' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await user.click(card.getByRole('switch', { name: '停用 部署检查' }))
    expect(await card.findByText('已停用')).toBeInTheDocument()

    await user.click(card.getByRole('button', { name: '删除 部署检查' }))
    const confirm = within(await screen.findByRole('dialog', { name: '删除 Skill' }))
    expect(confirm.getByText(/部署检查/)).toBeInTheDocument()
    await user.click(confirm.getByRole('button', { name: '取消' }))
    expect(deleted).toBe(false)
    expect(card.getByRole('heading', { name: '部署检查' })).toBeInTheDocument()

    await user.click(card.getByRole('button', { name: '删除 部署检查' }))
    const reopened = within(await screen.findByRole('dialog', { name: '删除 Skill' }))
    await user.click(reopened.getByRole('button', { name: '确认删除' }))
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: '部署检查' })).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(deleted).toBe(true)
    expect(screen.getByRole('heading', { name: '代码评审' })).toBeInTheDocument()
  })

  it('lets an admin inspect Markdown, scripts and binary files in a Skill directory', async () => {
    const user = userEvent.setup()
    const skill = { ...skillSummary('s1', '部署检查'), fileCount: 4 }
    const reference = { path: 'references/发布 & 回滚.md', sizeBytes: 80 }
    const script = { path: 'scripts/deploy.sh', sizeBytes: 18 }
    const binary = { path: 'assets/logo.png', sizeBytes: 2048 }
    const content = '---\nname: 部署检查\ndescription: 上线前核对清单\n---\n\n## 部署步骤'
    const requestedPaths: string[] = []

    renderSkillsPage(
      (url, method) => {
        if (url === skillsUrl && method === 'GET') return jsonResponse({ data: [skill] })
        if (url === `${skillsUrl}/s1` && method === 'GET') {
          return jsonResponse({
            data: {
              ...skill,
              content,
              files: [{ path: 'SKILL.md', sizeBytes: 92 }, binary, reference, script],
            },
          })
        }
        if (url.startsWith(`${skillsUrl}/s1/file?`) && method === 'GET') {
          const params = new URL(url, 'https://qgents.test').searchParams
          const path = params.get('path') ?? ''
          requestedPaths.push(path)
          if (path === reference.path) {
            return jsonResponse({ data: { ...reference, binary: false, content: '## 回滚指南' } })
          }
          if (path === script.path) {
            return jsonResponse({ data: { ...script, binary: false, content: 'echo deploy' } })
          }
          if (path === binary.path) {
            return jsonResponse({ data: { ...binary, binary: true, content: null } })
          }
        }
      },
      'ACTIVE',
      'PROJECT_ADMIN',
    )

    expect(await screen.findByText('4 个文件')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '编辑' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '查看' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '部署检查' }))

    const dialog = within(await screen.findByRole('dialog', { name: 'Skill 详情' }))
    expect(await dialog.findByRole('heading', { name: '部署步骤' })).toBeInTheDocument()
    expect(dialog.getByRole('button', { name: 'SKILL.md' })).toHaveAttribute('aria-pressed', 'true')
    expect(dialog.queryByText(/name: 部署检查/)).not.toBeInTheDocument()
    expect(requestedPaths).toEqual([])

    await user.click(dialog.getByRole('button', { name: reference.path }))
    expect(await dialog.findByRole('heading', { name: '回滚指南' })).toBeInTheDocument()
    expect(dialog.queryByRole('heading', { name: '部署步骤' })).not.toBeInTheDocument()

    await user.click(dialog.getByRole('button', { name: script.path }))
    expect(await dialog.findByText('echo deploy', { selector: 'pre' })).toBeInTheDocument()

    await user.click(dialog.getByRole('button', { name: binary.path }))
    expect(await dialog.findByText(/二进制文件.*2\.0 KB/)).toBeInTheDocument()
    expect(dialog.queryByText('echo deploy')).not.toBeInTheDocument()
    expect(requestedPaths).toEqual([reference.path, script.path, binary.path])

    await user.click(dialog.getByRole('button', { name: 'SKILL.md' }))
    expect(dialog.getByRole('heading', { name: '部署步骤' })).toBeInTheDocument()
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: /编辑|保存/ })).not.toBeInTheDocument()
  })

  it('keeps an archived project read-only even for an admin', async () => {
    const user = userEvent.setup()
    const skill = skillSummary('s1', '部署检查', 'DISABLED')
    const activeSkill = skillSummary('s2', '代码评审')
    renderSkillsPage(
      (url, method) => {
        if (url === skillsUrl && method === 'GET')
          return jsonResponse({ data: [skill, activeSkill] })
        if (url === `${skillsUrl}/s1` && method === 'GET') {
          return jsonResponse({
            data: {
              ...skill,
              content: '---\nname: 部署检查\ndescription: 上线前核对清单\n---\n\n## 确认回滚脚本',
              files: [{ path: 'SKILL.md', sizeBytes: 96 }],
            },
          })
        }
      },
      'ARCHIVED',
      'PROJECT_ADMIN',
    )

    expect(await screen.findByRole('heading', { name: '部署检查' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /全部/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: activeSkill.name })).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^(上传 Skill|选择文件|删除 .*|编辑)$/ }),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('switch')).not.toBeInTheDocument()
    fireEvent.drop(screen.getByRole('region', { name: 'Skill 列表' }), {
      dataTransfer: { files: [new File(['# Skill'], 'SKILL.md')] },
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => url === `${skillsUrl}/preview`)).toBe(false)

    await user.click(screen.getByRole('tab', { name: /启用中/ }))
    expect(screen.queryByRole('heading', { name: skill.name })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: activeSkill.name })).toBeInTheDocument()
    await user.click(screen.getByRole('tab', { name: /已停用/ }))
    expect(screen.queryByRole('heading', { name: activeSkill.name })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: skill.name })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '部署检查' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Skill 详情' }))
    expect(await dialog.findByRole('heading', { name: '确认回滚脚本' })).toBeInTheDocument()
    expect(dialog.getByText('名称')).toBeInTheDocument()
    expect(dialog.getByText('描述')).toBeInTheDocument()
    expect(dialog.getByText('正文')).toBeInTheDocument()
    expect(dialog.getByText(skill.name)).toBeInTheDocument()
    expect(dialog.getByText(skill.description)).toBeInTheDocument()
    expect(dialog.queryByText(/name: 部署检查|description:/)).not.toBeInTheDocument()
    expect(dialog.queryByRole('button', { name: 'SKILL.md' })).not.toBeInTheDocument()
    expect(dialog.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('refreshes the list and open details when another member deletes the Skill', async () => {
    const user = userEvent.setup()
    const socket: { onmessage?: (event: MessageEvent) => void; close: () => void } = {
      close: vi.fn(),
    }
    vi.stubGlobal(
      'WebSocket',
      vi.fn(() => socket),
    )
    const skill = skillSummary('s1', '部署检查')
    let deleted = false

    renderSkillsPage((url, method) => {
      if (url === skillsUrl && method === 'GET')
        return jsonResponse({ data: deleted ? [] : [skill] })
      if (url === `${skillsUrl}/s1` && method === 'GET') {
        if (deleted) return jsonResponse({ error: { message: 'Skill 不存在' } }, 404)
        return jsonResponse({
          data: { ...skill, content: '## 部署步骤', files: [{ path: 'SKILL.md', sizeBytes: 24 }] },
        })
      }
    })

    await user.click(await screen.findByRole('button', { name: '部署检查' }))
    const dialog = within(await screen.findByRole('dialog', { name: 'Skill 详情' }))
    expect(await dialog.findByRole('heading', { name: '部署步骤' })).toBeInTheDocument()

    deleted = true
    expect(socket.onmessage).toBeTypeOf('function')
    socket.onmessage?.(
      new MessageEvent('message', {
        data: JSON.stringify({
          type: 'skill.deleted',
          scope: 'project',
          projectId: 'p1',
          resourceId: 's1',
          payload: {
            projectId: 'p1',
            resourceType: 'SKILL',
            resourceId: 's1',
            eventVersion: 1,
            updatedAt: '2026-12-28T00:00:00Z',
          },
        }),
      }),
    )

    expect(await dialog.findByRole('alert')).toHaveTextContent('Skill 不存在')
    await user.keyboard('{Escape}')
    expect(await screen.findByText('暂无 Skill')).toBeInTheDocument()
  })
})
