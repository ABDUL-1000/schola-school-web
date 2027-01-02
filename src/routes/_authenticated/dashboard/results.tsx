import { createFileRoute, Link } from '@tanstack/react-router'
import { useDefaultToCurrent } from '@/lib/current-term'
import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import {
  useClassBroadsheetQuery,
  useGenerateReportSheetsMutation,
  usePublishReportSheetsMutation,
  useSingleReportSheetQuery,
  useGradingConfigQuery,
  useUpdateGradingConfigMutation,
} from '@/hooks/queries/grading.queries'
import { Button } from '@/components/ui/button'
import { GradeScaleEditor, scaleProblem } from '@/components/grading/grade-scale-editor'
import { ReportRemarks } from '@/components/grading/report-remarks'
import type { GradeBand, ScaleType } from '@/components/grading/grade-scale-editor'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Loader2,
  Download,
  FileCheck,
  Share2,
  Settings,
  Eye,
  Award,
  Sparkles,
  CheckCircle2,
  Printer,
  Palette,
  Lock,
} from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { toast } from '@/lib/toast'
import { ResultsLockControls } from '@/components/grading/results-lock-controls'
import { NigerianReportSheet } from '@/components/grading/nigerian-report-sheet'
import { printA4 } from '@/lib/print-a4'
import { usePlanAllows } from '@/hooks/queries/plan.queries'
import { requestUpgrade } from '@/components/plan/upgrade-dialog'
import { ClassSelect, TermSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/results')({
  /** ?classId= opens the page on that class (from the class folder in the grid view). */
  validateSearch: (s: Record<string, unknown>): { classId?: string } => (typeof s.classId === 'string' && s.classId ? { classId: s.classId } : {}),
  component: ResultsIndexRoute,
})

