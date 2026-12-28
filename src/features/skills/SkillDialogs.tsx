import { FileText, Upload, X } from 'lucide-react'
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import {
  type Skill,
  type SkillImportPreview,
  skillApi,
  useCreateSkillMutation,
  useDeleteSkillMutation,
  useSkillDetailQuery,
  useSkillFileQuery,
} from '@/entities/skill'
import { getErrorMessage } from '@/shared/api/http'
import { cn } from '@/shared/lib/cn'
import { formatBytes } from '@/shared/lib/format'
import { Button, Dialog, DialogContent, Markdown } from '@/shared/ui'

const ENTRYPOINT = 'SKILL.md'

function SkillImportList({
  items,
  fallbackName,
}: {
  items: {
    sourcePath: string
    name: string | null
    valid: boolean
    description?: string | null
    errorMessage?: string | null
  }[]
  fallbackName: string
}) {
  return (
    <ul className="max-h-60 divide-y divide-line overflow-auto rounded-[8px] border border-line">
      {items.map((item) => {
        const sourcePath = item.sourcePath === '.' ? undefined : item.sourcePath
        const subtitle = item.valid ? item.description : item.name && sourcePath

        return (
          <li key={item.sourcePath} className="break-all px-3 py-2 text-[13px]">
            <p className="font-medium text-ink-900">{item.name || sourcePath || fallbackName}</p>
            {subtitle ? <p className="text-ink-500">{subtitle}</p> : null}
            {item.errorMessage ? <p className="text-danger">{item.errorMessage}</p> : null}
          </li>
        )
      })}
    </ul>
  )
}

