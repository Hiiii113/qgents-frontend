import { useParams } from '@tanstack/react-router'
import { Archive, RotateCcw, Trash2, Upload, UserPlus } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useMeQuery } from '@/entities/auth'
import {
  type ProjectRole,
  projectApi,
  useAddProjectMemberMutation,
  useArchiveProjectMutation,
  useProjectMembersQuery,
  useProjectQuery,
  useRemoveProjectMemberMutation,
  useRestoreProjectMutation,
  useUpdateProjectMemberRoleMutation,
  useUpdateProjectMutation,
} from '@/entities/project'
import { uploadAvatarFlow } from '@/shared/api/avatarUpload'
import { getErrorMessage } from '@/shared/api/http'
import { Avatar, Button, Field, Input, Skeleton, Tag, Textarea } from '@/shared/ui'

export function ProjectSettingsPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/settings' })
  const { data: me } = useMeQuery()
  const { data: project, isLoading } = useProjectQuery(projectId)
  const { data: members = [], isLoading: membersLoading } = useProjectMembersQuery(projectId)

  const updateProject = useUpdateProjectMutation(projectId)
  const archiveProject = useArchiveProjectMutation(projectId)
  const restoreProject = useRestoreProjectMutation(projectId)
  const addMember = useAddProjectMemberMutation(projectId)
  const updateRole = useUpdateProjectMemberRoleMutation(projectId)
  const removeMember = useRemoveProjectMemberMutation(projectId)

  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<ProjectRole>('PROJECT_MEMBER')

  useEffect(() => {
    if (project) {
      setName(project.name)
      setDescription(project.description ?? '')
    }
  }, [project])

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'

  async function handleSaveProject(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    try {
      await updateProject.mutateAsync({
        name: name.trim(),
        description: description.trim(),
      })
      toast.success('项目设置已保存')
    } catch (err) {
      toast.error(getErrorMessage(err, '保存失败'))
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploadingAvatar(true)
    try {
      await uploadAvatarFlow(
        file,
        (input) => projectApi.createAvatarCredential(projectId, input),
        (objectKey) => projectApi.confirmAvatar(projectId, objectKey),
      )
      toast.success('项目头像已更新')
    } catch (err) {
      toast.error(getErrorMessage(err, '头像上传失败'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  async function handleAddMember(event: FormEvent) {
    event.preventDefault()
    if (!inviteEmail.trim()) return
    try {
      await addMember.mutateAsync({ email: inviteEmail.trim(), role: inviteRole })
      toast.success(`已添加 ${inviteEmail.trim()} 到项目`)
      setInviteEmail('')
    } catch (err) {
      toast.error(getErrorMessage(err, '添加成员失败'))
    }
  }

  if (isLoading || !project) {
    return (
      <div className="mx-auto max-w-[820px] space-y-4 px-6 py-8">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[820px] space-y-6 px-6 py-8">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">项目设置</h1>
          {archived ? <Tag tone="wait">已归档</Tag> : null}
        </div>
        <p className="mt-1 text-[13px] text-ink-500">管理项目基础资料、项目成员权限与归档状态。</p>
      </div>

      {/* General Info */}
      <section className="rounded-[10px] border border-line bg-surface p-6">
        <h2 className="text-[15px] font-semibold text-ink-900">基本资料</h2>

        <div className="mt-4 flex items-center gap-4 border-b border-line pb-5">
          <Avatar name={project.name} src={project.avatarUrl} size="lg" />
          <div>
            <p className="text-[14px] font-medium text-ink-900">{project.name}</p>
            <p className="font-mono text-[12px] text-ink-400">ID: {project.id}</p>
          </div>
          {isAdmin && !archived ? (
            <div className="ml-auto">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                variant="secondary"
                size="sm"
                leadingIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => fileRef.current?.click()}
                disabled={uploadingAvatar}
              >
                {uploadingAvatar ? '上传中…' : '更换头像'}
              </Button>
            </div>
          ) : null}
        </div>

        <form onSubmit={handleSaveProject} className="mt-5 max-w-[480px] space-y-4">
          <Field label="项目名称" htmlFor="settings-project-name">
            <Input
              id="settings-project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!isAdmin || archived}
              maxLength={120}
              required
            />
          </Field>

          <Field label="项目简介" htmlFor="settings-project-desc">
            <Textarea
              id="settings-project-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!isAdmin || archived}
              maxLength={500}
            />
          </Field>

          {isAdmin && !archived ? (
            <Button type="submit" variant="primary" disabled={updateProject.isPending}>
              {updateProject.isPending ? '保存中…' : '保存更改'}
            </Button>
          ) : null}
        </form>
      </section>

      {/* Members */}
      <section className="rounded-[10px] border border-line bg-surface p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-ink-900">项目成员</h2>
            <p className="mt-0.5 text-[12px] text-ink-500">
              直接按注册邮箱添加成员，无需先加入团队。
            </p>
          </div>
          <Tag tone="neutral" className="tabular-nums">
            {members.length} 人
          </Tag>
        </div>

        {isAdmin && !archived ? (
          <form onSubmit={handleAddMember} className="mt-4 flex flex-wrap gap-2">
            <Input
              type="email"
              placeholder="输入成员注册邮箱…"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="min-w-[220px] flex-1"
              required
            />
            <select
              aria-label="新成员角色"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as ProjectRole)}
              className="h-[36px] rounded-[8px] border border-line-strong bg-surface px-3 text-[13px] text-ink-900 focus:border-mark focus:outline-none"
            >
              <option value="PROJECT_MEMBER">项目成员</option>
              <option value="PROJECT_ADMIN">项目管理员</option>
            </select>
            <Button
              type="submit"
              variant="primary"
              leadingIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
              disabled={addMember.isPending}
            >
              {addMember.isPending ? '添加中…' : '添加成员'}
            </Button>
          </form>
        ) : null}

        <div className="mt-4 divide-y divide-line overflow-hidden rounded-[8px] border border-line">
          {membersLoading ? (
            <div className="p-4">
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (
            members.map((member) => {
              const isSelf = member.userId === me?.user.id
              return (
                <div
                  key={member.userId}
                  className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar
                      name={member.displayName || member.email || member.userId}
                      src={member.avatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {member.displayName || member.email || `用户 #${member.userId}`}
                        {isSelf ? (
                          <span className="ml-1.5 text-[11px] text-ink-400">（我）</span>
                        ) : null}
                      </p>
                      {member.email ? (
                        <p className="truncate text-[12px] text-ink-400">{member.email}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {isAdmin && !archived && !isSelf ? (
                      <>
                        <select
                          aria-label={`${member.displayName || member.email} 的角色`}
                          value={member.role}
                          onChange={(e) =>
                            updateRole.mutate(
                              { userId: member.userId, role: e.target.value as ProjectRole },
                              {
                                onSuccess: () => toast.success('成员角色已更新'),
                                onError: (err) => toast.error(getErrorMessage(err)),
                              },
                            )
                          }
                          className="h-[30px] rounded-[7px] border border-line-strong bg-surface px-2 text-[12px] text-ink-700"
                        >
                          <option value="PROJECT_MEMBER">成员</option>
                          <option value="PROJECT_ADMIN">管理员</option>
                        </select>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`移除 ${member.displayName || member.email}`}
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                          onClick={() =>
                            removeMember.mutate(member.userId, {
                              onSuccess: () => toast.success('已移除成员'),
                              onError: (err) => toast.error(getErrorMessage(err)),
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </>
                    ) : (
                      <Tag tone={member.role === 'PROJECT_ADMIN' ? 'mark' : 'neutral'}>
                        {member.role === 'PROJECT_ADMIN' ? '管理员' : '成员'}
                      </Tag>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>
      </section>

      {/* Lifecycle */}
      {isAdmin ? (
        <section className="rounded-[10px] border border-line bg-surface p-6">
          <h2 className="text-[15px] font-semibold text-ink-900">归档与恢复</h2>
          <p className="mt-1 text-[13px] text-ink-500">
            归档后项目变为只读，无法发消息或修改配置；可随时恢复。
          </p>
          <div className="mt-4">
            {archived ? (
              <Button
                variant="secondary"
                leadingIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
                disabled={restoreProject.isPending}
                onClick={() =>
                  restoreProject.mutate(undefined, {
                    onSuccess: () => toast.success('项目已恢复'),
                    onError: (err) => toast.error(getErrorMessage(err)),
                  })
                }
              >
                恢复项目
              </Button>
            ) : (
              <Button
                variant="danger"
                leadingIcon={<Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                disabled={archiveProject.isPending}
                onClick={() =>
                  archiveProject.mutate(undefined, {
                    onSuccess: () => toast.success('项目已归档'),
                    onError: (err) => toast.error(getErrorMessage(err)),
                  })
                }
              >
                归档项目
              </Button>
            )}
          </div>
        </section>
      ) : null}
    </div>
  )
}
