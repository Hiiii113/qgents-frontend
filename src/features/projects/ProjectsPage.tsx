import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { ArrowRight, Folder, Plus } from 'lucide-react'
import { type FormEvent, useEffect, useState } from 'react'
import { useCreateProjectMutation, useProjectsQuery } from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Skeleton,
  Tag,
} from '@/shared/ui'

const roleLabels: Record<string, string> = {
  PROJECT_ADMIN: '管理员',
  MEMBER: '成员',
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

function CreateProjectDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const createMutation = useCreateProjectMutation()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [nameError, setNameError] = useState<string | undefined>(undefined)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('请输入项目名称')
      return
    }
    setNameError(undefined)
    try {
      const project = await createMutation.mutateAsync({
        name: trimmedName,
        description: description.trim(),
      })
      setName('')
      setDescription('')
      await navigate({
        to: '/projects/$projectId/chat',
        params: { projectId: project.id },
      })
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setNameError(undefined)
          createMutation.reset()
        }
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="max-w-[460px]">
        <DialogHeader>
          <DialogTitle>新建项目</DialogTitle>
          <DialogDescription>
            创建一个团队协作空间，系统会自动生成默认 Agent 与默认 Topic。
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <Field label="项目名称" htmlFor="create-project-name" error={nameError}>
            <Input
              id="create-project-name"
              name="name"
              type="text"
              placeholder="例如：Qgents Core"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (nameError) setNameError(undefined)
              }}
              aria-invalid={nameError ? true : undefined}
              autoComplete="off"
              required
            />
          </Field>

          <Field label="项目简介" htmlFor="create-project-description">
            <textarea
              id="create-project-description"
              name="description"
              rows={3}
              placeholder="简要说明项目目标与协作范围"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-[84px] w-full resize-y rounded-[8px] border border-line-strong bg-surface px-3 py-2 text-[14px] leading-relaxed text-ink-900 shadow-xs transition-colors placeholder:text-ink-400 hover:border-[rgba(21,28,41,0.24)] focus:border-mark focus:outline-none focus:ring-[3px] focus:ring-mark-soft"
            />
          </Field>

          {createMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(createMutation.error)}
            </div>
          ) : null}

          <div className="mt-1 flex items-center justify-end gap-2">
            <Button
              variant="quiet"
              onClick={() => onOpenChange(false)}
              disabled={createMutation.isPending}
            >
              取消
            </Button>
            <Button type="submit" loading={createMutation.isPending}>
              创建
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ProjectsPage() {
  const navigate = useNavigate()
  const search = useSearch({ from: '/_app/projects' })
  const { data: projects, isLoading, isError, error, refetch } = useProjectsQuery()
  const [createOpen, setCreateOpen] = useState(search.create === true)

  useEffect(() => {
    if (search.create === true) {
      setCreateOpen(true)
    }
  }, [search.create])

  function handleCreateOpenChange(open: boolean) {
    setCreateOpen(open)
    if (!open && search.create === true) {
      void navigate({ to: '/projects', search: { create: undefined }, replace: true })
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
            项目
          </h1>
          <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
            管理团队项目，与成员和 AI 代理在同一个空间协作。
          </p>
        </div>
        <Button onClick={() => handleCreateOpenChange(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          新建项目
        </Button>
      </header>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-[128px] w-full rounded-[12px]" />
          <Skeleton className="h-[128px] w-full rounded-[12px]" />
          <Skeleton className="h-[128px] w-full rounded-[12px]" />
        </div>
      ) : isError ? (
        <EmptyState
          title="无法加载项目"
          description={getRequestErrorMessage(error)}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      ) : !projects || projects.length === 0 ? (
        <EmptyState
          icon={<Folder className="h-5 w-5" aria-hidden="true" />}
          title="还没有项目"
          description="创建或加入项目后，就可以在这里与团队和 Qgent 一起推进工作。"
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                to="/projects/$projectId/chat"
                params={{ projectId: project.id }}
                className="group flex h-full flex-col rounded-[12px] border border-line bg-surface p-4 shadow-xs transition-colors hover:border-line-strong hover:bg-surface-soft/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-[14px] font-semibold text-ink-900">
                      {project.name}
                    </h2>
                    <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-500">
                      {project.description || '暂无项目简介'}
                    </p>
                  </div>
                  <Tag tone={project.role === 'PROJECT_ADMIN' ? 'agent' : 'neutral'}>
                    {roleLabels[project.role] ?? project.role}
                  </Tag>
                </div>

                <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 text-[12px] text-ink-400">
                  <span className="tabular-nums">更新于 {formatDate(project.updated_at)}</span>
                  <span className="inline-flex items-center gap-1 font-medium text-ink-500 transition-colors group-hover:text-mark">
                    进入项目
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <CreateProjectDialog open={createOpen} onOpenChange={handleCreateOpenChange} />
    </div>
  )
}
