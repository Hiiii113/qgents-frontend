import { FileText, Upload, X } from 'lucide-react'
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { toast } from 'sonner'
import type { Skill, SkillVisibility } from '@/entities/skill'
import { cn } from '@/shared/lib/cn'
import { formatBytes } from '@/shared/lib/format'
import { Button, Dialog, DialogContent, Field, Input, Markdown, Textarea } from '@/shared/ui'

export function SkillUploadDialog({
  open,
  pending,
  selectedFile,
  previewName,
  onOpenChange,
  onPickFile,
  onClearFile,
  onUpload,
}: {
  open: boolean
  pending: boolean
  selectedFile: File | null
  previewName: string
  onOpenChange: (open: boolean) => void
  onPickFile: (file: File) => void
  onClearFile: () => void
  onUpload: (input: { file: File; visibility: SkillVisibility; tags: string[] }) => Promise<boolean>
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [visibility, setVisibility] = useState<SkillVisibility>('PROJECT_SHARED')
  const [tagsText, setTagsText] = useState('')

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onPickFile(file)
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) onPickFile(file)
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!selectedFile) {
      toast.error('请先选择 SKILL.md 文件')
      return
    }
    const tags = tagsText
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const ok = await onUpload({ file: selectedFile, visibility, tags })
    if (ok) {
      setTagsText('')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="上传 Skill">
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,text/markdown"
            className="hidden"
            onChange={handleFileInputChange}
          />

          {selectedFile ? (
            <div className="flex items-center justify-between gap-3 rounded-[10px] border border-mark-line bg-mark-soft/40 px-3.5 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-mark" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-ink-900">
                    {previewName || selectedFile.name}
                  </p>
                  <p className="font-mono text-[11px] text-ink-400">
                    {selectedFile.name} · {formatBytes(selectedFile.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="移除文件"
                onClick={onClearFile}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-ink-400 hover:bg-surface hover:text-ink-900"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'flex w-full flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed px-4 py-8 text-center transition-colors',
                dragging
                  ? 'border-mark bg-mark-soft/50 text-mark-strong'
                  : 'border-line-strong bg-surface-soft/60 text-ink-500 hover:border-mark hover:text-ink-900',
              )}
            >
              <Upload className="h-5 w-5 text-ink-400" aria-hidden="true" />
              <span className="text-[13px] font-medium text-ink-900">
                点击或拖拽 SKILL.md 到此处
              </span>
              <span className="text-[12px] text-ink-400">.md</span>
            </button>
          )}

          <Field label="可见范围">
            <div className="grid grid-cols-2 gap-2">
              {(['PROJECT_SHARED', 'PRIVATE'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={cn(
                    'h-[34px] rounded-[8px] border text-[13px] font-medium transition-colors',
                    visibility === v
                      ? 'border-mark bg-mark-soft text-mark-strong'
                      : 'border-line-strong bg-surface text-ink-500 hover:text-ink-900',
                  )}
                >
                  {v === 'PROJECT_SHARED' ? '项目共享' : '仅自己可见'}
                </button>
              ))}
            </div>
          </Field>

          <Field label="标签" htmlFor="skill-tags">
            <Input
              id="skill-tags"
              placeholder="review, deploy（可选）"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={!selectedFile || pending}>
              {pending ? '上传中…' : '上传'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function SkillInspectDialog({
  skill,
  onClose,
}: {
  skill: Skill | null
  onClose: () => void
}) {
  return (
    <Dialog open={Boolean(skill)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={skill?.name ?? 'Skill 内容'}
        className="max-h-[82vh] w-[min(92vw,720px)] overflow-y-auto"
      >
        <Markdown content={skill?.content || '无正文内容'} />
      </DialogContent>
    </Dialog>
  )
}

export function SkillEditDialog({
  skill,
  pending,
  onClose,
  onSave,
}: {
  skill: Skill | null
  pending: boolean
  onClose: () => void
  onSave: (skill: Skill, input: { content: string; tags: string[] }) => Promise<boolean>
}) {
  const [content, setContent] = useState('')
  const [tagsText, setTagsText] = useState('')

  useEffect(() => {
    if (skill) {
      setContent(skill.content ?? '')
      setTagsText((skill.tags ?? []).join(', '))
    }
  }, [skill])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!skill) return
    if (!content.trim()) {
      toast.error('Skill 内容不能为空')
      return
    }
    const tags = tagsText
      .split(/[,，\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    await onSave(skill, { content, tags })
  }

  return (
    <Dialog open={Boolean(skill)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`编辑 · ${skill?.name ?? ''}`}
        className="max-h-[85vh] w-[min(92vw,720px)] overflow-y-auto"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {skill?.rejectionReason ? (
            <div className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[12px] text-danger">
              驳回原因：{skill.rejectionReason}
            </div>
          ) : null}

          <Field label="SKILL.md 内容" htmlFor="skill-edit-content">
            <Textarea
              id="skill-edit-content"
              rows={14}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="font-mono text-[13px] leading-[1.6]"
              required
            />
          </Field>

          <Field label="标签" htmlFor="skill-edit-tags">
            <Input
              id="skill-edit-tags"
              placeholder="review, deploy（可选）"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" variant="primary" disabled={pending}>
              {pending ? '保存中…' : '保存修改'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function SkillRejectDialog({
  skill,
  pending,
  onClose,
  onReject,
}: {
  skill: Skill | null
  pending: boolean
  onClose: () => void
  onReject: (skill: Skill, reason: string) => Promise<boolean>
}) {
  const [reason, setReason] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!skill || !reason.trim()) return
    const ok = await onReject(skill, reason.trim())
    if (ok) {
      setReason('')
    }
  }

  return (
    <Dialog
      open={Boolean(skill)}
      onOpenChange={(open) => {
        if (!open) {
          setReason('')
          onClose()
        }
      }}
    >
      <DialogContent title={`驳回 · ${skill?.name ?? ''}`}>
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <Field label="驳回原因" htmlFor="skill-reject-reason">
            <Input
              id="skill-reject-reason"
              placeholder="说明需要修改的地方"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>
              取消
            </Button>
            <Button type="submit" variant="danger" disabled={pending}>
              确认驳回
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
