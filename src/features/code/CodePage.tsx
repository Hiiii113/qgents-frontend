import { useQueryClient } from '@tanstack/react-query'
import { useParams, useSearch } from '@tanstack/react-router'
import {
  CircleDot,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import type { CodeSearch } from '@/app/router'
import {
  githubApi,
  githubKeys,
  useAvailableReposQuery,
  useGitHubInstallationsQuery,
  useImportRepoMutation,
  useIssuesQuery,
  useProjectReposQuery,
  usePullRequestsQuery,
  useRemoveRepoMutation,
} from '@/entities/github'
import { useProjectQuery } from '@/entities/project'
import { getErrorMessage } from '@/shared/api/http'
import { formatRelativeTime } from '@/shared/lib/format'
import {
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
} from '@/shared/ui'

export function CodePage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/code' })
  const search = useSearch({ from: '/_app/projects/$projectId/code' }) as CodeSearch
  const queryClient = useQueryClient()

  const { data: project } = useProjectQuery(projectId)
  const [tab, setTab] = useState<'repos' | 'prs' | 'issues'>('repos')
  const [itemState, setItemState] = useState<'open' | 'closed' | 'all'>('open')
  const [importOpen, setImportOpen] = useState(false)
  const [syncingId, setSyncingId] = useState<string | null>(null)

  const installationsQuery = useGitHubInstallationsQuery(projectId)
  const reposQuery = useProjectReposQuery(projectId)
  const availableQuery = useAvailableReposQuery(projectId, importOpen)
  const prsQuery = usePullRequestsQuery(projectId, itemState, tab === 'prs')
  const issuesQuery = useIssuesQuery(projectId, itemState, tab === 'issues')

  const importRepo = useImportRepoMutation(projectId)
  const removeRepo = useRemoveRepoMutation(projectId)

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const installations = installationsQuery.data ?? []
  const repos = reposQuery.data ?? []

  useEffect(() => {
    if (search.installed === '1') {
      toast.success('GitHub App 已连接至当前项目')
      void queryClient.invalidateQueries({ queryKey: githubKeys.installations(projectId) })
    }
  }, [search.installed, projectId, queryClient])

  async function handleConnectGitHub() {
    try {
      const { installationUrl } = await githubApi.createInstallation(projectId)
      window.location.assign(installationUrl)
    } catch (err) {
      toast.error(getErrorMessage(err, '发起 GitHub 安装失败'))
    }
  }

  async function handleSync(installationId: string) {
    setSyncingId(installationId)
    try {
      await githubApi.syncInstallation(projectId, installationId)
      toast.success('已同步 GitHub 仓库列表')
      void queryClient.invalidateQueries({ queryKey: githubKeys.available(projectId) })
    } catch (err) {
      toast.error(getErrorMessage(err, '同步失败'))
    } finally {
      setSyncingId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink-900">
            代码与 GitHub
          </h1>
          <p className="mt-1 text-[13px] text-ink-500">
            项目级 GitHub App 连接、仓库导入与 PR / Issue 实时聚合视图。
          </p>
        </div>

        {isAdmin ? (
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              leadingIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void handleConnectGitHub()}
            >
              {installations.length > 0 ? '新增 GitHub 安装' : '连接 GitHub App'}
            </Button>
            {installations.length > 0 ? (
              <Button
                variant="primary"
                leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
                onClick={() => setImportOpen(true)}
              >
                导入仓库
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>

      {installations.length > 0 ? (
        <div className="mt-5 flex flex-wrap items-center gap-2 rounded-[10px] border border-line bg-surface-soft px-4 py-3 text-[13px]">
          <span className="text-ink-500">已连接安装：</span>
          {installations.map((inst) => (
            <div
              key={inst.id}
              className="inline-flex items-center gap-2 rounded-[7px] border border-line bg-surface px-2.5 py-1"
            >
              <span className="font-medium text-ink-900">
                {inst.accountLogin || `Installation #${inst.id}`}
              </span>
              {inst.suspended ? <Tag tone="danger">已暂停</Tag> : <Tag tone="ok">正常</Tag>}
              {isAdmin ? (
                <button
                  type="button"
                  title="同步仓库"
                  disabled={syncingId === inst.id}
                  onClick={() => void handleSync(inst.id)}
                  className="text-ink-400 hover:text-mark disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'repos' | 'prs' | 'issues')}
        className="mt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="repos">仓库 ({repos.length})</TabsTrigger>
            <TabsTrigger value="prs">Pull Requests</TabsTrigger>
            <TabsTrigger value="issues">Issues</TabsTrigger>
          </TabsList>

          {tab !== 'repos' ? (
            <div className="flex items-center gap-1">
              {(['open', 'closed', 'all'] as const).map((s) => (
                <Button
                  key={s}
                  variant={itemState === s ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setItemState(s)}
                >
                  {s === 'open' ? '进行中' : s === 'closed' ? '已关闭' : '全部'}
                </Button>
              ))}
            </div>
          ) : null}
        </div>

        <TabsContent value="repos" className="mt-4">
          {reposQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : repos.length === 0 ? (
            <EmptyState
              icon={<GitBranch className="h-7 w-7" aria-hidden="true" />}
              title="尚未导入代码仓库"
              description="连接 GitHub App 后即可将仓库导入当前项目，供 Agent 检索和在工作区中协作。"
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
              {repos.map((repo) => (
                <div key={repo.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <a
                        href={repo.htmlUrl || '#'}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="truncate text-[14px] font-semibold text-ink-900 hover:text-mark"
                      >
                        {repo.fullName}
                      </a>
                      <Tag tone="neutral">{repo.defaultBranch || 'main'}</Tag>
                      {repo.privateRepository ? <Tag tone="wait">Private</Tag> : null}
                    </div>
                  </div>

                  {isAdmin ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`移除 ${repo.fullName}`}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                      onClick={() =>
                        removeRepo.mutate(repo.id, {
                          onSuccess: () => toast.success(`已移除 ${repo.fullName}`),
                          onError: (err) => toast.error(getErrorMessage(err)),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="prs" className="mt-4">
          {prsQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (prsQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<GitPullRequest className="h-7 w-7" aria-hidden="true" />}
              title="暂无 Pull Requests"
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
              {(prsQuery.data ?? []).map((pr) => (
                <a
                  key={`${pr.repository}#${pr.number}`}
                  href={pr.htmlUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-soft"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-ink-900">{pr.title}</p>
                    <p className="mt-0.5 font-mono text-[12px] text-ink-400">
                      {pr.repository} #{pr.number} · {pr.author}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Tag tone={pr.merged ? 'mark' : pr.state === 'open' ? 'ok' : 'neutral'}>
                      {pr.merged ? 'Merged' : pr.state}
                    </Tag>
                    <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                      {formatRelativeTime(pr.updatedAt)}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="issues" className="mt-4">
          {issuesQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : (issuesQuery.data ?? []).length === 0 ? (
            <EmptyState
              icon={<CircleDot className="h-7 w-7" aria-hidden="true" />}
              title="暂无 Issues"
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
              {(issuesQuery.data ?? []).map((issue) => (
                <a
                  key={`${issue.repository}#${issue.number}`}
                  href={issue.htmlUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-soft"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-ink-900">{issue.title}</p>
                    <p className="mt-0.5 font-mono text-[12px] text-ink-400">
                      {issue.repository} #{issue.number} · {issue.author}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Tag tone={issue.state === 'open' ? 'ok' : 'neutral'}>{issue.state}</Tag>
                    <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                      {formatRelativeTime(issue.updatedAt)}
                    </span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent
          title="导入 GitHub 仓库"
          description="从已授权的 GitHub App 中选择仓库导入当前项目。"
        >
          {availableQuery.isLoading ? (
            <div className="space-y-2 py-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : (availableQuery.data ?? []).length === 0 ? (
            <p className="py-6 text-center text-[13px] text-ink-400">暂无可导入仓库</p>
          ) : (
            <div className="max-h-[320px] divide-y divide-line overflow-y-auto rounded-[8px] border border-line">
              {(availableQuery.data ?? []).map((repo) => {
                const already = repos.some((r) => r.fullName === repo.fullName)
                return (
                  <div
                    key={`${repo.installationId}-${repo.repositoryId}`}
                    className="flex items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-ink-900">
                        {repo.fullName}
                      </p>
                      <p className="font-mono text-[11px] text-ink-400">{repo.defaultBranch}</p>
                    </div>
                    <Button
                      variant={already ? 'ghost' : 'secondary'}
                      size="sm"
                      disabled={already || importRepo.isPending}
                      onClick={() =>
                        importRepo.mutate(
                          { installationId: repo.installationId, repositoryId: repo.repositoryId },
                          {
                            onSuccess: () => toast.success(`已导入 ${repo.fullName}`),
                            onError: (err) => toast.error(getErrorMessage(err)),
                          },
                        )
                      }
                    >
                      {already ? '已导入' : '导入'}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
