import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest, withQuery } from '@/shared/api/http'

export const skillStatusSchema = z.enum([
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'REJECTED',
  'ARCHIVED',
])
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
  reviewer: userSummarySchema.nullable().optional(),
  rejectionReason: z.string().nullable().optional(),
  reviewedAt: z.string().nullable().optional(),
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

  submitReview(projectId: string, skillId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/submit-review`,
      skillSchema,
      { method: 'POST' },
    )
  },

  approve(projectId: string, skillId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/approve`,
      skillSchema,
      { method: 'POST' },
    )
  },

  reject(projectId: string, skillId: string, reason: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/reject`,
      skillSchema,
      { method: 'POST', body: { reason } },
    )
  },

  archive(projectId: string, skillId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/skills/${encodeURIComponent(skillId)}/archive`,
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
    mutationFn: (action: {
      kind: 'submit' | 'approve' | 'reject' | 'archive'
      skillId: string
      reason?: string
    }) => {
      if (action.kind === 'submit') return skillApi.submitReview(projectId, action.skillId)
      if (action.kind === 'approve') return skillApi.approve(projectId, action.skillId)
      if (action.kind === 'reject')
        return skillApi.reject(projectId, action.skillId, action.reason ?? '')
      return skillApi.archive(projectId, action.skillId)
    },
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
