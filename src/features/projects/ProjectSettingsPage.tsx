import { Link, useParams } from '@tanstack/react-router'
import { Archive, RotateCcw, Trash2, Upload, UserPlus } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useMeQuery } from '@/entities/auth'
import {
  type Project,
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
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
  Textarea,
} from '@/shared/ui'

function ProjectGeneralForm({
  project,
  isAdmin,
  archived,
}: {
  project: Project
  isAdmin: boolean
  archived: boolean
}) {
  const updateProject = useUpdateProjectMutation(project.id)
  const fileRef = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(project.name)
  const [description, setDescription] = useState(project.description ?? '')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  async function handleSaveProject(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    try {
      const saved = await updateProject.mutateAsync({
        name: name.trim(),
        description: description.trim(),
      })
      setName(saved.name)
      setDescription(saved.description ?? '')
      toast.success('已保存')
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
        (input) => projectApi.createAvatarCredential(project.id, input),
        (objectKey) => projectApi.confirmAvatar(project.id, objectKey),
      )
      toast.success('项目头像已更新')
    } catch (err) {
      toast.error(getErrorMessage(err, '头像上传失败'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <section className="rounded-[10px] border border-line bg-surface p-5">
      <div className="flex items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={project.name} src={project.avatarUrl} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold text-ink-900">{project.name}</p>
            <p className="font-mono text-[12px] text-ink-400">#{project.id}</p>
          </div>
        </div>
        {isAdmin && !archived ? (
          <div>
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

      <form onSubmit={handleSaveProject} className="mt-4 space-y-4">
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
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={updateProject.isPending}>
              {updateProject.isPending ? '保存中…' : '保存更改'}
            </Button>
          </div>
        ) : null}
      </form>
    </section>
  )
}

type ProjectSettingsTab = 'general' | 'members'

export function ProjectSettingsPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/settings' })
  const [tab, setTab] = useState<ProjectSettingsTab>('general')
  const { data: me } = useMeQuery()
  const { data: project, isLoading, isError, error, refetch } = useProjectQuery(projectId)
  const { data: members = [], isLoading: membersLoading } = useProjectMembersQuery(projectId)

  const archiveProject = useArchiveProjectMutation(projectId)
  const restoreProject = useRestoreProjectMutation(projectId)
  const addMember = useAddProjectMemberMutation(projectId)
  const updateRole = useUpdateProjectMemberRoleMutation(projectId)
  const removeMember = useRemoveProjectMemberMutation(projectId)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<ProjectRole>('PROJECT_MEMBER')

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'

  async function handleAddMember(event: FormEvent) {
    event.preventDefault()
    if (!inviteEmail.trim()) return
    try {
      await addMember.mutateAsync({ email: inviteEmail.trim(), role: inviteRole })
      toast.success(`已添加 ${inviteEmail.trim()}`)
      setInviteEmail('')
    } catch (err) {
      toast.error(getErrorMessage(err, '添加成员失败'))
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[760px] space-y-4 px-6 py-8">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-48 w-full" />
      </div>
    )
  }

  if (isError || !project) {
    return (
      <div className="mx-auto max-w-[760px] px-6 py-12">
        <EmptyState
          title="项目详情加载失败"
          description={getErrorMessage(error, '项目可能已归档或无权访问，可返回项目列表恢复')}
          action={
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
              <Link to="/projects">
                <Button variant="primary">返回项目列表</Button>
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-[760px] px-6 py-8">
      <div className="flex items-center gap-2">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">项目设置</h1>
        {archived ? <Tag tone="wait">已归档</Tag> : null}
      </div>

      <Tabs
        value={tab}
        onValueChange={(value) => setTab(value as ProjectSettingsTab)}
        className="mt-5"
      >
        <TabsList>
          <TabsTrigger value="general">常规</TabsTrigger>
          <TabsTrigger value="members">
            <span>成员</span>
            {members.length > 0 ? (
              <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                {members.length}
              </span>
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general" className="mt-5 space-y-5">
          <ProjectGeneralForm
            key={project.id}
            project={project}
            isAdmin={isAdmin}
            archived={archived}
          />

          {isAdmin ? (
            <section className="flex items-center justify-between gap-4 rounded-[10px] border border-line bg-surface p-5">
              <div>
                <h2 className="text-[14px] font-semibold text-ink-900">
                  {archived ? '恢复项目' : '归档项目'}
                </h2>
                <p className="mt-0.5 text-[12px] text-ink-500">
                  {archived ? '恢复后可继续协作与修改配置' : '归档后项目变为只读，可随时恢复'}
                </p>
              </div>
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
                  恢复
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
                  归档
                </Button>
              )}
            </section>
          ) : null}
        </TabsContent>

        <TabsContent value="members" className="mt-5">
          <section className="rounded-[10px] border border-line bg-surface p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-ink-900">成员</h2>
              <Tag tone="neutral" className="tabular-nums">
                {members.length} 人
              </Tag>
            </div>

            {isAdmin && !archived ? (
              <form onSubmit={handleAddMember} className="mt-3.5 flex flex-wrap items-center gap-2">
                <Input
                  type="email"
                  placeholder="输入成员邮箱…"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="min-w-[200px] flex-1"
                  required
                />
                <Select
                  aria-label="新成员角色"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as ProjectRole)}
                >
                  <option value="PROJECT_MEMBER">成员</option>
                  <option value="PROJECT_ADMIN">管理员</option>
                </Select>
                <Button
                  type="submit"
                  variant="primary"
                  leadingIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                  disabled={addMember.isPending}
                >
                  {addMember.isPending ? '添加中…' : '添加'}
                </Button>
              </form>
            ) : null}

            <div className="mt-3.5 divide-y divide-line overflow-hidden rounded-[8px] border border-line">
              {membersLoading ? (
                <div className="p-3.5">
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : (
                members.map((member) => {
                  const isSelf = member.userId === me?.user.id
                  return (
                    <div
                      key={member.userId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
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

                      <div className="flex shrink-0 items-center gap-1.5">
                        {isAdmin && !archived && !isSelf ? (
                          <>
                            <Select
                              aria-label={`${member.displayName || member.email} 的角色`}
                              value={member.role}
                              onChange={(e) =>
                                updateRole.mutate(
                                  { userId: member.userId, role: e.target.value as ProjectRole },
                                  {
                                    onSuccess: () => toast.success('角色已更新'),
                                    onError: (err) => toast.error(getErrorMessage(err)),
                                  },
                                )
                              }
                              className="h-[30px] text-[12px]"
                            >
                              <option value="PROJECT_MEMBER">成员</option>
                              <option value="PROJECT_ADMIN">管理员</option>
                            </Select>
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
        </TabsContent>
      </Tabs>
    </div>
  )
}
