import 'server-only'

import { z } from 'zod'
import { normalizeCustomerId } from '@/lib/ids'

const booleanFlagSchema = z.enum(['0', '1']).default('0')

export const featureFlagEnvironment = {
  googleReads: 'GOOGLE_READS_ENABLED',
  googleMutations: 'GOOGLE_MUTATIONS_ENABLED',
  stripeCheckout: 'STRIPE_CHECKOUT_ENABLED',
  publicApi: 'PUBLIC_API_ENABLED',
  customDomains: 'CUSTOM_DOMAINS_ENABLED',
  blobUploads: 'BLOB_UPLOADS_ENABLED',
  slackConnector: 'SLACK_CONNECTOR_ENABLED',
  teamsConnector: 'TEAMS_CONNECTOR_ENABLED',
  publicBeta: 'PUBLIC_BETA_ENABLED',
  scheduler: 'SCHEDULER_ENABLED',
  notifications: 'NOTIFICATIONS_ENABLED',
  forceReadOnly: 'FORCE_READ_ONLY',
  googleMutationStatus: 'GOOGLE_MUTATION_STATUS_ENABLED',
  googleMutationBudget: 'GOOGLE_MUTATION_BUDGET_ENABLED',
  googleMutationKeywords: 'GOOGLE_MUTATION_KEYWORDS_ENABLED',
  googleMutationAds: 'GOOGLE_MUTATION_ADS_ENABLED',
  googleMutationBatch: 'GOOGLE_MUTATION_BATCH_ENABLED',
} as const

export type FeatureFlag = keyof typeof featureFlagEnvironment

export function featureEnabled(flag: FeatureFlag) {
  const value = process.env[featureFlagEnvironment[flag]]
  return booleanFlagSchema.parse(value) === '1'
}

export function privateApiWorkspaceAllowed(workspaceId: string, accessState: string) {
  if (!featureEnabled('publicApi')) return false
  if (accessState === 'internal') return true
  const allowlist = new Set((process.env.PRIVATE_API_WORKSPACE_IDS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean))
  return allowlist.has(workspaceId)
}

export function requireFeature(flag: FeatureFlag, message: string) {
  if (!featureEnabled(flag)) throw new Error(message)
}

export function requireWritableProduct() {
  requireFeature('googleMutations', 'Les mutations Google Ads sont temporairement désactivées.')
  if (featureEnabled('forceReadOnly')) throw new Error('Le produit est temporairement en lecture seule.')
}

export const GOOGLE_MUTATION_CANARY_ENVIRONMENT = 'GOOGLE_MUTATION_CANARY_CUSTOMER_IDS'

/**
 * Comptes Google Ads autorisés à recevoir des mutations pendant une phase canari.
 * Variable absente ou vide : aucune restriction. Variable définie : tout compte
 * hors liste est refusé, et une valeur mal formée échoue en mode fermé.
 */
export function googleMutationCanaryCustomerIds() {
  const raw = (process.env[GOOGLE_MUTATION_CANARY_ENVIRONMENT] ?? '').trim()
  if (!raw) return null
  return new Set(raw.split(',').map((value) => normalizeCustomerId(value.trim())))
}

export function googleMutationCustomerAllowed(googleCustomerId: string) {
  const allowlist = googleMutationCanaryCustomerIds()
  return allowlist === null || allowlist.has(normalizeCustomerId(googleCustomerId))
}

export function requireGoogleMutationCustomer(googleCustomerId: string) {
  if (!googleMutationCustomerAllowed(googleCustomerId)) {
    throw new Error('Ce compte Google Ads est hors de la liste canari : aucune mutation ne peut y être proposée ni exécutée.')
  }
}

export const GOOGLE_MUTATION_KINDS = [
  'campaign_status',
  'campaign_budget',
  'budget_reallocation',
  'atomic_change_batch',
  'keyword_create_negative',
  'keyword_create_positive',
  'keyword_status',
  'ad_status',
  'rsa_create_draft',
] as const

export type GoogleMutationKind = (typeof GOOGLE_MUTATION_KINDS)[number]

export function requireGoogleMutationKind(rawKind: string) {
  if (!googleMutationKindEnabled(rawKind)) throw new Error(`Le type de mutation Google Ads « ${rawKind} » est temporairement désactivé.`)
}

export function googleMutationKindEnabled(rawKind: string) {
  if (!GOOGLE_MUTATION_KINDS.includes(rawKind as GoogleMutationKind)) return false
  const kind = rawKind as GoogleMutationKind
  const flag: FeatureFlag = kind === 'campaign_status'
    ? 'googleMutationStatus'
    : kind === 'campaign_budget'
      ? 'googleMutationBudget'
      : kind === 'budget_reallocation' || kind === 'atomic_change_batch'
        ? 'googleMutationBatch'
        : kind.startsWith('keyword_')
          ? 'googleMutationKeywords'
          : 'googleMutationAds'
  return featureEnabled(flag)
}
