import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Hash, Loader2, Save } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

import { tr } from '@/lib/i18n'

interface RegSettings {
  format: string
  saved: boolean
  isDefault: boolean
  example: string
  tokens: Array<string>
  next: string
}

const errorText = (e: unknown, fallback: string) => {
  const err = e as { response?: { data?: { message?: string } }; message?: string } | null
  return err?.response?.data?.message || err?.message || fallback
}

const PARTS: Array<{ token: string; means: string }> = [
  { token: '{SCHOOL}', means: "Your school's short code" },
  { token: '{YEAR}', means: 'Year of admission, e.g. 2026' },
  { token: '{YY}', means: 'Last two digits of the year, e.g. 26' },
  { token: '{LEVEL}', means: 'NUR, PRY, JSS or SSS, from the class at admission. It stays the same after promotion.' },
  { token: '{SEQ4}', means: 'Running number with 4 digits: 0001 (also {SEQ3}, {SEQ5}, or {SEQ} with no zeros)' },
]

const PRESETS = ['{SCHOOL}/{YY}/{SEQ4}', '{SCHOOL}/{YEAR}/{SEQ3}', '{SCHOOL}{YY}{SEQ4}']

/** Settings → Student numbers: how Schola makes registration numbers for new students. */
export function RegNumberTab() {
  const qc = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['reg-format'],
    queryFn: async () => (await api.get('/school/student/reg-format')).data.data as RegSettings,
  })
  const [format, setFormat] = useState('')
  useEffect(() => {
    if (data) setFormat(data.format)
  }, [data])

  const save = useMutation({
    mutationFn: async (f: string) => (await api.put('/school/student/reg-format', { format: f })).data.data as RegSettings,
    onSuccess: (d) => {
      qc.setQueryData(['reg-format'], d)
      toast.success(tr('Saved'), { description: `New students get numbers like ${d.example}.` })
    },
    onError: (e) => toast.error(errorText(e, "Couldn't save the format")),
  })

  // A rough preview while typing (the server's example is the exact one after saving).
  const preview = useMemo(() => {
    const yr = new Date().getFullYear()
    const seq = format.match(/\{SEQ(\d?)\}/i)
    return format
      .replace(/\{SCHOOL\}/gi, (data?.example.split(/[^A-Za-z0-9]/)[0] ?? 'SCH') || 'SCH')
      .replace(/\{YEAR\}/gi, String(yr))
      .replace(/\{YY\}/gi, String(yr).slice(-2))
      .replace(/\{LEVEL\}/gi, 'JSS')
      .replace(/\{SEQ\d?\}/gi, '1'.padStart(seq?.[1] ? Number(seq[1]) : 1, '0'))
  }, [format, data])

  if (isLoading || !data) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-xl border bg-card p-5">
        <div className="mb-1 flex items-center gap-2 font-semibold">
          <Hash className="size-4 text-primary" />{' '}{tr('Registration numbers')}
        </div>
        <p className="text-sm text-muted-foreground">
          {tr('Already have numbers? Type them when you add a student, or put them in the')}{' '}<b>{tr('regNumber')}</b>{' '}{tr('column of the import template. Schola keeps them exactly as you write them. Only students without a number get one from the format below.')}
        </p>
        <ul className="mt-3 list-disc space-y-1 ps-5 text-sm text-muted-foreground">
          <li>{tr('A number only has to be unique in your school. Another school can use the same number.')}</li>
          <li>{tr('Capital letters and spaces don\'t matter:')}{' '}<span className="font-mono">ghs/045</span>{' '}{tr('is the same as')}{' '}<span className="font-mono">{tr('GHS/045')}</span>.</li>
          <li>{tr('New numbers carry on after the highest one you already have, and a number is never given out twice.')}</li>
          <li>{tr('A student keeps the same number from admission to graduation. Promotion never changes it, so leave the class (JSS1, SS2…) out of the number.')}</li>
          <li>{tr('Students sign in with their number (or email). If you change a student\'s number, we email them and their parents.')}</li>
        </ul>
      </div>

      <div className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1.5">
          <label className="text-sm font-medium" htmlFor="reg-format">
            {tr('Format for new numbers')}
          </label>
          <Input id="reg-format" value={format} onChange={(e) => setFormat(e.target.value)} className="font-mono" maxLength={60} placeholder={tr('{SCHOOL}/{YY}/{SEQ4}')} />
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => setFormat(p)} className="rounded-md border px-2 py-0.5 font-mono text-xs hover:bg-muted">
                {p}
              </button>
            ))}
          </div>
        </div>
        <div className="rounded-lg bg-muted/40 p-3 text-sm">
          {tr('Looks like:')}{' '}<span className="font-mono font-semibold">{preview || '—'}</span>
          <span className="block text-xs text-muted-foreground">{tr('Next number with the saved format:')}{' '}<span className="font-mono">{data.next}</span></span>
        </div>
        <div className="space-y-1 text-xs text-muted-foreground">
          {PARTS.map((p) => (
            <div key={p.token} className="flex gap-2">
              <button type="button" className="w-20 shrink-0 text-start font-mono text-primary hover:underline" onClick={() => setFormat((f) => f + p.token)}>
                {p.token}
              </button>
              <span>{p.means}</span>
            </div>
          ))}
          <p className="pt-1">{tr('Anything else you type (letters, / or -) stays as it is.')}</p>
        </div>
        <Button onClick={() => save.mutate(format)} disabled={save.isPending || format.trim() === data.format}>
          {save.isPending ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <Save className="me-1.5 size-4" />}
          {tr('Save format')}
        </Button>
      </div>
    </div>
  )
}
