import { memo, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/shared/lib/cn'

export interface MarkdownHeading {
  id: string
  level: 2 | 3
  text: string
}

export function headingSlug(text: string): string {
  const slug = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
  return `sec-${slug || 'heading'}`
}

export function extractHeadings(markdown: string): MarkdownHeading[] {
  const headings: MarkdownHeading[] = []
  let inFence = false
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence
      continue
    }
    if (inFence) continue
    const match = /^(#{2,3})\s+(.+?)\s*#*\s*$/.exec(line)
    if (!match) continue
    const hashes = match[1]
    const raw = match[2]
    if (!hashes || !raw) continue
    headings.push({
      id: headingSlug(raw),
      level: hashes.length === 2 ? 2 : 3,
      text: raw,
    })
  }
  return headings
}

function flattenText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(flattenText).join('')
  return ''
}

const components: Components = {
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="text-mark underline decoration-mark/30 underline-offset-2 hover:text-mark-strong"
    >
      {children}
    </a>
  ),
  h1: ({ children }) => (
    <h1 className="mt-6 mb-3 text-[22px] font-semibold tracking-[-0.02em] text-ink-900 first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2
      id={headingSlug(flattenText(children))}
      className="mt-6 mb-2.5 border-b border-line pb-1.5 text-[17px] font-semibold tracking-[-0.015em] text-ink-900 first:mt-0"
    >
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3
      id={headingSlug(flattenText(children))}
      className="mt-4 mb-2 text-[15px] font-semibold text-ink-900"
    >
      {children}
    </h3>
  ),
  p: ({ children }) => <p className="my-2.5 leading-[1.68] first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2.5 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 list-decimal space-y-1 pl-5">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-line-strong pl-3.5 text-ink-500">
      {children}
    </blockquote>
  ),
  code: ({ className, children }) => {
    const isBlock = Boolean(className?.includes('language-'))
    if (isBlock) {
      return (
        <code className={cn('font-mono text-[13px] leading-[1.6]', className)}>{children}</code>
      )
    }
    return (
      <code className="rounded-[4px] bg-surface-sunken px-1.5 py-0.5 font-mono text-[13px] text-ink-900">
        {children}
      </code>
    )
  },
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto rounded-[8px] border border-line bg-surface-soft p-3.5 font-mono text-[13px] text-ink-900">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto rounded-[8px] border border-line">
      <table className="w-full border-collapse text-left text-[13px]">{children}</table>
    </div>
  ),
  th: ({ children }) => (
    <th className="border-b border-line bg-surface-soft px-3 py-2 font-medium text-ink-900">
      {children}
    </th>
  ),
  td: ({ children }) => <td className="border-b border-line px-3 py-2">{children}</td>,
}

export const Markdown = memo(function Markdown({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  return (
    <div className={cn('text-[15px] text-ink-700 break-words', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {content}
      </ReactMarkdown>
    </div>
  )
})
