import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { en } from './en'
import { fr, type Key } from './fr'

export type Lang = 'fr' | 'en'
const DICTS: Record<Lang, Record<Key, string>> = { fr, en }
const STORAGE = 'cercle.lang'

function initial(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE)
    if (saved === 'fr' || saved === 'en') return saved
  } catch {
    /* stockage indisponible */
  }
  return 'fr' // français par défaut
}

/** Langue courante, lisible hors composants (formats, messages d'erreur). */
let current: Lang = initial()
// eslint-disable-next-line react-refresh/only-export-components
export const currentLang = () => current

export type Params = Record<string, string | number>

/** Traduit une clé ; `{nom}` est remplacé par params.nom. Hors composant : valeur au moment de l'appel. */
// eslint-disable-next-line react-refresh/only-export-components
export function t(key: Key, params?: Params): string {
  let s = DICTS[current][key] ?? DICTS.fr[key] ?? key
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** Pluriel : utilise `clé_one` (0 et 1 en français, 1 en anglais) sinon `clé_other`. */
// eslint-disable-next-line react-refresh/only-export-components
export function tp(key: string, n: number, params?: Params): string {
  const one = current === 'fr' ? n === 0 || n === 1 : n === 1
  return t((one ? `${key}_one` : `${key}_other`) as Key, { n, ...params })
}

interface Api {
  lang: Lang
  setLang: (l: Lang) => void
  t: typeof t
  tp: typeof tp
}
const Ctx = createContext<Api | null>(null)

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current)
  const setLang = useCallback((l: Lang) => {
    current = l
    try {
      localStorage.setItem(STORAGE, l)
    } catch {
      /* ignoré */
    }
    setLangState(l)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  const value = useMemo(() => ({ lang, setLang, t, tp }), [lang, setLang])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** À appeler dans tout composant qui affiche du texte : il se redessine quand la langue change. */
// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): Api {
  const v = useContext(Ctx)
  if (!v) throw new Error('useI18n hors LangProvider')
  return v
}
