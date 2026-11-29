import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRef, useState } from 'react'
import { Popover } from './Popover'
import { placePopover, type Box } from './popoverLayout'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function box(left: number, top: number, width: number, height: number): Box {
  return { left, top, width, height, right: left + width, bottom: top + height }
}

function domRect(left: number, top: number, width: number, height: number): DOMRect {
  return { ...box(left, top, width, height), x: left, y: top, toJSON: () => ({}) } as DOMRect
}

/** jsdom 不做布局：按元素身份给出锚点与浮层尺寸。 */
function stubLayout({
  anchor,
  panel,
  viewport,
}: {
  anchor: Box
  panel: { width: number; height: number }
  viewport: { width: number; height: number }
}) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains('popover')) return domRect(0, 0, panel.width, panel.height)
    if (this.dataset.anchor === 'true') return domRect(anchor.left, anchor.top, anchor.width, anchor.height)
    return domRect(0, 0, 0, 0)
  })
  vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(viewport.width)
  vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(viewport.height)
}

/** 一个和真实调用端同形的锚点 + 浮层组合。 */
function Trigger({
  onClose = () => undefined,
  align,
}: {
  onClose?: () => void
  align?: 'start' | 'end' | 'center'
}) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  return (
    <div className="anchored">
      <button
        ref={triggerRef}
        type="button"
        data-anchor="true"
        onClick={() => setOpen((prev) => !prev)}
      >
        打开
      </button>
      <Popover
        open={open}
        onClose={() => {
          onClose()
          setOpen(false)
        }}
        label="通知"
        anchorRef={triggerRef}
        align={align}
      >
        <p>浮层内容</p>
      </Popover>
    </div>
  )
}

describe('placePopover', () => {
  const viewport = { width: 1000, height: 800 }

  it('默认落在锚点下方并按 align 对齐', () => {
    const anchor = box(600, 50, 84, 32)
    const panel = { width: 260, height: 200 }

    expect(
      placePopover({ anchor, panel, viewport, align: 'end', offset: 6, margin: 8 }),
    ).toMatchObject({ side: 'bottom', top: 88, left: 424 })
    expect(
      placePopover({ anchor, panel, viewport, align: 'start', offset: 6, margin: 8 }),
    ).toMatchObject({ side: 'bottom', top: 88, left: 600 })
    expect(
      placePopover({ anchor, panel, viewport, align: 'center', offset: 6, margin: 8 }),
    ).toMatchObject({ left: 512 })
  })

  it('下方放不下且上方更宽裕时翻到上方', () => {
    expect(
      placePopover({
        anchor: box(600, 700, 84, 32),
        panel: { width: 260, height: 200 },
        viewport,
        align: 'end',
        offset: 6,
        margin: 8,
      }),
    ).toMatchObject({ side: 'top', top: 494 })
  })

  it('贴边时收在视口内，宽度超出视口时收窄', () => {
    expect(
      placePopover({
        anchor: box(950, 50, 40, 32),
        panel: { width: 260, height: 200 },
        viewport,
        align: 'start',
        offset: 6,
        margin: 8,
      }),
    ).toMatchObject({ left: 732 })

    expect(
      placePopover({
        anchor: box(0, 0, 20, 20),
        panel: { width: 340, height: 200 },
        viewport: { width: 320, height: 800 },
        align: 'end',
        offset: 6,
        margin: 8,
      }),
    ).toMatchObject({ left: 8, maxWidth: 304, maxHeight: 784 })
  })
})

