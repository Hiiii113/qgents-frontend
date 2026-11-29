import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { renderWorkspace } from '@/test/renderWorkspace'
import NotFoundPage from './NotFoundPage'

afterEach(cleanup)

it('does not force full viewport height when mounted inside AppShell', () => {
  renderWorkspace(<NotFoundPage />, '/app/missing', '*', () => undefined)

  expect(screen.getByRole('main')).toHaveClass('canvas-status')
  expect(screen.getByRole('main')).not.toHaveClass('status')
})

it('keeps the full-page status layout outside AppShell', () => {
  renderWorkspace(<NotFoundPage />, '/missing', '*', () => undefined)

  expect(screen.getByRole('main')).toHaveClass('status')
})
