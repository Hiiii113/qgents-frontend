import { useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from '@tanstack/react-router'
import { CircleDot, GitBranch, GitPullRequest, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  githubApi,
  githubKeys,
  type ProjectRepo,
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
import { cn } from '@/shared/lib/cn'
import { formatRelativeTime } from '@/shared/lib/format'
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogTrigger,
  EmptyState,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
} from '@/shared/ui'

interface WorkItemRow {
  repository: string
  number: number
  title: string
  state: string
  merged?: boolean
  author?: string | null
  htmlUrl: string
  updatedAt?: string | null
}

function RefreshWorkItemsButton({
  projectId,
  kind,
  itemState,
  isFetching,
}: {
  projectId: string
  kind: 'prs' | 'issues'
  itemState: string
  isFetching: boolean
}) {
  const queryClient = useQueryClient()
  const activeRequest = useRef<AbortController | null>(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useLayoutEffect(() => () => activeRequest.current?.abort(), [])

  async function refreshWorkItems() {
    if (activeRequest.current) return
    const controller = new AbortController()
    const { signal } = controller
    activeRequest.current = controller
    setIsRefreshing(true)

    const listItems = kind === 'prs' ? githubApi.listPullRequests : githubApi.listIssues
    try {
      const items = await listItems(projectId, itemState, true, signal)
      if (!signal.aborted) queryClient.setQueryData(githubKeys[kind](projectId, itemState), items)
    } catch (err) {
      if (!signal.aborted && !(err instanceof DOMException && err.name === 'AbortError')) {
        toast.error(getErrorMessage(err, '刷新失败'))
      }
    } finally {
      if (!signal.aborted) {
        activeRequest.current = null
        setIsRefreshing(false)
      }
    }
  }

  return (
    <Button
      variant="secondary"
      size="sm"
      leadingIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
      disabled={isFetching || isRefreshing}
      onClick={() => void refreshWorkItems()}
    >
      {isRefreshing ? '刷新中...' : '刷新'}
    </Button>
  )
}

function GitHubWorkItemsList({
  items,
  isLoading,
  isError,
  error,
  isPlaceholderData,
  emptyIcon,
  emptyTitle,
  errorTitle,
  onRetry,
}: {
  items: WorkItemRow[] | undefined
  isLoading: boolean
  isError: boolean
  error: unknown
  isPlaceholderData: boolean
  emptyIcon: ReactNode
  emptyTitle: string
  errorTitle: string
  onRetry: () => void
}) {
  if (isLoading) {
    return <Skeleton className="h-32 w-full" />
  }
  if (isError && !items) {
    return (
      <EmptyState
        title={errorTitle}
        description={getErrorMessage(error)}
        action={
          <Button variant="secondary" onClick={onRetry}>
            重试
          </Button>
        }
      />
    )
  }
  if (!items?.length) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} />
  }
  return (
    <div
      className={cn(
        'divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface-elevated',
        isPlaceholderData && 'opacity-70',
      )}
    >
      {items.map((item) => (
        <a
          key={`${item.repository}#${item.number}`}
          href={item.htmlUrl}
          target="_blank"
          rel="noreferrer noopener"
          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-soft"
        >
          <div className="min-w-0">
            <p className="truncate text-[14px] font-medium text-ink-900">{item.title}</p>
            <p className="mt-0.5 font-mono text-[12px] text-ink-400">
              {item.repository} #{item.number} · {item.author}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Tag tone={item.merged ? 'mark' : item.state === 'open' ? 'ok' : 'neutral'}>
              {item.merged ? 'Merged' : item.state}
            </Tag>
            <span className="font-mono text-[11px] text-ink-400 tabular-nums">
              {formatRelativeTime(item.updatedAt)}
            </span>
          </div>
        </a>
      ))}
    </div>
  )
}

