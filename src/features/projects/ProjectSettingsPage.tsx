import { useNavigate, useParams } from '@tanstack/react-router'
import { Lock, Trash2, UserPlus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { useMeQuery } from '@/entities/auth'
import {
  type Project,
  type ProjectMember,
  type ProjectRole,
  useAddProjectMemberMutation,
  useDeleteProjectMutation,
  useProjectMembersQuery,
  useProjectQuery,
  useRemoveProjectMemberMutation,
  useUpdateProjectMemberRoleMutation,
  useUpdateProjectMutation,
} from '@/entities/project'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import { ApiError } from '@/shared/api/http'
import {
  Avatar,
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
  toast,
} from '@/shared/ui'

const roleLabels: Record<ProjectRole, string> = {
  PROJECT_ADMIN: '管理员',
  MEMBER: '成员',
}

const deleteProjectRecordsNotice =
  '项目及其数据库记录（成员、Topic、消息与运行记录）会被永久删除，磁盘上的记忆文件不会被删除。'

const textareaClassName =
  'min-h-[84px] w-full resize-y rounded-[8px] border border-line-strong bg-surface px-3 py-2 text-[14px] leading-relaxed text-ink-900 shadow-xs transition-colors placeholder:text-ink-400 hover:border-[rgba(21,28,41,0.24)] focus:border-mark focus:outline-none focus:ring-[3px] focus:ring-mark-soft disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-400'

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

function getMemberErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'user_not_found') {
      return '未找到该邮箱对应的用户，请确认对方已注册账号。'
    }
    if (error.code === 'member_exists') {
      return '该用户已经是项目成员。'
    }
    if (error.code === 'last_admin') {
      return '项目至少需要保留一名管理员。'
    }
    if (error.code === 'forbidden') {
      return '只有项目管理员可以管理成员。'
    }
    return error.message || '操作失败，请稍后重试'
  }
  return getRequestErrorMessage(error)
}

function ProjectInfoSection({ project, isAdmin }: { project: Project; isAdmin: boolean }) {
  const updateMutation = useUpdateProjectMutation(project.id)
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description)
  const [nameError, setNameError] = useState<string | undefined>(undefined)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isAdmin) return
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('请输入项目名称')
      return
    }
    setNameError(undefined)
    try {
      await updateMutation.mutateAsync({
        name: trimmedName,
        description: description.trim(),
      })
      toast({ title: '项目设置已保存', tone: 'ok' })
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  return (
    <section className="rounded-[14px] border border-line bg-surface shadow-xs">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-[14px] font-semibold text-ink-900">基本信息</h2>
        <p className="mt-0.5 text-[12px] text-ink-400">项目名称与简介会展示给所有项目成员。</p>
      </div>

      <div className="px-5 py-5">
        {!isAdmin ? (
          <div className="mb-4 flex items-start gap-2 rounded-[8px] border border-line bg-surface-soft px-3 py-2.5 text-[12px] leading-relaxed text-ink-500">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-400" aria-hidden="true" />
            只有项目管理员可以修改项目基本信息。
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="flex max-w-[640px] flex-col gap-4" noValidate>
          <Field label="项目名称" htmlFor="project-settings-name" error={nameError}>
            <Input
              id="project-settings-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (nameError) setNameError(undefined)
              }}
              disabled={!isAdmin}
              aria-invalid={nameError ? true : undefined}
              autoComplete="off"
            />
          </Field>

          <Field label="项目简介" htmlFor="project-settings-description">
            <textarea
              id="project-settings-description"
              name="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              disabled={!isAdmin}
              className={textareaClassName}
            />
          </Field>

          {updateMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(updateMutation.error)}
            </div>
          ) : null}

          <div className="flex items-center gap-3">
            <Button
              type="submit"
              loading={updateMutation.isPending}
              disabled={!isAdmin || !name.trim()}
            >
              保存设置
            </Button>
          </div>
        </form>
      </div>
    </section>
  )
}

