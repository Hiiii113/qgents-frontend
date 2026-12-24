import { type FormEvent, useState } from 'react'
import type { Topic } from '@/entities/chat'
import { useRenameTopicMutation } from '@/entities/chat'
import { getRequestErrorMessage } from '@/features/auth/errorMessage'
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
} from '@/shared/ui'

interface RenameTopicDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  topic: Topic
}

export function RenameTopicDialog({
  open,
  onOpenChange,
  projectId,
  topic,
}: RenameTopicDialogProps) {
  const [name, setName] = useState(topic.name)
  const [nameError, setNameError] = useState<string | undefined>(undefined)
  const renameMutation = useRenameTopicMutation(projectId)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setNameError('请输入话题名称')
      return
    }
    setNameError(undefined)
    try {
      await renameMutation.mutateAsync({ topicId: topic.id, name: trimmedName })
      onOpenChange(false)
    } catch {
      // The request error is rendered from mutation state below.
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px]">
        <DialogHeader>
          <DialogTitle>重命名话题</DialogTitle>
          <DialogDescription>更新话题名称后，所有可见成员都会看到新名称。</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4" noValidate>
          <Field label="话题名称" htmlFor="rename-topic-name" error={nameError}>
            <Input
              id="rename-topic-name"
              name="name"
              type="text"
              value={name}
              onChange={(event) => {
                setName(event.target.value)
                if (nameError) setNameError(undefined)
              }}
              aria-invalid={nameError ? true : undefined}
              autoComplete="off"
            />
          </Field>

          {renameMutation.error ? (
            <div
              role="alert"
              className="rounded-[8px] border border-danger/25 bg-danger-soft px-3 py-2 text-[13px] leading-snug text-danger"
            >
              {getRequestErrorMessage(renameMutation.error)}
            </div>
          ) : null}

          <div className="mt-1 flex items-center justify-end gap-2">
            <Button
              variant="quiet"
              onClick={() => onOpenChange(false)}
              disabled={renameMutation.isPending}
            >
              取消
            </Button>
            <Button type="submit" loading={renameMutation.isPending}>
              保存
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
