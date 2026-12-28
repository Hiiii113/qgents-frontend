import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest, withQuery } from '@/shared/api/http'

export const skillStatusSchema = z.enum(['ACTIVE', 'DISABLED'])
export const skillVisibilitySchema = z.enum(['PRIVATE', 'PROJECT_SHARED'])

const userSummarySchema = z.object({
  id: z.string(),
  displayName: z.string().optional().default(''),
  avatarUrl: z.string().nullable().optional().default(null),
})

export const skillSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  name: z.string(),
  description: z.string().nullable().optional().default(''),
  content: z.string().nullable().optional().default(''),
  tags: z.array(z.string()).nullable().optional().default([]),
  visibility: skillVisibilitySchema.optional().default('PROJECT_SHARED'),
  status: skillStatusSchema,
  creator: userSummarySchema.nullable().optional(),
  createdAt: z.string().nullable().optional(),
  updatedAt: z.string().nullable().optional(),
})

export const skillPreviewSchema = z.object({
  name: z.string().optional().default(''),
  description: z.string().optional().default(''),
  content: z.string().optional().default(''),
})

export type SkillStatus = z.infer<typeof skillStatusSchema>
export type SkillVisibility = z.infer<typeof skillVisibilitySchema>
export type Skill = z.infer<typeof skillSchema>

export const skillKeys = {
  list: (projectId: string, status?: string) =>
    ['projects', projectId, 'skills', status ?? 'ALL'] as const,
}

export const skillApi = {
  list(projectId: string, status?: string, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/skills`, { status }),
      z.array(skillSchema),
      { signal },
    )
  },

  preview(projectId: string, file: File) {
    const formData = new FormData()
    formData.append('file', file)
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/preview`,
      skillPreviewSchema,
      { method: 'POST', body: formData },
    )
  },

  create(projectId: string, input: { file: File; visibility: SkillVisibility; tags: string[] }) {
    const formData = new FormData()
    formData.append('file', input.file)
    formData.append('visibility', input.visibility)
    formData.append('tags', JSON.stringify(input.tags))
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/skills`, skillSchema, {
      method: 'POST',
      body: formData,
    })
  },

  update(projectId: string, skillId: string, input: { content?: string; tags?: string[] }) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}`,
      skillSchema,
      { method: 'PATCH', body: input },
    )
  },

  disable(projectId: string, skillId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/disable`,
      skillSchema,
      { method: 'POST' },
    )
  },

  enable(projectId: string, skillId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/enable`,
      skillSchema,
      { method: 'POST' },
    )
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

export function useUpdateSkillMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      skillId,
      content,
      tags,
    }: {
      skillId: string
      content?: string
      tags?: string[]
    }) => skillApi.update(projectId, skillId, { content, tags }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'skills'] })
    },
  })
}

export function useSkillActionMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ kind, skillId }: { kind: 'disable' | 'enable'; skillId: string }) =>
      skillApi[kind](projectId, skillId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'skills'] })
    },
  })
}

export function useCreateSkillMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { file: File; visibility: SkillVisibility; tags: string[] }) =>
      skillApi.create(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', projectId, 'skills'] })
    },
  })
}