function MembersSection({
  projectId,
  isAdmin,
  currentUserId,
}: {
  projectId: string
  isAdmin: boolean
  currentUserId: string | undefined
}) {
  const { data: members, isLoading, isError, error, refetch } = useProjectMembersQuery(projectId)
  const addMutation = useAddProjectMemberMutation(projectId)
  const updateRoleMutation = useUpdateProjectMemberRoleMutation(projectId)
  const removeMutation = useRemoveProjectMemberMutation(projectId)
  const [email, setEmail] = useState('')
  const [addError, setAddError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const adminCount = members?.filter((member) => member.role === 'PROJECT_ADMIN').length ?? 0
  const isMutating = updateRoleMutation.isPending || removeMutation.isPending

  async function handleAddSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isAdmin) return
    const trimmed = email.trim()
    if (!trimmed) {
      setAddError('请输入成员邮箱')
      return
    }
    setAddError(null)
    setActionError(null)
    try {
      await addMutation.mutateAsync({ email: trimmed })
      setEmail('')
      toast({ title: '已添加项目成员', tone: 'ok' })
    } catch (caught) {
      setAddError(getMemberErrorMessage(caught))
    }
  }

  async function handleRoleChange(userId: string, role: ProjectRole) {
    setActionError(null)
    try {
      await updateRoleMutation.mutateAsync({ userId, role })
      toast({
        title: role === 'PROJECT_ADMIN' ? '已设为项目管理员' : '已设为项目成员',
        tone: 'ok',
      })
    } catch (caught) {
      const message = getMemberErrorMessage(caught)
      setActionError(message)
      toast({ title: '无法更新成员角色', description: message, tone: 'danger' })
    }
  }

  async function handleRemove(userId: string) {
    setActionError(null)
    try {
      await removeMutation.mutateAsync(userId)
      toast({ title: '已移除项目成员', tone: 'ok' })
    } catch (caught) {
      const message = getMemberErrorMessage(caught)
      setActionError(message)
      toast({ title: '无法移除成员', description: message, tone: 'danger' })
    }
  }

  return (
    <section className="mt-5 rounded-[14px] border border-line bg-surface shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-4">
        <div>
          <h2 className="text-[14px] font-semibold text-ink-900">项目成员</h2>
          <p className="mt-0.5 text-[12px] text-ink-400">
            {members ? `共 ${members.length} 名成员` : '管理可访问此项目的团队成员。'}
          </p>
        </div>
        {!isAdmin ? (
          <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-400">
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            仅项目管理员可管理成员
          </span>
        ) : null}
      </div>

      {isAdmin ? (
        <div className="border-b border-line bg-surface-soft/50 px-5 py-4">
          <form onSubmit={handleAddSubmit} className="flex max-w-[640px] flex-col gap-2" noValidate>
            <div className="flex flex-wrap items-end gap-2">
              <Field
                label="成员邮箱"
                htmlFor="add-member-email"
                error={addError ?? undefined}
                className="min-w-[220px] flex-1"
              >
                <Input
                  id="add-member-email"
                  name="email"
                  type="email"
                  placeholder="teammate@example.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (addError) setAddError(null)
                  }}
                  aria-invalid={addError ? true : undefined}
                  autoComplete="off"
                />
              </Field>
              <Button type="submit" loading={addMutation.isPending}>
                {addMutation.isPending ? null : <UserPlus className="h-4 w-4" aria-hidden="true" />}
                添加成员
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
        >
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex flex-col gap-3 px-5 py-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : isError ? (
        <div className="px-5 py-5">
          <EmptyState
            title="无法加载项目成员"
            description={getRequestErrorMessage(error)}
            action={
              <Button variant="quiet" size="sm" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        </div>
      ) : !members || members.length === 0 ? (
        <div className="px-5 py-5">
          <EmptyState title="还没有成员" description="通过邮箱邀请团队成员加入项目。" />
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {members.map((member: ProjectMember) => {
            const isSelf = member.user_id === currentUserId
            const isMemberAdmin = member.role === 'PROJECT_ADMIN'
            const nextRole: ProjectRole = isMemberAdmin ? 'MEMBER' : 'PROJECT_ADMIN'
            const removingLastAdmin = isMemberAdmin && adminCount <= 1
            return (
              <li
                key={member.user_id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={member.display_name} email={member.email} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.display_name}
                      </p>
                      {isSelf ? (
                        <span className="rounded-full bg-surface-sunken px-1.5 py-0.5 text-[12px] leading-none text-ink-400">
                          你
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[12px] text-ink-400">{member.email}</p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="hidden text-[12px] tabular-nums text-ink-400 md:inline">
                    加入于 {formatDate(member.joined_at)}
                  </span>
                  <Tag tone={isMemberAdmin ? 'agent' : 'neutral'}>
                    {roleLabels[member.role] ?? member.role}
                  </Tag>
                  {isAdmin ? (
                    <>
                      <Button
                        variant="quiet"
                        size="sm"
                        disabled={isMutating}
                        onClick={() => void handleRoleChange(member.user_id, nextRole)}
                      >
                        {isMemberAdmin ? '设为成员' : '设为管理员'}
                      </Button>
                      {!isSelf ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                          disabled={isMutating || removingLastAdmin}
                          onClick={() => void handleRemove(member.user_id)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          移除
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function DangerZone({ project }: { project: Project }) {
  const navigate = useNavigate()
  const deleteMutation = useDeleteProjectMutation()
  const [confirmOpen, setConfirmOpen] = useState(false)

  async function handleConfirmDelete() {
    try {
      await deleteMutation.mutateAsync(project.id)
      setConfirmOpen(false)
      toast({ title: '项目已删除', tone: 'ok' })
      await navigate({ to: '/projects' })
    } catch {
      // The request error is rendered from mutation state inside the dialog.
    }
  }

  return (
    <section className="mt-5 rounded-[14px] border border-danger/20 bg-surface shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div>
          <h2 className="text-[14px] font-semibold text-ink-900">危险操作</h2>
          <p className="mt-0.5 text-[12px] text-ink-400">
            删除项目后，{deleteProjectRecordsNotice}
          </p>
        </div>
        <Button
          variant="quiet"
          className="border-danger/30 text-danger hover:bg-danger-soft hover:text-danger"
          onClick={() => {
            deleteMutation.reset()
            setConfirmOpen(true)
          }}
        >
          删除项目
        </Button>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>删除项目</DialogTitle>
            <DialogDescription>
              确认删除「{project.name}」吗？{deleteProjectRecordsNotice}
            </DialogDescription>
          </DialogHeader>

          {deleteMutation.error ? (
            <div
              role="alert"
              className="mt-4 rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(deleteMutation.error)}
            </div>
          ) : null}

          <div className="mt-5 flex items-center justify-end gap-2">
            <Button
              variant="quiet"
              onClick={() => setConfirmOpen(false)}
              disabled={deleteMutation.isPending}
            >
              取消
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              onClick={() => void handleConfirmDelete()}
            >
              确认删除
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

export function ProjectSettingsPage() {
  const params = useParams({ strict: false })
  const projectId = typeof params.projectId === 'string' ? params.projectId : ''
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(projectId)
  const { data: currentUser } = useMeQuery()

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
        <Skeleton className="h-7 w-36" />
        <Skeleton className="mt-2 h-4 w-64" />
        <Skeleton className="mt-6 h-[220px] w-full rounded-[14px]" />
        <Skeleton className="mt-5 h-[180px] w-full rounded-[14px]" />
      </div>
    )
  }

  if (isError || !project) {
    return (
      <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
        <header className="mb-6 border-b border-line pb-5">
          <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
            项目设置
          </h1>
        </header>
        <EmptyState
          title="无法加载项目设置"
          description={error ? getRequestErrorMessage(error) : '项目不存在或你没有访问权限。'}
          action={
            <Button variant="quiet" size="sm" onClick={() => void refetch()}>
              重试
            </Button>
          }
        />
      </div>
    )
  }

  const isAdmin = project.role === 'PROJECT_ADMIN'

  return (
    <div className="mx-auto w-full max-w-[1160px] px-5 py-8 sm:px-8">
      <header className="mb-6 border-b border-line pb-5">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-900">
          项目设置
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">
          管理「{project.name}」的基本信息、成员权限与项目生命周期。
        </p>
      </header>

      <ProjectInfoSection project={project} isAdmin={isAdmin} />
      <MembersSection projectId={project.id} isAdmin={isAdmin} currentUserId={currentUser?.id} />
      {isAdmin ? <DangerZone project={project} /> : null}
    </div>
  )
}
