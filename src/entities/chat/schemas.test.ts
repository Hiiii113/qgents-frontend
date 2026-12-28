import { describe, expect, it } from 'vitest'
import { attachmentInfoSchema, chatMessageSchema, topicLatestMessageSchema } from './schemas'

const message = {
  id: 'm1',
  topicId: 't1',
  createdAt: '2026-12-26T02:50:00Z',
}

describe('chat message types', () => {
  it.each(['TEXT', 'IMAGE', 'FILE', 'SYSTEM'])('accepts %s messages and summaries', (type) => {
    expect(chatMessageSchema.parse({ ...message, type }).type).toBe(type)
    expect(topicLatestMessageSchema.parse({ type }).type).toBe(type)
  })

  it('rejects CODE as a chat message and a conversation summary type', () => {
    expect(chatMessageSchema.safeParse({ ...message, type: 'CODE' }).success).toBe(false)
    expect(topicLatestMessageSchema.safeParse({ type: 'CODE' }).success).toBe(false)
  })

  it('accepts CODE as an attachment preview type', () => {
    expect(
      attachmentInfoSchema.parse({
        attachmentId: 'att-1',
        fileName: 'example.ts',
        sizeBytes: 30,
        previewType: 'CODE',
        previewable: true,
        contentUrl: '/attachments/att-1/content',
      }),
    ).toMatchObject({ previewType: 'CODE', previewable: true })
  })
})
