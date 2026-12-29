import { avatarConfirmSchema, avatarCredentialSchema } from '@/entities/auth/schemas'
import { apiRequest, apiRequestAllPages, apiRequestVoid } from '@/shared/api/http'
import { type ProjectRole, projectMemberSchema, projectSchema } from './schemas'

export interface CreateProjectInput {
  name: string
  description?: string
}

export interface UpdateProjectInput {
  name?: string
  description?: string
}

export interface AddProjectMemberInput {
  email: string
  role?: ProjectRole
}

export const projectApi = {
  list(signal?: AbortSignal) {
    return apiRequestAllPages('/projects', projectSchema, { signal })
  },

  get(projectId: string, signal?: AbortSignal) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}`, projectSchema, { signal })
  },

  create(input: CreateProjectInput) {
    return apiRequest('/projects', projectSchema, {
      method: 'POST',
      body: input,
    })
  },

  update(projectId: string, input: UpdateProjectInput) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}`, projectSchema, {
      method: 'PATCH',
      body: input,
    })
  },

  archive(projectId: string) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/archive`, projectSchema, {
      method: 'POST',
    })
  },

  restore(projectId: string) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/restore`, projectSchema, {
      method: 'POST',
    })
  },

  deleteProject(projectId: string) {
    return apiRequestVoid(`/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' })
  },

  createAvatarCredential(projectId: string, input: { mediaType: string; sizeBytes: number }) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/avatar/credential`,
      avatarCredentialSchema,
      { method: 'POST', body: input },
    )
  },

  confirmAvatar(projectId: string, objectKey: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/avatar/confirm`,
      avatarConfirmSchema,
      { method: 'POST', body: { objectKey } },
    )
  },

  listMembers(projectId: string, signal?: AbortSignal) {
    return apiRequestAllPages(
      `/projects/${encodeURIComponent(projectId)}/members`,
      projectMemberSchema,
      { signal },
    )
  },

  addMember(projectId: string, input: AddProjectMemberInput) {
    return apiRequest(`/projects/${encodeURIComponent(projectId)}/members`, projectMemberSchema, {
      method: 'POST',
      body: input,
    })
  },

  updateMemberRole(projectId: string, userId: string, role: ProjectRole) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
      projectMemberSchema,
      { method: 'PATCH', body: { role } },
    )
  },

  removeMember(projectId: string, userId: string) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/members/${encodeURIComponent(userId)}`,
      projectMemberSchema,
      { method: 'DELETE' },
    )
  },
}