describe('Popover', () => {
  it('portal 到 body 并贴住触发按钮', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    render(<Trigger />)
    fireEvent.click(screen.getByRole('button', { name: '打开' }))

    const panel = screen.getByRole('dialog', { name: '通知' })
    expect(panel.tagName).toBe('DIV')
    expect(panel.parentElement).toBe(document.body)
    expect(panel).toHaveStyle({
      position: 'fixed',
      top: '88px',
      left: '424px',
      visibility: 'visible',
      overflow: 'auto',
    })
  })

  it('锚点在视口底部时翻到按钮上方', () => {
    stubLayout({
      anchor: box(600, 700, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    render(<Trigger />)
    fireEvent.click(screen.getByRole('button', { name: '打开' }))
    expect(screen.getByRole('dialog')).toHaveStyle({ top: '494px' })
  })

  it('点浮层外与 Esc 关闭，点触发按钮交回按钮自己切换', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    const onClose = vi.fn()
    render(<Trigger onClose={onClose} />)
    fireEvent.click(screen.getByRole('button', { name: '打开' }))

    fireEvent.pointerDown(screen.getByText('浮层内容'))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.pointerDown(screen.getByRole('button', { name: '打开' }))
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.pointerDown(document.body)
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: '打开' }))
    const escape = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })
    act(() => {
      document.dispatchEvent(escape)
    })
    expect(escape.defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('滚动与缩放后重新定位', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    render(<Trigger />)
    fireEvent.click(screen.getByRole('button', { name: '打开' }))
    expect(screen.getByRole('dialog')).toHaveStyle({ top: '88px' })

    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('popover')) return domRect(0, 0, 260, 200)
      if (this.dataset.anchor === 'true') return domRect(600, 300, 84, 32)
      return domRect(0, 0, 0, 0)
    })
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(screen.getByRole('dialog')).toHaveStyle({ top: '338px' })
  })

  it('锚点在模态 dialog 里时用顶层原生 dialog 承载', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    function InDialog() {
      const triggerRef = useRef<HTMLButtonElement>(null)
      const [open, setOpen] = useState(true)
      return (
        <dialog open aria-label="编辑 Skill">
          <button ref={triggerRef} type="button" data-anchor="true">
            可见性
          </button>
          <Popover
            open={open}
            onClose={() => setOpen(false)}
            label="可见性"
            anchorRef={triggerRef}
          >
            <p>浮层内容</p>
          </Popover>
        </dialog>
      )
    }
    const { container } = render(<InDialog />)

    const panel = screen.getByRole('dialog', { name: '可见性' })
    expect(panel.tagName).toBe('DIALOG')
    expect(panel.parentElement).toBe(document.body)
    expect(panel).toHaveAttribute('open')
    expect(container.querySelector('dialog[aria-label="编辑 Skill"]')?.contains(panel)).toBe(false)
    expect(panel).toHaveStyle({ top: '88px', left: '424px' })
  })

  it('原生 dialog 面板：点 backdrop 关闭，点面板内不关', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    const onClose = vi.fn()
    function InDialog() {
      const triggerRef = useRef<HTMLButtonElement>(null)
      return (
        <dialog open aria-label="编辑 Skill">
          <button ref={triggerRef} type="button" data-anchor="true">
            可见性
          </button>
          <Popover open onClose={onClose} label="可见性" anchorRef={triggerRef}>
            <p>浮层内容</p>
          </Popover>
        </dialog>
      )
    }
    render(<InDialog />)

    const panel = screen.getByRole('dialog', { name: '可见性' })
    fireEvent.pointerDown(panel, { clientX: 100, clientY: 100 })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.pointerDown(panel, { clientX: 900, clientY: 700 })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('打开后焦点落在面板内，选项或 Esc 关闭后焦点还给触发按钮', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    function Harness() {
      const triggerRef = useRef<HTMLButtonElement>(null)
      const [open, setOpen] = useState(false)
      return (
        <dialog open aria-label="编辑 Skill">
          <button
            ref={triggerRef}
            type="button"
            data-anchor="true"
            onClick={() => setOpen(true)}
          >
            可见性
          </button>
          <Popover open={open} onClose={() => setOpen(false)} label="可见性" anchorRef={triggerRef}>
            <button type="button" onClick={() => setOpen(false)}>
              仅项目内
            </button>
          </Popover>
        </dialog>
      )
    }
    render(<Harness />)
    const trigger = screen.getByRole('button', { name: '可见性' })

    fireEvent.click(trigger)
    const panel = screen.getByRole('dialog', { name: '可见性' })
    expect(panel).toHaveStyle({ visibility: 'visible' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: '仅项目内' }))

    fireEvent.click(screen.getByRole('button', { name: '仅项目内' }))
    expect(screen.queryByRole('dialog', { name: '可见性' })).toBeNull()
    expect(document.activeElement).toBe(trigger)

    fireEvent.click(trigger)
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }))
    })
    expect(screen.queryByRole('dialog', { name: '可见性' })).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('原生 dialog 面板被 Esc 取消时走同一条关闭路径', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    const onClose = vi.fn()
    function InDialog() {
      const triggerRef = useRef<HTMLButtonElement>(null)
      return (
        <dialog open aria-label="编辑 Skill">
          <button ref={triggerRef} type="button" data-anchor="true">
            可见性
          </button>
          <Popover open onClose={onClose} label="可见性" anchorRef={triggerRef}>
            <p>浮层内容</p>
          </Popover>
        </dialog>
      )
    }
    render(<InDialog />)

    fireEvent(screen.getByRole('dialog', { name: '可见性' }), new Event('cancel', { cancelable: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('外层 dialog 关闭时一并收起浮层', () => {
    stubLayout({
      anchor: box(600, 50, 84, 32),
      panel: { width: 260, height: 200 },
      viewport: { width: 1000, height: 800 },
    })
    const onClose = vi.fn()
    function InDialog() {
      const triggerRef = useRef<HTMLButtonElement>(null)
      return (
        <dialog open aria-label="编辑 Skill">
          <button ref={triggerRef} type="button" data-anchor="true">
            可见性
          </button>
          <Popover open onClose={onClose} label="可见性" anchorRef={triggerRef}>
            <p>浮层内容</p>
          </Popover>
        </dialog>
      )
    }
    const { container } = render(<InDialog />)

    fireEvent(container.querySelector('dialog') as HTMLDialogElement, new Event('close'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
