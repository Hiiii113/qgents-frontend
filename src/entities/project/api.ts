import { apiRequest } from '@/shared/api/http'
import {
  type ProjectRole,
  projectAgentsResponseSchema,
  projectMemberSchema,
  projectMembersResponseSchema,
  projectSchema,
  projectsResponseSchema,
} from './schemas'

export interface CreateProjectInput {
  name: string
  description: string
}

export interface UpdateProjectInput {
  name: string
  description: string
}

export interface AddProjectMemberInput {
  email: string
  role?: ProjectRole
}

function projectPath(projectId: string): string {
  return `/api/v1/projects/${encodeURIComponent(projectId)}`
}

async function list(signal?: AbortSignal) {
  const payload = await apiRequest<unknown>('/api/v1/projects', { signal })
  return projectsResponseSchema.parse(payload).projects
}

async function get(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(projectPath(projectId), { signal })
  return projectSchema.parse(payload)
}

async function create(input: CreateProjectInput) {
  const payload = await apiRequest<unknown>('/api/v1/projects', {
    method: 'POST',
    body: { name: input.name, description: input.description },
  })
  return projectSchema.parse(payload)
}

async function update(projectId: string, input: UpdateProjectInput) {
  const payload = await apiRequest<unknown>(projectPath(projectId), {
    method: 'PATCH',
    body: { name: input.name, description: input.description },
  })
  return projectSchema.parse(payload)
}

async function remove(projectId: string): Promise<void> {
  await apiRequest<void>(projectPath(projectId), { method: 'DELETE' })
}

async function listMembers(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/members`, { signal })
  return projectMembersResponseSchema.parse(payload).members
}

async function addMember(projectId: string, input: AddProjectMemberInput) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/members`, {
    method: 'POST',
    body: { email: input.email, role: input.role },
  })
  return projectMemberSchema.parse(payload)
}

async function updateMemberRole(projectId: string, userId: string, role: ProjectRole) {
  const payload = await apiRequest<unknown>(
    `${projectPath(projectId)}/members/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: { role },
    },
  )
  return projectMemberSchema.parse(payload)
}

async function removeMember(projectId: string, userId: string): Promise<void> {
  await apiRequest<void>(`${projectPath(projectId)}/members/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
  })
}

async function listAgents(projectId: string, signal?: AbortSignal) {
  const payload = await apiRequest<unknown>(`${projectPath(projectId)}/agents`, { signal })
  return projectAgentsResponseSchema.parse(payload).agents
}

export const projectApi = {
  list,
  get,
  create,
  update,
  remove,
  listMembers,
  addMember,
  updateMemberRole,
  removeMember,
  listAgents,
}
