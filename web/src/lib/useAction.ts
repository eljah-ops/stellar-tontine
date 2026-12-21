import { t } from '../i18n'
import { useCallback, useState } from 'react'
import { useToast } from '../components/Toasts'
import { describeError } from './errors'

/** Exécute une écriture : état « en cours », message de succès (avec hash) ou d'échec lisible. */
export function useAction() {
  const toast = useToast()
  const [pending, setPending] = useState<string | null>(null)
  const run = useCallback(
    async <T,>(key: string, label: string, fn: () => Promise<{ hash: string; value: T; simulated: boolean; explorerUrl?: string }>) => {
      setPending(key)
      try {
        const r = await fn()
        toast.success(`${label}${r.simulated ? t('detail.tx.simulated') : ''}`, `tx ${r.hash.slice(0, 10)}…${r.hash.slice(-6)}`, r.explorerUrl)
        return r.value
      } catch (e) {
        toast.failure(describeError(e))
        return undefined
      } finally {
        setPending(null)
      }
    },
    [toast],
  )
  return { pending, run }
}
