/** Student attendance analysis, as the API returns it (same on the school and staff portals). */

export type Group = 'week' | 'month' | 'term'

export interface Tally {
  present: number
  absent: number
  marks: number
  percent: number | null
}

export interface Bucket {
  key: string
  label: string
  from: string
  to: string
  daysOpen: number
  timesOpened: number
  registersTaken: number
  registersMissing: number
  boys: Tally
  girls: Tally
  all: Tally
  averageAttendance: number | null
}

export interface Roll {
  boys: number
  girls: number
  other: number
  total: number
}

export interface TermInfo {
  id: string
  name: string
  session: string | null
  startDate: string
  endDate: string
}

export interface StudentRow {
  id: string
  fullname: string
  regNumber: string | null
  gender: 'boys' | 'girls' | 'other'
  present: number
  late: number
  absent: number
  excused: number
  marks: number
  percent: number | null
  absentStreak: number
}

export interface ClassAnalysis {
  class: { id: string; name: string; formMaster: string | null }
  term: TermInfo | null
  /** The current term is over and no term covers today (next term not set up yet). */
  termEnded?: boolean
  from: string
  to: string
  group: Group
  sessionsPerDay: number
  alertBelowPercent: number | null
  roll: Roll
  total: Bucket | null
  buckets: Array<Bucket>
  students: Array<StudentRow>
  closed: Array<{ date: string; reason: string }>
}

export interface SchoolAnalysis {
  term: TermInfo | null
  /** The current term is over and no term covers today (next term not set up yet). */
  termEnded?: boolean
  from: string
  to: string
  group: Group
  sessionsPerDay: number
  daysOpen: number
  timesOpened: number
  roll: Roll
  total: Bucket | null
  buckets: Array<Bucket>
  classes: Array<{
    classId: string
    className: string
    formMaster: string | null
    roll: Roll
    boys: Tally
    girls: Tally
    all: Tally
    registersTaken: number
    registersMissing: number
    lastTaken: string | null
  }>
  closed: Array<{ date: string; reason: string }>
}

export interface RegisterSheet extends ClassAnalysis {
  school: { schoolName: string; logo: string | null; address: string | null } | null
  days: Array<{ date: string; weekday: number; open: boolean; reason: string | null }>
  /** studentId → "YYYY-MM-DD:period" → status */
  marks: Partial<Record<string, Partial<Record<string, string>>>>
}
