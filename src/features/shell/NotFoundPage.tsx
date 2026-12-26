import { Link } from '@tanstack/react-router'
import { Button, EmptyState } from '@/shared/ui'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-[560px] px-6 py-20">
      <EmptyState
        title="页面不存在"
        description="你访问的地址可能已变更或已被移除。"
        action={
          <Link to="/projects">
            <Button variant="primary">返回项目列表</Button>
          </Link>
        }
      />
    </div>
  )
}
