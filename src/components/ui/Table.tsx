import type { CSSProperties, ReactNode } from 'react'

type Layout = 'agents' | 'repos' | 'items' | 'members' | 'team' | 'plain'

/**
 * 各布局的列宽轨道，原先散在 .table--* 的 CSS 里。
 * 现在由组件写进 --table-cols，CSS 只需要：
 * .table__row { grid-template-columns: var(--table-cols, minmax(0, 1fr)); }
 * 窄屏媒体查询直接重写 grid-template-columns 即可堆叠（行内只留自定义属性，不再压过媒体查询）。
 */
const LAYOUT_COLUMNS: Record<Exclude<Layout, 'plain'>, string> = {
  agents: 'minmax(0, 1.1fr) minmax(0, 1.5fr) minmax(188px, auto) 120px',
  repos: 'minmax(0, 2.4fr) 120px 80px 68px',
  items: 'minmax(0, 2.4fr) minmax(0, 1.2fr) 88px 92px',
  members: 'minmax(0, 1.6fr) minmax(0, 1.8fr) minmax(0, 1fr) 90px',
  team: 'minmax(0, 1.6fr) minmax(0, 1.8fr) 160px 110px',
}

interface DataTableProps {
  layout?: Layout
  columns: ReactNode[]
  /**
   * 逐列网格轨道，覆盖 layout 的默认列宽（数字按 px 处理）：
   * `widths={['minmax(0, 2.4fr)', 130, 96, 136]}`
   */
  widths?: Array<string | number>
  children: ReactNode
  className?: string
}

function toTemplate(widths: Array<string | number>): string {
  return widths.map((width) => (typeof width === 'number' ? `${width}px` : width)).join(' ')
}

/** 表格：表头 12px 元信息，行间单条行界，主列更宽。列宽走 --table-cols，行间距与分隔线仍由 .table__row 负责。 */
export function DataTable({
  layout = 'plain',
  columns,
  widths,
  children,
  className = '',
}: DataTableProps) {
  const template = widths?.length
    ? toTemplate(widths)
    : layout === 'plain'
      ? `repeat(${columns.length}, minmax(0, 1fr))`
      : LAYOUT_COLUMNS[layout]

  return (
    <ul
      className={`table table--${layout} ${className}`.trim()}
      role="table"
      style={{ '--table-cols': template } as CSSProperties}
    >
      <li className="table__row table__row--head" role="row">
        {columns.map((column, index) => (
          <span key={index} role="columnheader">
            {column}
          </span>
        ))}
      </li>
      {children}
    </ul>
  )
}

export function TableRow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <li className={`table__row ${className}`.trim()} role="row">
      {children}
    </li>
  )
}

export function TableCell({
  children,
  end,
  className = '',
}: {
  children: ReactNode
  end?: boolean
  className?: string
}) {
  return (
    <span
      className={`table__cell${end ? ' table__cell--end' : ''} ${className}`.trim()}
      role="cell"
    >
      {children}
    </span>
  )
}
