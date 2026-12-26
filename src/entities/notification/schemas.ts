import { z } from 'zod'

export const notificationSchema = z.object({
  id: z.string(),
  kind: z.string(),
  title: z.string(),
  description: z.string().nullable().optional().default(''),
  isRead: z.boolean().optional().default(false),
  createdAt: z.string(),
  projectId: z.string().nullable().optional().default(null),
  topicId: z.string().nullable().optional().default(null),
  resourceId: z.string().nullable().optional().default(null),
})

export type NotificationItem = z.infer<typeof notificationSchema>
