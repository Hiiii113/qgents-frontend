import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Tabs } from './Tabs'

afterEach(cleanup)

describe('Tabs', () => {
  it('按当前值标记选中并把点击交给调用方', () => {
    const onChange = vi.fn()
    render(
      <Tabs
        label="筛选"
        value="draft"
        onChange={onChange}
        items={[
          { key: 'draft', label: '草稿' },
          { key: 'published', label: '已发布' },
        ]}
      />,
    )

    expect(screen.getByRole('tab', { name: '草稿' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '已发布' })).toHaveAttribute('aria-selected', 'false')
    fireEvent.click(screen.getByRole('tab', { name: '已发布' }))
    expect(onChange).toHaveBeenCalledWith('published')
  })

  it('count 渲染为徽章，0 照常显示，省略时不渲染', () => {
    render(
      <Tabs
        label="筛选"
        value="all"
        onChange={() => undefined}
        items={[
          { key: 'all', label: '全部', count: 0 },
          { key: 'pending', label: '待审', count: 3 },
          { key: 'archived', label: '归档' },
        ]}
      />,
    )

    expect(screen.getByRole('tab', { name: /全部\s*0/ }).querySelector('.tab__count')).toHaveTextContent('0')
    expect(screen.getByRole('tab', { name: /待审\s*3/ }).querySelector('.tab__count')).toHaveTextContent('3')
    expect(screen.getByRole('tab', { name: '归档' }).querySelector('.tab__count')).toBeNull()
  })
})
