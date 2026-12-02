// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ApproveChangeButton } from './approve-change-button'

afterEach(cleanup)

it.each([
  ['fr', 'Approuver', 'Approbation en cours…'],
  ['en', 'Approve', 'Approving…'],
] as const)('shows pending feedback and prevents a second submission in %s', async (locale, idle, pending) => {
  let finish!: () => void
  const action = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
  render(<form action={action}><ApproveChangeButton locale={locale} /></form>)
  const button = screen.getByRole('button', { name: idle })

  fireEvent.click(button)
  expect(await screen.findByRole('status')).toHaveTextContent(pending)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  fireEvent.click(button)
  expect(action).toHaveBeenCalledTimes(1)

  await act(async () => { finish() })
  expect(screen.getByRole('button', { name: idle })).toBeEnabled()
})