export function SkillUploadDialog({
  projectId,
  initialFile,
  onClose,
}: {
  projectId: string
  initialFile?: File
  onClose: () => void
}) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile ?? null)
  const fallbackName = selectedFile?.name || ENTRYPOINT
  const [previewState, setPreviewState] = useState<
    { file: File } & ({ data: SkillImportPreview; error?: never } | { data?: never; error: string })
  >()
  const preview = previewState?.file === selectedFile ? previewState?.data : undefined
  const previewError = previewState?.file === selectedFile ? previewState?.error : undefined
  const create = useCreateSkillMutation(projectId)

  useEffect(() => {
    if (!selectedFile) return
    const controller = new AbortController()
    void skillApi.preview(projectId, selectedFile, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setPreviewState({ file: selectedFile, data })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setPreviewState({ file: selectedFile, error: getErrorMessage(error, '预览 Skill 失败') })
        }
      },
    )
    return () => controller.abort()
  }, [projectId, selectedFile])

  function selectFile(file: File | null) {
    setPreviewState(undefined)
    create.reset()
    setSelectedFile(file)
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) selectFile(file)
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault()
    event.stopPropagation()
    setDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) selectFile(file)
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (selectedFile && preview && preview.validCount > 0 && !create.isPending && !create.data) {
      create.mutate({ file: selectedFile })
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()}>
      <DialogContent title="上传 Skill" hideClose={create.isPending}>
        {create.data ? (
          <div className="space-y-4">
            <p role="status" className="text-[14px] font-medium text-ink-900">
              成功 {create.data.succeededCount} 个，失败 {create.data.failedCount} 个
            </p>
            {create.data.failed.length ? (
              <SkillImportList
                items={create.data.failed.map(({ sourcePath, name, message }) => ({
                  sourcePath,
                  name,
                  valid: false,
                  errorMessage: message,
                }))}
                fallbackName={fallbackName}
              />
            ) : null}
            <div className="flex justify-end">
              <Button variant="primary" onClick={onClose}>
                完成
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.zip"
              aria-label="选择 Skill 文件"
              className="hidden"
              onChange={handleFileInputChange}
            />

            {selectedFile ? (
              <div className="flex items-center justify-between gap-3 rounded-[10px] border border-mark-line bg-mark-soft/40 px-3.5 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0 text-mark" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink-900">
                      {selectedFile.name}
                    </p>
                    <p className="font-mono text-[11px] text-ink-400">
                      {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="移除文件"
                  onClick={() => selectFile(null)}
                  disabled={create.isPending}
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
                  点击选择或拖放 SKILL.md 或 .zip
                </span>
              </button>
            )}

            {selectedFile && !preview && !previewError ? (
              <p role="status" className="text-[13px] text-ink-500">
                正在预览…
              </p>
            ) : null}

            {preview ? (
              <div className="space-y-2">
                <p role="status" className="text-[13px] font-medium text-ink-700">
                  可导入 {preview.validCount} 个，无法导入 {preview.invalidCount} 个
                </p>
                <SkillImportList items={preview.items} fallbackName={fallbackName} />
              </div>
            ) : null}

            {previewError || create.isError ? (
              <p role="alert" className="text-[13px] text-danger">
                {previewError ?? getErrorMessage(create.error, '上传 Skill 失败')}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
                取消
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={!preview?.validCount || create.isPending}
              >
                {create.isPending ? '上传中…' : '上传'}
              </Button>
            </div>
          </form>
        )}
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
  projectId,
  skillId,
  onClose,
}: {
  projectId: string
  skillId: string
  onClose: () => void
}) {
  const detail = useSkillDetailQuery(projectId, skillId)
  const [path, setPath] = useState(ENTRYPOINT)
  const skill = detail.data
  const multipleFiles = (skill?.files.length ?? 0) > 1
  const activePath = skill?.files.some((file) => file.path === path) ? path : ENTRYPOINT

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title="Skill 详情"
        className={cn(
          'max-h-[82vh] overflow-y-auto',
          multipleFiles ? 'w-[min(92vw,880px)]' : 'w-[min(92vw,720px)]',
        )}
      >
        {detail.isError ? (
          <p role="alert" className="text-[13px] text-danger">
            {getErrorMessage(detail.error, '加载 Skill 详情失败')}
          </p>
        ) : !skill ? (
          <p role="status" className="text-[13px] text-ink-500">
            正在加载 Skill…
          </p>
        ) : (
          <div className="space-y-4">
            <dl className="space-y-2 rounded-[8px] border border-line bg-surface-soft px-4 py-3 text-[13.5px]">
              <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-2">
                <dt className="text-[12px] font-medium text-ink-400">名称</dt>
                <dd className="min-w-0 break-words font-medium text-ink-900">{skill.name}</dd>
              </div>
              <div className="grid grid-cols-[52px_minmax(0,1fr)] items-baseline gap-2">
                <dt className="text-[12px] font-medium text-ink-400">描述</dt>
                <dd className="min-w-0 break-words font-normal leading-[1.65] text-ink-700">
                  {skill.description || '暂无描述'}
                </dd>
              </div>
            </dl>

            <div
              className={
                multipleFiles ? 'grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]' : undefined
              }
            >
              {multipleFiles ? (
                <ul
                  aria-label="Skill 文件"
                  className="max-h-36 min-w-0 space-y-0.5 overflow-y-auto rounded-[8px] border border-line bg-surface-soft p-1.5 sm:max-h-[50vh]"
                >
                  {skill.files.map((file) => (
                    <li key={file.path}>
                      <button
                        type="button"
                        aria-pressed={activePath === file.path}
                        onClick={() => setPath(file.path)}
                        className="w-full break-all rounded-[6px] px-2 py-1.5 text-left font-mono text-[12px] text-ink-700 hover:bg-surface-sunken focus-visible:outline-mark aria-pressed:bg-surface-sunken aria-pressed:text-mark-strong"
                      >
                        {file.path}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mb-2 text-[12px] font-medium text-ink-400">正文</p>
              )}
              <div className="min-w-0 overflow-auto rounded-[8px] border border-line bg-surface px-4 py-3.5">
                {multipleFiles && activePath !== ENTRYPOINT ? (
                  <SkillFilePreview projectId={projectId} skillId={skill.id} path={activePath} />
                ) : (
                  <Markdown
                    content={stripSkillFrontmatter(skill.content) || '无正文内容'}
                    className="break-words text-[14.5px] font-normal leading-[1.75]"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

function SkillFilePreview({
  projectId,
  skillId,
  path,
}: {
  projectId: string
  skillId: string
  path: string
}) {
  const { data: file, error, isError } = useSkillFileQuery(projectId, skillId, path)
  if (isError) {
    return (
      <p role="alert" className="text-[13px] text-danger">
        {getErrorMessage(error, '加载文件失败')}
      </p>
    )
  }
  if (!file) {
    return (
      <p role="status" className="text-[13px] text-ink-500">
        正在加载文件…
      </p>
    )
  }
  if (file.binary) {
    return (
      <p className="text-[13px] text-ink-500">
        二进制文件或超出文本预览限制 · {formatBytes(file.sizeBytes)}
      </p>
    )
  }
  if (file.path.toLowerCase().endsWith('.md')) {
    return (
      <Markdown content={file.content ?? ''} className="break-words text-[14.5px] leading-[1.75]" />
    )
  }
  return <pre className="overflow-auto font-mono text-[13px] leading-relaxed">{file.content}</pre>
}

export function SkillDeleteDialog({
  skill,
  projectId,
  onClose,
}: {
  skill: Skill
  projectId: string
  onClose: () => void
}) {
  const remove = useDeleteSkillMutation(projectId)

  return (
    <Dialog open onOpenChange={(open) => !open && !remove.isPending && onClose()}>
      <DialogContent
        title="删除 Skill"
        description={`删除「${skill.name}」及其全部文件？此操作无法撤销。`}
        hideClose={remove.isPending}
      >
        {remove.isError ? (
          <p role="alert" className="mb-4 text-[13px] text-danger">
            {getErrorMessage(remove.error, '删除 Skill 失败')}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={remove.isPending}>
            取消
          </Button>
          <Button
            variant="danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate(skill.id, { onSuccess: onClose })}
          >
            {remove.isPending ? '删除中…' : '确认删除'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
