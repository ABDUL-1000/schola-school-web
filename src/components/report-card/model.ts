import type { ReportTemplate } from './template'
import { reportLang, reportText } from './lang'

/**
 * Everything a report card layout needs, worked out once from the report card
 * data (same shape on every portal) and the school's design.
 */
export type ReportSlot = 'ca1' | 'ca2' | 'ca3' | 'assignment' | 'exam'
export type ReportColumn = { slot: ReportSlot; name: string; maxScore: number }

const SLOT_FIELD: Record<ReportSlot, string> = {
  ca1: 'ca1Score',
  ca2: 'ca2Score',
  ca3: 'ca3Score',
  assignment: 'assignmentScore',
  exam: 'examTotal',
}

export type ReportModel = ReturnType<typeof buildReportModel>

export function buildReportModel(data: any, t: ReportTemplate, language?: string | null) {
  const tx = reportText(reportLang(data, language))
  const { L } = tx
  const { school, config } = data
  // Values the system fills in (term names, gender, grade remarks, positions…)
  // follow the school's language; anything the school typed itself is kept.
  const student = { ...data.student, gender: data.student?.gender ? L(String(data.student.gender)) : data.student?.gender }
  const term = { ...data.term, name: data.term?.name ? L(data.term.name) : data.term?.name }
  const reportSheet = data.reportSheet
    ? {
        ...data.reportSheet,
        classPositionFormatted: tx.position(data.reportSheet.classPositionFormatted),
        formTeacherRemark: data.reportSheet.formTeacherRemark ? L(data.reportSheet.formTeacherRemark) : data.reportSheet.formTeacherRemark,
        principalRemark: data.reportSheet.principalRemark ? L(data.reportSheet.principalRemark) : data.reportSheet.principalRemark,
      }
    : data.reportSheet
  const subjects = ((data.subjects ?? []) as Array<any>).map((sub) => ({
    ...sub,
    subjectPositionFormatted: tx.position(sub.subjectPositionFormatted),
    teacherRemark: sub.teacherRemark ? L(sub.teacherRemark) : sub.teacherRemark,
    gradeRemark: sub.gradeRemark ? L(sub.gradeRemark) : sub.gradeRemark,
  }))

  // Columns come from the school's assessment setup (e.g. CA 1, CA 2, Exam).
  const columns: Array<ReportColumn> = (config?.reportColumns?.length
    ? (config.reportColumns as Array<ReportColumn>)
    : ([
        { slot: 'ca1', name: 'CA 1', maxScore: 20 },
        { slot: 'ca2', name: 'CA 2', maxScore: 20 },
        { slot: 'exam', name: 'Exam', maxScore: 60 },
      ] as Array<ReportColumn>)
  ).map((c) => ({ ...c, name: L(c.name) }))
  const caColumns = columns.filter((c) => c.slot !== 'exam')
  const examColumn = columns.find((c) => c.slot === 'exam')
  const caMax = caColumns.reduce((a, c) => a + (Number(c.maxScore) || 0), 0)

  // The school chooses: every position (default), only 1st–3rd, or none.
  const positionMode: 'ALL' | 'TOP_3' | 'NONE' = config?.positionDisplay || 'ALL'
  const showClassPosition = positionMode !== 'NONE'
  const showSubjectPosition = showClassPosition && t.sections.subjectPosition
  // Positions the school hides come back empty; print a blank, not a dash.
  const blank = positionMode === 'TOP_3' ? '' : '-'

  const affective = Object.entries((reportSheet?.affectiveDomain ?? {}) as Record<string, number>).map(
    ([k, v]) => [L(k), v] as [string, number],
  )
  const psychomotor = Object.entries((reportSheet?.psychomotorDomain ?? {}) as Record<string, number>).map(
    ([k, v]) => [L(k), v] as [string, number],
  )

  const gradeKey: Array<{ grade: string; min: number; max: number; remark: string }> = (config?.gradeKey || []).map(
    (g: { grade: string; min: number; max: number; remark: string }) => ({ ...g, remark: L(g.remark) }),
  )

  const nextTerm = reportSheet?.nextTermBegins
    ? tx.date(new Date(reportSheet.nextTermBegins))
    : L('To be announced')

  const address = [school?.address || '', school?.city, school?.state].filter(Boolean).join(', ')
  const contact = [school?.phone && `${L('Tel')}: ${school.phone}`, school?.email && `${L('Email')}: ${school.email}`].filter(Boolean).join(' | ')

  const score = (sub: any, slot: ReportSlot) => Number(sub[SLOT_FIELD[slot]] ?? 0)
  const show = (n: unknown) => (Number(n) > 0 ? String(n) : '-')

  return {
    school,
    student,
    term,
    reportSheet,
    subjects,
    columns,
    caColumns,
    examColumn,
    caMax,
    examMax: examColumn?.maxScore ?? 60,
    examName: examColumn?.name || L('Exam'),
    positionMode,
    showClassPosition,
    showSubjectPosition,
    blank,
    affective,
    psychomotor,
    hasDomains: (t.sections.affective && affective.length > 0) || (t.sections.psychomotor && psychomotor.length > 0),
    gradeKey,
    nextTerm,
    address,
    contact,
    principalSignature: t.principalSignatureUrl || config?.principalSignatureUrl || null,
    stamp: t.stampUrl || config?.schoolStampUrl || null,
    score,
    show,
    ...tx,
  }
}

/** Colour class for a grade: A's green, F's red. */
export const gradeTone = (grade?: string) =>
  grade?.startsWith('A') ? 'text-green-700' : grade?.startsWith('F') ? 'text-red-600' : 'text-gray-900'
