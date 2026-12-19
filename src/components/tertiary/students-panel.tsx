import { useEffect, useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import { ArrowUpCircle, Download, FileUp, Hash, Loader2, Pencil, Plus, Search, TrendingUp, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CustomSelect } from '@/components/ui/custom-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { alertDialog, confirmDialog } from '@/components/ui/confirm-dialog'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useStructure } from './api'
import type { Structure } from './api'
import { errorText, levelLabel, useKitAction, useKitQuery } from './kit/shared'
import type { Results } from './kit/shared'
import { ResultsView } from './kit/transcript'

import { tr } from '@/lib/i18n'

const B = '/school/tertiary' as const

type Status = 'ACTIVE' | 'SUSPENDED' | 'DEFERRED' | 'WITHDRAWN' | 'GRADUATED'
type EntryMode = 'UTME' | 'DIRECT_ENTRY' | 'TRANSFER' | 'OTHER'
interface Student {
  id: string
  studentId: string
  name: string
  email: string | null
  phone: string | null
  gender: string | null
  photo: string | null
  matricNumber: string
  signsInWithMatric: boolean
  programmeId: string
  programme: string
  department: string
  level: number
  levelName: string
  entryMode: EntryMode
  status: Status
  classOfDegree: string | null
  finalCgpa: number | null
}
interface StudentList {
  total: number
  page: number
  pages: number
  students: Array<Student>
}
interface Settings {
  matricFormat: string
  example: string
}

const STATUS_STYLE: Record<Status, string> = {
  ACTIVE: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  SUSPENDED: 'bg-destructive/10 text-destructive',
  DEFERRED: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  WITHDRAWN: 'bg-muted text-muted-foreground',
  GRADUATED: 'bg-primary/10 text-primary',
}
const ENTRY: Array<{ value: EntryMode; label: string }> = [
  { value: 'UTME', label: 'UTME' },
  { value: 'DIRECT_ENTRY', label: 'Direct entry' },
  { value: 'TRANSFER', label: 'Transfer' },
  { value: 'OTHER', label: 'Other' },
]
const programmesOf = (s: Structure | undefined) =>
  (s?.faculties ?? []).flatMap((f) => f.departments.flatMap((d) => d.programmes.map((p) => ({ id: p.id, label: `${p.award} ${p.name}`, levels: p.levels, levelNames: p.levelNames, code: p.code }))))

/** Students of a tertiary institution: programme, level and matric number. */
export function StudentsPanel() {
  const { data: structure } = useStructure()
  const programmes = useMemo(() => programmesOf(structure), [structure])
  const [programmeId, setProgrammeId] = useState('')
  const [level, setLevel] = useState('')
  const [status, setStatus] = useState('ACTIVE')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  useEffect(() => setPage(1), [programmeId, level, status, search])
  const { data, isLoading } = useKitQuery<StudentList>(B, '/students', { programmeId: programmeId || undefined, level: level || undefined, status: status || undefined, search: search.trim() || undefined, page: String(page) })
  const [editing, setEditing] = useState<Student | 'new' | null>(null)
  const [dialog, setDialog] = useState<'import' | 'format' | 'promote' | null>(null)
  const [results, setResults] = useState<Student | null>(null)
  const levels = [...new Set(programmes.flatMap((p) => p.levels))].sort((a, b) => a - b)

  if (structure && !programmes.length) return <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('Add your programmes on the Faculties & programmes tab first.')}</p>

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Name, email or matric no.')} className="ps-8" />
        </div>
        <CustomSelect fieldClassName="w-full sm:w-60" value={programmeId} onValueChange={setProgrammeId} items={[{ label: 'All programmes', value: '' }, ...programmes.map((p) => ({ label: p.label, value: p.id }))]} />
        <CustomSelect fieldClassName="w-[48%] sm:w-32" value={level} onValueChange={setLevel} items={[{ label: 'All levels', value: '' }, ...levels.map((l) => ({ label: `${l} Level`, value: String(l) }))]} />
        <CustomSelect
          fieldClassName="w-[48%] sm:w-36"
          value={status}
          onValueChange={setStatus}
          items={[{ label: 'Any status', value: '' }, ...(['ACTIVE', 'SUSPENDED', 'DEFERRED', 'WITHDRAWN', 'GRADUATED'] as const).map((s) => ({ label: s[0] + s.slice(1).toLowerCase(), value: s }))]}
        />
        <div className="ms-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('format')}>
            <Hash className="size-4" />{' '}{tr('Matric format')}
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('promote')}>
            <ArrowUpCircle className="size-4" />{' '}{tr('Move up a level')}
          </Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setDialog('import')}>
            <FileUp className="size-4" />{' '}{tr('Import')}
          </Button>
          <Button size="sm" className="gap-1.5" onClick={() => setEditing('new')}>
            <Plus className="size-4" />{' '}{tr('Add student')}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">{tr('Student')}</th>
                <th className="p-3 font-medium">{tr('Matric no.')}</th>
                <th className="p-3 font-medium">{tr('Programme')}</th>
                <th className="p-3 font-medium">{tr('Level')}</th>
                <th className="p-3 font-medium">{tr('Status')}</th>
                <th className="w-24 p-3" />
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center">
                    <Loader2 className="mx-auto size-6 animate-spin text-primary" />
                  </td>
                </tr>
              ) : !data?.students.length ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-sm text-muted-foreground">
                    <Users className="mx-auto mb-2 size-6" />{' '}{tr('No students here yet.')}
                  </td>
                </tr>
              ) : (
                data.students.map((s) => (
                  <tr key={s.id} className="border-t hover:bg-muted/30">
                    <td className="p-3">
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-muted-foreground">{s.email ?? s.phone ?? ''}</div>
                    </td>
                    <td className="whitespace-nowrap p-3 font-mono text-xs">{s.matricNumber}</td>
                    <td className="p-3 text-xs">
                      {s.programme}
                      <div className="text-muted-foreground">{s.department}</div>
                    </td>
                    <td className="p-3 text-xs">{s.levelName}</td>
                    <td className="p-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', STATUS_STYLE[s.status])}>{s.status[0] + s.status.slice(1).toLowerCase()}</span>
                      {s.classOfDegree && <div className="mt-0.5 text-[11px] text-muted-foreground">{s.classOfDegree}</div>}
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setResults(s)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={tr('Results of {{name}}', { name: s.name })} title={tr('Results & transcript')}>
                          <TrendingUp className="size-4" />
                        </button>
                        <button type="button" onClick={() => setEditing(s)} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={tr('Edit {{name}}', { name: s.name })}>
                          <Pencil className="size-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {data && data.total > 0 && (
          <div className="flex items-center justify-between border-t bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            <span>
              {tr('{{total}} student{{value}}', { total: data.total, value: data.total === 1 ? '' : 's' })}
            </span>
            {data.pages > 1 && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {tr('Previous')}
                </Button>
                {page} / {data.pages}
                <Button size="sm" variant="ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                  {tr('Next')}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {editing && <StudentDialog student={editing === 'new' ? null : editing} programmes={programmes} onClose={() => setEditing(null)} />}
      {dialog === 'format' && <FormatDialog onClose={() => setDialog(null)} />}
      {dialog === 'import' && <ImportDialog programmes={programmes} onClose={() => setDialog(null)} />}
      {dialog === 'promote' && <PromoteDialog onClose={() => setDialog(null)} />}
      {results && <ResultsDialog student={results} onClose={() => setResults(null)} />}
    </div>
  )
}

type Programmes = ReturnType<typeof programmesOf>

function StudentDialog({ student, programmes, onClose }: { student: Student | null; programmes: Programmes; onClose: () => void }) {
  const [form, setForm] = useState({
    fullname: student?.name ?? '',
    email: student?.email ?? '',
    phone: student?.phone ?? '',
    gender: student?.gender ?? '',
    programmeId: student?.programmeId ?? programmes.at(0)?.id ?? '',
    level: String(student?.level ?? programmes.at(0)?.levels.at(0) ?? 100),
    entryMode: student?.entryMode ?? 'UTME',
    status: student?.status ?? 'ACTIVE',
    matricNumber: student?.matricNumber ?? '',
  })
  const [auto, setAuto] = useState(!student)
  const { data: settings } = useKitQuery<Settings>(B, '/students/settings', undefined, !student)
  const programme = programmes.find((p) => p.id === form.programmeId)
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }))
  useEffect(() => {
    if (programme && !programme.levels.includes(Number(form.level))) setForm((f) => ({ ...f, level: String(programme.levels[0]) }))
  }, [programme, form.level])

  const save = useKitAction<object, { tempPassword?: string; student?: { matricNumber: string } }>(B, student ? 'patch' : 'post', () => `/students${student ? `/${student.id}` : ''}`, {
    success: student ? 'Student saved' : undefined,
    error: 'Could not save the student',
    onDone: (r) => {
      onClose()
      if (!student && r.tempPassword)
        void alertDialog({
          title: 'Student added',
          description: `Matric number: ${r.student?.matricNumber ?? ''}\nTemporary password: ${r.tempPassword}\n\nThey can sign in to the student portal with their matric number or email. Note the password now; it isn't shown again.`,
        })
    },
  })

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{student ? `Edit ${student.name}` : 'Add a student'}</DialogTitle>
          <DialogDescription>{tr('Each student gets a portal account. They sign in with their matric number or email.')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ ...form, level: Number(form.level), matricNumber: auto ? '' : form.matricNumber })
          }}
        >
          <div className="space-y-1.5">
            <Label>{tr('Full name')}</Label>
            <Input value={form.fullname} onChange={(e) => set('fullname', e.target.value)} placeholder={tr('Surname, first and middle names')} autoFocus />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{tr('Email')}</Label>
              <Input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{tr('Phone')}</Label>
              <Input value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CustomSelect label={tr('Gender')} value={form.gender} onValueChange={(v) => set('gender', v)} items={[{ label: '—', value: '' }, { label: 'Male', value: 'Male' }, { label: 'Female', value: 'Female' }]} />
            <CustomSelect label={tr('Mode of entry')} value={form.entryMode} onValueChange={(v) => set('entryMode', v)} items={ENTRY} />
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
            <CustomSelect label={tr('Programme')} value={form.programmeId} onValueChange={(v) => set('programmeId', v)} items={programmes.map((p) => ({ label: p.label, value: p.id }))} />
            <CustomSelect label={tr('Level')} value={form.level} onValueChange={(v) => set('level', v)} items={(programme?.levels ?? []).map((l) => ({ label: levelLabel(l, programme?.levelNames), value: String(l) }))} />
          </div>
          <div className="space-y-2 rounded-xl border p-3">
            <Label>{tr('Matric number')}</Label>
            {!student && (
              <div className="flex flex-wrap gap-2 text-sm">
                {(
                  [
                    [true, 'Generate it'],
                    [false, 'They already have one'],
                  ] as const
                ).map(([v, l]) => (
                  <button key={l} type="button" onClick={() => setAuto(v)} className={cn('rounded-lg border px-3 py-1.5 text-xs', auto === v ? 'border-primary bg-primary/5 font-medium' : 'text-muted-foreground hover:bg-muted')}>
                    {l}
                  </button>
                ))}
              </div>
            )}
            {auto ? (
              <p className="text-xs text-muted-foreground">
                {tr('Next number in your format ({{value}}), e.g.', { value: settings?.matricFormat ?? '…' })}{' '}<span className="font-mono">{settings?.example ?? '…'}</span>.
              </p>
            ) : (
              <Input value={form.matricNumber} onChange={(e) => set('matricNumber', e.target.value.toUpperCase())} placeholder={tr('e.g. CSC/2023/0142')} className="font-mono" />
            )}
          </div>
          {student && (
            <CustomSelect
              label={tr('Status')}
              value={form.status}
              onValueChange={(v) => set('status', v)}
              items={(['ACTIVE', 'SUSPENDED', 'DEFERRED', 'WITHDRAWN', 'GRADUATED'] as const).map((s) => ({ label: s[0] + s.slice(1).toLowerCase(), value: s }))}
            />
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              {tr('Cancel')}
            </Button>
            <Button type="submit" disabled={save.isPending} className="gap-1.5">
              {save.isPending && <Loader2 className="size-4 animate-spin" />} {student ? 'Save' : 'Add student'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FormatDialog({ onClose }: { onClose: () => void }) {
  const { data } = useKitQuery<Settings>(B, '/students/settings')
  const [format, setFormat] = useState<string | null>(null)
  const value = format ?? data?.matricFormat ?? ''
  const [preview, setPreview] = useState<{ problem: string | null; example: string | null } | null>(null)
  useEffect(() => {
    if (format === null) return
    const t = setTimeout(() => {
      api
        .post(`${B}/students/settings/preview`, { matricFormat: format })
        .then((r) => setPreview((r.data as { data: { problem: string | null; example: string | null } }).data))
        .catch(() => setPreview(null))
    }, 300)
    return () => clearTimeout(t)
  }, [format])
  const save = useKitAction<object>(B, 'put', () => '/students/settings', { success: 'Matric number format saved', onDone: onClose })
  const tokens = ['{FAC}', '{DEPT}', '{PROG}', '{YEAR}', '{YY}', '{SEQ4}']
  const example = format === null ? data?.example : preview?.example

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Matric number format')}</DialogTitle>
          <DialogDescription>{tr('Used when a new student doesn’t already have a matric number. Numbers you type in are never changed, and generated ones continue after the highest one in use.')}</DialogDescription>
        </DialogHeader>
        <Input value={value} onChange={(e) => setFormat(e.target.value.toUpperCase())} className="font-mono" />
        <div className="flex flex-wrap gap-1.5">
          {tokens.map((t) => (
            <button key={t} type="button" onClick={() => setFormat(value + t)} className="rounded-md border bg-muted/40 px-2 py-0.5 font-mono text-xs hover:bg-muted">
              {t}
            </button>
          ))}
        </div>
        <div className="space-y-1 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
          <p>
            <b className="font-mono">{'{FAC}'}</b>{' '}{tr('faculty code ·')}{' '}<b className="font-mono">{'{DEPT}'}</b>{' '}{tr('department code ·')}{' '}<b className="font-mono">{'{PROG}'}</b>{' '}{tr('programme code')}
          </p>
          <p>
            <b className="font-mono">{'{YEAR}'}</b>{' '}{tr('year of entry (2026) ·')}{' '}<b className="font-mono">{'{YY}'}</b> (26) · <b className="font-mono">{'{SEQ4}'}</b>{' '}{tr('running number with 4 digits (0001); also {SEQ}, {SEQ3}, {SEQ5}')}
          </p>
        </div>
        {preview?.problem ? (
          <p className="text-sm text-destructive">{preview.problem}</p>
        ) : (
          <p className="text-sm">
            {tr('Example:')}{' '}<span className="font-mono font-semibold">{example ?? '…'}</span>
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button disabled={format === null || !!preview?.problem || save.isPending} onClick={() => save.mutate({ matricFormat: value })}>
            {tr('Save format')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

const COLUMNS = ['fullname', 'email', 'phone', 'gender', 'programme', 'level', 'matricNumber', 'entryMode'] as const
type Row = Partial<Record<(typeof COLUMNS)[number], string>>

function ImportDialog({ programmes, onClose }: { programmes: Programmes; onClose: () => void }) {
  const [rows, setRows] = useState<Array<Row>>([])
  const [fileName, setFileName] = useState('')
  const [check, setCheck] = useState<{ ready: number; generated: number; problems: Array<{ row: number; message: string }> } | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Array<{ name: string; matricNumber: string; tempPassword: string }> | null>(null)

  const template = () => {
    const wb = XLSX.utils.book_new()
    const p = programmes.at(0)
    const sample = [
      { fullname: 'Adaeze Grace Okafor', email: 'adaeze@example.com', phone: '08012345678', gender: 'Female', programme: p ? p.code ?? p.label : 'B.Sc. Computer Science', level: p?.levels.at(0) ?? 100, matricNumber: '', entryMode: 'UTME' },
      { fullname: 'Musa Ibrahim Bello', email: '', phone: '', gender: 'Male', programme: p ? p.code ?? p.label : 'B.Sc. Computer Science', level: p?.levels.at(1) ?? 200, matricNumber: 'CSC/2024/0042', entryMode: 'DIRECT_ENTRY' },
    ]
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sample, { header: [...COLUMNS] }), 'Students')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(programmes.map((x) => ({ programme: x.label, code: x.code ?? '', levels: x.levels.join(', ') }))), 'Programmes')
    XLSX.writeFile(wb, 'student-import-template.xlsx')
  }

  const read = async (file: File) => {
    setFileName(file.name)
    setCheck(null)
    const wb = XLSX.read(await file.arrayBuffer())
    const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
    // Accept headers in any case/spacing ("Matric Number" → matricNumber).
    const norm = (k: string) => k.toLowerCase().replace(/[^a-z]/g, '')
    const map: Record<string, (typeof COLUMNS)[number]> = { name: 'fullname', fullname: 'fullname', email: 'email', phone: 'phone', gender: 'gender', programme: 'programme', program: 'programme', level: 'level', matric: 'matricNumber', matricno: 'matricNumber', matricnumber: 'matricNumber', entrymode: 'entryMode', modeofentry: 'entryMode' }
    const parsed = json
      .map((r) => {
        const out: Row = {}
        for (const [k, v] of Object.entries(r)) {
          const key = norm(k)
          if (key in map) out[map[key]] = String(v).trim()
        }
        return out
      })
      .filter((r) => Object.values(r).some(Boolean))
    setRows(parsed)
    if (parsed.length) await run(parsed, true)
  }

  const run = async (data: Array<Row>, dryRun: boolean) => {
    setBusy(true)
    try {
      const res = await api.post(`${B}/students/import`, { rows: data, dryRun })
      const d = (res.data as { data: { created: number; ready?: number; generated?: number; problems: Array<{ row: number; message: string }>; students?: Array<{ name: string; matricNumber: string; tempPassword: string }> } }).data
      if (dryRun || d.problems.length) setCheck({ ready: d.ready ?? 0, generated: d.generated ?? 0, problems: d.problems })
      else setDone(d.students ?? [])
    } catch (e) {
      setCheck({ ready: 0, generated: 0, problems: [{ row: 0, message: errorText(e, 'Could not read the file') }] })
    } finally {
      setBusy(false)
    }
  }

  const downloadPasswords = () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(done ?? []), 'Logins')
    XLSX.writeFile(wb, 'student-logins.xlsx')
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Import students')}</DialogTitle>
          <DialogDescription>{tr('From Excel or CSV. Leave the matric number empty to generate one; existing matric numbers are kept as they are.')}</DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="space-y-3">
            <p className="text-sm">
              <b>{done.length}</b>{' '}{tr('students added. Download their sign-in details now. The temporary passwords aren’t shown again.')}
            </p>
            <Button className="gap-1.5" onClick={downloadPasswords}>
              <Download className="size-4" />{' '}{tr('Download logins')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={template}>
              <Download className="size-4" />{' '}{tr('Download template')}
            </Button>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm hover:bg-muted/40">
              <FileUp className="size-6 text-muted-foreground" />
              {fileName || 'Choose an .xlsx or .csv file'}
              <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => e.target.files?.[0] && void read(e.target.files[0])} />
            </label>
            {busy && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />{' '}{tr('Checking…')}
              </p>
            )}
            {check && !busy && (
              <div className={cn('space-y-1 rounded-xl border p-3 text-xs', check.problems.length ? 'border-destructive/30 bg-destructive/5' : 'border-emerald-500/30 bg-emerald-500/5')}>
                {check.problems.length ? (
                  <>
                    <p className="font-medium text-destructive">{tr('Fix these rows and choose the file again:')}</p>
                    {check.problems.slice(0, 8).map((p) => (
                      <p key={`${p.row}-${p.message}`}>
                        {p.row ? `Row ${p.row}: ` : ''}
                        {p.message}
                      </p>
                    ))}
                    {check.problems.length > 8 && <p>{tr('…and {{value}} more', { value: check.problems.length - 8 })}</p>}
                  </>
                ) : (
                  <p>
                    {tr('{{ready}} students ready{{value}}.', { ready: check.ready, value: check.generated ? tr('; {{generated}} will get a generated matric number', { generated: check.generated }) : '' })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {done ? 'Close' : 'Cancel'}
          </Button>
          {!done && (
            <Button disabled={busy || !check || check.problems.length > 0 || !check.ready} onClick={() => void run(rows, false)}>
              {tr('Import {{value}}', { value: check?.ready || '' })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PromoteDialog({ onClose }: { onClose: () => void }) {
  const { data, isLoading } = useKitQuery<{ session: string | null; alreadyDone: boolean; moves: Array<{ programme: string; from: string; to: string | null; count: number }> }>(B, '/students/promote')
  const promote = useKitAction<object, { moved: number }>(B, 'post', () => '/students/promote', { success: (r) => `${r.moved} students moved up a level`, onDone: onClose })
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Move students up a level')}</DialogTitle>
          <DialogDescription>
            {tr('Do this once a session, after making the new session current. Active students move to the next level of their programme; final-year students stay until they graduate. Carry-overs follow them automatically.')}
          </DialogDescription>
        </DialogHeader>
        {isLoading || !data ? (
          <Loader2 className="mx-auto size-6 animate-spin text-primary" />
        ) : (
          <div className="max-h-72 divide-y overflow-y-auto rounded-xl border text-sm">
            {data.moves.map((m) => (
              <div key={`${m.programme}-${m.from}`} className="flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1 truncate">{m.programme}</span>
                <span className="text-xs text-muted-foreground">
                  {m.from} → {m.to ?? 'stays (final year)'}
                </span>
                <span className="w-10 text-end text-xs font-semibold tabular-nums">{m.count}</span>
              </div>
            ))}
            {!data.moves.length && <p className="p-6 text-center text-xs text-muted-foreground">{tr('No active students.')}</p>}
          </div>
        )}
        {data?.alreadyDone && <p className="text-sm text-amber-700 dark:text-amber-300">{tr('Students were already moved up in')}{' '}{data.session}{tr('. Make the new session current first.')}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button
            disabled={!data || data.alreadyDone || !data.moves.length || promote.isPending}
            onClick={() =>
              void confirmDialog({ title: `Move students up for ${data?.session ?? 'this session'}?`, confirmText: 'Move up' }).then((ok) => {
                if (ok) promote.mutate({})
              })
            }
          >
            {tr('Move up')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResultsDialog({ student, onClose }: { student: Student; onClose: () => void }) {
  const { data, isLoading } = useKitQuery<Results>(B, `/students/${student.id}/results`)
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{student.name}</DialogTitle>
          <DialogDescription>{tr('All approved results, including ones not released to the student yet.')}</DialogDescription>
        </DialogHeader>
        {isLoading || !data ? <Loader2 className="mx-auto size-6 animate-spin text-primary" /> : <ResultsView data={data} />}
      </DialogContent>
    </Dialog>
  )
}
