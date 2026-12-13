import { useState } from 'react'
import { Mark } from './Icon'

interface AvatarProps {
  name: string
  src?: string | null
  /** Agent 用品牌标记，人用首字。 */
  type?: 'user' | 'agent'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/** 用名字稳定地分配头像颜色，列表重排或过滤时颜色保持不变。 */
function avatarHue(name: string) {
  let hash = 0
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) % 360
  return { '--avatar-hue': hash } as React.CSSProperties
}

export function Avatar({ name, src, type = 'user', size = 'md', className = '' }: AvatarProps) {
  const [broken, setBroken] = useState(false)
  const classes = [
    'avatar',
    size === 'sm' ? 'avatar--sm' : '',
    size === 'lg' ? 'avatar--lg' : '',
    type === 'agent' ? 'avatar--agent' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')
  if (type === 'agent') {
    return (
      <span className={classes} title={name}>
        <Mark />
      </span>
    )
  }
  return (
    <span className={classes} title={name} style={avatarHue(name)}>
      {src && !broken ? (
        <img src={src} alt={name} onError={() => setBroken(true)} />
      ) : (
        name.trim().slice(0, 1) || '?'
      )}
    </span>
  )
}
