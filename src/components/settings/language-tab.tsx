import { Check, Languages, Loader2, School, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { useLanguage, useSaveLanguage, tr } from '@/lib/i18n'
import type { Lang } from '@/lib/i18n'

const NAME: Record<Lang, string> = { en: 'English', ar: 'العربية (Arabic)' }

/**
 * The school language (what staff, students and parents see unless they pick their
 * own; also report cards, emails and SMS), and the owner's own screen language.
 */
export function LanguageTab() {
  const { t } = useTranslation()
  const info = useLanguage('/school')
  const save = useSaveLanguage('/school')

  if (info.isLoading) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    )
  }
  if (info.isError || !info.data) {
    return <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{t('Could not load the language settings. Check your connection.')}</p>
  }
  const d = info.data
  const fail = (e: any) => toast.error(e?.message || t('Could not change the language'))

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <School className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{t('School language')}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              {t('What your staff, students and parents see, unless they pick their own language. Report cards, emails and SMS will use it too.')}
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(['en', 'ar'] as const).map((l) => (
            <Choice
              key={l}
              on={d.school === l}
              busy={save.isPending && save.variables?.school === l}
              disabled={save.isPending}
              title={l === 'en' ? tr('English') : 'العربية'}
              hint={l === 'en' ? t('Left to right') : t('Arabic, right to left')}
              onClick={() => d.school !== l && save.mutate({ school: l }, { onSuccess: () => toast.success(t('School language saved')), onError: fail })}
            />
          ))}
        </div>
        {d.school === 'ar' ? (
          <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">
            {t('The Arabic screens are being added step by step. Parts not yet translated show in English, and staff can still choose English for themselves.')}
          </p>
        ) : null}
      </section>

      <section className="rounded-2xl border p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <UserRound className="size-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{t('My language')}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t('Only your own screens on this website.')}</p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(['school', 'en', 'ar'] as const).map((v) => {
            const mine = v === 'school' ? null : v
            return (
              <Choice
                key={v}
                on={(d.mine ?? 'school') === v}
                busy={save.isPending && save.variables && 'mine' in save.variables && save.variables.mine === mine}
                disabled={save.isPending}
                title={v === 'school' ? t('Same as the school') : v === 'en' ? tr('English') : 'العربية'}
                hint={v === 'school' ? t('Now {{language}}', { language: NAME[d.school] }) : v === 'en' ? t('Always English') : t('Always Arabic, right to left')}
                onClick={() => (d.mine ?? 'school') !== v && save.mutate({ mine }, { onError: fail })}
              />
            )
          })}
        </div>
      </section>

      <p className="flex items-start gap-2 text-xs text-muted-foreground">
        <Languages className="mt-0.5 size-4 shrink-0" />
        {t('Questions, notes, names and remarks typed in Arabic always show right to left, in papers, report cards and PDFs, whatever the language.')}
      </p>
    </div>
  )
}

function Choice({ on, busy, disabled, title, hint, onClick }: { on: boolean; busy?: boolean; disabled?: boolean; title: string; hint: string; onClick: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn('rounded-xl border-2 p-3 text-start transition-all hover:border-primary/50 disabled:opacity-60', on ? 'border-primary ring-2 ring-primary/20' : 'border-border')}
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        {title}
        {busy ? <Loader2 className="ms-auto size-4 animate-spin" /> : on ? <Check className="ms-auto size-4 text-primary" /> : null}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </button>
  )
}
