import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import {
  useClassTimetableQuery,
  useClassesQuery,
  useSubjectsQuery,
  useStaffsForTimetableQuery,
  usePeriodsQuery,
  useTeacherTimetableQuery,
} from '@/hooks/queries/timetable.queries'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { TimetableGrid } from '@/components/timetable/timetable-grid'
import { PeriodManager } from '@/components/timetable/period-manager'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { CustomSelect } from '@/components/ui/custom-select'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AutoGeneratorDialog } from '@/components/timetable/auto-generator-dialog'
import { TimetableDownloadMenu } from '@/components/timetable/timetable-print'
import { SwapFormButton } from '@/components/timetable/swap-form'
import { BranchSelect } from '@/components/pickers'
import { WholeSchoolTimetable } from '@/components/timetable/whole-school-timetable'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/timetable')({
  /** ?classId= opens the page on that class (from the class folder in the grid view). */
  validateSearch: (s: Record<string, unknown>): { classId?: string } => (typeof s.classId === 'string' && s.classId ? { classId: s.classId } : {}),
  component: TimetablePage,
})

function TimetablePage() {
  const [viewMode, setViewMode] = useState<'CLASS' | 'TEACHER'>('CLASS')
  const [selectedBranchId, setSelectedBranchId] = useState('')
  const { classId: classFromLink } = Route.useSearch()
  const [selectedClassId, setSelectedClassId] = useState(classFromLink ?? '')
  const [selectedStaffId, setSelectedStaffId] = useState('')
  const [autoGenOpen, setAutoGenOpen] = useState(false)

  // Queries
  const { data: branches, isLoading: branchesLoading } = useBranchesQuery()
  const { data: classes, isLoading: classesLoading } =
    useClassesQuery(selectedBranchId)
  const { data: subjects } = useSubjectsQuery(selectedBranchId)
  const { data: staffs } = useStaffsForTimetableQuery(selectedBranchId)
  const { data: periods } = usePeriodsQuery(selectedBranchId)
  const {
    data: classTimetableData,
    isLoading: classTimetableLoading,
    isFetching: isClassFetching,
    refetch: refetchClass,
  } = useClassTimetableQuery(selectedClassId)

  const {
    data: teacherTimetableData,
    isLoading: teacherTimetableLoading,
    isFetching: isTeacherFetching,
  } = useTeacherTimetableQuery(selectedStaffId)

  // Open on the main branch, so the whole-school timetable shows straight away.
  useEffect(() => {
    if (selectedBranchId || !Array.isArray(branches) || !branches.length) return
    const list = branches as Array<{ id: string; isHQ?: boolean }>
    setSelectedBranchId((list.find((b) => b.isHQ) ?? list[0]).id)
  }, [branches, selectedBranchId])

  const handleBranchChange = (value: string) => {
    setSelectedBranchId(value)
    setSelectedClassId('')
    setSelectedStaffId('')
  }

  const handleClassChange = (value: string) => {
    setSelectedClassId(value)
  }

  const activePeriods =
    viewMode === 'CLASS'
      ? classTimetableData?.periods || periods || []
      : teacherTimetableData?.periods || periods || []

  const isTimetableLoading = viewMode === 'CLASS' ? classTimetableLoading : teacherTimetableLoading
  const isFetching = viewMode === 'CLASS' ? isClassFetching : isTeacherFetching
  const timetableToDisplay = viewMode === 'CLASS' ? classTimetableData?.timetable : teacherTimetableData?.timetable
  const activeData = viewMode === 'CLASS' ? classTimetableData : teacherTimetableData

  return (
    // min-w-0 keeps the wide grid scrolling inside its box instead of widening the page.
    <div className="min-w-0 max-w-full space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{tr('Timetable')}</h1>
          <p className="text-muted-foreground text-sm">
            {tr('Click a slot to put a subject and teacher in it — the class’s subjects and teachers update to match. School day defaults to 8:00–14:00 with a break at 10:00.')}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {selectedBranchId && (
            <TimetableDownloadMenu
              branchId={selectedBranchId}
              current={
                viewMode === 'CLASS' && selectedClassId
                  ? { by: 'class', id: selectedClassId, name: classes?.data.find((c: any) => c.id === selectedClassId)?.name || 'Class' }
                  : viewMode === 'TEACHER' && selectedStaffId
                    ? { by: 'teacher', id: selectedStaffId, name: staffs?.data.find((s: any) => s.id === selectedStaffId)?.fullname || 'Teacher' }
                    : undefined
              }
            />
          )}
          {selectedBranchId && viewMode === 'CLASS' && (
            <SwapFormButton branchId={selectedBranchId} classes={classes?.data || []} defaultClassId={selectedClassId || undefined} />
          )}
          {selectedBranchId && viewMode === 'CLASS' && (
            <Button
              onClick={() => setAutoGenOpen(true)}
              className="flex items-center gap-2 bg-primary text-primary-foreground shadow-xs font-semibold"
            >
              <span>⚡</span>{' '}{tr('Auto-Generate Timetable')}
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-4">
        <Tabs value={viewMode} onValueChange={(v) => setViewMode(v as 'CLASS' | 'TEACHER')} className="w-fit">
          <TabsList>
            <TabsTrigger value="CLASS">{tr('Class Timetable')}</TabsTrigger>
            <TabsTrigger value="TEACHER">{tr('Teacher Timetable')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-end gap-4">
        {/* Branch selector */}
        <div className="w-[220px] space-y-1.5">
          <BranchSelect
            label={tr('Branch')}
            className="w-full"
            value={selectedBranchId}
            onChange={handleBranchChange}
          />
        </div>

        {/* Class selector */}
        {viewMode === 'CLASS' && (
          <div className="w-[220px] space-y-1.5">
            <CustomSelect
              label={tr('Class')}
              disabled={!selectedBranchId}
              value={selectedClassId}
              onValueChange={handleClassChange}
              items={[
                {
                  label: classesLoading
                    ? 'Loading...'
                    : !selectedBranchId
                      ? 'Select branch first'
                      : classes && classes.data.length === 0
                        ? 'No classes in this branch'
                        : 'Whole school (all classes)',
                  value: '',
                },
                ...(classes?.data || []).map((c: any) => ({
                  label: c.name,
                  value: c.id,
                })),
              ]}
            />
          </div>
        )}

        {/* Staff selector */}
        {viewMode === 'TEACHER' && (
          <div className="w-[220px] space-y-1.5">
            <CustomSelect
              label={tr('Teacher')}
              disabled={!selectedBranchId}
              value={selectedStaffId}
              onValueChange={setSelectedStaffId}
              items={[
                {
                  label: !selectedBranchId
                    ? 'Select branch first'
                    : staffs && staffs.data.length === 0
                      ? 'No teachers in this branch'
                      : 'All teachers',
                  value: '',
                },
                ...(staffs?.data || []).map((s: any) => ({
                  label: s.fullname,
                  value: s.id,
                })),
              ]}
            />
          </div>
        )}
      </div>
      </div>

      {/* Period management (when branch selected & class view) */}
      {selectedBranchId && viewMode === 'CLASS' && (
        <PeriodManager
          branchId={selectedBranchId}
          periods={activePeriods}
          showAsCompact={!!selectedClassId}
        />
      )}

      {/* Whole school: every class (or teacher) for one day, until one is picked */}
      {selectedBranchId && !(viewMode === 'CLASS' ? selectedClassId : selectedStaffId) && (
        <WholeSchoolTimetable
          branchId={selectedBranchId}
          by={viewMode === 'CLASS' ? 'class' : 'teacher'}
          onOpen={(id) => (viewMode === 'CLASS' ? setSelectedClassId(id) : setSelectedStaffId(id))}
        />
      )}

      {(viewMode === 'CLASS' ? selectedClassId : selectedStaffId) && (
        <Button variant="ghost" size="sm" className="-mb-3 -ms-2" onClick={() => (viewMode === 'CLASS' ? setSelectedClassId('') : setSelectedStaffId(''))}>
          <span className="rtl:rotate-180">←</span>{' '}{tr('Whole school')}
        </Button>
      )}

      {/* Timetable grid */}
      {(viewMode === 'CLASS' ? selectedClassId : selectedStaffId) && (
        <>
          {isTimetableLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-8 w-full" />
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : activePeriods.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="text-muted-foreground">
                  {tr('No periods defined for this branch. Add periods first to build the timetable.')}
                </p>
              </CardContent>
            </Card>
          ) : (
            <TimetableGrid
              periods={activePeriods}
              dayPeriods={activeData?.dayPeriods}
              days={activeData?.days}
              timetable={timetableToDisplay}
              subjects={subjects?.data || []}
              staffs={staffs?.data || []}
              classId={selectedClassId}
              isFetching={isFetching}
              onEntrySaved={() => refetchClass()}
              readOnly={viewMode === 'TEACHER'}
              viewType={viewMode}
            />
          )}
        </>
      )}

      {/* Empty state */}
      {!selectedBranchId && (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground">
              {tr('Select a branch and class to view or edit the timetable.')}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Auto-generator modal */}
      {selectedBranchId && (
        <AutoGeneratorDialog
          open={autoGenOpen}
          onOpenChange={setAutoGenOpen}
          branchId={selectedBranchId}
          currentClassId={selectedClassId}
          currentClassName={classes?.data?.find((c: any) => c.id === selectedClassId)?.name}
          classes={classes?.data || []}
          onGenerated={() => refetchClass()}
        />
      )}
    </div>
  )
}
