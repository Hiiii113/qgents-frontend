import { apiRequest } from '@/shared/api/http'
import { projectsResponseSchema } from './schemas'

async function listProjects() {
  const payload = await apiRequest<unknown>('/api/v1/projects')
  return projectsResponseSchema.parse(payload).projects
}

export const projectApi = {
  list: listProjects,
}
