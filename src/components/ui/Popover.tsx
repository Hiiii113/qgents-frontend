import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { placePopover, type Placement } from './popoverLayout'

export type PopoverAlign = 'start' | 'end' | 'center'

interface PopoverProps {
  open: boolean
  onClose: () => void
  label: string
  /** 触发元素：浮层按它的视口矩形定位。 */
  anchorRef: RefObject<HTMLElement | null>
  align?: PopoverAlign
  offset?: number
  margin?: number
  className?: string
  children: ReactNode
}

/** 面板是顶层原生的 <dialog> 时，点在 backdrop 上的事件目标是 dialog 本身。 */
function clickedOnBackdrop(event: PointerEvent, panel: HTMLElement): boolean {
  if (event.target !== panel) return false
  const rect = panel.getBoundingClientRect()
  return (
    event.clientX < rect.left ||
    event.clientX > rect.right ||
    event.clientY < rect.top ||
    event.clientY > rect.bottom
  )
}

/** showModal 的自动聚焦会跳在 hidden 阶段失效，所以定位可见后自己找第一个可聚焦元素。 */
const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusInto(panel: HTMLElement): void {
  const active = document.activeElement
  // 焦点已在面板内容里就不抢；只停在面板本身（UA 默认聚焦 dialog）时下探到第一个可聚焦元素。
  if (active && active !== panel && panel.contains(active)) return
  const target = panel.querySelector<HTMLElement>(FOCUSABLE) ?? panel
  target.focus()
}

/**
 * 锚在触发元素旁的小浮层：始终 portal 到 body 并 fixed 定位，不会被滚动容器或 overflow 裁掉。
 *
 * 锚点在模态 <dialog> 里时，浮层改用原生 <dialog> 承载：body 上的普通节点（哪怕进了 top layer）
 * 都会被模态 dialog 判成 inert，点不到；而同为顶层模态 dialog 的面板是独立的一层，可以交互。
 * 关闭时浏览器自然把焦点还给触发元素。
 */
