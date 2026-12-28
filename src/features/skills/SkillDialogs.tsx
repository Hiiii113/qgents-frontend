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
import { Button, Dialog, DialogContent, Field, Markdown, Textarea } from '@/shared/ui'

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
  onUpload: (input: { file: File; visibility: SkillVisibility }) => Promise<void>
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [visibility, setVisibility] = useState<SkillVisibility>('PROJECT_SHARED')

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
    await onUpload({ file: selectedFile, visibility })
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

const FRONTMATTER_RE = /^\uFEFF?---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/

function stripSkillFrontmatter(content: string): string {
  const match = FRONTMATTER_RE.exec(content)
  if (!match) return content
  return content.slice(match[0].length).replace(/^\s+/, '')
}

export function SkillInspectDialog({
  skill,
  onClose,
}: {
  skill: Skill | null
  onClose: () => void
}) {
  const body = stripSkillFrontmatter(skill?.content ?? '')

  return (
    <Dialog open={Boolean(skill)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Skill 详情"
        className="max-h-[82vh] w-[min(92vw,720px)] overflow-y-auto"
      >
        <div className="space-y-4">
          <dl className="space-y-2 rounded-[8px] border border-line bg-surface-soft px-4 py-3 text-[13.5px]">
            <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-2">
              <dt className="text-[12px] font-medium text-ink-400">名称</dt>
              <dd className="min-w-0 break-words font-medium text-ink-900">{skill?.name || '—'}</dd>
            </div>
            <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-2">
              <dt className="text-[12px] font-medium text-ink-400">描述</dt>
              <dd className="min-w-0 break-words font-normal leading-[1.65] text-ink-700">
                {skill?.description || '暂无描述'}
              </dd>
            </div>
          </dl>

          <div>
            <p className="mb-2 text-[12px] font-medium text-ink-400">正文</p>
            <div className="rounded-[8px] border border-line bg-surface px-4 py-3.5">
              <Markdown
                content={body || '无正文内容'}
                className="text-[14.5px] font-normal leading-[1.75]"
              />
            </div>
          </div>
        </div>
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
  onSave: (skill: Skill, input: { content: string }) => Promise<boolean>
}) {
  const [content, setContent] = useState('')

  useEffect(() => {
    if (skill) {
      setContent(skill.content ?? '')
    }
  }, [skill])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!skill) return
    if (!content.trim()) {
      toast.error('Skill 内容不能为空')
      return
    }
    await onSave(skill, { content })
  }

  return (
    <Dialog open={Boolean(skill)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`编辑 · ${skill?.name ?? ''}`}
        className="max-h-[85vh] w-[min(92vw,720px)] overflow-y-auto"
      >
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
