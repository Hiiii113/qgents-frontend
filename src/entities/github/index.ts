import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiRequest, apiRequestVoid, withQuery } from '@/shared/api/http'

export const githubInstallationSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  userId: z.union([z.string(), z.number()]).transform(String),
  providerInstallationId: z.union([z.string(), z.number()]).transform(String).optional(),
  accountLogin: z.string().optional().default(''),
  accountType: z.string().optional().default(''),
  suspended: z.boolean().nullable().optional().default(false),
})

export const availableRepoSchema = z.object({
  installationId: z.union([z.string(), z.number()]).transform(String),
  repositoryId: z.number(),
  fullName: z.string(),
  defaultBranch: z.string().nullable().optional().default('main'),
  htmlUrl: z.string().nullable().optional().default(''),
  privateRepository: z.boolean().optional().default(false),
})

export const projectRepoSchema = z.object({
  id: z.union([z.string(), z.number()]).transform(String),
  installationId: z.union([z.string(), z.number()]).transform(String).optional(),
  providerRepositoryId: z.number().optional(),
  fullName: z.string(),
  defaultBranch: z.string().nullable().optional().default('main'),
  htmlUrl: z.string().nullable().optional().default(''),
  privateRepository: z.boolean().nullable().optional().default(false),
})

export const pullRequestSchema = z.object({
  repository: z.string(),
  number: z.number(),
  title: z.string(),
  state: z.string(),
  merged: z.boolean().optional().default(false),
  author: z.string().nullable().optional().default(''),
  htmlUrl: z.string(),
  updatedAt: z.string().nullable().optional().default(''),
})

export const issueItemSchema = z.object({
  repository: z.string(),
  number: z.number(),
  title: z.string(),
  state: z.string(),
  author: z.string().nullable().optional().default(''),
  htmlUrl: z.string(),
  updatedAt: z.string().nullable().optional().default(''),
})

const installationUrlSchema = z.object({
  installationUrl: z.string(),
})

export type GitHubInstallation = z.infer<typeof githubInstallationSchema>
export type AvailableRepo = z.infer<typeof availableRepoSchema>
export type ProjectRepo = z.infer<typeof projectRepoSchema>
export type PullRequestItem = z.infer<typeof pullRequestSchema>
export type IssueItem = z.infer<typeof issueItemSchema>

export const githubKeys = {
  installations: ['github', 'installations'] as const,
  available: ['github', 'available'] as const,
  repos: (projectId: string) => ['projects', projectId, 'repositories'] as const,
  prs: (projectId: string, state: string) =>
    ['projects', projectId, 'github', 'prs', state] as const,
  issues: (projectId: string, state: string) =>
    ['projects', projectId, 'github', 'issues', state] as const,
}

const installationPath = '/integrations/github/installations'

export const githubApi = {
  createInstallation() {
    return apiRequest(installationPath, installationUrlSchema, { method: 'POST' })
  },

  listInstallations(signal?: AbortSignal) {
    return apiRequest(installationPath, z.array(githubInstallationSchema), { signal })
  },

  syncInstallation(installationId: string) {
    return apiRequest(
      `${installationPath}/${encodeURIComponent(installationId)}/sync`,
      githubInstallationSchema,
      { method: 'POST' },
    )
  },

  listAvailableRepositories(signal?: AbortSignal) {
    return apiRequest('/integrations/github/repositories', z.array(availableRepoSchema), { signal })
  },

  listProjectRepositories(projectId: string, signal?: AbortSignal) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/repositories`,
      z.array(projectRepoSchema),
      { signal },
    )
  },

  importRepository(projectId: string, input: { installationId: string; repositoryId: number }) {
    return apiRequest(
      `/projects/${encodeURIComponent(projectId)}/repositories`,
      projectRepoSchema,
      {
        method: 'POST',
        body: input,
      },
    )
  },

  removeRepository(projectId: string, repositoryId: string) {
    return apiRequestVoid(
      `/projects/${encodeURIComponent(projectId)}/repositories/${encodeURIComponent(repositoryId)}`,
      { method: 'DELETE' },
    )
  },

  listPullRequests(projectId: string, state = 'open', refresh = false, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/github/pull-requests`, {
        state,
        refresh: refresh || undefined,
      }),
      z.array(pullRequestSchema),
      { signal },
    )
  },

  listIssues(projectId: string, state = 'open', refresh = false, signal?: AbortSignal) {
    return apiRequest(
      withQuery(`/projects/${encodeURIComponent(projectId)}/github/issues`, {
        state,
        refresh: refresh || undefined,
      }),
      z.array(issueItemSchema),
      { signal },
    )
  },
}

export function useCreateInstallationMutation() {
  return useMutation({ mutationFn: githubApi.createInstallation })
}

export function useGitHubInstallationsQuery(enabled = true) {
  return useQuery({
    queryKey: githubKeys.installations,
    queryFn: ({ signal }) => githubApi.listInstallations(signal),
    enabled,
  })
}

export function useAvailableReposQuery(enabled = true) {
  return useQuery({
    queryKey: githubKeys.available,
    queryFn: ({ signal }) => githubApi.listAvailableRepositories(signal),
    enabled,
  })
}

export function useProjectReposQuery(projectId: string) {
  return useQuery({
    queryKey: githubKeys.repos(projectId),
    queryFn: ({ signal }) => githubApi.listProjectRepositories(projectId, signal),
    enabled: Boolean(projectId),
  })
}

export function usePullRequestsQuery(projectId: string, state: string, enabled = true) {
  return useQuery({
    queryKey: githubKeys.prs(projectId, state),
    queryFn: ({ signal }) => githubApi.listPullRequests(projectId, state, false, signal),
    enabled: Boolean(projectId && enabled),
    staleTime: 3 * 60_000,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === projectId ? prev : undefined),
  })
}

export function useIssuesQuery(projectId: string, state: string, enabled = true) {
  return useQuery({
    queryKey: githubKeys.issues(projectId, state),
    queryFn: ({ signal }) => githubApi.listIssues(projectId, state, false, signal),
    enabled: Boolean(projectId && enabled),
    staleTime: 3 * 60_000,
    placeholderData: (prev, prevQuery) => (prevQuery?.queryKey[1] === projectId ? prev : undefined),
  })
}

function invalidateProjectGitHubQueries(queryClient: QueryClient, projectId?: string) {
  return queryClient.invalidateQueries({
    queryKey: projectId ? ['projects', projectId] : ['projects'],
    predicate: ({ queryKey: [, , resource, kind] }) =>
      resource === 'repositories' ||
      (resource === 'github' && (kind === 'prs' || kind === 'issues')),
  })
}

export function useSyncInstallationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (installationId: string) => githubApi.syncInstallation(installationId),
    onSuccess: (updated) => {
      queryClient.setQueryData<GitHubInstallation[]>(
        githubKeys.installations,
        (prev) => prev?.map((item) => (item.id === updated.id ? updated : item)) ?? [updated],
      )
      void queryClient.invalidateQueries({ queryKey: githubKeys.available })
      // One installation may back repositories in multiple projects.
      void invalidateProjectGitHubQueries(queryClient)
    },
  })
}

export function useImportRepoMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { installationId: string; repositoryId: number }) =>
      githubApi.importRepository(projectId, input),
    onSuccess: () => {
      void invalidateProjectGitHubQueries(queryClient, projectId)
    },
  })
}

export function useRemoveRepoMutation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (repositoryId: string) => githubApi.removeRepository(projectId, repositoryId),
    onSuccess: () => {
      void invalidateProjectGitHubQueries(queryClient, projectId)
    },
  })
}
