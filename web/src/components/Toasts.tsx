import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

interface ToastItem {
  id: number
  text: string
  detail?: string
  bad?: boolean
}
interface Api {
  success: (text: string, detail?: string) => void
  failure: (text: string) => void
}
const Ctx = createContext<Api | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((t: Omit<ToastItem, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((l) => [...l, { ...t, id }])
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), t.bad ? 7000 : 5000)
  }, [])
  const api = useMemo<Api>(
    () => ({
      success: (text, detail) => push({ text, detail }),
      failure: (text) => push({ text, bad: true }),
    }),
    [push],
  )
  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast${t.bad ? ' bad' : ''}`} role={t.bad ? 'alert' : undefined}>
            {t.text}
            {t.detail && (
              <>
                <br />
                <code>{t.detail}</code>
              </>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useToast hors ToastProvider')
  return v
}
