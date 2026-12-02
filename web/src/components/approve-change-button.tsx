'use client'

import { Check, LoaderCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useTransition } from 'react'
import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/button'

export function ApproveChangeButton({ locale }: { locale: 'fr' | 'en' }) {
  const { pending } = useFormStatus()
  const labels = locale === 'fr'
    ? { idle: 'Approuver', pending: 'Approbation en cours…' }
    : { idle: 'Approve', pending: 'Approving…' }

  if (pending) return (
    <span role="status" className="inline-flex min-h-7 items-center gap-2 px-2 text-sm font-medium">
      <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />
      {labels.pending}
    </span>
  )

  return (
    <Button type="submit" size="sm" className="bg-[var(--brand-accent)] text-foreground">
      <Check aria-hidden="true" className="mr-1 size-4" />
      {labels.idle}
    </Button>
  )
}

// Mounted once per page, only while a displayed request is executing.
export function ExecutingApprovalRefresh() {
  const router = useRouter()
  const [refreshing, startTransition] = useTransition()
  const delay = useRef(2_000)

  useEffect(() => {
    if (refreshing) return
    const refresh = () => {
      if (document.visibilityState === 'visible') {
        delay.current = Math.min(delay.current * 2, 60_000)
        startTransition(() => router.refresh())
      }
    }
    const timer = window.setTimeout(refresh, delay.current)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [router, refreshing])
  return null
}
