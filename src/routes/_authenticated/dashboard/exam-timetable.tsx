import { createFileRoute } from '@tanstack/react-router'
import { ExamTimetableAdmin } from '@/components/exam-timetable/exam-timetable-admin'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'

export const Route = createFileRoute('/_authenticated/dashboard/exam-timetable')({
  component: ExamTimetablePage,
})

function ExamTimetablePage() {
  const { data } = useBranchesQuery()
  const branches = ((data ?? []) as Array<{ id: string; name: string }>).map((b) => ({ id: b.id, name: b.name }))
  return <ExamTimetableAdmin base="/school/exam-timetable" branches={branches} />
}
