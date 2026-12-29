import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Archive, ArrowRight, Plus, RotateCcw, Search, Users } from 'lucide-react'
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { toast } from 'sonner'
import {
  useCreateProjectMutation,
  useDeleteProjectMutation,
  useProjectsQuery,
  useRestoreProjectMutation,
} from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import {
  Avatar,
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
  EmptyState,
  Input,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tag,
} from '@/shared/ui'

function RestoreProjectButton({
  projectId,
  projectName,
}: {
  projectId: string
  projectName: string
}) {
  const restoreProject = useRestoreProjectMutation(projectId)
  return (
    <Button
      variant="secondary"
      size="sm"
      className="h-[26px] px-2 text-[12px]"
      leadingIcon={<RotateCcw className="h-3 w-3" aria-hidden="true" />}
      disabled={restoreProject.isPending}
      onClick={() =>
        restoreProject.mutate(undefined, {
          onSuccess: () => toast.success(`已恢复「${projectName}」`),
          onError: (err) => toast.error(getErrorMessage(err, '恢复项目失败')),
        })
      }
    >
      {restoreProject.isPending ? '恢复中…' : '恢复'}
    </Button>
  )
}

function DeleteProjectButton({
  projectId,
  projectName,
}: {
  projectId: string
  projectName: string
}) {
  const deleteProject = useDeleteProjectMutation()
  const [open, setOpen] = useState(false)
  const [confirmName, setConfirmName] = useState('')
  const confirmNameId = useId()
  const canDelete = confirmName === projectName && !deleteProject.isPending

  function handleOpenChange(nextOpen: boolean) {
    if (deleteProject.isPending) return
    setOpen(nextOpen)
    if (!nextOpen) setConfirmName('')
  }

  async function submitDelete(event: FormEvent) {
    event.preventDefault()
    if (!canDelete) return
    try {
      await deleteProject.mutateAsync(projectId)
      setOpen(false)
      setConfirmName('')
      toast.success(`已永久删除「${projectName}」`)
    } catch (err) {
      toast.error(getErrorMessage(err, '删除项目失败'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="danger" size="sm" className="h-[26px] px-2 text-[12px]">
          永久删除
        </Button>
      </DialogTrigger>
      <DialogContent
        title="永久删除项目"
        description="此操作无法撤销。项目的所有对话、记忆、Skills、附件、工作区和本地文件将被永久删除。设置中的个人 GitHub 授权不受影响。"
        className="shadow-none!"
        hideClose
      >
        <form onSubmit={submitDelete} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor={confirmNameId} className="block break-words text-[13px] text-ink-700">
              请输入完整项目名称{' '}
              <strong className="font-semibold text-ink-900">{projectName}</strong>
            </label>
            <Input
              id={confirmNameId}
              autoComplete="off"
              spellCheck={false}
              value={confirmName}
              onChange={(event) => setConfirmName(event.target.value)}
              disabled={deleteProject.isPending}
            />
          </div>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button disabled={deleteProject.isPending}>取消</Button>
            </DialogClose>
            <Button type="submit" variant="danger" disabled={!canDelete}>
              确认永久删除
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ProjectsPage() {
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { create?: boolean }
  const { data: projects = [], isLoading, isError, error, refetch } = useProjectsQuery()
  const createProject = useCreateProjectMutation()

  const [filter, setFilter] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE')
  const [keyword, setKeyword] = useState('')
  const [creating, setCreating] = useState(Boolean(search.create))
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const nameInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (search.create) {
      setFilter('ACTIVE')
      setCreating(true)
    }
  }, [search.create])

  useEffect(() => {
    if (creating) {
      requestAnimationFrame(() => nameInputRef.current?.focus())
    }
  }, [creating])

  const activeCount = useMemo(
    () => projects.filter((p) => p.status === 'ACTIVE').length,
    [projects],
  )
  const archivedCount = useMemo(
    () => projects.filter((p) => p.status === 'ARCHIVED').length,
    [projects],
  )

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

  function openInlineCreate() {
    setFilter('ACTIVE')
    setKeyword('')
    setCreating(true)
    requestAnimationFrame(() => nameInputRef.current?.focus())
  }

  function closeInlineCreate() {
    setCreating(false)
    setName('')
    setDescription('')
    if (search.create) {
      void navigate({ to: '/projects', search: {}, replace: true })
    }
  }

  async function submitCreate(event?: FormEvent) {
    event?.preventDefault()
    if (!name.trim() || createProject.isPending) return
    try {
      const created = await createProject.mutateAsync({
        name: name.trim(),
        description: description.trim() || undefined,
      })
      toast.success(`已创建「${created.name}」`)
      closeInlineCreate()
      await navigate({ to: '/projects/$projectId/chat', params: { projectId: created.id } })
    } catch (err) {
      toast.error(getErrorMessage(err, '创建项目失败'))
    }
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeInlineCreate()
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">项目</h1>

        <Button
          variant="primary"
          leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
          onClick={openInlineCreate}
        >
          新建项目
        </Button>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <Tabs value={filter} onValueChange={(v) => setFilter(v as 'ACTIVE' | 'ARCHIVED')}>
          <TabsList>
            <TabsTrigger value="ACTIVE">
              进行中
              {activeCount > 0 ? (
                <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                  {activeCount}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="ARCHIVED">
              已归档
              {archivedCount > 0 ? (
                <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                  {archivedCount}
                </span>
              ) : null}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="relative w-full max-w-[240px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-400"
            aria-hidden="true"
          />
          <Input
            placeholder="搜索项目…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className="pl-8"
          />
        </div>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-[136px]" />
            <Skeleton className="h-[136px]" />
            <Skeleton className="h-[136px]" />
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
        ) : keyword.trim() && filtered.length === 0 ? (
          <EmptyState
            icon={<Search className="h-6 w-6" aria-hidden="true" />}
            title="无匹配项目"
            action={
              <Button variant="secondary" size="sm" onClick={() => setKeyword('')}>
                清除搜索
              </Button>
            }
          />
        ) : filter === 'ARCHIVED' && filtered.length === 0 ? (
          <EmptyState
            icon={<Archive className="h-6 w-6" aria-hidden="true" />}
            title="暂无已归档项目"
          />
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filter === 'ACTIVE' && creating ? (
              <form
                onSubmit={submitCreate}
                onKeyDown={handleKeyDown}
                className="flex min-h-[136px] flex-col justify-between rounded-[10px] border border-mark bg-surface-elevated p-4 ring-3 ring-mark-soft"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <Avatar name={name.trim() || '+'} size="md" />
                    <input
                      ref={nameInputRef}
                      type="text"
                      aria-label="项目名称"
                      placeholder="输入项目名称…"
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-ink-900 placeholder:font-normal placeholder:text-ink-400 focus:outline-none"
                    />
                  </div>
                  <input
                    type="text"
                    aria-label="一句话简介"
                    placeholder="简介（可选）"
                    maxLength={200}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-2.5 w-full bg-transparent text-[13px] text-ink-500 placeholder:text-ink-300 focus:outline-none"
                  />
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5">
                  <button
                    type="button"
                    onClick={closeInlineCreate}
                    className="text-[12px] text-ink-400 hover:text-ink-700"
                  >
                    取消
                  </button>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!name.trim() || createProject.isPending}
                  >
                    {createProject.isPending ? '创建中…' : '回车创建'}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </form>
            ) : null}

            {filtered.map((project) => (
              <article
                key={project.id}
                className="group flex min-h-[136px] flex-col justify-between rounded-[10px] border border-line bg-surface-elevated p-4 hover:border-line-strong hover:bg-surface-soft"
              >
                <Link
                  to="/projects/$projectId/chat"
                  params={{ projectId: project.id }}
                  className="block flex-1"
                >
                  <div className="flex items-center justify-between gap-2">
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
                  {project.description ? (
                    <p className="mt-2.5 line-clamp-2 text-[13px] text-ink-500">
                      {project.description}
                    </p>
                  ) : null}
                </Link>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px] text-ink-400">
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {project.memberCount ?? 0} 位成员
                  </span>
                  {project.status === 'ARCHIVED' ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Tag tone="wait">已归档</Tag>
                      {project.role === 'PROJECT_ADMIN' ? (
                        <>
                          <RestoreProjectButton projectId={project.id} projectName={project.name} />
                          <DeleteProjectButton projectId={project.id} projectName={project.name} />
                        </>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}

            {filter === 'ACTIVE' && !creating && !keyword ? (
              <button
                type="button"
                onClick={openInlineCreate}
                className="flex min-h-[136px] flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-line-strong bg-transparent p-4 text-[13px] font-medium text-ink-400 transition-colors hover:border-mark hover:bg-mark-soft/40 hover:text-mark-strong"
              >
                <Plus className="h-5 w-5" aria-hidden="true" />
                <span>新建项目</span>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
