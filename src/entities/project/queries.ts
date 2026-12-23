import { useQuery } from '@tanstack/react-query'
import { projectApi } from './api'
import type { Project } from './schemas'

export const projectKeys = {
  list: ['projects', 'list'] as const,
}

export function useProjectsQuery() {
  return useQuery<Project[]>({
    queryKey: projectKeys.list,
    queryFn: projectApi.list,
    retry: false,
    staleTime: 30_000,
  })
}
