import { createFileRoute } from '@tanstack/react-router'
import { useDefaultToCurrent } from '@/lib/current-term'
import { useState } from 'react'
import { format } from 'date-fns'
import { useSchoolReportsQuery } from '@/hooks/queries/reports.queries'
import { useSessionsQuery } from '@/hooks/queries/academic.queries'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { useProfileQuery } from '@/hooks/queries/profile.queries'
import { Button } from '@/components/ui/button'
import { CustomSelect } from '@/components/ui/custom-select'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  FileSpreadsheet,
  Printer,
  RotateCw,
  GraduationCap,
  Landmark,
  ClipboardCheck,
  Users,
  Award,
  TrendingUp,
  TrendingDown,
  Clock,
  AlertTriangle,
  CheckCircle2,
  BookOpen,
  DollarSign,
  Building2,
  CalendarDays,
  Percent,
  ChevronRight,
  ShieldCheck,
  Receipt,
  Layers,
} from 'lucide-react'
import { BranchSelect, SessionSelect, TermSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/reports')({
  component: ReportsPage,
})

function ReportsPage() {
  const [selectedSessionId, setSelectedSessionId] = useState<string>('')
  const [selectedTermId, setSelectedTermId] = useState<string>('')
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [activeTab, setActiveTab] = useState<string>('overview')

  // Queries
  const { data: sessions } = useSessionsQuery()
  const { data: branches } = useBranchesQuery()
  const { data: school } = useProfileQuery()
  const schoolAddress = [school?.address, school?.city, school?.state, school?.country]
    .filter(Boolean)
    .join(', ')
  const curriculumLabel: Record<string, string> = {
    NIGERIAN: 'Nigerian curriculum (WAEC / NECO)',
    BRITISH: 'British curriculum',
    AMERICAN: 'American curriculum',
    MIXED: 'Mixed curriculum',
  }

  // Derive available terms from selected session
  const currentSession = sessions?.find(
    (s: any) => (selectedSessionId ? s.id === selectedSessionId : s.isCurrent),
  )
  const availableTerms = currentSession?.terms || []

  const {
    data: reportData,
    isLoading,
    isRefetching,
    refetch,
  } = useSchoolReportsQuery({
    sessionId: selectedSessionId || currentSession?.id,
    termId: selectedTermId || undefined,
    branchId: selectedBranchId || undefined,
  })

  const exec = reportData?.executiveSummary || {
    totalStudents: 0,
    totalTeachers: 0,
    studentTeacherRatio: '0',
    schoolAverageScore: 0,
    collectionRate: 0,
    staffPunctualityRate: 0,
    totalFeesCollected: 0,
    totalOutstandingDebt: 0,
    totalOperationalExpenses: 0,
    netOperatingMargin: 0,
  }

  const academics = reportData?.academics
  const finance = reportData?.finance
  const attendance = reportData?.attendance
  const demographics = reportData?.demographics

  // Only real results count: a new school has no classes/students assessed yet.
  const topClass = (academics?.classPerformance || [])
    .filter((c) => c.assessedStudents > 0)
    .sort((a, b) => b.averageScore - a.averageScore)[0]
  const topStudent = academics?.honorRoll?.[0]

  const formatCurrency = (val: number) =>
    `₦${Number(val || 0).toLocaleString('en-NG', { minimumFractionDigits: 0 })}`

  return (
    <div className="space-y-6 pb-16 print:p-0 print:space-y-4">
      {/* Official Print Header (Only visible on print) */}
      <div className="hidden print:block text-center border-b pb-4 mb-4">
        <h1 className="text-xl font-black tracking-wide uppercase">
          {school?.schoolName || ''}
        </h1>
        {schoolAddress && <p className="text-xs text-slate-600">{schoolAddress}</p>}
        <div className="mt-2 inline-block bg-slate-100 text-slate-800 text-[11px] font-bold px-3 py-1 rounded border">
          {tr('EXECUTIVE SCHOOL INTELLIGENCE & ACADEMIC AUDIT REPORT')}
        </div>
        <div className="mt-2 text-[10px] text-slate-500 flex flex-wrap justify-between gap-x-4 px-4">
          <span>{tr('Session:')}{' '}{currentSession?.name || '—'}</span>
          <span>
            {tr('Generated: {{value}}', { value: format(new Date(), 'EEEE, MMMM d, yyyy - hh:mm a') })}
          </span>
          <span>{tr('Status: Official School Record')}</span>
        </div>
      </div>

      {/* Screen Header & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileSpreadsheet className="h-6 w-6 text-primary" />
            {tr('School Reports & Analytics')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {tr('Executive institutional intelligence across Academics, Finance, Attendance, and Enrollment.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="text-xs gap-1.5 h-9"
          >
            <RotateCw className={`h-3.5 w-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
            {tr('Refresh')}
          </Button>

          <Button
            size="sm"
            onClick={() => window.print()}
            className="text-xs gap-1.5 h-9 font-semibold shadow-sm"
          >
            <Printer className="h-3.5 w-3.5" />{' '}{tr('Print Executive Report')}
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 rounded-xl border bg-card shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">{tr('Academic Session')}</label>
          <SessionSelect
            className="w-full"
            value={selectedSessionId}
            onChange={(val) => {
              setSelectedSessionId(val)
              setSelectedTermId('')
            }}
          />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">{tr('Term / Period')}</label>
          <TermSelect allowAll allLabel="All terms in session" className="w-full" sessionId={selectedSessionId || currentSession?.id} value={selectedTermId} onChange={setSelectedTermId} />
        </div>

        <div className="space-y-1">
          <label className="text-xs font-medium text-muted-foreground">{tr('Campus Branch')}</label>
          <BranchSelect allowAll allLabel="All branches (whole school)" className="w-full" value={selectedBranchId} onChange={setSelectedBranchId} />
        </div>
      </div>

      {/* Top-Line Executive KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 bg-card border rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>{tr('Enrollment')}</span>
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div className="text-xl font-bold">{exec.totalStudents}</div>
          <p className="text-[10px] text-muted-foreground">
            {tr('{{studentTeacherRatio}}:1 Student/Staff', { studentTeacherRatio: exec.studentTeacherRatio })}
          </p>
        </div>

        <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-blue-700 dark:text-blue-400 text-xs font-medium">
            <span>{tr('Staff Headcount')}</span>
            <GraduationCap className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-blue-600">{exec.totalTeachers}</div>
          <p className="text-[10px] text-blue-600/80">{tr('Teaching & Admin')}</p>
        </div>

        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 text-xs font-medium">
            <span>{tr('School Average')}</span>
            <Award className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-600">
            {exec.schoolAverageScore}%
          </div>
          <p className="text-[10px] text-emerald-600/80">{tr('Term average')}</p>
        </div>

        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 text-xs font-medium">
            <span>{tr('Collection Rate')}</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-600">{exec.collectionRate}%</div>
          <p className="text-[10px] text-emerald-600/80">
            {formatCurrency(exec.totalFeesCollected)}
          </p>
        </div>

        <div className="p-3.5 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-purple-700 dark:text-purple-400 text-xs font-medium">
            <span>{tr('Staff Punctuality')}</span>
            <Clock className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-600">
            {exec.staffPunctualityRate}%
          </div>
          <p className="text-[10px] text-purple-600/80">{tr('On-time arrival rate')}</p>
        </div>

        <div className="p-3.5 bg-card border rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>{tr('Net Margin')}</span>
            <Landmark className="h-4 w-4 text-primary" />
          </div>
          <div
            className={`text-xl font-bold ${
              exec.netOperatingMargin >= 0 ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatCurrency(exec.netOperatingMargin)}
          </div>
          <p className="text-[10px] text-muted-foreground">{tr('Inflow minus expenses')}</p>
        </div>
      </div>

      {/* Main Tabbed Analytics Section */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-card border p-1 rounded-xl gap-1 print:hidden">
          <TabsTrigger value="overview" className="text-xs gap-1.5 px-4 py-2">
            <Layers className="h-3.5 w-3.5" />{' '}{tr('Overview')}
          </TabsTrigger>
          <TabsTrigger value="academics" className="text-xs gap-1.5 px-4 py-2">
            <GraduationCap className="h-3.5 w-3.5" />{' '}{tr('Academics & Results')}
          </TabsTrigger>
          <TabsTrigger value="finance" className="text-xs gap-1.5 px-4 py-2">
            <Landmark className="h-3.5 w-3.5" />{' '}{tr('Finance & Debt')}
          </TabsTrigger>
          <TabsTrigger value="attendance" className="text-xs gap-1.5 px-4 py-2">
            <Clock className="h-3.5 w-3.5" />{' '}{tr('Staff Punctuality')}
          </TabsTrigger>
          <TabsTrigger value="demographics" className="text-xs gap-1.5 px-4 py-2">
            <Users className="h-3.5 w-3.5" />{' '}{tr('Enrollment & Demographics')}
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: OVERVIEW & SCORECARD */}
        <TabsContent value="overview" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Academic & Quality Highlights */}
            <div className="p-5 rounded-xl border bg-card space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Award className="h-4 w-4 text-emerald-600" />
                  <span>{tr('Academic Performance Summary')}</span>
                </div>
                <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-xs">
                  {tr('{{value}} Reports Published', { value: academics?.totalPublishedSheets || 0 })}
                </Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('School Overall Average:')}</span>
                  <span className="font-bold text-foreground">{exec.schoolAverageScore}%</span>
                </div>
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('Top Performing Class:')}</span>
                  <span className="font-semibold text-foreground text-end">
                    {topClass ? topClass.className : <span className="font-normal text-muted-foreground">{tr('No results yet')}</span>}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('Highest Scoring Student:')}</span>
                  <span className="font-semibold text-emerald-600 text-end">
                    {topStudent ? (
                      `${topStudent.studentName} (${topStudent.averageScore}%)`
                    ) : (
                      <span className="font-normal text-muted-foreground">{tr('No results yet')}</span>
                    )}
                  </span>
                </div>
                <div className="flex justify-between gap-3 py-1.5">
                  <span className="text-muted-foreground">{tr('Curriculum:')}</span>
                  <span className="font-medium text-foreground text-end">
                    {(school?.curriculumType && curriculumLabel[school.curriculumType]) || '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Financial Health Summary */}
            <div className="p-5 rounded-xl border bg-card space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Landmark className="h-4 w-4 text-primary" />
                  <span>{tr('Financial Position & Inflows')}</span>
                </div>
                <Badge className="bg-primary/10 text-primary border-primary/20 text-xs">
                  {tr('{{collectionRate}}% Recovered', { collectionRate: exec.collectionRate })}
                </Badge>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('Total Expected Fee Revenue:')}</span>
                  <span className="font-bold text-foreground">{formatCurrency(finance?.totalBilled || 0)}</span>
                </div>
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('Total Collected Cash Inflow:')}</span>
                  <span className="font-bold text-emerald-600">{formatCurrency(finance?.totalPaid || 0)}</span>
                </div>
                <div className="flex justify-between gap-3 py-1.5 border-b">
                  <span className="text-muted-foreground">{tr('Outstanding School Fee Debt:')}</span>
                  <span className="font-bold text-rose-600">{formatCurrency(finance?.totalOutstanding || 0)}</span>
                </div>
                <div className="flex justify-between gap-3 py-1.5">
                  <span className="text-muted-foreground">{tr('Operating Expenses:')}</span>
                  <span className="font-medium text-foreground">{formatCurrency(finance?.totalExpenses || 0)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* School Honor Roll Quick Peek */}
          <div className="p-5 rounded-xl border bg-card space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <Award className="h-4 w-4 text-amber-500" />
                  <span>{tr('Institutional Honor Roll — Top Academic Scholars')}</span>
                </h3>
                <p className="text-xs text-muted-foreground">
                  {tr('Highest aggregate percentage scores recorded this academic term.')}
                </p>
              </div>
            </div>

            {!academics?.honorRoll?.length && (
              <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                {tr('No published results yet. Top students appear here once report sheets are published.')}
              </p>
            )}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {(academics?.honorRoll || []).map((student, idx) => (
                <div
                  key={student.studentId}
                  className="p-3.5 rounded-lg border bg-gradient-to-b from-card to-muted/20 space-y-1.5 relative overflow-hidden"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-500">#{idx + 1}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {student.className}
                    </Badge>
                  </div>
                  <div className="font-bold text-sm truncate text-foreground">
                    {student.studentName}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {student.regNumber || '—'}
                  </div>
                  <div className="text-base font-black text-emerald-600 pt-1">
                    {student.averageScore}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* TAB 2: ACADEMICS & EXAMS */}
        <TabsContent value="academics" className="space-y-6">
          {/* Class Academic Performance Table */}
          <div className="border rounded-xl bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-bold text-sm">{tr('Class Academic Performance & Grade Distribution')}</h3>
              <p className="text-xs text-muted-foreground">
                {tr('Aggregated term scores, pass rates, and letter grade breakdowns across all class cohorts.')}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/50 text-muted-foreground font-semibold border-b">
                  <tr>
                    <th className="py-3 px-4">{tr('Class')}</th>
                    <th className="py-3 px-4">{tr('Enrolled')}</th>
                    <th className="py-3 px-4">{tr('Assessed')}</th>
                    <th className="py-3 px-4">{tr('Class Average')}</th>
                    <th className="py-3 px-4">{tr('Pass Rate')}</th>
                    <th className="py-3 px-4">{tr('Highest')}</th>
                    <th className="py-3 px-4">{tr('Lowest')}</th>
                    <th className="py-3 px-4">{tr('WAEC Grade Spread')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(academics?.classPerformance || []).map((cls) => (
                    <tr key={cls.classId} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-foreground">
                        {cls.className}
                      </td>
                      <td className="py-3 px-4 font-mono">{cls.enrolledStudents}</td>
                      <td className="py-3 px-4 font-mono">{cls.assessedStudents}</td>
                      <td className="py-3 px-4">
                        <span className="font-bold text-foreground">{cls.averageScore}%</span>
                      </td>
                      <td className="py-3 px-4">
                        <Badge
                          className={`text-[11px] ${
                            cls.passRate >= 70
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                              : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                          }`}
                        >
                          {tr('{{passRate}}% Pass', { passRate: cls.passRate })}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-emerald-600 font-semibold font-mono">
                        {cls.highestScore}%
                      </td>
                      <td className="py-3 px-4 text-muted-foreground font-mono">
                        {cls.lowestScore}%
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 text-[10px] font-mono">
                          <span className="bg-emerald-100 text-emerald-800 px-1 py-0.5 rounded">
                            A:{cls.gradeDistribution?.A || 0}
                          </span>
                          <span className="bg-blue-100 text-blue-800 px-1 py-0.5 rounded">
                            B:{cls.gradeDistribution?.B || 0}
                          </span>
                          <span className="bg-amber-100 text-amber-800 px-1 py-0.5 rounded">
                            C:{cls.gradeDistribution?.C || 0}
                          </span>
                          <span className="bg-rose-100 text-rose-800 px-1 py-0.5 rounded">
                            F:{cls.gradeDistribution?.F || 0}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Subject Performance Ranking */}
          <div className="border rounded-xl bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-bold text-sm">{tr('Subject Performance & Difficulty Ranking')}</h3>
              <p className="text-xs text-muted-foreground">
                {tr('School-wide averages across all subjects to identify academic strengths and subject intervention needs.')}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/50 text-muted-foreground font-semibold border-b">
                  <tr>
                    <th className="py-3 px-4">{tr('Subject Name')}</th>
                    <th className="py-3 px-4">{tr('Code')}</th>
                    <th className="py-3 px-4">{tr('Students Assessed')}</th>
                    <th className="py-3 px-4">{tr('Subject Average')}</th>
                    <th className="py-3 px-4">{tr('Pass Rate')}</th>
                    <th className="py-3 px-4">{tr('Academic Health')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(academics?.subjectPerformance || []).map((sub) => (
                    <tr key={sub.subjectId} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-foreground">{sub.name}</td>
                      <td className="py-3 px-4 font-mono text-muted-foreground">{sub.code}</td>
                      <td className="py-3 px-4 font-mono">{sub.studentsCount}</td>
                      <td className="py-3 px-4 font-bold text-foreground">
                        {sub.averageScore}%
                      </td>
                      <td className="py-3 px-4 font-semibold font-mono">{sub.passRate}%</td>
                      <td className="py-3 px-4">
                        {sub.averageScore >= 70 ? (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                            {tr('Distinction Tier')}
                          </Badge>
                        ) : sub.averageScore >= 55 ? (
                          <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]">
                            {tr('Proficient')}
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 text-[10px]">
                            {tr('Needs Intervention')}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* TAB 3: FINANCE & DEBT */}
        <TabsContent value="finance" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-4 bg-card border rounded-xl space-y-1">
              <span className="text-xs text-muted-foreground">{tr('Expected Inflow (Billed)')}</span>
              <div className="text-xl font-bold">{formatCurrency(finance?.totalBilled || 0)}</div>
              <p className="text-[10px] text-muted-foreground">{tr('From student bills')}</p>
            </div>
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {tr('Collected Inflow')}
              </span>
              <div className="text-xl font-bold text-emerald-600">
                {formatCurrency(finance?.totalPaid || 0)}
              </div>
              <p className="text-[10px] text-emerald-600/80">{finance?.collectionRate}{tr('% recovery rate')}</p>
            </div>
            <div className="p-4 bg-rose-500/10 border border-rose-500/20 rounded-xl space-y-1">
              <span className="text-xs text-rose-700 dark:text-rose-400 font-medium">
                {tr('Uncollected Fee Arrears')}
              </span>
              <div className="text-xl font-bold text-rose-600">
                {formatCurrency(finance?.totalOutstanding || 0)}
              </div>
              <p className="text-[10px] text-rose-600/80">{tr('Pending parent payments')}</p>
            </div>
            <div className="p-4 bg-muted/40 border rounded-xl space-y-1">
              <span className="text-xs text-muted-foreground">{tr('Total Operational Expenses')}</span>
              <div className="text-xl font-bold">{formatCurrency(finance?.totalExpenses || 0)}</div>
              <p className="text-[10px] text-muted-foreground">{tr('Outflow commitments')}</p>
            </div>
          </div>

          {/* Class Fee Collection Table */}
          <div className="border rounded-xl bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-bold text-sm">{tr('Fee Collection by Class Cohort')}</h3>
              <p className="text-xs text-muted-foreground">
                {tr('Breakdown of billed fee revenue, settled payments, and pending collection arrears.')}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/50 text-muted-foreground font-semibold border-b">
                  <tr>
                    <th className="py-3 px-4">{tr('Class Level')}</th>
                    <th className="py-3 px-4">{tr('Total Billed')}</th>
                    <th className="py-3 px-4">{tr('Paid / Collected')}</th>
                    <th className="py-3 px-4">{tr('Outstanding Balance')}</th>
                    <th className="py-3 px-4">{tr('Collection Rate')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(finance?.feeByClass || []).map((f, idx) => (
                    <tr key={idx} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-foreground">{f.className}</td>
                      <td className="py-3 px-4 font-mono font-medium">
                        {formatCurrency(f.totalBilled)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-emerald-600">
                        {formatCurrency(f.totalPaid)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-rose-600">
                        {formatCurrency(f.outstanding)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24 bg-muted rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-emerald-500 h-full rounded-full"
                              style={{ width: `${Math.min(100, f.collectionRate)}%` }}
                            />
                          </div>
                          <span className="font-bold font-mono text-[11px]">
                            {f.collectionRate}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Operational Expenses Breakdown */}
          <div className="border rounded-xl bg-card shadow-sm p-4 space-y-4">
            <h3 className="font-bold text-sm">{tr('Operating Outflows by Category')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(finance?.expensesByCategory || []).map((exp, idx) => (
                <div key={idx} className="p-3 bg-muted/30 border rounded-lg space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="uppercase font-semibold tracking-wider">
                      {exp.category.replace(/_/g, ' ')}
                    </span>
                    <span className="font-bold">{exp.percentage}%</span>
                  </div>
                  <div className="text-base font-bold text-foreground">
                    {formatCurrency(exp.amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        {/* TAB 4: STAFF PUNCTUALITY & ATTENDANCE */}
        <TabsContent value="attendance" className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-4 bg-card border rounded-xl space-y-1">
              <span className="text-xs text-muted-foreground">{tr('Total Working Day Logs')}</span>
              <div className="text-xl font-bold">{attendance?.totalStaffRecords || 0}</div>
              <p className="text-[10px] text-muted-foreground">{tr('Across all teachers')}</p>
            </div>
            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1">
              <span className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                {tr('On-Time Clock-Ins')}
              </span>
              <div className="text-xl font-bold text-emerald-600">
                {attendance?.onTimeStaffArrivals || 0}
              </div>
              <p className="text-[10px] text-emerald-600/80">{tr('Before 08:15 AM')}</p>
            </div>
            <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1">
              <span className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                {tr('Late Arrivals')}
              </span>
              <div className="text-xl font-bold text-amber-600">
                {attendance?.lateStaffArrivals || 0}
              </div>
              <p className="text-[10px] text-amber-600/80">{tr('Penalties applied')}</p>
            </div>
            <div className="p-4 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-1">
              <span className="text-xs text-purple-700 dark:text-purple-400 font-medium">
                {tr('Accrued Late Fees')}
              </span>
              <div className="text-xl font-bold text-purple-600">
                {formatCurrency(attendance?.totalLateFeesAccrued || 0)}
              </div>
              <p className="text-[10px] text-purple-600/80">{tr('Payroll deductions')}</p>
            </div>
          </div>

          {/* Teacher Punctuality Leaderboard */}
          <div className="border rounded-xl bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b">
              <h3 className="font-bold text-sm">{tr('Staff Attendance & Punctuality Audit Table')}</h3>
              <p className="text-xs text-muted-foreground">
                {tr('Individual teacher punctuality rates, arrival compliance, and accrued late penalties.')}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-muted/50 text-muted-foreground font-semibold border-b">
                  <tr>
                    <th className="py-3 px-4">{tr('Teacher Name')}</th>
                    <th className="py-3 px-4">{tr('Total Days')}</th>
                    <th className="py-3 px-4">{tr('On Time')}</th>
                    <th className="py-3 px-4">{tr('Late Arrivals')}</th>
                    <th className="py-3 px-4">{tr('Absent')}</th>
                    <th className="py-3 px-4">{tr('Excused')}</th>
                    <th className="py-3 px-4">{tr('Punctuality Rate')}</th>
                    <th className="py-3 px-4">{tr('Late Penalty Fees')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {(attendance?.staffPunctualityLeaderboard || []).map((t) => (
                    <tr key={t.staffId} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">{t.fullname}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">{t.email}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">{t.totalDays}</td>
                      <td className="py-3 px-4 font-mono text-emerald-600 font-semibold">
                        {t.onTime}
                      </td>
                      <td className="py-3 px-4 font-mono text-amber-600 font-semibold">
                        {t.late}
                      </td>
                      <td className="py-3 px-4 font-mono text-rose-600">{t.absent}</td>
                      <td className="py-3 px-4 font-mono text-blue-600">{t.excused}</td>
                      <td className="py-3 px-4">
                        <Badge
                          className={`text-[11px] ${
                            t.punctualityRate >= 90
                              ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                              : t.punctualityRate >= 75
                              ? 'bg-blue-500/10 text-blue-600 border-blue-500/20'
                              : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                          }`}
                        >
                          {tr('{{punctualityRate}}% Punctual', { punctualityRate: t.punctualityRate })}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold">
                        {t.lateFees > 0 ? (
                          <span className="text-rose-600">{formatCurrency(t.lateFees)}</span>
                        ) : (
                          <span className="text-muted-foreground">₦0</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* TAB 5: DEMOGRAPHICS & ENROLLMENT */}
        <TabsContent value="demographics" className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Gender Demographics */}
            <div className="p-5 rounded-xl border bg-card space-y-4 shadow-sm">
              <h3 className="font-bold text-sm">{tr('Student Gender Distribution')}</h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-lg bg-blue-500/10 border border-blue-500/20 space-y-1">
                  <div className="text-xs text-blue-700 dark:text-blue-400 font-medium">{tr('Male Students')}</div>
                  <div className="text-2xl font-bold text-blue-600">
                    {demographics?.genderDemographics?.male || 0}
                  </div>
                  <p className="text-xs text-blue-600/80">
                    {tr('{{value}}% of student body', { value: demographics?.genderDemographics?.malePercentage || 0 })}
                  </p>
                </div>
                <div className="p-4 rounded-lg bg-pink-500/10 border border-pink-500/20 space-y-1">
                  <div className="text-xs text-pink-700 dark:text-pink-400 font-medium">{tr('Female Students')}</div>
                  <div className="text-2xl font-bold text-pink-600">
                    {demographics?.genderDemographics?.female || 0}
                  </div>
                  <p className="text-xs text-pink-600/80">
                    {tr('{{value}}% of student body', { value: demographics?.genderDemographics?.femalePercentage || 0 })}
                  </p>
                </div>
              </div>

              {/* Gender Visual Progress Bar */}
              <div className="space-y-1 pt-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>{tr('Male ({{value}}%)', { value: demographics?.genderDemographics?.malePercentage || 0 })}</span>
                  <span>{tr('Female ({{value}}%)', { value: demographics?.genderDemographics?.femalePercentage || 0 })}</span>
                </div>
                <div className="h-3 w-full bg-pink-200 dark:bg-pink-900/40 rounded-full overflow-hidden flex">
                  <div
                    className="bg-blue-500 h-full"
                    style={{
                      width: `${demographics?.genderDemographics?.malePercentage || 0}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Class Population Distribution */}
            <div className="p-5 rounded-xl border bg-card space-y-4 shadow-sm">
              <h3 className="font-bold text-sm">{tr('Enrollment by Class Level')}</h3>
              <div className="space-y-2.5">
                {(demographics?.classDistribution || []).map((cls, idx) => (
                  <div key={idx} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-medium text-foreground">{cls.className}</span>
                      <span className="text-muted-foreground font-mono">
                        {tr('{{studentsCount}} students ({{percentage}}%)', { studentsCount: cls.studentsCount, percentage: cls.percentage })}
                      </span>
                    </div>
                    <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                      <div
                        className="bg-primary h-full rounded-full"
                        style={{ width: `${Math.max(5, cls.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Official Sign-off Block (Visible only on print) */}
      <div className="hidden print:grid grid-cols-3 gap-8 pt-12 mt-12 border-t text-xs">
        <div className="border-t pt-2 text-center">
          <p className="font-bold">&nbsp;</p>
          <p className="text-slate-500 text-[10px]">{tr('Principal / Head of School')}</p>
        </div>
        <div className="border-t pt-2 text-center">
          <p className="font-bold">&nbsp;</p>
          <p className="text-slate-500 text-[10px]">{tr('Bursar')}</p>
        </div>
        <div className="border-t pt-2 text-center">
          <p className="font-bold">&nbsp;</p>
          <p className="text-slate-500 text-[10px]">{tr('Proprietor / Board{{value}}', { value: school?.schoolName ? ` — ${school.schoolName}` : '' })}</p>
        </div>
      </div>
    </div>
  )
}
