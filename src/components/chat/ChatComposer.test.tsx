import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ChatMember } from '@/types/chat'
import { ChatComposer } from './ChatComposer'

const AGENT: ChatMember = {
  id: '1',
  memberType: 'AGENT',
  displayName: 'Qgent',
  avatarUrl: null,
  role: null,
  joinedAt: '2026-11-29T00:00:00Z',
}

describe('ChatComposer mentions', () => {
  it('keeps selected mention when @ follows English or Chinese text without a leading space', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined)
    render(
      <ChatComposer
        projectId="1"
        reply={null}
        recipients={[AGENT]}
        onSend={onSend}
        onClearReply={vi.fn()}
      />,
    )

    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: '帮我提一下pr@Qg', selectionStart: 10 } })
    fireEvent.click(screen.getByRole('option'))
    fireEvent.change(input, {
      target: {
        value: '帮我提一下pr@Qgent ，还有话说你是在默认workspace里面弄的吗？',
        selectionStart: 39,
      },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1))
    expect(onSend).toHaveBeenCalledWith(
      expect.objectContaining({
        mentions: [{ type: 'AGENT', id: '1' }],
      }),
    )
  })

  it('drops selected mention when the user edits it into a different name or removes it', async () => {
    const onSend = vi.fn().mockResolvedValue(undefined)
    render(
      <ChatComposer
        projectId="1"
        reply={null}
        recipients={[AGENT]}
        onSend={onSend}
        onClearReply={vi.fn()}
      />,
    )

    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'pr@', selectionStart: 3 } })
    fireEvent.click(screen.getByRole('option'))
    fireEvent.change(input, { target: { value: 'pr@Qgent2 看看', selectionStart: 12 } })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(1))
    expect(onSend).toHaveBeenCalledWith(
      expect.objectContaining({
        mentions: [],
      }),
    )
  })
})