export function Popover({
  open,
  onClose,
  label,
  anchorRef,
  align = 'end',
  offset = 6,
  margin = 8,
  className = '',
  children,
}: PopoverProps) {
  const panelRef = useRef<HTMLElement | null>(null)
  const dialogRef = useRef<HTMLDialogElement | null>(null)
  const [mode, setMode] = useState<'plain' | 'dialog' | null>(null)
  const [placement, setPlacement] = useState<Placement | null>(null)

  const setPanel = useCallback((node: HTMLElement | null) => {
    panelRef.current = node
  }, [])

  const update = useCallback(() => {
    const panel = panelRef.current
    const anchor = anchorRef.current
    if (!panel || !anchor) return

    const anchorRect = anchor.getBoundingClientRect()
    const panelRect = panel.getBoundingClientRect()
    const next = placePopover({
      anchor: {
        top: anchorRect.top,
        bottom: anchorRect.bottom,
        left: anchorRect.left,
        right: anchorRect.right,
        width: anchorRect.width,
        height: anchorRect.height,
      },
      panel: {
        width: panelRect.width || panel.offsetWidth,
        height: panelRect.height || panel.offsetHeight,
      },
      viewport: { width: window.innerWidth, height: window.innerHeight },
      align,
      offset,
      margin,
    })

    setPlacement((prev) =>
      prev &&
      prev.top === next.top &&
      prev.left === next.left &&
      prev.side === next.side &&
      prev.maxWidth === next.maxWidth &&
      prev.maxHeight === next.maxHeight
        ? prev
        : next,
    )
  }, [align, margin, offset, anchorRef])

  // 每次打开都重新判断形态：dialog 可能刚打开或刚关掉。
  useLayoutEffect(() => {
    if (!open) return
    const enclosed = Boolean(anchorRef.current?.closest('dialog[open]'))
    const nextMode = enclosed ? 'dialog' : 'plain'
    if (mode !== nextMode) setMode(nextMode)
  }, [open, mode, anchorRef])

  // dialog 面板要先 showModal 才进 top layer，也才有尺寸可量。
  useLayoutEffect(() => {
    if (!open || mode !== 'dialog') return
    const panel = dialogRef.current
    if (!panel || panel.open || typeof panel.showModal !== 'function') return
    panel.showModal()
  }, [open, mode])

  // 定位前保持 hidden：既避免在旧坐标上闪一帧，也让下面的聚焦发生在可见之后。
  useLayoutEffect(() => {
    if (!open || !mode) return
    update()
  }, [open, mode, update])

  // 原生 dialog 面板要自己接住焦点：showModal 的自动聚焦发生在面板还 hidden 的时候。
  useLayoutEffect(() => {
    if (!open || mode !== 'dialog' || !placement) return
    const panel = dialogRef.current
    if (panel) focusInto(panel)
  }, [open, mode, placement])

  useLayoutEffect(() => {
    if (!open || mode !== 'dialog') return
    const panel = dialogRef.current
    const anchor = anchorRef.current
    return () => {
      // 卸载前关闭，顶层消失后外层 dialog 的 inert 才解除；
      // 焦点由我们自己还给锚点：showModal 前的 activeElement 可能是 body，UA 还不了。
      if (panel?.open) panel.close()
      if (anchor?.isConnected) anchor.focus()
    }
  }, [open, mode, anchorRef])

  useEffect(() => {
    if (open) return
    setMode(null)
    setPlacement(null)
  }, [open])

  // 滚动与缩放都会改变锚点相对视口的位置，capture 兜住所有可滚动祖先。
  useEffect(() => {
    if (!open) return
    const onViewportChange = () => update()
    window.addEventListener('resize', onViewportChange)
    document.addEventListener('scroll', onViewportChange, true)
    return () => {
      window.removeEventListener('resize', onViewportChange)
      document.removeEventListener('scroll', onViewportChange, true)
    }
  }, [open, update])

  // 浮层内容变长（异步列表、换行）或锚点自身尺寸变化时重新定位。
  useEffect(() => {
    if (!open || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => update())
    if (panelRef.current) observer.observe(panelRef.current)
    if (anchorRef.current) observer.observe(anchorRef.current)
    return () => observer.disconnect()
  }, [open, update, anchorRef])

  // 原生 dialog 被 Esc 关掉时走同一条关闭路径，别让状态卡在 open；
  // 承载它的外层 dialog 关掉时也一样，否则面板会悬在 inert 的页面上。
  useEffect(() => {
    if (!open || mode !== 'dialog') return
    const panel = dialogRef.current
    const enclosing = anchorRef.current?.closest('dialog[open]')

    const onCancel = (event: Event) => {
      event.preventDefault()
      // 面板是 React portal 出来的，原生事件不跨 DOM 祖先，但 portal 的合成事件会顺着
      // React 树冒泡：拦住它，避免外层 Dialog 的 onCancel 被一起触发。
      event.stopPropagation()
      onClose()
    }
    const onEnclosingClose = () => onClose()

    panel?.addEventListener('cancel', onCancel)
    enclosing?.addEventListener('close', onEnclosingClose)
    return () => {
      panel?.removeEventListener('cancel', onCancel)
      enclosing?.removeEventListener('close', onEnclosingClose)
    }
  }, [open, mode, onClose, anchorRef])

  useEffect(() => {
    if (!open) return

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      const panel = panelRef.current
      if (panel?.contains(target)) {
        // 原生 dialog 的 backdrop 也归在面板节点上，只有点在面板矩形外才算外部。
        if (mode !== 'dialog' || !clickedOnBackdrop(event, panel)) return
      } else if (anchorRef.current?.contains(target)) {
        // 触发元素在浮层之外（portal），点它时交给它自己的 onClick 切换。
        return
      }
      onClose()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 先只关浮层：拦掉默认行为，免得把承载它的模态 dialog 一起 Esc 掉。
      event.preventDefault()
      onClose()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, mode, onClose, anchorRef])

  if (!open || !mode) return null

  const style: CSSProperties = {
    position: 'fixed',
    top: placement?.top ?? 0,
    left: placement?.left ?? 0,
    right: 'auto',
    bottom: 'auto',
    margin: 0,
    // 视口装不下时面板自己滚，不横向溢出页面。
    overflow: 'auto',
    visibility: placement ? 'visible' : 'hidden',
    maxWidth: placement ? placement.maxWidth : undefined,
    maxHeight: placement ? placement.maxHeight : undefined,
    transformOrigin: placement
      ? `${placement.side === 'top' ? 'bottom' : 'top'} ${
          align === 'start' ? 'left' : align === 'end' ? 'right' : 'center'
        }`
      : undefined,
  }
  const classes = `popover popover--${align} ${className}`.trim()

  return createPortal(
    mode === 'dialog' ? (
      <dialog
        ref={(node) => {
          setPanel(node)
          dialogRef.current = node
        }}
        className={classes}
        style={style}
        aria-label={label}
        tabIndex={-1}
      >
        {children}
      </dialog>
    ) : (
      <div
        ref={setPanel}
        className={classes}
        style={style}
        role="dialog"
        aria-modal="false"
        aria-label={label}
      >
        {children}
      </div>
    ),
    document.body,
  )
}
