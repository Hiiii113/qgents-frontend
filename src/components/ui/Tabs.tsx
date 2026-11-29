export interface TabItem {
  key: string
  label: string
  /** 可选计数徽章；0 也照常显示，省略表示不显示。 */
  count?: number
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (key: string) => void
  label: string
  /** 页签放在窄容器里时，用这个压掉默认上下留白与分隔线。 */
  className?: string
}

/** 页签：当前项墨色下划线（设计 token 的 --ink-900，见 ui.css 的 .tab::after），切换状态由调用方放进 URL 或 state。 */
export function Tabs({ items, value, onChange, label, className }: TabsProps) {
  return (
    <div className={`tabs${className ? ` ${className}` : ''}`} role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          role="tab"
          className="tab"
          aria-selected={value === item.key}
          onClick={() => onChange(item.key)}
        >
          {item.label}
          {item.count === undefined ? null : <span className="tab__count">{item.count}</span>}
        </button>
      ))}
    </div>
  )
}
