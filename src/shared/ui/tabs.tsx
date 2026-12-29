import * as RadixTabs from '@radix-ui/react-tabs'
import type { ComponentPropsWithoutRef } from 'react'
import { cn } from '@/shared/lib/cn'

export const Tabs = RadixTabs.Root

export function TabsList({ className, ...props }: ComponentPropsWithoutRef<typeof RadixTabs.List>) {
  return (
    <RadixTabs.List
      className={cn(
        'inline-flex h-[34px] items-center gap-0.5 rounded-[8px] border border-line bg-surface-soft p-[3px]',
        className,
      )}
      {...props}
    />
  )
}

export function TabsTrigger({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        'inline-flex h-[26px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[6px] px-2.5 text-[13px] font-medium text-ink-500 transition-colors hover:text-ink-900 focus:outline-none focus-visible:ring-1 focus-visible:ring-line-strong data-[state=active]:bg-surface-elevated data-[state=active]:text-ink-900',
        className,
      )}
      {...props}
    />
  )
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixTabs.Content>) {
  return <RadixTabs.Content className={cn('focus:outline-none', className)} {...props} />
}
