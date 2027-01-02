import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, FileText, Loader2, Printer, Search, Send, Sparkles, UserRound, Users } from 'lucide-react'
import { api } from '@/lib/api'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { CardTable } from '@/lib/card-table'
import { printA4 } from '@/lib/print-a4'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NigerianReportSheet } from '@/components/grading/nigerian-report-sheet'
import { ResultsLockControls } from '@/components/grading/results-lock-controls'
import { ClassSubjectsSheet } from '@/components/curriculum/class-subjects-sheet'
import {
  useClassBroadsheetQuery,
  useGenerateReportSheetsMutation,
  usePublishReportSheetsMutation,
  useSingleReportSheetQuery,
} from '@/hooks/queries/grading.queries'
import { TermSelect } from '@/components/pickers'
import { FeesPanel, QuestionsPanel } from '@/components/class-overview/class-overview-panels'
import { ClassDepartmentsPanel } from '@/components/class-overview/class-departments-panel'
import { parseClassName } from '@/lib/class-names'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/classes/$classId')({
  validateSearch: (s: Record<string, unknown>): { tab?: 'students' | 'subjects' | 'report' | 'questions' | 'fees' | 'departments' } =>
    s.tab === 'subjects' || s.tab === 'report' || s.tab === 'questions' || s.tab === 'fees' || s.tab === 'departments' ? { tab: s.tab } : {},
  component: ClassPage,
})

interface ClassDetail {
  id: string
  name: string
  level: string | null
  branch?: { name: string }
  students: Array<{ id: string; fullname: string; regNumber: string | null; gender: string | null; profileImage: string | null; status: string }>
  classLeads: Array<{ staff: { id: string; fullname: string; email: string | null; phone: string | null } }>
  subjectAssignments: Array<{ id: string; teacher: { id: string; fullname: string } | null; subject: { id: string; name: string } }>
}

