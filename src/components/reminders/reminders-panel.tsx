import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, CreditCard, Loader2, Mail, MessageSquareText, Send, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'

/**
 * Send reminders to parents (fees or anything else): in their parent portal
 * and by email. Shared by the school portal and the staff portal (admins and
 * bursars); `base` is "/school/reminders" or "/staff/reminders".
 */

type Kind = 'FEES' | 'GENERAL'
type Scope = 'ALL' | 'OWING'
interface Options {
  tertiary: boolean
  classes: Array<{ id: string; name: string }>
  programmes: Array<{ id: string; name: string }>
}
interface Preview {
  students: number
  parentAccounts: number
  emails: number
  noContact: number
  owed: number
}
interface History {
  reminders: Array<{ id: string; kind: string; title: string; message: string; audience: string; students: number; inApp: number; emails: number; sentBy: string; createdAt: string }>
}

const naira = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
const FEE_TEXT = 'This is a friendly reminder that school fees are outstanding. Please pay as soon as possible, online from your parent portal or at the school bursary. Thank you.'
const errorText = (e: unknown) => (e as { message?: string } | null)?.message || 'Could not send the reminder'

export function RemindersPanel({ base }: { base: '/school/reminders' | '/staff/reminders' }) {
  const qc = useQueryClient()
  const { data: options } = useQuery({ queryKey: ['reminders', base, 'options'], queryFn: async () => (await api.get(`${base}/options`)).data.data as Options })
  const { data: history } = useQuery({ queryKey: ['reminders', base, 'history'], queryFn: async () => (await api.get(base)).data.data as History })

  const [kind, setKind] = useState<Kind>('FEES')
  const [scope, setScope] = useState<Scope>('OWING')
  const [groups, setGroups] = useState<Set<string>>(new Set())
  const [title, setTitle] = useState('School fees reminder')
  const [message, setMessage] = useState(FEE_TEXT)
  const [byEmail, setByEmail] = useState(true)
  const [alsoStudents, setAlsoStudents] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)

  const groupKey = options?.tertiary ? 'programmeIds' : 'classIds'
  const groupList = (options?.tertiary ? options.programmes : options?.classes) ?? []
  const body = { kind, title, message, audience: { scope, [groupKey]: [...groups] }, channels: { email: byEmail }, alsoStudents }

  // How many it reaches (updates as the choices change).
  const previewKey = JSON.stringify(body.audience)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      api
        .post(`${base}/preview`, { audience: JSON.parse(previewKey) })
        .then((r) => live && setPreview(r.data.data as Preview))
        .catch(() => live && setPreview(null))
    }, 300)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [base, previewKey])

  const send = useMutation({
    mutationFn: async () => (await api.post(base, body)).data.data as { students: number; inApp: number; emails: number },
    onSuccess: (r) => {
      toast.success(tr('Reminder sent'), `${r.inApp} in-app notification${r.inApp === 1 ? '' : 's'} and ${r.emails} email${r.emails === 1 ? '' : 's'}.`)
      void qc.invalidateQueries({ queryKey: ['reminders', base, 'history'] })
    },
    onError: (e) => toast.error(errorText(e)),
  })

  const pickKind = (k: Kind) => {
    setKind(k)
    if (k === 'FEES') {
      setScope('OWING')
      if (!title || title === '') setTitle('School fees reminder')
      if (!message) setMessage(FEE_TEXT)
    } else {
      setScope('ALL')
      if (title === 'School fees reminder') setTitle('')
      if (message === FEE_TEXT) setMessage('')
    }
  }
  const toggle = (id: string) =>
    setGroups((g) => {
      const n = new Set(g)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="space-y-5 rounded-2xl border bg-card p-5">
        <div className="grid gap-2 sm:grid-cols-2">
          {(
            [
              ['FEES', CreditCard, 'Fee reminder', 'Lists what each child owes'],
              ['GENERAL', MessageSquareText, 'Message', 'Anything else: events, notices…'],
            ] as const
          ).map(([k, Icon, label, hint]) => (
            <button key={k} type="button" onClick={() => pickKind(k)} className={cn('flex items-start gap-3 rounded-xl border p-3 text-start transition-colors hover:bg-muted/40', kind === k && 'border-primary bg-primary/5')}>
              <Icon className={cn('mt-0.5 size-5', kind === k ? 'text-primary' : 'text-muted-foreground')} />
              <span>
                <span className="block text-sm font-medium">{label}</span>
                <span className="block text-xs text-muted-foreground">{hint}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-2">
          <Label>{tr('Send to')}</Label>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['OWING', 'Parents of students owing fees'],
                ['ALL', 'All parents'],
              ] as const
            ).map(([s, label]) => (
              <button key={s} type="button" onClick={() => setScope(s)} className={cn('rounded-full border px-3 py-1.5 text-xs', scope === s ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted')}>
                {label}
              </button>
            ))}
          </div>
          {groupList.length > 0 && (
            <>
              <p className="pt-1 text-xs text-muted-foreground">{tr('{{value}} (leave empty for everyone):', { value: options?.tertiary ? tr('Only these programmes') : tr('Only these classes') })}</p>
              <div className="flex flex-wrap gap-1.5">
                {groupList.map((g) => (
                  <button key={g.id} type="button" onClick={() => toggle(g.id)} className={cn('rounded-lg border px-2.5 py-1 text-xs', groups.has(g.id) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
                    {g.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="space-y-1.5">
          <Label>{tr('Title')}</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={kind === 'FEES' ? tr('School fees reminder') : tr('e.g. Inter-house sports on Friday')} />
        </div>
        <div className="space-y-1.5">
          <Label>{tr('Message')}</Label>
          <Textarea rows={5} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={3000} />
          {kind === 'FEES' && <p className="text-xs text-muted-foreground">{tr('Each parent’s message ends with their child(ren)’s name and amount owed.')}</p>}
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <label className="flex items-center gap-2">
            <Checkbox checked disabled />{' '}{tr('In the parent portal')}
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={byEmail} onCheckedChange={(v) => setByEmail(!!v)} />{' '}{tr('By email')}
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={alsoStudents} onCheckedChange={(v) => setAlsoStudents(!!v)} />{' '}{tr('Also notify the students')}
          </label>
        </div>
      </section>

      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <div className="rounded-2xl border bg-card p-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <Users className="size-4 text-primary" />{' '}{tr('Who it reaches')}
          </h3>
          {preview ? (
            <ul className="mt-2 space-y-1 text-sm">
              <li className="flex justify-between">
                <span className="text-muted-foreground">{tr('Students')}</span> <b>{preview.students}</b>
              </li>
              <li className="flex justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Bell className="size-3.5" />{' '}{tr('Parents in the app')}
                </span>
                <b>{preview.parentAccounts}</b>
              </li>
              <li className="flex justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Mail className="size-3.5" />{' '}{tr('Email addresses')}
                </span>
                <b>{byEmail ? preview.emails : 0}</b>
              </li>
              {kind === 'FEES' && (
                <li className="flex justify-between border-t pt-1">
                  <span className="text-muted-foreground">{tr('Total owed')}</span> <b>{naira(preview.owed)}</b>
                </li>
              )}
              {preview.noContact > 0 && <li className="pt-1 text-xs text-amber-700 dark:text-amber-300">{tr('{{noContact}} student{{value}} no parent account or guardian email, so they won’t be reached.', { noContact: preview.noContact, value: preview.noContact === 1 ? tr('has') : tr('s have') })}</li>}
            </ul>
          ) : (
            <Loader2 className="mx-auto mt-3 size-5 animate-spin text-primary" />
          )}
        </div>
        <Button
          className="w-full gap-1.5"
          disabled={send.isPending || !title.trim() || !message.trim() || !preview?.students}
          onClick={() =>
            void confirmDialog({ title: 'Send this reminder?', description: `It goes to the parents of ${preview?.students ?? 0} student${preview?.students === 1 ? '' : 's'}${byEmail ? ', in the app and by email' : ', in the app'}.`, confirmText: 'Send' }).then((ok) => {
              if (ok) send.mutate()
            })
          }
        >
          {send.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{' '}{tr('Send reminder')}
        </Button>

        {history && history.reminders.length > 0 && (
          <div className="rounded-2xl border bg-card p-4">
            <h3 className="text-sm font-semibold">{tr('Sent')}</h3>
            <ul className="mt-2 divide-y text-sm">
              {history.reminders.slice(0, 10).map((r) => (
                <li key={r.id} className="py-2">
                  <div className="font-medium">{r.title}</div>
                  <div className="text-xs text-muted-foreground">{r.audience}</div>
                  <div className="text-xs text-muted-foreground">
                    {tr('{{toLocaleDateString}} · {{students}} students · {{inApp}} in-app · {{emails}} emails · {{sentBy}}', { toLocaleDateString: new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), students: r.students, inApp: r.inApp, emails: r.emails, sentBy: r.sentBy })}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </aside>
    </div>
  )
}
