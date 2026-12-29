import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { authKeys } from '@/entities/auth/queries'
import { notificationKeys } from '@/entities/notification'
import {
  type AddProjectMemberInput,
  type CreateProjectInput,
  projectApi,
  type UpdateProjectInput,
} from './api'
import type { ProjectRole } from './schemas'

export const projectKeys = {
  all: ['projects'] as const,
  detail: (projectId: string) => ['projects', projectId] as const,
  members: (projectId: string) => ['projects', projectId, 'members'] as const,
}

export const projectsQueryOptions = () =>
  queryOptions({
    queryKey: projectKeys.all,
    queryFn: ({ signal }) => projectApi.list(signal),
    staleTime: 20_000,
  })

export const projectQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: projectKeys.detail(projectId),
    queryFn: ({ signal }) => projectApi.get(projectId, signal),
    enabled: Boolean(projectId),
  })

export const projectMembersQueryOptions = (projectId: string) =>
  queryOptions({
    queryKey: projectKeys.members(projectId),
    queryFn: ({ signal }) => projectApi.listMembers(projectId, signal),
    enabled: Boolean(projectId),
  })

export function useProjectsQuery() {
  return useQuery(projectsQueryOptions())
}

export function useProjectQuery(projectId: string) {
  return useQuery(projectQueryOptions(projectId))
}

export function useProjectMembersQuery(projectId: string) {
  return useQuery(projectMembersQueryOptions(projectId))
}

export function useCreateProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateProjectInput) => projectApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
}

export function useUpdateProjectMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateProjectInput) => projectApi.update(projectId, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(projectKeys.detail(projectId), updated)
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useArchiveProjectMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => projectApi.archive(projectId),
    onSuccess: (updated) => {
      queryClient.setQueryData(projectKeys.detail(projectId), updated)
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function useRestoreProjectMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => projectApi.restore(projectId),
    onSuccess: (updated) => {
      queryClient.setQueryData(projectKeys.detail(projectId), updated)
      void queryClient.invalidateQueries({ queryKey: projectKeys.all })
    },
  })
}

export function evictDeletedProject(queryClient: QueryClient, projectId: string) {
  queryClient.removeQueries({ queryKey: projectKeys.detail(projectId) })
  queryClient.removeQueries({ queryKey: ['chat', projectId] })
  queryClient.removeQueries({ queryKey: ['memory', projectId] })
  void queryClient.invalidateQueries({ queryKey: projectKeys.all, exact: true })
  void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
}

export function useDeleteProjectMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: projectApi.deleteProject,
    onSuccess: (_result, projectId) => {
      evictDeletedProject(queryClient, projectId)
    },
  })
}

export function useAddProjectMemberMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: AddProjectMemberInput) => projectApi.addMember(projectId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
    },
  })
}

export function useUpdateProjectMemberRoleMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: ProjectRole }) =>
      projectApi.updateMemberRole(projectId, userId, role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
    },
  })
}

export function useRemoveProjectMemberMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => projectApi.removeMember(projectId, userId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: projectKeys.members(projectId) })
      void queryClient.invalidateQueries({ queryKey: projectKeys.detail(projectId) })
    },
  })
}
