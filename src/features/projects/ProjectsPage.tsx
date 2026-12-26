import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Archive, Folder, Plus, Search, Users } from 'lucide-react'
import { type FormEvent, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useCreateProjectMutation, useProjectsQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import {
  Avatar,
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tag,
  Textarea,
} from '@/shared/ui'

export function ProjectsPage() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { create?: boolean }
  const { data: projects = [], isLoading, isError, error, refetch } = useProjectsQuery()
  const createProject = useCreateProjectMutation()

  const [filter, setFilter] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE')
  const [keyword, setKeyword] = useState('')
  const [createOpen, setCreateOpen] = useState(Boolean(search.create))
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')

  useEffect(() => {
    if (search.create) {
      setCreateOpen(true)
    }
  }, [search.create])

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return projects.filter((project) => {
      if (project.status !== filter) return false
      if (!q) return true
      return (
        project.name.toLowerCase().includes(q) ||
        (project.description ?? '').toLowerCase().includes(q)
      )
    })
  }, [projects, filter, keyword])

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      toast.error('请输入项目名称')
      return
    }
    try {
      const created = await createProject.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
      })
      toast.success(`已创建项目「${created.name}」`)
      setCreateOpen(false)
      setName('')
      setDescription('')
      await navigate({ to: '/projects/$projectId/chat', params: { projectId: created.id } })
    } catch (err) {
      toast.error(getErrorMessage(err, '创建项目失败'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1080px] px-6 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">项目</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            每个项目拥有独立的 Topic、私聊、Agent、记忆、Skill、代码仓库与 MCP 连接。
          </p>
        </div>

        <Button
          variant="primary"
          leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setCreateOpen(true)}
        >
          新建项目
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as 'ACTIVE' | 'ARCHIVED')}>
          <TabsList>
            <TabsTrigger value="ACTIVE">进行中</TabsTrigger>
            <TabsTrigger value="ARCHIVED">已归档</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full max-w-[260px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <Input
            placeholder="搜索项目名称…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="h-[34px] pl-8 text-[13px]"
          />
        </div>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-[132px]" />
            <Skeleton className="h-[132px]" />
            <Skeleton className="h-[132px]" />
          </div>
        ) : isError ? (
          <EmptyState
            title="项目列表加载失败"
            description={getErrorMessage(error)}
            action={
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={
              filter === 'ARCHIVED' ? (
                <Archive className="h-7 w-7" aria-hidden="true" />
              ) : (
                <Folder className="h-7 w-7" aria-hidden="true" />
              )
            }
            title={filter === 'ARCHIVED' ? '没有已归档项目' : '还没有项目'}
            description={
              filter === 'ARCHIVED'
                ? '归档后的项目会收纳在这里，可随时在项目设置中恢复。'
                : '创建一个项目，开始和团队成员及 Agent 一起协作。'
            }
            action={
              filter === 'ACTIVE' ? (
                <Button variant="primary" onClick={() => setCreateOpen(true)}>
                  创建第一个项目
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project) => (
              <Link
                key={project.id}
                to="/projects/$projectId/chat"
                params={{ projectId: project.id }}
                className="group flex flex-col justify-between rounded-[10px] border border-line bg-surface p-4 transition-all hover:border-line-strong hover:bg-surface-soft/50 hover:shadow-[var(--shadow-xs)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={project.name} src={project.avatarUrl} size="md" />
                      <h2 className="truncate text-[15px] font-semibold text-ink-900 group-hover:text-mark-strong">
                        {project.name}
                      </h2>
                    </div>
                    <Tag tone={project.role === 'PROJECT_ADMIN' ? 'mark' : 'neutral'}>
                      {project.role === 'PROJECT_ADMIN' ? '管理员' : '成员'}
                    </Tag>
                  </div>
                  <p className="mt-2.5 line-clamp-2 min-h-[38px] text-[13px] text-ink-500">
                    {project.description || '暂无项目描述'}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-[12px] text-ink-400">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {project.memberCount ?? 0} 位成员
                  </span>
                  {project.status === 'ARCHIVED' ? <Tag tone="wait">已归档</Tag> : null}
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={createOpen}
        onOpenChange={(next) => {
          setCreateOpen(next)
          if (!next && search.create) {
            void navigate({ to: '/projects', search: {}, replace: true })
          }
        }}
      >
        <DialogContent
          title="新建项目"
          description="创建后会自动生成默认 Topic 与默认 Agent（Qgent），你会自动成为项目管理员。"
        >
          <form onSubmit={handleCreate} className="space-y-4">
            <Field label="项目名称" htmlFor="create-project-name">
              <Input
                id="create-project-name"
                placeholder="例如：支付网关重构"
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>
            <Field label="项目简介（可选）" htmlFor="create-project-desc">
              <Textarea
                id="create-project-desc"
                placeholder="简述项目目标或范围"
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={createProject.isPending}>
                {createProject.isPending ? '正在创建…' : '创建项目'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
