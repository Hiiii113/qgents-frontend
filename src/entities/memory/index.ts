import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest } from '@/shared/api/http'

export const memoryDocumentSchema = z.object({
  projectId: z.string().optional(),
  topicId: z.string().optional(),
  content: z.string().default(''),
  updatedAt: z.string().nullable().optional().default(null),
})

export type MemoryDocument = z.infer<typeof memoryDocumentSchema>

export const memoryKeys = {
  project: (projectId: string) => ['memory', projectId, 'project'] as const,
  topic: (projectId: string, topicId: string) => ['memory', projectId, 'topic', topicId] as const,
}

export const memoryApi = {
  getProject(projectId: string, signal?: AbortSignal) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/memory`, memoryDocumentSchema, {
      signal,
    })
  },

  getTopic(projectId: string, topicId: string, signal?: AbortSignal) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/topics/${encodeURIComponent(topicId)}/memory`,
      memoryDocumentSchema,
      { signal },
    )
  },
}

export function useProjectMemoryQuery(projectId: string, enabled = true) {
  return useQuery({
    queryKey: memoryKeys.project(projectId),
    queryFn: ({ signal }) => memoryApi.getProject(projectId, signal),
    enabled: Boolean(projectId && enabled),
  })
}

export function useTopicMemoryQuery(projectId: string, topicId: string, enabled = true) {
  return useQuery({
    queryKey: memoryKeys.topic(projectId, topicId),
    queryFn: ({ signal }) => memoryApi.getTopic(projectId, topicId, signal),
    enabled: Boolean(projectId && topicId && enabled),
    placeholderData: keepPreviousData,
  })
}
