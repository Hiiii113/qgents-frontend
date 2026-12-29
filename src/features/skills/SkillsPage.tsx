import { useParams } from '@tanstack/react-router'
import { Sparkles, Trash2, Upload } from 'lucide-react'
import { type DragEvent, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { useProjectQuery } from '@/entities/project'
import {
  type Skill,
  type SkillStatus,
  useSkillActionMutation,
  useSkillsQuery,
} from '@/entities/skill'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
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
import { SkillDeleteDialog, SkillInspectDialog, SkillUploadDialog } from './SkillDialogs'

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
  return <ProjectSkills key={projectId} projectId={projectId} />
}

function ProjectSkills({ projectId }: { projectId: string }) {
  const { data: project } = useProjectQuery(projectId)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const { data: allSkills = [], isLoading, isError, error, refetch } = useSkillsQuery(projectId)
  const skillAction = useSkillActionMutation(projectId)

  const [uploadDialog, setUploadDialog] = useState<{ file?: File } | null>(null)
  const [inspectSkillId, setInspectSkillId] = useState<string | null>(null)
  const [deleteSkill, setDeleteSkill] = useState<Skill | null>(null)

  const archived = project?.status === 'ARCHIVED'
  const canManage = Boolean(project) && !archived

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

  function handlePageDrop(event: DragEvent) {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file && !uploadDialog) setUploadDialog({ file })
  }

  return (
    <section
      aria-label="Skill 列表"
      className="mx-auto w-full max-w-[1040px] px-6 py-8"
      onDragOver={canManage ? (event) => event.preventDefault() : undefined}
      onDrop={canManage ? handlePageDrop : undefined}
    >
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">Skill</h1>

        {canManage ? (
          <Button
            variant="primary"
            leadingIcon={<Upload className="h-4 w-4" aria-hidden="true" />}
            onClick={() => setUploadDialog({})}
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
              canManage && statusFilter === 'ALL' ? (
                <Button variant="secondary" onClick={() => setUploadDialog({})}>
                  选择文件
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            {skills.map((skill) => {
              const meta = STATUS_META[skill.status]
              const active = skill.status === 'ACTIVE'
              return (
                <article
                  key={skill.id}
                  className="rounded-[10px] border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15px] font-semibold text-ink-900">
                          <button
                            type="button"
                            onClick={() => setInspectSkillId(skill.id)}
                            className="cursor-pointer rounded-[4px] text-left transition-colors hover:text-mark hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mark/40"
                          >
                            {skill.name}
                          </button>
                        </h2>
                        <Tag tone={meta.tone}>{meta.label}</Tag>
                        {skill.fileCount > 1 ? (
                          <span className="text-[12px] text-ink-500 tabular-nums">
                            {skill.fileCount} 个文件
                          </span>
                        ) : null}
                      </div>
                      {skill.description ? (
                        <p className="mt-1 text-[13px] text-ink-500">{skill.description}</p>
                      ) : null}
                    </div>

                    {canManage ? (
                      <div className="flex shrink-0 items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={active}
                          aria-label={active ? `停用 ${skill.name}` : `启用 ${skill.name}`}
                          title={active ? '点击停用' : '点击启用'}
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
                          className={cn(
                            'relative inline-flex h-[20px] w-[36px] shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mark/40 disabled:cursor-not-allowed disabled:opacity-50',
                            active ? 'border-mark bg-mark' : 'border-line-strong bg-surface-sunken',
                          )}
                        >
                          <span
                            className={cn(
                              'pointer-events-none block h-[14px] w-[14px] rounded-full bg-surface-elevated transition-transform',
                              active ? 'translate-x-[18px]' : 'translate-x-[2px]',
                            )}
                          />
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`删除 ${skill.name}`}
                          title="删除"
                          className="text-ink-400 hover:bg-danger-soft hover:text-danger"
                          onClick={() => setDeleteSkill(skill)}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {canManage && uploadDialog ? (
        <SkillUploadDialog
          projectId={projectId}
          initialFile={uploadDialog.file}
          onClose={() => setUploadDialog(null)}
        />
      ) : null}

      {inspectSkillId ? (
        <SkillInspectDialog
          key={inspectSkillId}
          projectId={projectId}
          skillId={inspectSkillId}
          onClose={() => setInspectSkillId(null)}
        />
      ) : null}

      {canManage && deleteSkill ? (
        <SkillDeleteDialog
          skill={deleteSkill}
          projectId={projectId}
          onClose={() => setDeleteSkill(null)}
        />
      ) : null}
    </section>
  )
}
