'use client'

import { Check, LoaderCircle } from 'lucide-react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'

export function ApproveChangeButton({ locale }: { locale: 'fr' | 'en' }) {
  const { pending } = useFormStatus()
  const labels = locale === 'fr'
    ? { idle: 'Approuver', pending: 'Approbation en cours…' }
    : { idle: 'Approve', pending: 'Approving…' }

  return (
    <Button type="submit" size="sm" disabled={pending} aria-busy={pending} className="bg-[var(--brand-accent)] text-foreground">
      {pending ? <LoaderCircle aria-hidden="true" className="mr-1 size-4 motion-safe:animate-spin" /> : <Check aria-hidden="true" className="mr-1 size-4" />}
      <span aria-live="polite">{pending ? labels.pending : labels.idle}</span>
    </Button>
  )
}