export function GitHubPage() {
  const { projectId } = useParams({ from: '/_app/projects/$projectId/github' })

  const { data: project } = useProjectQuery(projectId)
  const [tab, setTab] = useState<'repos' | 'prs' | 'issues'>('repos')
  const [itemState, setItemState] = useState<'open' | 'closed' | 'all'>('open')

  const reposQuery = useProjectReposQuery(projectId)
  const prsQuery = usePullRequestsQuery(projectId, itemState, tab === 'prs')
  const issuesQuery = useIssuesQuery(projectId, itemState, tab === 'issues')

  const removeRepo = useRemoveRepoMutation(projectId)

  const isAdmin = project?.role === 'PROJECT_ADMIN'
  const repos = reposQuery.data ?? []

  return (
    <div className="mx-auto w-full max-w-[1040px] px-6 py-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-ink-900">GitHub</h1>
        {isAdmin ? <ImportRepositoryDialog projectId={projectId} repos={repos} /> : null}
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'repos' | 'prs' | 'issues')}
        className="mt-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="repos">
              仓库
              {repos.length > 0 ? (
                <span className="font-mono text-[11px] text-ink-400 tabular-nums">
                  {repos.length}
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="prs">Pull Requests</TabsTrigger>
            <TabsTrigger value="issues">Issues</TabsTrigger>
          </TabsList>

          {tab !== 'repos' ? (
            <div className="flex flex-wrap items-center gap-2">
              <Tabs
                value={itemState}
                onValueChange={(v) => setItemState(v as 'open' | 'closed' | 'all')}
              >
                <TabsList aria-label="状态筛选">
                  <TabsTrigger value="open">进行中</TabsTrigger>
                  <TabsTrigger value="closed">已关闭</TabsTrigger>
                  <TabsTrigger value="all">全部</TabsTrigger>
                </TabsList>
              </Tabs>
              <RefreshWorkItemsButton
                key={`${projectId}:${tab}:${itemState}`}
                projectId={projectId}
                kind={tab}
                itemState={itemState}
                isFetching={tab === 'prs' ? prsQuery.isFetching : issuesQuery.isFetching}
              />
            </div>
          ) : null}
        </div>

        <TabsContent value="repos" className="mt-4">
          {reposQuery.isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : reposQuery.isError ? (
            <EmptyState
              title="仓库列表加载失败"
              description={getErrorMessage(reposQuery.error)}
              action={
                <Button variant="secondary" onClick={() => void reposQuery.refetch()}>
                  重试
                </Button>
              }
            />
          ) : repos.length === 0 ? (
            <EmptyState
              icon={<GitBranch className="h-6 w-6" aria-hidden="true" />}
              title="暂无已导入仓库"
            />
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
              {repos.map((repo) => (
                <div key={repo.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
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
          <GitHubWorkItemsList
            items={prsQuery.data}
            isLoading={prsQuery.isLoading}
            isError={prsQuery.isError}
            error={prsQuery.error}
            isPlaceholderData={prsQuery.isPlaceholderData}
            emptyIcon={<GitPullRequest className="h-6 w-6" aria-hidden="true" />}
            emptyTitle="暂无 Pull Requests"
            errorTitle="Pull Requests 加载失败"
            onRetry={() => void prsQuery.refetch()}
          />
        </TabsContent>

        <TabsContent value="issues" className="mt-4">
          <GitHubWorkItemsList
            items={issuesQuery.data}
            isLoading={issuesQuery.isLoading}
            isError={issuesQuery.isError}
            error={issuesQuery.error}
            isPlaceholderData={issuesQuery.isPlaceholderData}
            emptyIcon={<CircleDot className="h-6 w-6" aria-hidden="true" />}
            emptyTitle="暂无 Issues"
            errorTitle="Issues 加载失败"
            onRetry={() => void issuesQuery.refetch()}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function ImportRepositoryDialog({ projectId, repos }: { projectId: string; repos: ProjectRepo[] }) {
  const [open, setOpen] = useState(false)
  const installationsQuery = useGitHubInstallationsQuery(open)
  const hasActiveInstallation = installationsQuery.data?.some(
    (installation) => !installation.suspended,
  )
  const availableQuery = useAvailableReposQuery(open && Boolean(hasActiveInstallation))
  const importRepo = useImportRepoMutation(projectId)
  const error = installationsQuery.error ?? (hasActiveInstallation ? availableQuery.error : null)
  const availableRepos = availableQuery.data ?? []

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary" leadingIcon={<Plus className="h-4 w-4" aria-hidden="true" />}>
          导入仓库
        </Button>
      </DialogTrigger>
      <DialogContent title="导入仓库" description="选择你已授权的 GitHub 仓库。">
        {installationsQuery.isLoading || availableQuery.isLoading ? (
          <div className="space-y-2 py-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : error ? (
          <EmptyState
            title={installationsQuery.isError ? 'GitHub 授权加载失败' : '可导入仓库加载失败'}
            description={getErrorMessage(error)}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void (installationsQuery.isError ? installationsQuery : availableQuery).refetch()
                }
              >
                重试
              </Button>
            }
          />
        ) : !hasActiveInstallation ? (
          <EmptyState
            title="请先连接 GitHub"
            description="在个人设置中连接 GitHub 并授权仓库后，即可导入。"
            action={
              <DialogClose asChild>
                <Link
                  to="/settings"
                  className="inline-flex h-[30px] items-center rounded-[7px] border border-line-strong px-2.5 text-[13px] font-medium text-ink-700 hover:bg-surface-soft"
                >
                  前往个人设置
                </Link>
              </DialogClose>
            }
          />
        ) : availableRepos.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-ink-400">暂无可导入仓库</p>
        ) : (
          <div className="max-h-[320px] divide-y divide-line overflow-y-auto rounded-[8px] border border-line">
            {availableRepos.map((repo) => {
              const already = repos.some((r) =>
                r.providerRepositoryId === undefined
                  ? r.fullName === repo.fullName
                  : r.providerRepositoryId === repo.repositoryId,
              )
              return (
                <div
                  key={`${repo.installationId}-${repo.repositoryId}`}
                  className="flex items-center justify-between gap-2 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-ink-900">{repo.fullName}</p>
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
  )
}