/** Everything about one class: students, subjects & teachers, form master, report sheet and report cards. */
function ClassPage() {
  const { classId } = Route.useParams()
  const { tab = 'students' } = Route.useSearch()
  const navigate = useNavigate()
  const { data: cls, isLoading, refetch } = useQuery({
    queryKey: ['classes', 'detail', classId],
    queryFn: async () => (await api.get(`/school/class/${classId}`)).data?.data as ClassDetail,
  })
  const { data: sessions = [] } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => ((await api.get('/school/academic/sessions')).data?.data || []) as Array<any>,
  })
  const terms: Array<{ id: string; name: string; sessionName: string; isCurrent: boolean }> = sessions.flatMap((s: any) =>
    (s.terms || []).map((t: any) => ({ id: t.id, name: t.name, sessionName: s.name, isCurrent: !!t.isCurrent })),
  )
  // Departments (Science, Arts…) are for senior classes.
  const senior = !!cls && parseClassName(cls.name, cls.level)?.stage === 'SSS'
  const [termId, setTermId] = useState('')
  useEffect(() => {
    if (!termId && terms.length) setTermId((terms.find((t) => t.isCurrent) || terms[0]).id)
  }, [terms.length])

  const [subjectsOpen, setSubjectsOpen] = useState(false)
  const [cardFor, setCardFor] = useState<string | null>(null)

  // Distinct subjects (older data may list a subject twice).
  const subjects = useMemo(() => {
    const seen = new Map<string, ClassDetail['subjectAssignments'][number]>()
    for (const sa of cls?.subjectAssignments || []) {
      const cur = seen.get(sa.subject.id)
      if (!cur || (!cur.teacher && sa.teacher)) seen.set(sa.subject.id, sa)
    }
    return [...seen.values()].sort((a, b) => a.subject.name.localeCompare(b.subject.name))
  }, [cls])

  if (isLoading || !cls) return <Loader2 className="mx-auto mt-16 size-6 animate-spin text-primary" />
  const formMaster = cls.classLeads.at(0)?.staff
  const setTab = (t: string) => navigate({ to: '/dashboard/classes/$classId', params: { classId }, search: t === 'students' ? {} : { tab: t as any }, replace: true })

  return (
    // min-w-0 keeps wide tables scrolling inside their box instead of widening the page.
    <div className="min-w-0 max-w-full space-y-6">
      <div>
        <Link to="/dashboard/classes" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" />{' '}{tr('Classes')}
        </Link>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{cls.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {cls.level && <Badge variant="secondary">{cls.level}</Badge>}
              {cls.branch?.name && <span>{cls.branch.name}</span>}
            </div>
          </div>
          <TermSelect className="sm:w-64" value={termId} onChange={setTermId} />
        </div>
      </div>

      {/* At a glance */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Stat icon={<Users className="size-4" />} label={tr('Students')} value={String(cls.students.length)} />
        <Stat icon={<BookOpen className="size-4" />} label={tr('Subjects')} value={String(subjects.length)} hint={tr('{{value}} without a teacher', { value: subjects.filter((s) => !s.teacher).length || tr('No') })} />
        <Stat
          icon={<UserRound className="size-4" />}
          label={tr('Form master')}
          value={formMaster?.fullname || 'Not assigned'}
          hint={formMaster ? formMaster.phone || formMaster.email || undefined : tr('Assign one from the Classes list')}
        />
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="students">{tr('Students & report cards')}</TabsTrigger>
          <TabsTrigger value="subjects">{tr('Subjects & teachers')}</TabsTrigger>
          <TabsTrigger value="report">{tr('Class report sheet')}</TabsTrigger>
          <TabsTrigger value="questions">{tr('Question papers')}</TabsTrigger>
          <TabsTrigger value="fees">{tr('School fees')}</TabsTrigger>
          {senior && <TabsTrigger value="departments">{tr('Departments')}</TabsTrigger>}
        </TabsList>

        <TabsContent value="students" className="pt-4">
          <StudentsTab cls={cls} onCard={setCardFor} />
        </TabsContent>

        <TabsContent value="subjects" className="space-y-3 pt-4">
          <div className="flex justify-end">
            <Button onClick={() => setSubjectsOpen(true)} className="gap-2">
              <BookOpen className="size-4" />{' '}{tr('Edit subjects & teachers')}
            </Button>
          </div>
          {subjects.length === 0 ? (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{tr('No subjects yet. Use “Edit subjects & teachers”.')}</p>
          ) : (
            <ul className="divide-y rounded-xl border">
              {subjects.map((sa) => (
                <li key={sa.subject.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="font-medium">{sa.subject.name}</span>
                  <span className={cn(!sa.teacher && 'text-amber-700 dark:text-amber-300')}>{sa.teacher?.fullname || 'No teacher yet'}</span>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="report" className="pt-4">
          {termId ? <ReportSheetTab classId={classId} termId={termId} onCard={setCardFor} /> : <p className="text-sm text-muted-foreground">{tr('Create an academic session first.')}</p>}
        </TabsContent>

        <TabsContent value="questions" className="pt-4">
          {tab === 'questions' ? <QuestionsPanel base="/school" classId={classId} termId={termId} /> : null}
        </TabsContent>

        {senior && (
          <TabsContent value="departments" className="pt-4">
            {tab === 'departments' ? <ClassDepartmentsPanel base="/school" classId={classId} /> : null}
          </TabsContent>
        )}
        <TabsContent value="fees" className="pt-4">
          {tab === 'fees' ? (
            <FeesPanel base="/school" classId={classId} termId={termId} onSetFees={() => void navigate({ to: '/dashboard/finance/structures' } as never)} />
          ) : null}
        </TabsContent>
      </Tabs>

      <ClassSubjectsSheet
        classId={subjectsOpen ? classId : null}
        onClose={() => {
          setSubjectsOpen(false)
          void refetch()
        }}
      />
      <ReportCardDialog termId={termId} studentId={cardFor} onClose={() => setCardFor(null)} />
    </div>
  )
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border p-4">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1 truncate text-lg font-semibold">{value}</div>
      {hint && <div className="truncate text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

function StudentsTab({ cls, onCard }: { cls: ClassDetail; onCard: (id: string) => void }) {
  const [q, setQ] = useState('')
  const list = cls.students.filter((s) => !q || `${s.fullname} ${s.regNumber || ''}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-3">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input className="ps-8" placeholder={tr('Search students')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {cls.students.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{tr('No students in this class yet.')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <CardTable className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-start font-medium">#</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Student')}</th>
                <th className="px-4 py-2 text-start font-medium">{tr('Gender')}</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {list.map((s, i) => (
                <tr key={s.id} className="border-t">
                  <td className="px-4 py-2 tabular-nums text-muted-foreground">{i + 1}</td>
                  <td className="px-4 py-2">
                    <div className="font-medium">{s.fullname}</div>
                    <div className="text-xs text-muted-foreground">{s.regNumber || ''}</div>
                  </td>
                  <td className="px-4 py-2">{s.gender || '–'}</td>
                  <td className="whitespace-nowrap px-4 py-2 text-end">
                    <Button asChild size="sm" variant="ghost">
                      <Link to="/dashboard/students/$studentId" params={{ studentId: s.id }}>
                        {tr('Profile')}
                      </Link>
                    </Button>
                    <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => onCard(s.id)}>
                      <FileText className="size-4" />{' '}{tr('Report card')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </CardTable>
        </div>
      )}
    </div>
  )
}

function ReportSheetTab({ classId, termId, onCard }: { classId: string; termId: string; onCard: (id: string) => void }) {
  const { data: sheet, isLoading } = useClassBroadsheetQuery(termId, classId)
  const generate = useGenerateReportSheetsMutation()
  const publish = usePublishReportSheetsMutation()
  const printRef = useRef<HTMLDivElement>(null)
  const allSubjects: Array<{ id: string; name: string }> = sheet?.subjects || []
  const rows: Array<any> = sheet?.students || []
  // Only subjects that have scores this term (others would be a column of dashes).
  const subjects = allSubjects.filter((s) => rows.some((r) => Number(r.subjectBreakdowns?.[s.id]?.totalScore) > 0))
  const hidden = allSubjects.length - subjects.length
  const scored = rows.filter((r) => r.subjectsCount > 0)
  const classAverage = scored.length ? Math.round((scored.reduce((a, r) => a + Number(r.averageScore || 0), 0) / scored.length) * 10) / 10 : null

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-sm text-muted-foreground">
          {sheet ? (
            <>
              {sheet.totalStudents} students
              {classAverage !== null && (
                <>
                  {tr('· class average')}{' '}<b className="text-foreground">{classAverage}%</b>
                </>
              )}
              {hidden > 0 && tr('· {{hidden}} subject{{value}} without scores not shown', { hidden: hidden, value: hidden === 1 ? '' : 's' })}
            </>
          ) : (
            ' '
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="gap-2"
            disabled={generate.isPending}
            onClick={() =>
              generate.mutate(
                { termId, classId },
                { onSuccess: (r: any) => toast.success(r?.message || tr('Report sheets prepared')), onError: (e: any) => toast.error(e?.message || tr('Could not prepare report sheets')) },
              )
            }
          >
            {generate.isPending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}{' '}{tr('Prepare report cards')}
          </Button>
          <Button
            className="gap-2"
            disabled={publish.isPending}
            onClick={() =>
              publish.mutate(
                { termId, classId },
                {
                  onSuccess: (r: any) => toast.success(r?.message || tr('Published to students and parents')),
                  onError: (e: any) => toast.error(e?.message || tr('Could not publish')),
                },
              )
            }
          >
            {publish.isPending ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{' '}{tr('Publish to students & parents')}
          </Button>
          <Button
            variant="ghost"
            className="gap-2"
            disabled={!scored.length}
            onClick={() =>
              printA4(printRef.current, {
                landscape: true,
                title: `Report sheet - ${sheet?.class?.name || ''} - ${sheet?.term?.name || ''} ${sheet?.term?.session?.name || ''}`.trim(),
              })
            }
          >
            <Printer className="size-4" />{' '}{tr('Download / print')}
          </Button>
        </div>
      </div>

      {sheet && <ResultsLockControls termId={termId} classId={classId} publication={sheet.publication} />}

      {isLoading ? (
        <Loader2 className="mx-auto size-5 animate-spin text-primary" />
      ) : !rows.length || !subjects.length ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">{tr('No scores for this term yet.')}</p>
      ) : (
        <div ref={printRef} className="bg-background">
        <div className="mb-2 hidden text-center [#a4-print-root_&]:block">
          <h2 className="text-lg font-bold">{sheet?.class?.school?.schoolName}</h2>
          <p className="text-sm">
            {sheet?.class?.name}{' '}{tr('— Report sheet,')}{' '}{sheet?.term?.name} {sheet?.term?.session?.name}
          </p>
        </div>
        {sheet?.rankedBy === 'average' && (
          <p className="text-xs text-muted-foreground">
            {tr("Students in different departments take different subjects, so positions go by average. 'n/a' marks a subject the student's department doesn't take.")}
          </p>
        )}
        <div className="overflow-x-auto rounded-lg border">
          <CardTable className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{tr('Pos.')}</th>
                <th className="px-3 py-2 text-start font-medium">{tr('Student')}</th>
                {subjects.map((s) => (
                  <th key={s.id} className="px-2 py-2 text-center font-medium" title={s.name}>
                    {s.name}
                  </th>
                ))}
                <th className="px-3 py-2 text-center font-medium">{tr('Total')}</th>
                <th className="px-3 py-2 text-center font-medium">{tr('Average')}</th>
                <th className="px-3 py-2 [#a4-print-root_&]:hidden" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.student.id} className="border-t">
                  <td className="px-3 py-2 font-semibold">{row.classPositionFormatted || '–'}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium">{row.student.fullname}</div>
                    <div className="text-xs text-muted-foreground">{row.student.regNumber || ''}</div>
                    {row.student.department && <div className="text-[11px] font-medium text-primary">{row.student.department}</div>}
                  </td>
                  {subjects.map((s) => {
                    const bd = row.subjectBreakdowns?.[s.id]
                    return (
                      <td key={s.id} className="px-2 py-2 text-center tabular-nums">
                        {bd?.notTaken ? (
                          <span className="text-[10px] text-muted-foreground">{tr('n/a')}</span>
                        ) : bd && bd.totalScore ? (
                          <>
                            {bd.totalScore}
                            {bd.grade && bd.grade !== '-' && <span className="ms-1 text-[10px] text-muted-foreground">{bd.grade}</span>}
                          </>
                        ) : (
                          '–'
                        )}
                      </td>
                    )
                  })}
                  <td className="px-3 py-2 text-center font-semibold">{row.cumulativeTotal}</td>
                  <td className="px-3 py-2 text-center font-semibold text-primary">{row.averageScore}%</td>
                  <td className="px-3 py-2 text-end [#a4-print-root_&]:hidden">
                    <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => onCard(row.student.id)}>
                      <FileText className="size-4" />{' '}{tr('Report card')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </CardTable>
        </div>
        </div>
      )}
    </div>
  )
}

function ReportCardDialog({ termId, studentId, onClose }: { termId: string; studentId: string | null; onClose: () => void }) {
  const { data, isLoading } = useSingleReportSheetQuery(termId, studentId || '')
  return (
    <Dialog open={!!studentId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] w-full max-w-[95vw] overflow-y-auto p-4 sm:max-w-6xl sm:p-6">
        <DialogHeader className="sr-only">
          <DialogTitle>{tr('Report card')}</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <Loader2 className="mx-auto my-16 size-6 animate-spin text-primary" />
        ) : data ? (
          <NigerianReportSheet data={data} onClose={onClose} />
        ) : (
          <p className="p-8 text-center text-muted-foreground">{tr('Unable to load this report card.')}</p>
        )}
      </DialogContent>
    </Dialog>
  )
}
