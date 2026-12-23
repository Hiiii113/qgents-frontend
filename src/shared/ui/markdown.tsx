import { type ComponentProps, isValidElement, type ReactNode } from 'react'
import ReactMarkdown, { type Components, type ExtraProps } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/shared/lib/cn'

export interface MarkdownHeading {
  id: string
  text: string
  level: number
}

function childrenToText(children: ReactNode): string {
  if (children === null || children === undefined || typeof children === 'boolean') return ''
  if (typeof children === 'string' || typeof children === 'number') return String(children)
  if (Array.isArray(children)) return children.map(childrenToText).join('')
  if (isValidElement<{ children?: ReactNode }>(children)) {
    return childrenToText(children.props.children)
  }
  return ''
}

function stripInlineMarkdown(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .trim()
}

function toHeadingId(text: string): string {
  const normalized = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
  return normalized || 'section'
}

export function extractHeadings(markdown: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  let fenceChar: '`' | '~' | null = null

  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trimStart()
    const fenceMatch = /^(`{3,}|~{3,})/.exec(line)
    if (fenceMatch?.[1]) {
      const marker = fenceMatch[1][0]
      if (fenceChar === null) {
        fenceChar = marker as '`' | '~'
      } else if (fenceChar === marker) {
        fenceChar = null
      }
      continue
    }
    if (fenceChar !== null) continue

    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match?.[1] || !match[2]) continue
    const level = match[1].length
    const text = stripInlineMarkdown(match[2])
    if (!text) continue
    headings.push({ id: toHeadingId(text), text, level })
  }

  return headings
}

const headingClasses: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'mt-7 mb-3 scroll-mt-20 text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink-900 first:mt-0',
  2: 'mt-6 mb-2.5 scroll-mt-20 text-[18px] font-semibold leading-snug tracking-[-0.01em] text-ink-900',
  3: 'mt-5 mb-2 scroll-mt-20 text-[15px] font-semibold leading-snug text-ink-900',
  4: 'mt-4 mb-1.5 scroll-mt-20 text-[14px] font-semibold leading-snug text-ink-900',
  5: 'mt-4 mb-1.5 scroll-mt-20 text-[13px] font-semibold leading-snug text-ink-700',
  6: 'mt-4 mb-1.5 scroll-mt-20 text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-500',
}

function renderHeading(level: 1 | 2 | 3 | 4 | 5 | 6, props: ComponentProps<'h2'> & ExtraProps) {
  const { children, node, ...rest } = props
  void node
  const text = childrenToText(children)
  const id = toHeadingId(text)
  const className = cn(headingClasses[level], rest.className)

  if (level === 1) {
    return (
      <h1 {...rest} id={id} className={className}>
        {children}
      </h1>
    )
  }
  if (level === 2) {
    return (
      <h2 {...rest} id={id} className={className}>
        {children}
      </h2>
    )
  }
  if (level === 3) {
    return (
      <h3 {...rest} id={id} className={className}>
        {children}
      </h3>
    )
  }
  if (level === 4) {
    return (
      <h4 {...rest} id={id} className={className}>
        {children}
      </h4>
    )
  }
  if (level === 5) {
    return (
      <h5 {...rest} id={id} className={className}>
        {children}
      </h5>
    )
  }
  return (
    <h6 {...rest} id={id} className={className}>
      {children}
    </h6>
  )
}

function MarkdownH1(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(1, props)
}

function MarkdownH2(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(2, props)
}

function MarkdownH3(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(3, props)
}

function MarkdownH4(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(4, props)
}

function MarkdownH5(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(5, props)
}

function MarkdownH6(props: ComponentProps<'h2'> & ExtraProps) {
  return renderHeading(6, props)
}

function MarkdownTable({ children, ...props }: ComponentProps<'table'> & ExtraProps) {
  const { node, ...rest } = props
  void node
  return (
    <div className="my-4 overflow-x-auto rounded-[10px] border border-line">
      <table
        {...rest}
        className={cn('w-full border-collapse text-left text-[13px]', rest.className)}
      >
        {children}
      </table>
    </div>
  )
}

const markdownComponents: Components = {
  h1: MarkdownH1,
  h2: MarkdownH2,
  h3: MarkdownH3,
  h4: MarkdownH4,
  h5: MarkdownH5,
  h6: MarkdownH6,
  table: MarkdownTable,
}

export interface MarkdownProps {
  content: string
  className?: string
}

export function Markdown({ content, className }: MarkdownProps) {
  return (
    <div
      className={cn(
        'text-[15px] leading-[1.65] text-ink-700 [&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        '[&_p]:my-3 [&_p]:leading-[1.65]',
        '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ul]:marker:text-ink-400',
        '[&_ol]:my-3 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ol]:marker:text-ink-400',
        '[&_li]:pl-0.5 [&_li>p]:my-1',
        '[&_a]:font-medium [&_a]:text-mark [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-mark-strong',
        '[&_strong]:font-semibold [&_strong]:text-ink-900',
        '[&_blockquote]:my-4 [&_blockquote]:rounded-r-[8px] [&_blockquote]:border-l-2 [&_blockquote]:border-line-strong [&_blockquote]:bg-surface-soft [&_blockquote]:py-2 [&_blockquote]:pl-4 [&_blockquote]:pr-3 [&_blockquote]:text-[14px] [&_blockquote]:text-ink-500 [&_blockquote_p]:my-1',
        '[&_hr]:my-6 [&_hr]:border-line',
        '[&_code]:rounded-[5px] [&_code]:border [&_code]:border-line [&_code]:bg-surface-sunken [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.86em] [&_code]:text-ink-900',
        '[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-[10px] [&_pre]:border [&_pre]:border-line [&_pre]:bg-surface-sunken [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-[12.5px] [&_pre]:leading-[1.65] [&_pre]:text-ink-700',
        '[&_pre_code]:rounded-none [&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:font-mono [&_pre_code]:text-[12.5px] [&_pre_code]:text-ink-700',
        '[&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-[13px]',
        '[&_th]:border-b [&_th]:border-line [&_th]:bg-surface-soft [&_th]:px-3 [&_th]:py-2 [&_th]:text-[12px] [&_th]:font-medium [&_th]:text-ink-500',
        '[&_td]:border-b [&_td]:border-line [&_td]:px-3 [&_td]:py-2 [&_td]:align-top',
        '[&_tr:last-child_td]:border-b-0',
        '[&_img]:my-4 [&_img]:max-w-full [&_img]:rounded-[8px] [&_img]:border [&_img]:border-line',
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
        {content}
      </ReactMarkdown>
    </div>
  )
}
