import { apiRequest } from '@/shared/api/http'
import { memoryDocumentSchema, memoryTopicsResponseSchema } from './schemas'

function projectPath(projectId: string): string {
  return `/api/v1/projects/${encodeURIComponent(projectId)}`
}

async function getProjectMemory(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/memory`, { signal })
  return memoryDocumentSchema.parse(payload)
}

async function getTopicMemory(projectId: string, topicId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(
    `${projectPath(projectId)}/topics/${encodeURIComponent(topicId)}/memory`,
    { signal },
  )
  return memoryDocumentSchema.parse(payload)
}

async function listProjectTopics(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/topics`, { signal })
  return memoryTopicsResponseSchema.parse(payload).topics
}

export const memoryApi = {
  getProjectMemory,
  getTopicMemory,
  listProjectTopics,
}
