import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import ar from '@/locales/ar.json'

/**
 * Screen language. The English text in the code is the key, so English needs no
 * file and anything not yet translated stays in English. Arabic is in
 * src/locales/ar.json (a draft until an Arabic speaker checks it).
 *
 * The school picks a language for everyone; each person can pick their own, which
 * wins. Arabic also turns the page right to left. The choice is kept in this
 * browser too, so the page opens in the right language before the server answers.
 * Shared by the staff and school portals (keep the copies the same).
 */
export type Lang = 'en' | 'ar'
export interface LanguageInfo {
  language: Lang
  mine: Lang | null
  school: Lang
  canChangeSchool: boolean
}

const KEY = 'schola.language'
const isLang = (v: unknown): v is Lang => v === 'en' || v === 'ar'
const saved = (() => {
  try {
    const v = localStorage.getItem(KEY)
    return isLang(v) ? v : 'en'
  } catch {
    return 'en'
  }
})()

void i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar } },
  lng: saved,
  fallbackLng: 'en',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  returnEmptyString: false,
  react: { useSuspense: false },
  // Ready at once (the words are bundled), so text worked out at import time is right too.
  initAsync: false,
})
setPage(saved)

export default i18n

/** Translate an English phrase (it is its own key). Untranslated phrases stay English. */
export const tr = (key: string, vars?: Record<string, unknown>): string => i18n.t(key, vars as never) as unknown as string

function setPage(lang: Lang) {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
}

export function applyLanguage(lang: Lang) {
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    // Private mode: fine, the server remembers.
  }
  setPage(lang)
  if (i18n.language !== lang) {
    // Every screen redraws in the new language (much of the text is worked out once, outside React).
    void i18n.changeLanguage(lang)
    window.location.reload()
  }
}

export const isRtl = () => i18n.language === 'ar'

/**
 * This person's language from the server, applied to the page. `base` is the
 * portal's API prefix, e.g. "/staff" or "/school".
 */
export function useLanguage(base: string) {
  const q = useQuery({
    queryKey: ['language', base],
    queryFn: async () => (await api.get(`${base}/language`)).data.data as LanguageInfo,
    staleTime: 5 * 60_000,
    retry: 1,
  })
  useEffect(() => {
    if (q.data && isLang(q.data.language)) applyLanguage(q.data.language)
  }, [q.data])
  return q
}

/** Change your own language ({ mine }) or, for the owner, the school's ({ school }). */
export function useSaveLanguage(base: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (body: { mine?: Lang | null; school?: Lang }) => (await api.put(`${base}/language`, body)).data.data as LanguageInfo,
    onSuccess: (info) => {
      qc.setQueryData(['language', base], info)
      applyLanguage(info.language)
    },
  })
}
