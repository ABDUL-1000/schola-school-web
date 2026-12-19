import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Copy, Download, GraduationCap, Loader2, Plus, Search, Trash2, UserPlus } from 'lucide-react'
import { api } from '@/lib/api'
import { CardTable } from '@/lib/card-table'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/alumni')({
  component: AlumniPage,
})

interface AlumniResponse {
  sessions: Array<{ id: string; name: string }>
  alumni: Array<{ id: string; fullname: string; regNumber: string | null; graduatedAt: string | null; finalClass: string | null; session: string | null; addedByHand?: boolean }>
}
interface Added {
  id: string
  fullname: string
  regNumber: string
  email: string | null
  password: string
}

/** Students who graduated, by the session they finished. */
function AlumniPage() {
  const [sessionId, setSessionId] = useState('')
  const [search, setSearch] = useState('')
  const [adding, setAdding] = useState(false)
  const q = search.trim()
  const { data, isLoading } = useQuery({
    queryKey: ['alumni', sessionId, q],
    queryFn: async () =>
      (await api.get('/school/alumni', { params: { sessionId: sessionId || undefined, search: q.length >= 2 ? q : undefined } })).data?.data as AlumniResponse,
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr('Alumni')}</h1>
          <p className="text-sm text-muted-foreground">{tr('Students who graduated. They can still sign in to see their past results (read-only).')}</p>
        </div>
        <Button className="gap-1.5 self-start" onClick={() => setAdding(true)}>
          <UserPlus className="size-4" />{' '}{tr('Add alumni')}
        </Button>
      </div>
      {adding && <AddAlumniDialog onClose={() => setAdding(false)} />}

      <div className="flex flex-col gap-2 sm:flex-row">
        <select
          className="h-9 rounded-md border border-input bg-background px-2 text-sm sm:w-56"
          value={sessionId}
          onChange={(e) => setSessionId(e.target.value)}
          aria-label={tr('Graduation year')}
        >
          <option value="">{tr('All years')}</option>
          {(data?.sessions || []).map((s) => (
            <option key={s.id} value={s.id}>
              {tr('Class of {{name}}', { name: s.name })}
            </option>
          ))}
        </select>
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="ps-8" placeholder={tr('Search name or reg. number')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      ) : !data?.alumni.length ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-14 text-center text-sm text-muted-foreground">
          <GraduationCap className="size-8 text-muted-foreground/40" />
          {q || sessionId ? 'No graduates match.' : 'No graduates yet. Students in your final classes move here at promotion, or add past graduates with Add alumni.'}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <CardTable className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-start font-medium">{tr('Name')}</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Reg. number')}</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Final class')}</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Session')}</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Graduated')}</th>
              </tr>
            </thead>
            <tbody>
              {data.alumni.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="px-4 py-2 font-medium">{a.fullname}</td>
                  <td className="px-4 py-2 font-mono text-xs">{a.regNumber || '—'}</td>
                  <td className="px-4 py-2">{a.finalClass || '—'}</td>
                  <td className="px-4 py-2">{a.session || '—'}</td>
                  <td className="px-4 py-2">{a.graduatedAt ? format(new Date(a.graduatedAt), 'd MMM yyyy') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </CardTable>
        </div>
      )}
    </div>
  )
}

type Row = { firstName: string; lastName: string; email: string; graduationYear: string }
const blank = (): Row => ({ firstName: '', lastName: '', email: '', graduationYear: '' })

