import { useParams } from '@tanstack/react-router'
import { Archive, Check, Eye, Send, Sparkles, Upload, XCircle } from 'lucide-react'
import { type ChangeEvent, type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { useProjectQuery } from '@/entities/project'
import {
  type Skill,
  type SkillStatus,
  type SkillVisibility,
  skillApi,
  useCreateSkillMutation,
  useSkillActionMutation,
  useSkillsQuery,
} from '@/entities/skill'
import { getErrorMessage } from '@/shared/api/http'
import {
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  Field,
  Input,
  Markdown,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tag,
  type TagTone,
} from '@/shared/ui'

const STATUS_META: Record<SkillStatus, { label: string; tone: TagTone }> = {
  DRAFT: { label: '草稿', tone: 'neutral' },
  PENDING_REVIEW: { label: '待审核', tone: 'wait' },
  PUBLISHED: { label: '已发布', tone: 'ok' },
  REJECTED: { label: '已驳回', tone: 'danger' },
  ARCHIVED: { label: '已归档', tone: 'neutral' },
}

export function SkillsPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/skills' })
  const { data: project } = useProjectQuery(projectId)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const {
    data: skills = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useSkillsQuery(projectId, statusFilter === 'ALL' ? undefined : statusFilter)
  const createSkill = useCreateSkillMutation(projectId)
  const skillAction = useSkillActionMutation(projectId)

  const [uploadOpen, setUploadOpen] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewName, setPreviewName] = useState('')
  const [visibility, setVisibility] = useState<SkillVisibility>('PROJECT_SHARED')
  const [tagsText, setTagsText] = useState('')

  const [inspectSkill, setInspectSkill] = useState<Skill | null>(null)
  const [rejectSkill, setRejectSkill] = useState<Skill | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'

  async function handleFilePick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setSelectedFile(file)
    try {
      const preview = await skillApi.preview(projectId, file)
      setPreviewName(preview.name || file.name)
    } catch {
      setPreviewName(file.name)
    }
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (!selectedFile) {
      toast.error('请先选择 SKILL.md 文件')
      return
    }
    const tags = tagsText
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    try {
      await createSkill.mutateAsync({ file: selectedFile, visibility, tags })
      toast.success('Skill 已上传')
      setUploadOpen(false)
      setSelectedFile(null)
      setPreviewName('')
      setTagsText('')
    } catch (err) {
      toast.error(getErrorMessage(err, '上传 Skill 失败'))
    }
  }

  async function handleReject(event: FormEvent) {
    event.preventDefault()
    if (!rejectSkill || !rejectReason.trim()) return
    try {
      await skillAction.mutateAsync({
        kind: 'reject',
        skillId: rejectSkill.id,
        reason: rejectReason.trim(),
      })
      toast.success('已驳回该 Skill')
      setRejectSkill(null)
      setRejectReason('')
    } catch (err) {
      toast.error(getErrorMessage(err, '驳回失败'))
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">Skill 目录</h1>
          <p className="mt-1 text-[13px] text-ink-500">
            上传并审核项目内可复用的 Agent Skill（SKILL.md），发布后 Agent 会自动加载目录。
          </p>
        </div>

        {!archived ? (
          <Button
            variant="primary"
            leadingIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setUploadOpen(true)}
          >
            上传 Skill
          </Button>
        ) : null}
      </div>

      <div className="mt-6">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            <TabsTrigger value="ALL">全部</TabsTrigger>
            <TabsTrigger value="PUBLISHED">已发布</TabsTrigger>
            <TabsTrigger value="PENDING_REVIEW">待审核</TabsTrigger>
            <TabsTrigger value="DRAFT">草稿</TabsTrigger>
            <TabsTrigger value="REJECTED">已驳回</TabsTrigger>
            <TabsTrigger value="ARCHIVED">已归档</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-[112px] w-full" />
            <Skeleton className="h-[112px] w-full" />
          </div>
        ) : isError ? (
          <EmptyState
            title="Skill 列表加载失败"
            description={getErrorMessage(error)}
            action={
              <Button variant="secondary" onClick={() => void refetch()}>
                重试
              </Button>
            }
          />
        ) : skills.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-7 w-7" aria-hidden="true" />}
            title="当前状态下暂无 Skill"
            description="上传 SKILL.md 沉淀项目专属工作流与操作规范。"
          />
        ) : (
          <div className="space-y-3">
            {skills.map((skill) => {
              const meta = STATUS_META[skill.status]
              return (
                <article
                  key={skill.id}
                  className="rounded-[10px] border border-line bg-surface p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-ink-900">{skill.name}</h2>
                        <Tag tone={meta.tone}>{meta.label}</Tag>
                        <Tag tone="neutral">
                          {skill.visibility === 'PRIVATE' ? '仅自己可见' : '项目共享'}
                        </Tag>
                      </div>
                      <p className="mt-1 text-[13px] text-ink-500">
                        {skill.description || '无描述'}
                      </p>
                      {skill.rejectionReason ? (
                        <p className="mt-1.5 text-[12px] text-danger">
                          驳回原因：{skill.rejectionReason}
                        </p>
                      ) : null}
                      {skill.tags && skill.tags.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {skill.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-[5px] bg-surface-soft px-2 py-0.5 font-mono text-[11px] text-ink-500"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        leadingIcon={<Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                        onClick={() => setInspectSkill(skill)}
                      >
                        查看内容
                      </Button>

                      {!archived && (skill.status === 'DRAFT' || skill.status === 'REJECTED') ? (
                        <Button
                          variant="primary"
                          size="sm"
                          leadingIcon={<Send className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() =>
                            skillAction.mutate(
                              { kind: 'submit', skillId: skill.id },
                              {
                                onSuccess: () => toast.success('已提交审核'),
                                onError: (err) => toast.error(getErrorMessage(err)),
                              },
                            )
                          }
                        >
                          提交审核
                        </Button>
                      ) : null}

                      {!archived && isAdmin && skill.status === 'PENDING_REVIEW' ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            leadingIcon={<Check className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() =>
                              skillAction.mutate(
                                { kind: 'approve', skillId: skill.id },
                                {
                                  onSuccess: () => toast.success('已批准发布'),
                                  onError: (err) => toast.error(getErrorMessage(err)),
                                },
                              )
                            }
                          >
                            通过
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            leadingIcon={<XCircle className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setRejectSkill(skill)}
                          >
                            驳回
                          </Button>
                        </>
                      ) : null}

                      {!archived && isAdmin && skill.status === 'PUBLISHED' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          leadingIcon={<Archive className="h-3.5 w-3.5" aria-hidden="true" />}
                          onClick={() =>
                            skillAction.mutate(
                              { kind: 'archive', skillId: skill.id },
                              {
                                onSuccess: () => toast.success('已归档'),
                                onError: (err) => toast.error(getErrorMessage(err)),
                              },
                            )
                          }
                        >
                          归档
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent title="上传 Skill（SKILL.md）">
          <form onSubmit={handleCreate} className="space-y-4">
            <Field label="Skill 文件" htmlFor="skill-file">
              <Input
                id="skill-file"
                type="file"
                accept=".md,text/markdown"
                onChange={handleFilePick}
              />
              {previewName ? <p className="text-[12px] text-ok">已解析：{previewName}</p> : null}
            </Field>

            <Field label="可见范围">
              <div className="flex gap-2">
                {(['PROJECT_SHARED', 'PRIVATE'] as const).map((v) => (
                  <Button
                    key={v}
                    variant={visibility === v ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setVisibility(v)}
                  >
                    {v === 'PROJECT_SHARED' ? '项目共享' : '仅自己可见'}
                  </Button>
                ))}
              </div>
            </Field>

            <Field label="标签（逗号分隔，可选）" htmlFor="skill-tags">
              <Input
                id="skill-tags"
                placeholder="例如：review, deploy"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
              />
            </Field>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setUploadOpen(false)}>
                取消
              </Button>
              <Button type="submit" variant="primary" disabled={createSkill.isPending}>
                {createSkill.isPending ? '上传中…' : '上传'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(inspectSkill)} onOpenChange={(o) => !o && setInspectSkill(null)}>
        <DialogContent
          title={inspectSkill?.name ?? 'Skill 内容'}
          className="max-h-[82vh] w-[min(92vw,720px)] overflow-y-auto"
        >
          <Markdown content={inspectSkill?.content || '无正文内容'} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(rejectSkill)} onOpenChange={(o) => !o && setRejectSkill(null)}>
        <DialogContent title={`驳回 Skill · ${rejectSkill?.name ?? ''}`}>
          <form onSubmit={handleReject} className="space-y-4">
            <Field label="驳回原因" htmlFor="skill-reject-reason">
              <Input
                id="skill-reject-reason"
                placeholder="说明需要修改的地方"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                required
              />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejectSkill(null)}>
                取消
              </Button>
              <Button type="submit" variant="danger" disabled={skillAction.isPending}>
                确认驳回
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
