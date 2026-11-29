/** Popover 的视口内定位计算：纯函数，方便单测边界与翻转规则。 */

/** 矩形只取定位需要的字段，方便直接用 DOMRect 或测试数据构造。 */
export interface Box {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

export interface PlacementInput {
  anchor: Box
  panel: { width: number; height: number }
  viewport: { width: number; height: number }
  align: 'start' | 'end' | 'center'
  /** 浮层与锚点之间的距离。 */
  offset: number
  /** 浮层与视口边缘之间至少留出的距离。 */
  margin: number
}

export interface Placement {
  top: number
  left: number
  /** 实际落在锚点下方还是上方。 */
  side: 'top' | 'bottom'
  /** 视口装不下 CSS 宽度时的收窄上限。 */
  maxWidth: number
  /** 面板最高不超过视口可用高度，超出部分滚动。 */
  maxHeight: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/**
 * 优先落在锚点下方，下方空间不足且上方更宽裕时翻到上方；
 * 水平按 align 对齐后夹在视口边界内。
 */
export function placePopover({
  anchor,
  panel,
  viewport,
  align,
  offset,
  margin,
}: PlacementInput): Placement {
  const spaceBelow = viewport.height - anchor.bottom - offset - margin
  const spaceAbove = anchor.top - offset - margin
  const side: Placement['side'] =
    panel.height <= spaceBelow || spaceBelow >= spaceAbove ? 'bottom' : 'top'

  const maxWidth = Math.max(viewport.width - margin * 2, 0)
  const maxHeight = Math.max(viewport.height - margin * 2, 0)
  const width = Math.min(panel.width, maxWidth)
  const height = Math.min(panel.height, maxHeight)

  const alignedLeft =
    align === 'end'
      ? anchor.right - width
      : align === 'start'
        ? anchor.left
        : anchor.left + (anchor.width - width) / 2
  const left = clamp(alignedLeft, margin, Math.max(viewport.width - margin - width, margin))

  const preferredTop = side === 'bottom' ? anchor.bottom + offset : anchor.top - offset - height
  const top = clamp(preferredTop, margin, Math.max(viewport.height - margin - height, margin))

  return { top: Math.round(top), left: Math.round(left), side, maxWidth, maxHeight }
}
