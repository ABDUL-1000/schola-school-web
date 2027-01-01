import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, RotateCcw, UserX, CalendarClock, X } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

import { tr } from '@/lib/i18n'
import { confirmDialog } from '@/components/ui/confirm-dialog'

type Status = 'ABSENT' | 'WRITING' | 'WROTE'
interface SittingRow {
  studentId: string
  fullname: string
  regNumber: string | null
  status: Status
  score: number | null
  submittedAt: string | null
  offline: boolean
  makeup: {
    kind: 'MAKEUP' | 'RETAKE'
    reason: string | null
    previousScore: number | null
    grantedBy: string | null
    at: string
  } | null
}
interface Sitting {
  exam: { id: string; title: string; status: string; className: string; totalScore: number | null }
  summary: { students: number; wrote: number; writing: number; absent: number; makeups: number }
  students: Array<SittingRow>
}

const errMsg = (e: any) => e?.response?.data?.message || e?.message || 'Something went wrong'

/**
 * Who sat the exam: wrote, writing or absent. Absent students can be given a make-up
 * (even after the exam is closed); students who wrote can be given a retake with a reason.
 * `base` is the exam's API path, e.g. `/staff/exam/<id>` or `/school/exam/<id>`.
 */
export function ExamSittingPanel({ base }: { base: string }) {
  const qc = useQueryClient()
  const key = ['exam-sitting', base]
  const { data, isLoading, isError, error } = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get(`${base}/sitting`)).data.data as Sitting,
  })
  const [filter, setFilter] = useState<'ALL' | Status>('ALL')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [reason, setReason] = useState('')
  const [search, setSearch] = useState('')

  const allow = useMutation({
    mutationFn: async (body: { kind: 'MAKEUP' | 'RETAKE'; studentIds: Array<string>; reason?: string }) =>
      (await api.post(`${base}/makeups`, body)).data.data as Sitting,
    onSuccess: (next, body) => {
      qc.setQueryData(key, next)
      setPicked(new Set())
      setReason('')
      toast.success(body.kind === 'RETAKE' ? tr('Retake allowed') : tr('Make-up allowed'), {
        description: 'They can now write it online or at the Exam Centre (download the exams again there).',
      })
    },
    onError: (e) => toast.error(errMsg(e)),
  })
  const cancel = useMutation({
    mutationFn: async (studentId: string) => (await api.delete(`${base}/makeups/${studentId}`)).data.data as Sitting,
    onSuccess: (next) => {
      qc.setQueryData(key, next)
      toast.success(tr('Make-up cancelled'))
    },
    onError: (e) => toast.error(errMsg(e)),
  })

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data?.students ?? []).filter(
      (r) =>
        (filter === 'ALL' || r.status === filter) &&
        (!q || r.fullname.toLowerCase().includes(q) || (r.regNumber ?? '').toLowerCase().includes(q)),
    )
  }, [data, filter, search])

  if (isLoading)
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  if (isError || !data) return <p className="py-6 text-sm text-destructive">{errMsg(error)}</p>

  const pickedRows = data.students.filter((r) => picked.has(r.studentId))
  const pickedAbsent = pickedRows.filter((r) => r.status === 'ABSENT' && !r.makeup)
  const pickedWrote = pickedRows.filter((r) => r.status === 'WROTE')
  const notLive = data.exam.status === 'DRAFT' || data.exam.status === 'ARCHIVED'
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const card = (label: string, value: number, f: 'ALL' | Status, tone: string) => (
    <button
      type="button"
      onClick={() => setFilter(f)}
      className={cn('rounded-lg border p-3 text-start transition-colors', filter === f ? 'border-primary bg-primary/5' : 'hover:bg-muted/50')}
    >
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-2xl font-bold', tone)}>{value}</p>
    </button>
  )

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {card('Students', data.summary.students, 'ALL', '')}
        {card('Wrote', data.summary.wrote, 'WROTE', 'text-emerald-600')}
        {card('Writing now', data.summary.writing, 'WRITING', 'text-amber-600')}
        {card('Absent', data.summary.absent, 'ABSENT', 'text-destructive')}
      </div>

      {notLive ? (
        <p className="rounded-lg border bg-muted/40 p-3 text-sm text-muted-foreground">{tr('Publish the exam to give make-ups or retakes.')}</p>
      ) : (
        <div className="space-y-2 rounded-lg border p-3">
          <p className="text-sm text-muted-foreground">
            {tr('Tick students below.')}{' '}<b>{tr('Make-up')}</b>{tr(': for students who missed the exam. It works even after the exam is closed.')}
            <b>{tr('Retake')}</b>{tr(': for students who wrote it. Their score is set aside (kept on record) and they write it again.')}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Button
              size="sm"
              disabled={!pickedAbsent.length || allow.isPending}
              onClick={() => allow.mutate({ kind: 'MAKEUP', studentIds: pickedAbsent.map((r) => r.studentId) })}
            >
              <CalendarClock className="me-1.5 h-4 w-4" />
              {tr('Allow make-up ({{length}})', { length: pickedAbsent.length })}
            </Button>
            <Input
              className="h-9 sm:max-w-xs"
              placeholder={tr('Reason for retake (required)')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={!pickedWrote.length || !reason.trim() || allow.isPending}
              onClick={() => {
                if (!window.confirm(`Set aside ${pickedWrote.length} score(s) and let them write again?`)) return
                allow.mutate({ kind: 'RETAKE', studentIds: pickedWrote.map((r) => r.studentId), reason: reason.trim() })
              }}
            >
              <RotateCcw className="me-1.5 h-4 w-4" />
              {tr('Allow retake ({{length}})', { length: pickedWrote.length })}
            </Button>
            {allow.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
          </div>
        </div>
      )}

      <Input className="h-9 max-w-xs" placeholder={tr('Search name or reg number')} value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className="divide-y rounded-lg border">
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{tr('No students here.')}</p>}
        {rows.map((r) => {
          const canPick = !notLive && ((r.status === 'ABSENT' && !r.makeup) || r.status === 'WROTE')
          return (
            <div key={r.studentId} className="flex flex-wrap items-center gap-3 p-3 text-sm">
              <Checkbox checked={picked.has(r.studentId)} disabled={!canPick} onCheckedChange={() => toggle(r.studentId)} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.fullname}</p>
                <p className="text-xs text-muted-foreground">
                  {r.regNumber || '—'}
                  {r.makeup?.kind === 'RETAKE' && r.makeup.previousScore != null && tr('· Earlier score {{previousScore}}', { previousScore: r.makeup.previousScore })}
                  {r.makeup?.reason && ` · ${r.makeup.reason}`}
                  {r.makeup?.grantedBy && tr('· by {{grantedBy}}', { grantedBy: r.makeup.grantedBy })}
                </p>
              </div>
              {r.makeup && r.status !== 'WROTE' && (
                <Badge variant="outline" className="border-sky-500/50 text-sky-700">
                  {r.makeup.kind === 'RETAKE' ? 'Retake allowed' : 'Make-up allowed'}
                </Badge>
              )}
              {r.status === 'WROTE' && (
                <Badge variant="outline" className="border-emerald-500/50 text-emerald-700">
                  {tr('Wrote{{value}}{{value2}}', { value: r.score != null ? ` · ${r.score}${data.exam.totalScore ? `/${data.exam.totalScore}` : ''}` : '', value2: r.offline ? tr('· Centre') : '' })}
                </Badge>
              )}
              {r.status === 'WRITING' && <Badge variant="outline" className="border-amber-500/50 text-amber-700">{tr('Writing now')}</Badge>}
              {r.status === 'ABSENT' && !r.makeup && (
                <Badge variant="outline" className="border-destructive/50 text-destructive">
                  <UserX className="me-1 h-3 w-3" />
                  {tr('Absent')}
                </Badge>
              )}
              {r.makeup?.kind === 'MAKEUP' && r.status === 'ABSENT' && !notLive && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-xs"
                  disabled={cancel.isPending}
                  onClick={async () => {
                    if (await confirmDialog({ title: tr('Cancel this make-up?'), description: tr('The student will no longer be able to write the exam.'), confirmText: tr('Cancel make-up'), cancelText: tr('Keep it'), danger: true }))
                      cancel.mutate(r.studentId)
                  }}
                >
                  <X className="me-1 h-3 w-3" />
                  {tr('Cancel')}
                </Button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