function ResultsIndexRoute() {
  const [selectedTermId, setSelectedTermId] = useState<string>('')
  const { classId: classFromLink } = Route.useSearch()
  const [selectedClassId, setSelectedClassId] = useState<string>(classFromLink ?? '')
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all')

  // Selected student for Report Sheet modal
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)

  // Fetch terms
  const { data: academicData } = useQuery({
    queryKey: ['academic-sessions'],
    queryFn: async () => {
      const { data } = await api.get('/school/academic/sessions')
      return data?.data
    },
  })

  // Fetch classes
  const { data: classesData } = useQuery({
    queryKey: ['classes'],
    queryFn: async () => {
      const { data } = await api.get('/school/class', { params: { limit: 100 } })
      return data?.data?.classes || data?.data
    },
  })

  const terms = academicData?.flatMap((session: any) => session.terms) || []
  const classes = classesData || []

  // Broadsheet Data
  const { data: broadsheet, isLoading: isBroadsheetLoading } = useClassBroadsheetQuery(
    selectedTermId,
    selectedClassId
  )

  // Single Student Report Sheet Data
  const { data: singleReportData, isLoading: isSingleReportLoading } = useSingleReportSheetQuery(
    selectedTermId,
    viewingStudentId || ''
  )

  // Grading Config
  const { data: gradingConfig } = useGradingConfigQuery()
  const updateConfigMutation = useUpdateGradingConfigMutation()

  // Batch Mutations
  const generateMutation = useGenerateReportSheetsMutation()
  const publishMutation = usePublishReportSheetsMutation()

  // Local settings state
  // CA / exam scores are set on the Assessment Configuration page (one place).
  const [settingsForm, setSettingsForm] = useState({
    cbtMode: 'MANUAL_ONLY',
    nextTermBegins: '',
    positionDisplay: 'ALL',
    gradingScaleType: 'WAEC' as ScaleType,
    gradeBands: [] as Array<GradeBand>,
  })
  const assessmentColumns: Array<{ name: string; maxScore: number; mode?: 'MANUAL' | 'CBT' | 'HYBRID'; cbtMax?: number }> =
    gradingConfig?.assessmentColumns || []

  const openSettings = () => {
    if (gradingConfig) {
      setSettingsForm({
        cbtMode: gradingConfig.cbtMode || 'MANUAL_ONLY',
        nextTermBegins: gradingConfig.nextTermBegins
          ? new Date(gradingConfig.nextTermBegins).toISOString().split('T')[0]
          : '',
        positionDisplay: gradingConfig.positionDisplay || 'ALL',
        gradingScaleType: (['WAEC', 'LETTER', 'CUSTOM'].includes(gradingConfig.gradingScaleType) ? gradingConfig.gradingScaleType : 'WAEC') as ScaleType,
        gradeBands: Array.isArray(gradingConfig.gradeBands) ? gradingConfig.gradeBands : [],
      })
    }
    setIsSettingsOpen(true)
  }

  const handleSaveSettings = async () => {
    const problem = settingsForm.gradingScaleType === 'CUSTOM' ? scaleProblem(settingsForm.gradeBands) : null
    if (problem) {
      toast.error(problem)
      return
    }
    try {
      const { gradeBands, ...rest } = settingsForm
      const res: any = await updateConfigMutation.mutateAsync(rest.gradingScaleType === 'CUSTOM' ? { ...rest, gradeBands } : rest)
      toast.success(typeof res?.message === 'string' && res.message.includes('re-graded') ? res.message : tr('Grading configuration updated successfully'))
      setIsSettingsOpen(false)
    } catch (err: any) {
      toast.error(err?.message || tr('Failed to update configuration'))
    }
  }

  const handleGenerateReportSheets = async () => {
    if (!selectedTermId || !selectedClassId) return
    try {
      const res = await generateMutation.mutateAsync({
        termId: selectedTermId,
        classId: selectedClassId,
      })
      toast.success(res?.message || tr('Report sheets generated successfully'))
    } catch (err: any) {
      toast.error(err?.message || tr('Failed to generate report sheets'))
    }
  }

  // Free plan: publishing and printing a whole class are locked (report cards still preview, watermarked).
  const canPublish = usePlanAllows('publishResults')
  const canPrintAll = usePlanAllows('printAllReportCards')

  const handlePublishReportSheets = async () => {
    if (!selectedTermId || !selectedClassId) return
    if (!canPublish) {
      requestUpgrade({
        message: 'Publishing results to students and parents is part of the paid plans. You can still preview and print single report cards.',
        requiredTier: 'STANDARD',
      })
      return
    }
    try {
      const res = await publishMutation.mutateAsync({
        termId: selectedTermId,
        classId: selectedClassId,
      })
      toast.success(res?.message || tr('Report sheets published to students & parents'))
    } catch (err: any) {
      toast.error(err?.message || tr('Failed to publish report sheets'))
    }
  }

  // ── Print every report card in the class at once (one A4 page per student) ──
  const queryClient = useQueryClient()
  const batchRef = useRef<HTMLDivElement>(null)
  const [batchSheets, setBatchSheets] = useState<Array<any> | null>(null)
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null)

  const handlePrintAllReportCards = async () => {
    const rows: Array<any> = broadsheet?.students || []
    if (!selectedTermId || !rows.length || batchProgress) return
    if (!canPrintAll) {
      requestUpgrade({
        message: "Printing a whole class's report cards at once is part of the paid plans. You can still print them one at a time.",
        requiredTier: 'STANDARD',
      })
      return
    }
    const total = rows.length
    setBatchProgress({ done: 0, total })
    const sheets: Array<any> = new Array(total).fill(null)
    let done = 0
    let next = 0
    // A few requests at a time so a large class doesn't flood the server.
    const worker = async () => {
      while (next < total) {
        const i = next++
        const studentId = rows[i].student.id
        try {
          sheets[i] = await queryClient.fetchQuery({
            queryKey: ['singleReportSheet', selectedTermId, studentId],
            queryFn: async () => {
              const { data } = await api.get(`/school/grading/${selectedTermId}/student/${studentId}/report-sheet`)
              return data?.data
            },
            staleTime: 30_000,
          })
        } catch {
          sheets[i] = null
        }
        setBatchProgress({ done: ++done, total })
      }
    }
    await Promise.all(Array.from({ length: Math.min(5, total) }, worker))

    const ready = sheets.filter((d) => d?.student)
    const failed = total - ready.length
    if (!ready.length) {
      toast.error(tr('Could not load any report cards for this class'))
      setBatchProgress(null)
      return
    }
    if (failed) toast.error(tr('{{failed}} report card{{value}} could not be loaded and will be skipped', { failed: failed, value: failed === 1 ? '' : 's' }))
    setBatchSheets(ready) // rendered off-screen below, then printed by the effect
  }

  useEffect(() => {
    if (!batchSheets) return
    const container = batchRef.current
    if (!container) return
    let cancelled = false
    // Wait for logos / signatures to load so they appear on every page.
    const imgs = Array.from(container.querySelectorAll('img'))
    Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>((r) => {
              img.addEventListener('load', () => r(), { once: true })
              img.addEventListener('error', () => r(), { once: true })
            }),
      ),
    ).then(() => {
      if (cancelled) return
      const pages = Array.from(container.querySelectorAll<HTMLElement>('[data-report-sheet]'))
      const className = classes.find((c: any) => c.id === selectedClassId)?.name || 'Class'
      const term = batchSheets[0]?.term
      printA4(pages, {
        title: `Report cards - ${className} - ${term?.name || ''} ${term?.sessionName || ''}`.trim(),
      })
      // printA4 copies the pages, so the off-screen originals can go now.
      setBatchSheets(null)
      setBatchProgress(null)
    })
    return () => {
      cancelled = true
    }
  }, [batchSheets])

  const handleExportCSV = () => {
    if (!broadsheet?.students || !broadsheet?.subjects) return

    const headers = ['Rank', 'Admission No', 'Student Name']
    broadsheet.subjects.forEach((sub: any) => {
      headers.push(`${sub.name} (CA)`)
      headers.push(`${sub.name} (Exam)`)
      headers.push(`${sub.name} (Total)`)
      headers.push(`${sub.name} (Grade)`)
    })
    headers.push('Cumulative Total', 'Average %', 'Class Position')

    const rows = broadsheet.students.map((row: any) => {
      const line = [
        row.classPositionFormatted || '',
        row.student.regNumber || '',
        `"${row.student.fullname}"`,
      ]

      broadsheet.subjects.forEach((sub: any) => {
        const bd = row.subjectBreakdowns?.[sub.id]
        if (bd?.notTaken) {
          line.push('n/a', 'n/a', 'n/a', 'n/a')
          return
        }
        line.push(bd?.caTotal ?? 0)
        line.push(bd?.examTotal ?? 0)
        line.push(bd?.totalScore ?? 0)
        line.push(bd?.grade ?? '-')
      })

      line.push(row.cumulativeTotal, `${row.averageScore}%`, row.classPositionFormatted || '')
      return line.join(',')
    })

    const csvContent = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `broadsheet_${selectedClassId}_${selectedTermId}.csv`
    link.click()
  }

  return (
    <div className="space-y-6 w-full max-w-7xl mx-auto animate-in fade-in duration-500 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr('Grading & Nigerian Standard Report Sheets')}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {tr('Master Broad Sheet, cumulative positions, subject averages, and report cards.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={openSettings} className="gap-1.5">
            <Settings className="w-4 h-4" />
            {tr('Grading Config')}
          </Button>

          <Button variant="outline" size="sm" asChild className="gap-1.5">
            <Link to="/dashboard/academics/report-card-design">
              <Palette className="w-4 h-4" />
              {tr('Report Card Design')}
            </Link>
          </Button>

          {selectedTermId && selectedClassId && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateReportSheets}
                disabled={generateMutation.isPending}
                className="gap-1.5"
              >
                {generateMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileCheck className="w-4 h-4 text-primary" />
                )}
                {tr('Compile Report Sheets')}
              </Button>

              <Button
                variant="default"
                size="sm"
                onClick={handlePublishReportSheets}
                disabled={publishMutation.isPending}
                className="gap-1.5"
              >
                {publishMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : canPublish ? (
                  <Share2 className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {tr('Publish to Students & Parents')}
              </Button>

              <ResultsLockControls termId={selectedTermId} classId={selectedClassId} publication={broadsheet?.publication} />

              <Button
                variant="outline"
                size="sm"
                onClick={handlePrintAllReportCards}
                disabled={!!batchProgress || !broadsheet?.students?.length}
                className="gap-1.5"
                title={tr('Print or save every student\'s report card as one PDF')}
              >
                {batchProgress ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : canPrintAll ? (
                  <Printer className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {batchProgress
                  ? `Preparing ${batchProgress.done}/${batchProgress.total}…`
                  : 'Print All Report Cards'}
              </Button>

              <Button variant="outline" size="sm" onClick={handleExportCSV} className="gap-1.5">
                <Download className="w-4 h-4" />
                {tr('Export CSV')}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Filter Selection Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{tr('Select Context')}</CardTitle>
          <CardDescription>{tr('Choose Academic Term and Class to view Broad Sheet.')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{tr('Academic Term')}</Label>
              <TermSelect className="w-full" value={selectedTermId} onChange={setSelectedTermId} />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{tr('Class / Arm')}</Label>
              <ClassSelect className="w-full" value={selectedClassId} onChange={setSelectedClassId} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Broadsheet Display */}
      {selectedTermId && selectedClassId && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-lg">{tr('Class Master Broad Sheet')}</CardTitle>
                <CardDescription>
                  {tr('Cumulative class record, subject totals, student class positions, and letter grades.')}
                </CardDescription>
              </div>
              {broadsheet && (
                <div className="flex items-center gap-4 text-xs font-medium text-muted-foreground">
                  <span>
                    {tr('Enrolled Students:')}{' '}<strong className="text-foreground">{broadsheet.totalStudents}</strong>
                  </span>
                  <span>
                    {tr('Class Average:')}{' '}<strong className="text-primary">{broadsheet.overallClassAverage}%</strong>
                  </span>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {isBroadsheetLoading ? (
              <div className="flex justify-center p-12">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : broadsheet?.students ? (
              <>
              {broadsheet.rankedBy === 'average' && (
                <p className="mb-2 text-xs text-muted-foreground">
                  {tr("Students in different departments take different subjects, so positions go by average. 'n/a' marks a subject the student's department doesn't take.")}
                </p>
              )}
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 text-center text-xs">
                      <TableHead className="w-12 text-center">{tr('Rank')}</TableHead>
                      <TableHead className="w-48 text-start sticky start-0 bg-muted/50 z-10">
                        {tr('Student Fullname')}
                      </TableHead>
                      <TableHead className="w-28 text-start">{tr('Reg No')}</TableHead>

                      {/* Subject Columns */}
                      {broadsheet.subjects.map((sub: any) => (
                        <TableHead
                          key={sub.id}
                          colSpan={3}
                          className="border-s text-center font-bold px-2 whitespace-nowrap"
                        >
                          {sub.name}
                          <div className="text-[10px] font-normal text-muted-foreground">
                            {tr('CA (40) | Exam (60) | Total')}
                          </div>
                        </TableHead>
                      ))}

                      <TableHead className="text-center font-bold border-s w-24">{tr('Cum. Total')}</TableHead>
                      <TableHead className="text-center font-bold w-20">{tr('Average')}</TableHead>
                      <TableHead className="text-center font-bold w-20">{tr('Position')}</TableHead>
                      <TableHead className="text-center w-28">{tr('Actions')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {broadsheet.students.map((row: any) => (
                      <TableRow key={row.student.id} className="text-xs hover:bg-muted/20">
                        <TableCell className="text-center font-bold text-muted-foreground">
                          {row.classPositionFormatted || '-'}
                        </TableCell>
                        <TableCell className="font-semibold sticky start-0 bg-background z-10">
                          {row.student.fullname}
                          {row.student.department && (
                            <div className="text-[10px] font-medium text-primary">{row.student.department}</div>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {row.student.regNumber || '-'}
                        </TableCell>

                        {/* Subject Breakdowns */}
                        {broadsheet.subjects.map((sub: any) => {
                          const bd = row.subjectBreakdowns?.[sub.id]
                          return (
                            <TableCell
                              key={sub.id}
                              colSpan={3}
                              className="border-s text-center p-1 font-mono text-[11px]"
                            >
                              {bd?.notTaken ? (
                                <span className="text-muted-foreground">{tr('n/a')}</span>
                              ) : (
                              <div className="flex items-center justify-center gap-1.5">
                                <span className="text-muted-foreground">{bd?.caTotal ?? '-'}</span>
                                <span className="text-muted-foreground">/</span>
                                <span className="text-muted-foreground">{bd?.examTotal ?? '-'}</span>
                                <span className="text-muted-foreground">=</span>
                                <strong className="text-foreground">{bd?.totalScore ?? '-'}</strong>
                                {bd?.grade && bd.grade !== '-' && (
                                  <span
                                    className={`px-1 rounded text-[10px] font-bold ${
                                      bd.grade.startsWith('A')
                                        ? 'bg-green-100 text-green-800'
                                        : bd.grade.startsWith('F')
                                        ? 'bg-red-100 text-red-700'
                                        : 'bg-gray-100 text-gray-800'
                                    }`}
                                  >
                                    {bd.grade}
                                  </span>
                                )}
                              </div>
                              )}
                            </TableCell>
                          )
                        })}

                        <TableCell className="text-center font-bold border-s bg-secondary/10">
                          {row.cumulativeTotal}
                        </TableCell>
                        <TableCell className="text-center font-semibold text-primary">
                          {row.averageScore}%
                        </TableCell>
                        <TableCell className="text-center font-black text-purple-700">
                          {row.classPositionFormatted || '-'}
                        </TableCell>
                        <TableCell className="text-center p-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 text-xs gap-1"
                            onClick={() => setViewingStudentId(row.student.id)}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {tr('Report Card')}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}

                    {/* Class Summary Statistics Footer */}
                    {broadsheet.students.length > 0 && (
                      <TableRow className="bg-muted/40 font-semibold text-xs border-t-2 border-border">
                        <TableCell colSpan={3} className="text-end pe-4 uppercase tracking-wide">
                          {tr('Subject Class Average:')}
                        </TableCell>
                        {broadsheet.subjects.map((sub: any) => (
                          <TableCell key={sub.id} colSpan={3} className="border-s text-center text-primary font-bold">
                            {sub.stats?.average ? `${sub.stats.average.toFixed(1)}%` : '-'}
                          </TableCell>
                        ))}
                        <TableCell colSpan={4} className="text-center text-primary font-bold">
                          {tr('Class Avg:')}{' '}{broadsheet.overallClassAverage}%
                        </TableCell>
                      </TableRow>
                    )}

                    {broadsheet.students.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={broadsheet.subjects.length * 3 + 7}
                          className="text-center p-12 text-muted-foreground"
                        >
                          {tr('No student assessment records found for this class and term.')}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Off-screen copies of every report card, used only for "Print All Report Cards" */}
      {batchSheets && (
        <div
          ref={batchRef}
          aria-hidden
          style={{ position: 'fixed', left: -100000, top: 0, width: 1100, pointerEvents: 'none' }}
        >
          {batchSheets.map((d, i) => (
            <NigerianReportSheet key={i} data={d} sheetOnly />
          ))}
        </div>
      )}

      {/* Single Student Report Sheet Modal */}
      <Dialog
        open={!!viewingStudentId}
        onOpenChange={(open) => !open && setViewingStudentId(null)}
      >
        <DialogContent className="max-w-[95vw] sm:max-w-6xl lg:max-w-7xl w-full max-h-[92vh] overflow-y-auto p-4 sm:p-6">
          <DialogHeader className="sr-only">
            <DialogTitle>{tr('Student Report Sheet')}</DialogTitle>
          </DialogHeader>
          {isSingleReportLoading ? (
            <div className="flex justify-center p-16">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : singleReportData ? (
            <div className="space-y-4">
              <NigerianReportSheet
                data={singleReportData}
                onClose={() => setViewingStudentId(null)}
              />
              <ReportRemarks key={singleReportData.reportSheet?.id ?? 'none'} sheet={singleReportData.reportSheet} />
            </div>
          ) : (
            <div className="p-8 text-center text-muted-foreground">
              {tr('Unable to load student report sheet.')}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Grading Configuration Dialog */}
      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="w-5 h-5 text-primary" />
              {tr('Grading & Assessment Configuration')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{tr('School CBT Mode')}</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                value={settingsForm.cbtMode}
                onChange={(e) => setSettingsForm({ ...settingsForm, cbtMode: e.target.value })}
              >
                <option value="MANUAL_ONLY">{tr('100% Manual Grading by Teachers (default)')}</option>
                <option value="HYBRID">{tr('Hybrid (CBT Objective + Teacher Essay/Theory)')}</option>
                <option value="CBT_ONLY">{tr('100% CBT Automated')}</option>
              </select>
              <p className="text-[11px] text-muted-foreground">
                {tr('Used for the exam unless you set how it is scored in Assessment Configuration, where each CA and the exam can be CBT only, written only, or CBT + written with your own marks.')}
              </p>
            </div>

            <div className="space-y-2 rounded-md border bg-muted/30 p-3">
              <div className="text-xs font-semibold">{tr('CA and exam scores')}</div>
              <div className="flex flex-wrap gap-1.5">
                {assessmentColumns.map((c) => (
                  <span key={c.name} className="rounded-full bg-background px-2 py-0.5 text-xs ring-1 ring-border">
                    {c.name} · {c.maxScore}
                    {c.mode === 'CBT' && ` · ${tr('CBT')}`}
                    {c.mode === 'MANUAL' && ` · ${tr('written')}`}
                    {c.mode === 'HYBRID' && ` · ${tr('CBT {{cbt}} + written {{essay}}', { cbt: c.cbtMax ?? 0, essay: Math.round((c.maxScore - (c.cbtMax ?? 0)) * 100) / 100 })}`}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                {tr('Teachers\' score sheets use this.')}
                <Link to="/dashboard/academics/assessments-config" className="font-medium text-primary underline-offset-2 hover:underline">
                  {tr('Change in Assessment Configuration')}
                </Link>
              </p>
            </div>

            <GradeScaleEditor
              type={settingsForm.gradingScaleType}
              bands={settingsForm.gradeBands}
              onType={(t) => setSettingsForm({ ...settingsForm, gradingScaleType: t })}
              onBands={(b) => setSettingsForm((f) => ({ ...f, gradeBands: b }))}
            />

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">{tr('Positions on report cards')}</Label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                value={settingsForm.positionDisplay}
                onChange={(e) => setSettingsForm({ ...settingsForm, positionDisplay: e.target.value })}
              >
                <option value="ALL">{tr('Show every student\'s position (default)')}</option>
                <option value="TOP_3">{tr('Show only 1st, 2nd and 3rd')}</option>
                <option value="NONE">{tr('Don\'t show positions')}</option>
              </select>
              <p className="text-[11px] text-muted-foreground">
                {tr('Applies to each student\'s report card (class and subject positions). The class report sheet for staff always shows positions.')}
              </p>
            </div>

            <div className="space-y-1 pt-2 border-t">
              <Label className="text-xs font-semibold">{tr('Next Term Resumption Date')}</Label>
              <Input
                type="date"
                value={settingsForm.nextTermBegins}
                onChange={(e) => setSettingsForm({ ...settingsForm, nextTermBegins: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setIsSettingsOpen(false)}>
                {tr('Cancel')}
              </Button>
              <Button onClick={handleSaveSettings} disabled={updateConfigMutation.isPending}>
                {updateConfigMutation.isPending && <Loader2 className="w-4 h-4 me-2 animate-spin" />}
                {tr('Save Configuration')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
