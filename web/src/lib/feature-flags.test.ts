import { afterEach, describe, expect, it } from 'vitest'
import { featureEnabled, featureFlagEnvironment, googleMutationCustomerAllowed, privateApiWorkspaceAllowed, requireFeature, requireGoogleMutationCustomer, requireGoogleMutationKind, requireWritableProduct } from '@/lib/feature-flags'

describe('feature flags', () => {
  const originalValues = Object.fromEntries(
    Object.values(featureFlagEnvironment).map((name) => [name, process.env[name]]),
  )

  afterEach(() => {
    for (const name of Object.values(featureFlagEnvironment)) {
      const original = originalValues[name]
      if (original === undefined) delete process.env[name]
      else process.env[name] = original
    }
    delete process.env.PRIVATE_API_WORKSPACE_IDS
    delete process.env.GOOGLE_MUTATION_CANARY_CUSTOMER_IDS
  })

  it('fails closed when a flag is absent', () => {
    delete process.env.PUBLIC_API_ENABLED
    expect(featureEnabled('publicApi')).toBe(false)
    expect(() => requireFeature('publicApi', 'disabled')).toThrow('disabled')
  })

  it('accepts only explicit binary values', () => {
    process.env.PUBLIC_API_ENABLED = '1'
    expect(featureEnabled('publicApi')).toBe(true)
    process.env.PUBLIC_API_ENABLED = 'true'
    expect(() => featureEnabled('publicApi')).toThrow()
  })

  it('keeps API v1 private even when its global beta switch is enabled', () => {
    process.env.PUBLIC_API_ENABLED = '1'
    process.env.PRIVATE_API_WORKSPACE_IDS = 'workspace-a, workspace-b'
    expect(privateApiWorkspaceAllowed('internal-workspace', 'internal')).toBe(true)
    expect(privateApiWorkspaceAllowed('workspace-a', 'active')).toBe(true)
    expect(privateApiWorkspaceAllowed('workspace-c', 'active')).toBe(false)
    process.env.PUBLIC_API_ENABLED = '0'
    expect(privateApiWorkspaceAllowed('internal-workspace', 'internal')).toBe(false)
  })

  it('lets the emergency read-only switch override mutation enablement', () => {
    process.env.GOOGLE_MUTATIONS_ENABLED = '1'
    process.env.FORCE_READ_ONLY = '1'
    expect(() => requireWritableProduct()).toThrow('lecture seule')
  })

  it('fails closed independently for each Google mutation family', () => {
    process.env.GOOGLE_MUTATION_BUDGET_ENABLED = '1'
    expect(() => requireGoogleMutationKind('campaign_budget')).not.toThrow()
    expect(() => requireGoogleMutationKind('campaign_status')).toThrow('campaign_status')
    expect(() => requireGoogleMutationKind('budget_reallocation')).toThrow('budget_reallocation')
  })

  it('keeps Google reads independent from scheduler and mutations', () => {
    process.env.SCHEDULER_ENABLED = '1'
    process.env.GOOGLE_MUTATIONS_ENABLED = '1'
    delete process.env.GOOGLE_READS_ENABLED
    expect(featureEnabled('googleReads')).toBe(false)
    process.env.GOOGLE_READS_ENABLED = '1'
    expect(featureEnabled('googleReads')).toBe(true)
  })

  it('leaves mutations unrestricted when no canary allowlist is set', () => {
    delete process.env.GOOGLE_MUTATION_CANARY_CUSTOMER_IDS
    expect(googleMutationCustomerAllowed('1234567890')).toBe(true)
    process.env.GOOGLE_MUTATION_CANARY_CUSTOMER_IDS = '  '
    expect(() => requireGoogleMutationCustomer('1234567890')).not.toThrow()
  })

  it('refuses every Google Ads account outside the canary allowlist', () => {
    process.env.GOOGLE_MUTATION_CANARY_CUSTOMER_IDS = '123-456-7890, 2222222222'
    expect(googleMutationCustomerAllowed('1234567890')).toBe(true)
    expect(googleMutationCustomerAllowed('222-222-2222')).toBe(true)
    expect(googleMutationCustomerAllowed('3333333333')).toBe(false)
    expect(() => requireGoogleMutationCustomer('3333333333')).toThrow('liste canari')
  })

  it('fails closed when the canary allowlist is malformed', () => {
    process.env.GOOGLE_MUTATION_CANARY_CUSTOMER_IDS = '1234567890,not-an-id'
    expect(() => googleMutationCustomerAllowed('1234567890')).toThrow('10 digits')
  })

  it('keeps uncertified optional integrations independently fail closed', () => {
    process.env.NOTIFICATIONS_ENABLED = '1'
    process.env.CUSTOM_DOMAINS_ENABLED = '1'
    expect(featureEnabled('notifications')).toBe(true)
    expect(featureEnabled('customDomains')).toBe(true)
    expect(featureEnabled('blobUploads')).toBe(false)
    expect(featureEnabled('slackConnector')).toBe(false)
    expect(featureEnabled('teamsConnector')).toBe(false)
  })
})
