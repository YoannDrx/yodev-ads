import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { Client } from 'pg'

if (process.env.PLAYWRIGHT_LOCAL_FIXTURE === '1') {
  const workspaceId = '80000000-0000-4000-8000-000000000001'
  const url = new URL(process.env.DATABASE_SYSTEM_URL!)
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || !url.pathname.startsWith('/yodev_test')) throw new Error('Disposable database required')

  test.describe('approval feedback', () => {
    test.use({ storageState: process.env.PLAYWRIGHT_OWNER_STORAGE_STATE })
    let db: Client
    let clientId: string
    let approvalId: string
    let original: { locale: string; mutations_enabled: boolean }

    test.beforeEach(async () => {
      db = new Client({ connectionString: url.href })
      await db.connect()
      original = (await db.query('select locale, mutations_enabled from workspaces where id=$1', [workspaceId])).rows[0]
      clientId = randomUUID()
      approvalId = randomUUID()
      await db.query("update workspaces set locale='fr', mutations_enabled=true where id=$1", [workspaceId])
      await db.query("insert into clients(id,workspace_id,google_customer_id,name) values($1,$2,'8000000096','Local approval fixture')", [clientId, workspaceId])
      await db.query("insert into approval_requests(id,workspace_id,client_id,requested_by,kind,title,payload,expires_at) values($1,$2,$3,'fixture','campaign_budget','Local budget','{}',now()-interval '1 minute')", [approvalId, workspaceId, clientId])
    })
    test.afterEach(async () => {
      await db.query('delete from clients where id=$1', [clientId])
      await db.query('update workspaces set locale=$2, mutations_enabled=$3 where id=$1', [workspaceId, original.locale, original.mutations_enabled])
      await db.end()
    })

    test('replaces the submit control immediately and renders the server decision', async ({ page }) => {
      test.skip(process.env.PLAYWRIGHT_APPROVAL_CONTROLS !== '1', 'Requires local approval controls')
      await page.goto(`/approvals?id=${approvalId}`)
      const approve = page.getByRole('button', { name: 'Approuver', exact: true })
      await expect(approve).toBeVisible()
      let release!: () => void
      const gate = new Promise<void>((resolve) => { release = resolve })
      let submissions = 0
      await page.route('**/approvals?**', async (route) => {
        if (route.request().method() === 'POST') {
          submissions++
          await gate
        }
        await route.continue()
      })
      try {
        await approve.click()
        await expect(page.getByRole('status').filter({ hasText: 'Approbation en cours' })).toBeVisible()
        await expect(page.getByRole('button', { name: /Approuv/ })).toHaveCount(0)
      } finally { release() }
      await expect(page.getByText('Cette demande a expiré.', { exact: true })).toBeVisible()
      await expect(page.getByText('Expirée', { exact: true }).filter({ visible: true })).toBeVisible()
      await expect(approve).toHaveCount(0)
      expect(submissions).toBe(1)
    })

    test('updates an open executing approval to its final state without a reload', async ({ page }) => {
      await db.query("update approval_requests set status='executing' where id=$1", [approvalId])
      await page.goto(`/approvals?id=${approvalId}`)
      await expect(page.getByText('En cours', { exact: true })).toBeVisible()
      // Simulate the worker finishing after the page was rendered.
      await db.query("update approval_requests set status='executed',execution_state='confirmed',reconciliation_state='confirmed' where id=$1", [approvalId])
      await expect(page.getByText('Exécutée', { exact: true })).toBeVisible({ timeout: 15_000 })
      await expect(page.getByRole('button', { name: 'Approuver', exact: true })).toHaveCount(0)
    })
  })
}
