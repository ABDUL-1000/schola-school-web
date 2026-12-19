import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, ClipboardPaste, Loader2, Printer, Save, Send, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog, promptDialog } from '@/components/ui/confirm-dialog'
import { printA4 } from '@/lib/print-a4'
import { cn } from '@/lib/utils'
import { SHEET_STYLE, fmtDate, useKitAction, useKitQuery } from './shared'
import type { Base, Sheet } from './shared'

import { tr } from '@/lib/i18n'

type Edit = { ca: string; exam: string; absent: boolean }
const toStr = (n: number | null) => (n === null ? '' : String(n))

/** One course's scores for a semester: enter, submit, approve/return. */
export function ScoreSheet({ base, courseId, semesterId, onBack }: { base: Base; courseId: string; semesterId: string; onBack: () => void }) {
  const { data, isLoading } = useKitQuery<Sheet>(base, `/sheets/${courseId}/${semesterId}`)
  if (isLoading || !data)
    return (
      <div className="flex justify-center p-16">
        <Loader2 className="size-7 animate-spin text-primary" />
      </div>
    )
  return <SheetEditor key={`${data.sheet.id}-${data.sheet.status}`} base={base} data={data} onBack={onBack} />
}

function SheetEditor({ base, data, onBack }: { base: Base; data: Sheet; onBack: () => void }) {
  const path = `/sheets/${data.course.id}/${data.semester.id}`
  const initial = useMemo(() => Object.fromEntries(data.rows.map((r) => [r.studentId, { ca: toStr(r.ca), exam: toStr(r.exam), absent: r.absent }])), [data.rows])
  const [edits, setEdits] = useState<Record<string, Edit>>(initial)
  const [caMax, setCaMax] = useState(String(data.sheet.caMax))
  const examMax = 100 - (Number(caMax) || 0)
  const [paste, setPaste] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)
  const dirty = JSON.stringify(edits) !== JSON.stringify(initial) || Number(caMax) !== data.sheet.caMax
  const style = SHEET_STYLE[data.sheet.status]

  const save = useKitAction<object, { saved: number }>(base, 'put', () => path, { error: 'Could not save the scores' })
  const submit = useKitAction<object>(base, 'post', () => `${path}/submit`, { success: 'Scores submitted to the exam officer', error: 'Could not submit' })
  const decide = useKitAction<{ action: string; note?: string }>(base, 'post', () => `${path}/decide`, { success: 'Done' })

  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const grade = (e: Edit) => {
    if (e.absent) return { total: 0, ...band(0) }
    if (e.ca === '' && e.exam === '') return null
    const total = Math.round((Number(e.ca) || 0) + (Number(e.exam) || 0))
    return { total, ...band(total) }
  }
  const band = (t: number) => {
    const b = data.bands.find((x) => t >= x.min && t <= x.max) ?? data.bands[data.bands.length - 1]
    return { grade: b.grade, fail: b.point === 0 }
  }
  const invalid = (v: string, max: number) => v !== '' && (Number.isNaN(Number(v)) || Number(v) < 0 || Number(v) > max)
  const anyInvalid = data.rows.some((r) => invalid(edits[r.studentId].ca, Number(caMax) || 0) || invalid(edits[r.studentId].exam, examMax))
  const payload = () => ({
    caMax: Number(caMax),
    examMax,
    scores: data.rows.map((r) => ({ studentId: r.studentId, ca: edits[r.studentId].ca === '' ? null : Number(edits[r.studentId].ca), exam: edits[r.studentId].exam === '' ? null : Number(edits[r.studentId].exam), absent: edits[r.studentId].absent })),
  })
  const set = (id: string, patch: Partial<Edit>) => setEdits((e) => ({ ...e, [id]: { ...e[id], ...patch } }))

  const entered = data.rows.filter((r) => grade(edits[r.studentId])).length
  const dist: Record<string, number> = {}
  for (const r of data.rows) {
    const g = grade(edits[r.studentId])
    if (g) dist[g.grade] = (dist[g.grade] ?? 0) + 1
  }

  // Enter / arrow keys move between score cells like a spreadsheet.
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const [row, col] = (e.currentTarget.dataset.cell ?? '0:0').split(':').map(Number)
    const go = (r: number, c: number) => document.querySelector<HTMLInputElement>(`[data-cell="${r}:${c}"]`)?.focus()
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault()
      go(row + 1, col)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      go(row - 1, col)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start gap-3">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label={tr('Back')}>
          <ArrowLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              <span className="font-mono">{data.course.code}</span> {data.course.title}
            </h2>
            <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold', style.cls)}>{style.label}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            {tr('{{name}} · {{creditUnits}} units · {{value}}', { name: data.semester.name, creditUnits: data.course.creditUnits, value: data.lecturers.map((l) => `${l.name}${l.isCoordinator ? ' (coordinator)' : ''}`).join(', ') || tr('No lecturer allocated') })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => printA4(printRef.current, { title: `${data.course.code} ${data.semester.name} scores` })}>
            <Printer className="size-4" />{' '}{tr('Print')}
          </Button>
          {data.canEdit && (
            <>
              <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setPaste(true)}>
                <ClipboardPaste className="size-4" />{' '}{tr('Paste scores')}
              </Button>
              <Button size="sm" variant="outline" className="gap-1.5" disabled={!dirty || anyInvalid || save.isPending} onClick={() => save.mutate(payload(), { onSuccess: () => undefined })}>
                {save.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{' '}{tr('Save')}
              </Button>
            </>
          )}
          {data.canSubmit && (
            <Button
              size="sm"
              className="gap-1.5"
              disabled={anyInvalid || submit.isPending || save.isPending}
              onClick={() =>
                void confirmDialog({ title: 'Submit these scores?', description: 'The exam officer will check and approve them. You can’t change them after submitting unless they’re returned.', confirmText: 'Submit' }).then(async (ok) => {
                  if (!ok) return
                  if (dirty) await save.mutateAsync(payload())
                  submit.mutate({})
                })
              }
            >
              <Send className="size-4" />{' '}{tr('Submit')}
            </Button>
          )}
          {data.canApprove && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5"
                onClick={() =>
                  void promptDialog({ title: 'Return to the lecturer', description: 'Say what needs to change.', fields: [{ label: 'Note' }], confirmText: 'Return' }).then((v) => {
                    if (v?.[0]?.trim()) decide.mutate({ action: 'return', note: v[0].trim() })
                  })
                }
              >
                <Undo2 className="size-4" />{' '}{tr('Return')}
              </Button>
              <Button size="sm" className="gap-1.5" disabled={decide.isPending} onClick={() => decide.mutate({ action: 'approve' })}>
                <CheckCircle2 className="size-4" />{' '}{tr('Approve')}
              </Button>
            </>
          )}
          {data.canReopen && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() =>
                void promptDialog({ title: 'Reopen approved results?', description: 'They go back to the lecturer for correction. Students already see released results until they’re approved again.', fields: [{ label: 'Reason' }], confirmText: 'Reopen' }).then((v) => {
                  if (v?.[0]?.trim()) decide.mutate({ action: 'return', note: v[0].trim() })
                })
              }
            >
              <Undo2 className="size-4" />{' '}{tr('Reopen')}
            </Button>
          )}
        </div>
      </div>

      {data.sheet.status === 'DRAFT' && data.sheet.returnNote && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
          <b>{tr('Returned by the exam officer:')}</b> {data.sheet.returnNote}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card px-4 py-3 text-sm">
        <label className="flex items-center gap-2">
          {tr('CA out of')}
          <Input type="number" min={0} max={100} className="h-8 w-16" value={caMax} disabled={!data.canEdit} onChange={(e) => setCaMax(e.target.value)} />
        </label>
        <span className="text-muted-foreground">{tr('Exam out of {{examMax}}', { examMax: examMax })}</span>
        <span className="ms-auto text-xs text-muted-foreground">
          {tr('{{entered}}/{{length}} entered', { entered: entered, length: data.rows.length })}
          {Object.keys(dist).length > 0 && ' · '}
          {Object.entries(dist)
            .sort()
            .map(([g, n]) => `${g}: ${n}`)
            .join('  ')}
        </span>
      </div>

      {!data.rows.length ? (
        <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{tr('No students yet. Students appear here once their course registration is approved.')}</p>
      ) : (
        <div ref={printRef} className="overflow-hidden rounded-2xl border bg-card">
          <div className="hidden border-b p-3 text-center print:block">
            <div className="font-bold uppercase">
              {data.course.code} {data.course.title}
            </div>
            <div className="text-xs">
              {data.semester.name} · {style.label}
              {data.sheet.approvedBy ? ` by ${data.sheet.approvedBy}, ${fmtDate(data.sheet.approvedAt)}` : ''}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/50 text-start text-xs text-muted-foreground">
                <tr>
                  <th className="w-10 p-2.5 font-medium">#</th>
                  <th className="p-2.5 font-medium">{tr('Matric no.')}</th>
                  <th className="p-2.5 font-medium">{tr('Name')}</th>
                  <th className="w-24 p-2.5 font-medium">{tr('CA /{{caMax}}', { caMax: caMax })}</th>
                  <th className="w-24 p-2.5 font-medium">{tr('Exam /{{examMax}}', { examMax: examMax })}</th>
                  <th className="w-16 p-2.5 text-center font-medium">{tr('Absent')}</th>
                  <th className="w-16 p-2.5 text-center font-medium">{tr('Total')}</th>
                  <th className="w-16 p-2.5 text-center font-medium">{tr('Grade')}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r, i) => {
                  const e = edits[r.studentId]
                  const g = grade(e)
                  return (
                    <tr key={r.studentId} className="border-t">
                      <td className="p-2.5 text-xs text-muted-foreground">{i + 1}</td>
                      <td className="whitespace-nowrap p-2.5 font-mono text-xs">{r.matricNumber}</td>
                      <td className="p-2.5">
                        {r.name}
                        {r.isCarryover && <span className="ms-1.5 rounded bg-amber-500/15 px-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">carry-over</span>}
                      </td>
                      <td className="p-1.5">
                        <Input
                          data-cell={`${i}:0`}
                          inputMode="decimal"
                          className={cn('h-8', invalid(e.ca, Number(caMax) || 0) && 'border-destructive')}
                          value={e.ca}
                          disabled={!data.canEdit || e.absent}
                          onKeyDown={onKey}
                          onChange={(x) => set(r.studentId, { ca: x.target.value.trim() })}
                          aria-label={tr('CA for {{name}}', { name: r.name })}
                        />
                      </td>
                      <td className="p-1.5">
                        <Input
                          data-cell={`${i}:1`}
                          inputMode="decimal"
                          className={cn('h-8', invalid(e.exam, examMax) && 'border-destructive')}
                          value={e.exam}
                          disabled={!data.canEdit || e.absent}
                          onKeyDown={onKey}
                          onChange={(x) => set(r.studentId, { exam: x.target.value.trim() })}
                          aria-label={tr('Exam for {{name}}', { name: r.name })}
                        />
                      </td>
                      <td className="p-2.5 text-center">
                        <input type="checkbox" className="accent-primary" checked={e.absent} disabled={!data.canEdit} onChange={(x) => set(r.studentId, { absent: x.target.checked })} aria-label={tr('{{name}} absent', { name: r.name })} />
                      </td>
                      <td className="p-2.5 text-center font-semibold tabular-nums">{g?.total ?? '—'}</td>
                      <td className={cn('p-2.5 text-center font-semibold', g?.fail && 'text-destructive')}>{g?.grade ?? '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {paste && (
        <PasteDialog
          rows={data.rows}
          onClose={() => setPaste(false)}
          onApply={(found) => {
            setEdits((cur) => {
              const next = { ...cur }
              for (const [id, v] of Object.entries(found)) next[id] = { ...next[id], ...v, absent: false }
              return next
            })
            setPaste(false)
          }}
        />
      )}
    </div>
  )
}

/** Paste "matric  CA  exam" lines copied from a spreadsheet. */
function PasteDialog({ rows, onClose, onApply }: { rows: Sheet['rows']; onClose: () => void; onApply: (v: Record<string, { ca: string; exam: string }>) => void }) {
  const [text, setText] = useState('')
  const byMatric = new Map(rows.map((r) => [r.matricNumber.toUpperCase(), r.studentId]))
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  const parsed = lines.map((l) => {
    const cells = l.split(/\t|,|;|\s{2,}/).map((c) => c.trim()).filter(Boolean)
    const nums = cells.filter((c) => /^\d+(\.\d+)?$/.test(c))
    const matric = cells.find((c) => byMatric.has(c.toUpperCase()))
    return { line: l, id: matric ? byMatric.get(matric.toUpperCase()) : undefined, ca: nums.at(-2) ?? '', exam: nums.at(-1) ?? '' }
  })
  const good = parsed.filter((p) => p.id && p.exam !== '')
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Paste scores')}</DialogTitle>
          <DialogDescription>{tr('Copy three columns from your spreadsheet (matric number, CA, exam) and paste them here.')}</DialogDescription>
        </DialogHeader>
        <Textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr('CSC/2026/0001 24 51 CSC/2026/0002 18 40')} className="font-mono text-xs" autoFocus />
        {lines.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {tr('{{length}} of {{length2}} lines matched a student on this sheet.', { length: good.length, length2: lines.length })}
            {parsed.some((p) => !p.id) && tr('Not found: {{join}}', { join: parsed.filter((p) => !p.id).slice(0, 3).map((p) => p.line.split(/\s|\t|,/)[0]).join(', ') })}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tr('Cancel')}
          </Button>
          <Button disabled={!good.length} onClick={() => onApply(Object.fromEntries(good.map((g) => [g.id!, { ca: g.ca, exam: g.exam }])))}>
            {tr('Fill {{value}} scores', { value: good.length || '' })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
