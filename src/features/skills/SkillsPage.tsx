import { useParams } from '@tanstack/react-router'
import { Eye, Pencil, Sparkles, Upload } from 'lucide-react'
import { type DragEvent, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useMeQuery } from '@/entities/auth'
import { useProjectQuery } from '@/entities/project'
import {
  type Skill,
  type SkillStatus,
  skillApi,
  useCreateSkillMutation,
  useSkillActionMutation,
  useSkillsQuery,
  useUpdateSkillMutation,
} from '@/entities/skill'
import { getErrorMessage } from '@/shared/api/http'
import {
  Button,
  EmptyState,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  Tag,
  type TagTone,
} from '@/shared/ui'
import { SkillEditDialog, SkillInspectDialog, SkillUploadDialog } from './SkillDialogs'

const STATUS_META: Record<SkillStatus, { label: string; tone: TagTone }> = {
  ACTIVE: { label: '启用中', tone: 'ok' },
  DISABLED: { label: '已停用', tone: 'neutral' },
}

const FILTER_TABS = [
  { value: 'ALL', label: '全部' },
  { value: 'ACTIVE', label: STATUS_META.ACTIVE.label },
  { value: 'DISABLED', label: STATUS_META.DISABLED.label },
] as const

export function SkillsPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/skills' })
  const { data: me } = useMeQuery()
  const { data: project } = useProjectQuery(projectId)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const { data: allSkills = [], isLoading, isError, error, refetch } = useSkillsQuery(projectId)
  const createSkill = useCreateSkillMutation(projectId)
  const updateSkill = useUpdateSkillMutation(projectId)
  const skillAction = useSkillActionMutation(projectId)

  const [uploadOpen, setUploadOpen] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewName, setPreviewName] = useState('')
  const [inspectSkill, setInspectSkill] = useState<Skill | null>(null)
  const [editSkill, setEditSkill] = useState<Skill | null>(null)

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const archived = project?.status === 'ARCHIVED'
  const currentUserId = me?.user.id

  const counts = useMemo(() => {
    const map: Record<string, number> = { ALL: allSkills.length }
    for (const s of allSkills) {
      map[s.status] = (map[s.status] ?? 0) + 1
    }
    return map
  }, [allSkills])

  const skills = useMemo(
    () => (statusFilter === 'ALL' ? allSkills : allSkills.filter((s) => s.status === statusFilter)),
    [allSkills, statusFilter],
  )

  async function pickFile(file: File) {
    setSelectedFile(file)
    try {
      const preview = await skillApi.preview(projectId, file)
      setPreviewName(preview.name || file.name)
    } catch {
      setPreviewName(file.name)
    }
  }

  function handlePageDrop(event: DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (!file) return
    if (!uploadOpen) setUploadOpen(true)
    void pickFile(file)
  }

  return (
    <section
      aria-label="Skill 列表"
      className="mx-auto w-full max-w-[1040px] px-6 py-8"
      onDragOver={(e) => {
        if (!archived) e.preventDefault()
      }}
      onDrop={(e) => {
        if (!archived) handlePageDrop(e)
      }}
    >
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">Skill</h1>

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

      <div className="mt-5 overflow-x-auto">
        <Tabs value={statusFilter} onValueChange={setStatusFilter}>
          <TabsList>
            {FILTER_TABS.map((tab) => {
              const count = counts[tab.value] ?? 0
              return (
                <TabsTrigger key={tab.value} value={tab.value}>
                  <span>{tab.label}</span>
                  {count > 0 ? (
                    <span className="font-mono text-[11px] text-ink-400 tabular-nums">{count}</span>
                  ) : null}
                </TabsTrigger>
              )
            })}
          </TabsList>
        </Tabs>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-[104px] w-full" />
            <Skeleton className="h-[104px] w-full" />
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
            icon={<Sparkles className="h-6 w-6" aria-hidden="true" />}
            title="暂无 Skill"
            action={
              !archived && statusFilter === 'ALL' ? (
                <Button variant="secondary" onClick={() => setUploadOpen(true)}>
                  上传 SKILL.md
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {skills.map((skill) => {
              const meta = STATUS_META[skill.status]
              const canManage =
                !archived &&
                (isAdmin || (currentUserId != null && skill.creator?.id === currentUserId))
              const active = skill.status === 'ACTIVE'
              return (
                <article
                  key={skill.id}
                  className="rounded-[10px] border border-line bg-surface p-4 transition-colors hover:border-line-strong"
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
                      {skill.description ? (
                        <p className="mt-1 text-[13px] text-ink-500">{skill.description}</p>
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
                        查看
                      </Button>

                      {canManage ? (
                        <>
                          <Button
                            variant="secondary"
                            size="sm"
                            leadingIcon={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setEditSkill(skill)}
                          >
                            编辑
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={skillAction.isPending}
                            onClick={() =>
                              skillAction.mutate(
                                { kind: active ? 'disable' : 'enable', skillId: skill.id },
                                {
                                  onSuccess: () =>
                                    toast.success(active ? 'Skill 已停用' : 'Skill 已启用'),
                                  onError: (err) => toast.error(getErrorMessage(err)),
                                },
                              )
                            }
                          >
                            {active ? '停用' : '启用'}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      <SkillUploadDialog
        open={uploadOpen}
        pending={createSkill.isPending}
        selectedFile={selectedFile}
        previewName={previewName}
        onOpenChange={setUploadOpen}
        onPickFile={(file) => void pickFile(file)}
        onClearFile={() => {
          setSelectedFile(null)
          setPreviewName('')
        }}
        onUpload={async (input) => {
          try {
            await createSkill.mutateAsync(input)
            toast.success('Skill 已上传')
            setUploadOpen(false)
            setSelectedFile(null)
            setPreviewName('')
            return true
          } catch (err) {
            toast.error(getErrorMessage(err, '上传 Skill 失败'))
            return false
          }
        }}
      />

      <SkillInspectDialog skill={inspectSkill} onClose={() => setInspectSkill(null)} />

      <SkillEditDialog
        skill={editSkill}
        pending={updateSkill.isPending}
        onClose={() => setEditSkill(null)}
        onSave={async (target, input) => {
          try {
            const updated = await updateSkill.mutateAsync({
              skillId: target.id,
              content: input.content,
              tags: input.tags,
            })
            if (inspectSkill?.id === updated.id) {
              setInspectSkill(updated)
            }
            toast.success('Skill 已更新')
            setEditSkill(null)
            return true
          } catch (err) {
            toast.error(getErrorMessage(err, '更新 Skill 失败'))
            return false
          }
        }}
      />
    </section>
  )
}
