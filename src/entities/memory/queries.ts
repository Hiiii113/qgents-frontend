import { useQuery } from '@tanstack/react-query'
import { memoryApi } from './api'
import type { MemoryDocument, MemoryTopic } from './schemas'

export const memoryKeys = {
  all: ['memory'] as const,
  project: (projectId: string) => ['memory', 'project', projectId] as const,
  topic: (projectId: string, topicId: string) => ['memory', 'topic', projectId, topicId] as const,
  topics: (projectId: string) => ['memory', 'topics', projectId] as const,
}

export function useProjectMemoryQuery(projectId: string, enabled = true) {
  return useQuery<MemoryDocument>({
    queryKey: memoryKeys.project(projectId),
    queryFn: ({ signal }) => memoryApi.getProjectMemory(projectId, signal),
    enabled: Boolean(projectId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

export function useTopicMemoryQuery(projectId: string, topicId: string, enabled = true) {
  return useQuery<MemoryDocument>({
    queryKey: memoryKeys.topic(projectId, topicId),
    queryFn: ({ signal }) => memoryApi.getTopicMemory(projectId, topicId, signal),
    enabled: Boolean(projectId) && Boolean(topicId) && enabled,
    retry: false,
    staleTime: 30_000,
  })
}

export function useProjectTopicsQuery(projectId: string) {
  return useQuery<MemoryTopic[]>({
    queryKey: memoryKeys.topics(projectId),
    queryFn: ({ signal }) => memoryApi.listProjectTopics(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}
