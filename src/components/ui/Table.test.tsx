import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DataTable, TableCell, TableRow } from './Table'

afterEach(cleanup)

function columnTemplate(): string {
  return screen.getByRole('table').style.getPropertyValue('--table-cols')
}

describe('DataTable', () => {
  it('layout 自带列宽，写进 --table-cols 交给 CSS 消费', () => {
    render(
      <DataTable layout="repos" columns={['仓库', '分支', '类型', '']}>
        <TableRow>
          <TableCell>qgents</TableCell>
          <TableCell>main</TableCell>
          <TableCell>公有</TableCell>
          <TableCell end>移除</TableCell>
        </TableRow>
      </DataTable>,
    )

    expect(screen.getByRole('table')).toHaveClass('table--repos')
    expect(columnTemplate()).toBe('minmax(0, 2.4fr) 120px 80px 68px')
    // 行内不再写 grid-template-columns，760px 媒体查询才能把表格堆叠成单列。
    expect(screen.getAllByRole('row')[1]).not.toHaveAttribute('style')
  })

  it('widths 覆盖 layout 默认值，数字按 px 处理', () => {
    render(
      <DataTable layout="repos" columns={['仓库', '分支', '类型', '']} widths={['minmax(0, 2.4fr)', 130, 96, '136px']}>
        <TableRow>
          <TableCell>qgents</TableCell>
          <TableCell>main</TableCell>
          <TableCell>私有</TableCell>
          <TableCell end>移除</TableCell>
        </TableRow>
      </DataTable>,
    )

    expect(columnTemplate()).toBe('minmax(0, 2.4fr) 130px 96px 136px')
  })

  it('plain 布局按列数均分', () => {
    render(
      <DataTable columns={['标题', '状态']}>
        <TableRow>
          <TableCell>qgents</TableCell>
          <TableCell>公开</TableCell>
        </TableRow>
      </DataTable>,
    )

    expect(columnTemplate()).toBe('repeat(2, minmax(0, 1fr))')
  })
})
