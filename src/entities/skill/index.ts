import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest, apiRequestVoid, withQuery } from '@/shared/api/http'

export const skillStatusSchema = z.enum(['ACTIVE', 'DISABLED'])

const userSummarySchema = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
})

export const skillSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  directoryName: z.string(),
  name: z.string(),
  description: z.string(),
  fileCount: z.number().int().nonnegative(),
  status: skillStatusSchema,
  creator: userSummarySchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})

const skillDetailSchema = skillSchema.extend({
  content: z.string(),
  files: z.array(z.object({ path: z.string(), sizeBytes: z.number().int().nonnegative() })),
})

const skillFileContentSchema = z.object({
  path: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  binary: z.boolean(),
  content: z.string().nullable(),
})

const skillImportPreviewSchema = z.object({
  items: z.array(
    z.object({
      sourcePath: z.string(),
      name: z.string().nullable(),
      description: z.string().nullable(),
      fileCount: z.number().int().nonnegative(),
      valid: z.boolean(),
      errorCode: z.string().nullable(),
      errorMessage: z.string().nullable(),
    }),
  ),
  validCount: z.number().int().nonnegative(),
  invalidCount: z.number().int().nonnegative(),
})

const skillImportResultSchema = z.object({
  succeeded: z.array(skillSchema),
  failed: z.array(
    z.object({
      sourcePath: z.string(),
      name: z.string().nullable(),
      code: z.string(),
      message: z.string(),
    }),
  ),
  succeededCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
})

export type SkillStatus = z.infer<typeof skillStatusSchema>
export type Skill = z.infer<typeof skillSchema>
export type SkillImportPreview = z.infer<typeof skillImportPreviewSchema>

const projectSkillKey = (projectId: string) => ['projects', projectId, 'skills'] as const

export const skillKeys = {
  project: projectSkillKey,
  list: (projectId: string, status?: string) =>
    [...projectSkillKey(projectId), 'list', status ?? 'ALL'] as const,
  detail: (projectId: string, skillId: string) =>
    [...projectSkillKey(projectId), 'detail', skillId] as const,
  file: (projectId: string, skillId: string, path: string) =>
    [...projectSkillKey(projectId), 'detail', skillId, 'file', path] as const,
}

function skillListPath(projectId: string) {
  return `/projects/${encodeURIComponent(projectId)}/skills`
}

function skillDetailPath(projectId: string, skillId: string) {
  return `${skillListPath(projectId)}/${encodeURIComponent(skillId)}`
}

export const skillApi = {
  list(projectId: string, status?: string, signal?: AbortSignal) {
    return apiRequest(withQuery(skillListPath(projectId), { status }), z.array(skillSchema), {
      signal,
    })
  },

  get(projectId: string, skillId: string, signal?: AbortSignal) {
    return apiRequest(skillDetailPath(projectId, skillId), skillDetailSchema, { signal })
  },

  readFile(projectId: string, skillId: string, path: string, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`${skillDetailPath(projectId, skillId)}/file`, { path }),
      skillFileContentSchema,
      { signal },
    )
  },

  preview(projectId: string, file: File, signal?: AbortSignal) {
    const formData = new FormData()
    formData.append('file', file)
    return apiRequest(`${skillListPath(projectId)}/preview`, skillImportPreviewSchema, {
      method: 'POST',
      body: formData,
      signal,
    })
  },

  create(projectId: string, input: { file: File }) {
    const formData = new FormData()
    formData.append('file', input.file)
    return apiRequest(skillListPath(projectId), skillImportResultSchema, {
      method: 'POST',
      body: formData,
    })
  },

  delete(projectId: string, skillId: string) {
    return apiRequestVoid(skillDetailPath(projectId, skillId), { method: 'DELETE' })
  },

  disable(projectId: string, skillId: string) {
    return apiRequest(`${skillDetailPath(projectId, skillId)}/disable`, skillSchema, {
      method: 'POST',
    })
  },

  enable(projectId: string, skillId: string) {
    return apiRequest(`${skillDetailPath(projectId, skillId)}/enable`, skillSchema, {
      method: 'POST',
    })
  },
}

export function useSkillsQuery(projectId: string, status?: string) {
  return useQuery({
    queryKey: skillKeys.list(projectId, status),
    queryFn: ({ signal }) => skillApi.list(projectId, status, signal),
    enabled: Boolean(projectId),
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === projectId ? prev : undefined),
  })
}

export function useSkillDetailQuery(projectId: string, skillId: string) {
  return useQuery({
    queryKey: skillKeys.detail(projectId, skillId),
    queryFn: ({ signal }) => skillApi.get(projectId, skillId, signal),
  })
}

export function useSkillFileQuery(projectId: string, skillId: string, path: string) {
  return useQuery({
    queryKey: skillKeys.file(projectId, skillId, path),
    queryFn: ({ signal }) => skillApi.readFile(projectId, skillId, path, signal),
  })
}

export function useDeleteSkillMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (skillId: string) => skillApi.delete(projectId, skillId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.project(projectId) })
    },
  })
}

export function useSkillActionMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, skillId }: { kind: 'disable' | 'enable'; skillId: string }) =>
      skillApi[kind](projectId, skillId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.project(projectId) })
    },
  })
}

export function useCreateSkillMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { file: File }) => skillApi.create(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: skillKeys.project(projectId) })
    },
  })
}
