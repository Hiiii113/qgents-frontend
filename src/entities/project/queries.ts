import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { memoryKeys } from '@/entities/memory'
import { projectApi } from './api'
import type { Project, ProjectAgent, ProjectMember, ProjectRole } from './schemas'

export const projectKeys = {
  all: ['projects'] as const,
  list: ['projects', 'list'] as const,
  detail: (projectId: string) => ['projects', 'detail', projectId] as const,
  members: (projectId: string) => ['projects', 'members', projectId] as const,
  agents: (projectId: string) => ['projects', 'agents', projectId] as const,
}

export function useProjectsQuery() {
  return useQuery<Project[]>({
    queryKey: projectKeys.list,
    queryFn: ({ signal }) => projectApi.list(signal),
    retry: false,
    staleTime: 30_000,
  })
}

export function useProjectQuery(projectId: string) {
  return useQuery<Project>({
    queryKey: projectKeys.detail(projectId),
    queryFn: ({ signal }) => projectApi.get(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}

export function useCreateProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: projectApi.create,
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(project.id), project)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list })
    },
  })
}

export function useUpdateProjectMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { name: string; description: string }) =>
      projectApi.update(projectId, input),
    onSuccess: (project) => {
      queryClient.setQueryData(projectKeys.detail(projectId), project)
      void queryClient.invalidateQueries({ queryKey: projectKeys.list })
    },
  })
}

export function useDeleteProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (projectId: string) => projectApi.remove(projectId),
    onSuccess: (_data, projectId) => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(projectId), exact: true })
      queryClient.removeQueries({ queryKey: projectKeys.members(projectId), exact: true })
      queryClient.removeQueries({ queryKey: projectKeys.agents(projectId), exact: true })
      queryClient.removeQueries({ queryKey: memoryKeys.project(projectId), exact: true })
      queryClient.removeQueries({ queryKey: memoryKeys.topics(projectId), exact: true })
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] === 'memory' &&
          query.queryKey[1] === 'topic' &&
          query.queryKey[2] === projectId,
      })
      void queryClient.invalidateQueries({ queryKey: projectKeys.list })
    },
  })
}

export function useProjectMembersQuery(projectId: string) {
  return useQuery<ProjectMember[]>({
    queryKey: projectKeys.members(projectId),
    queryFn: ({ signal }) => projectApi.listMembers(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}

export function useAddProjectMemberMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { email: string; role?: ProjectRole }) =>
      projectApi.addMember(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
    },
  })
}

export function useUpdateProjectMemberRoleMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { userId: string; role: ProjectRole }) =>
      projectApi.updateMemberRole(projectId, input.userId, input.role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.list })
    },
  })
}

export function useRemoveProjectMemberMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => projectApi.removeMember(projectId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
    },
  })
}

export function useProjectAgentsQuery(projectId: string) {
  return useQuery<ProjectAgent[]>({
    queryKey: projectKeys.agents(projectId),
    queryFn: ({ signal }) => projectApi.listAgents(projectId, signal),
    enabled: Boolean(projectId),
    retry: false,
    staleTime: 30_000,
  })
}