/** Add people who graduated before the school used Schola. Each gets a reg number and a password. */
function AddAlumniDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient()
  const [rows, setRows] = useState<Array<Row>>([blank(), blank(), blank()])
  const [added, setAdded] = useState<Array<Added> | null>(null)
  const filled = rows.filter((r) => r.firstName.trim() || r.lastName.trim() || r.email.trim())
  const save = useMutation({
    mutationFn: async () =>
      (await api.post('/school/alumni', { alumni: filled.map((r) => ({ ...r, graduationYear: r.graduationYear.trim() || undefined, email: r.email.trim() || undefined })) })).data as {
        message: string
        data: { alumni: Array<Added> }
      },
    onSuccess: (r) => {
      toast.success(r.message)
      setAdded(r.data.alumni)
      void qc.invalidateQueries({ queryKey: ['alumni'] })
    },
    onError: (e: Error) => toast.error(e.message || tr('Could not add alumni')),
  })
  const set = (i: number, k: keyof Row, v: string) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  const thisYear = new Date().getFullYear()

  const csv = () => {
    const lines = [['Name', 'Reg. number', 'Email', 'Password'], ...(added || []).map((a) => [a.fullname, a.regNumber, a.email || '', a.password])]
    const blob = new Blob([lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'alumni-sign-in-details.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (added)
    return (
      <ResponsiveDialog
        open
        onOpenChange={(o) => !o && onClose()}
        title={tr('Alumni added')}
        description={tr('Those with an email get these details by email. Share the rest yourself; this is the only time the passwords are shown here.')}
        className="sm:max-w-2xl"
        footer={
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" className="gap-1.5" onClick={csv}>
              <Download className="size-4" />{' '}{tr('Download list')}
            </Button>
            <Button onClick={onClose}>{tr('Done')}</Button>
          </div>
        }
      >
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{tr('Name')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Reg. number')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Password')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Email')}</th>
              </tr>
            </thead>
            <tbody>
              {added.map((a) => (
                <tr key={a.id} className="border-t">
                  <td className="px-3 py-2 font-medium">{a.fullname}</td>
                  <td className="px-3 py-2 font-mono text-xs">{a.regNumber}</td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-mono text-xs hover:text-primary"
                      onClick={() => void navigator.clipboard.writeText(`Reg. number: ${a.regNumber}\nPassword: ${a.password}`).then(() => toast.success(tr('Copied')))}
                    >
                      {a.password} <Copy className="size-3" />
                    </button>
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{a.email ? 'Emailed' : 'No email'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ResponsiveDialog>
    )

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !save.isPending && onClose()}
      title={tr('Add alumni')}
      description={tr('For people who graduated before you used Schola. Each gets a reg number and can sign in to the student portal (read-only). Add an email and we\'ll send them their sign-in details.')}
      className="sm:max-w-3xl"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={save.isPending}>
            {tr('Cancel')}
          </Button>
          <Button onClick={() => save.mutate()} disabled={!filled.length || save.isPending} className="gap-1.5">
            {save.isPending && <Loader2 className="size-4 animate-spin" />}{' '}{tr('Add {{value}} {{value2}}', { value: filled.length || '', value2: filled.length === 1 ? 'person' : 'people' })}
          </Button>
        </div>
      }
    >
      <div className="space-y-2">
        <div className="hidden grid-cols-[1fr_1fr_1.4fr_90px_32px] gap-2 px-1 text-xs font-medium text-muted-foreground sm:grid">
          <span>{tr('First name')}</span>
          <span>{tr('Last name')}</span>
          <span>{tr('Email (optional)')}</span>
          <span>{tr('Year left')}</span>
          <span />
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-2 gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_1fr_1.4fr_90px_32px] sm:border-0 sm:p-0">
            <Input placeholder={tr('First name')} value={r.firstName} onChange={(e) => set(i, 'firstName', e.target.value)} aria-label={tr('Row {{value}} first name', { value: i + 1 })} />
            <Input placeholder={tr('Last name')} value={r.lastName} onChange={(e) => set(i, 'lastName', e.target.value)} aria-label={tr('Row {{value}} last name', { value: i + 1 })} />
            <Input className="col-span-2 sm:col-span-1" type="email" placeholder={tr('Email (optional)')} value={r.email} onChange={(e) => set(i, 'email', e.target.value)} aria-label={tr('Row {{value}} email', { value: i + 1 })} />
            <Input inputMode="numeric" maxLength={4} placeholder={String(thisYear - 5)} value={r.graduationYear} onChange={(e) => set(i, 'graduationYear', e.target.value.replace(/\D/g, ''))} aria-label={tr('Row {{value}} year they left', { value: i + 1 })} />
            <Button type="button" variant="ghost" size="icon" className="size-9" disabled={rows.length === 1} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} aria-label={tr('Remove row')}>
              <Trash2 className="size-4" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setRows((rs) => [...rs, blank()])} disabled={rows.length >= 200}>
          <Plus className="size-4" />{' '}{tr('Add another')}
        </Button>
      </div>
    </ResponsiveDialog>
  )
}
