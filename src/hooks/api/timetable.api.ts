import { api } from '../../lib/api'

// ===== Types =====

export type PeriodType =
  | 'ACADEMIC'
  | 'BREAK'
  | 'ASSEMBLY'
  | 'SPORTS'
  | 'PREP'
  | 'CLUB'

export interface TimetablePeriod {
  id: string
  schoolId: string
  branchId: string
  label: string
  startTime: string
  endTime: string
  isBreak: boolean
  periodType?: PeriodType
  globalActivityName?: string | null
  sortOrder: number
  /** Set when the period belongs to a day with its own times (e.g. a short Friday). */
  day?: WeekDay | null
  createdAt: string
  updatedAt: string
}

export interface TimetableEntry {
  id: string
  periodId: string
  subject: { id: string; name: string } | null
  staff: { id: string; fullname: string } | null
  class?: { id: string; name: string; level: string } | null
  isSport: boolean
  isLocked?: boolean
  isGlobal?: boolean
  note?: string | null
}

export type WeekDay =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY'
  | 'SUNDAY'

/** Days the school runs, and each day's periods (a day with its own times has its own list). */
export interface DayPeriodsInfo {
  days?: Array<WeekDay>
  dayPeriods?: Partial<Record<WeekDay, Array<TimetablePeriod>>>
}

/** The periods of one day: its own when it has its own times, otherwise the normal ones. */
export const periodsOfDay = (data: { periods: Array<TimetablePeriod> } & DayPeriodsInfo, day: WeekDay) =>
  data.dayPeriods?.[day] ?? data.periods

export const SCHOOL_DAYS: Array<WeekDay> = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY']

export interface ClassTimetableResponse extends DayPeriodsInfo {
  classId: string
  className: string
  periods: Array<TimetablePeriod>
  timetable: Record<WeekDay, Array<TimetableEntry | null>>
}

export interface TeacherTimetableResponse extends DayPeriodsInfo {
  staffId: string
  staffName: string
  periods: Array<TimetablePeriod>
  timetable: Record<WeekDay, Array<TimetableEntry | null>>
}

export interface CreatePeriodDTO {
  branchId: string
  label: string
  startTime: string
  endTime: string
  isBreak?: boolean
  periodType?: PeriodType
  globalActivityName?: string
  sortOrder?: number
}

export interface SetEntryDTO {
  classId: string
  periodId: string
  day: WeekDay
  subjectId?: string | null
  staffId?: string | null
  isSport?: boolean
  isLocked?: boolean
  note?: string | null
  /** The subject has another teacher in this class: make this one its teacher. */
  replace?: boolean
}

export interface GenerateTimetableDTO {
  branchId: string
  classIds?: Array<string>
  academicDays?: Array<WeekDay>
  preferMorningCoreSubjects?: boolean
  spreadSubjectsAcrossDays?: boolean
  respectDoublePeriods?: boolean
  commit?: boolean
  clearExistingUnlocked?: boolean
  /** Rebuild a previewed option exactly (from its response); leave out for a new option. */
  seed?: number
}

export interface GenerateTimetableResponse {
  success: boolean
  committed: boolean
  totalSlotsNeeded: number
  totalSlotsAllocated: number
  conflictsCount: number
  conflicts: Array<{
    classId: string
    className: string
    subjectId: string
    subjectName: string
    staffId: string
    staffName: string
    isDouble: boolean
    reason: string
  }>
  statistics: {
    totalClasses: number
    totalTeachers: number
    academicPeriodsPerDay: number
    academicDaysCount: number
    totalAcademicSlotsAvailable: number
    utilizationRate: string
  }
  generatedEntriesCount: number
  /** Pass back to commit this exact option. */
  seed: number
  /** The previewed option, with names (not sent when committing). */
  draft?: GeneratedDraft
}

export interface GeneratedDraft {
  classes: Array<{ id: string; name: string }>
  days: Array<WeekDay>
  periods: Array<{ id: string; label: string; startTime: string; endTime: string; isBreak: boolean; day: WeekDay | null }>
  /** Each day's periods in order (breaks included). */
  dayPeriodIds: Partial<Record<WeekDay, Array<string>>>
  lessons: Array<{ classId: string; day: WeekDay; periodId: string; subject: string; teacher: string; locked: boolean }>
}

// ===== API Functions =====

/** Where the timetable API lives. The staff portal's copy points these at /staff/admin. */
export const TT_PATHS = {
  timetable: '/school/timetable',
  classes: '/school/class',
  classDetail: (classId: string) => `/school/class/${classId}`,
  subjects: '/school/subject',
  staffs: '/school/staff',
}

export interface BellScheduleDTO {
  branchId: string
  startTime: string
  endTime: string
  breakAt: string | null
  breakMinutes: number
  periodMinutes: number
  /** Only these days get these times (e.g. Friday); leave out for the normal day. */
  days?: Array<WeekDay>
}

export interface DaySchedule {
  day: WeekDay
  custom: boolean
  settings: Omit<BellScheduleDTO, 'branchId' | 'days'> | null
  teachingPeriods: number
  periods: Array<TimetablePeriod>
}

export interface ScheduleOverview {
  normal: { settings: Omit<BellScheduleDTO, 'branchId' | 'days'> | null; periods: Array<TimetablePeriod> }
  days: Array<DaySchedule>
}

/** Defaults every school starts with; all editable. */
export const DEFAULT_BELL_SCHEDULE: Omit<BellScheduleDTO, 'branchId'> = {
  startTime: '08:00',
  endTime: '14:00',
  breakAt: '10:40',
  breakMinutes: 40,
  periodMinutes: 40,
}

export interface TimetableOverview extends DayPeriodsInfo {
  school: { schoolName: string; logo: string | null } | null
  branch: { id: string; name: string }
  periods: Array<TimetablePeriod>
  items: Array<{ id: string; name: string; timetable: Record<WeekDay, Array<TimetableEntry | null>> }>
}

export interface SlotSwap {
  classId: string
  from: { day: WeekDay; periodId: string }
  to: { day: WeekDay; periodId: string }
}

/** Marks an explicit free period in a cell (no lesson, kept by the auto-generator). */
export const FREE_PERIOD_NOTE = 'Free period'
export const isFreePeriod = (e?: TimetableEntry | null) => !!e && !e.subject && e.note === FREE_PERIOD_NOTE

export const timetableApi = {
  // Period CRUD
  getPeriods: async (branchId: string) => {
    const response = await api.get<any>(`${TT_PATHS.timetable}/period`, {
      params: { branchId },
    })
    return response.data.data as Array<TimetablePeriod>
  },

  createPeriod: async (data: CreatePeriodDTO) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/period`, data)
    return response.data.data as TimetablePeriod
  },

  editPeriod: async (periodId: string, data: Partial<CreatePeriodDTO>) => {
    const response = await api.patch<any>(
      `${TT_PATHS.timetable}/period/${periodId}`,
      data,
    )
    return response.data.data as TimetablePeriod
  },

  deletePeriods: async (periodIds: Array<string>) => {
    const response = await api.delete<any>(`${TT_PATHS.timetable}/period`, {
      data: { periodIds },
    })
    return response.data
  },

  // Timetable entries
  getClassTimetable: async (classId: string) => {
    const response = await api.get<any>(`${TT_PATHS.timetable}/class/${classId}`)
    return response.data.data as ClassTimetableResponse
  },

  getTeacherTimetable: async (staffId: string) => {
    const response = await api.get<any>(`${TT_PATHS.timetable}/teacher/${staffId}`)
    return response.data.data as TeacherTimetableResponse
  },

  setEntry: async (data: SetEntryDTO) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/entry`, data)
    // The message says when the class's subjects / teachers were updated to match.
    return { message: response.data.message as string, entry: response.data.data }
  },

  removeEntry: async (entryId: string) => {
    const response = await api.delete<any>(`${TT_PATHS.timetable}/entry/${entryId}`)
    return response.data
  },

  bulkSetEntries: async (
    classId: string,
    entries: Array<Omit<SetEntryDTO, 'classId'>>,
  ) => {
    const response = await api.post<any>(
      `${TT_PATHS.timetable}/class/${classId}/bulk`,
      { entries },
    )
    return response.data
  },

  // Timetable Engine
  generateTimetable: async (data: GenerateTimetableDTO) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/generate`, data)
    return response.data.data as GenerateTimetableResponse
  },

  validateSlot: async (data: {
    branchId: string
    classId: string
    periodId: string
    day: WeekDay
    staffId?: string | null
    subjectId?: string | null
    currentEntryId?: string | null
  }) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/validate-slot`, data)
    return response.data.data as {
      valid: boolean
      errors: Array<string>
      warnings: Array<string>
    }
  },

  /** Swap two slots in a class (or many at once). All succeed together or none do. */
  swapSlots: async (swaps: Array<SlotSwap>) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/swap`, { swaps })
    return { message: response.data.message as string }
  },

  // Bell schedule & printing
  applyBellSchedule: async (data: BellScheduleDTO) => {
    const response = await api.post<any>(`${TT_PATHS.timetable}/period/schedule`, data)
    return { message: response.data.message as string, periods: response.data.data as Array<TimetablePeriod> }
  },

  getSchedule: async (branchId: string) => {
    const response = await api.get<any>(`${TT_PATHS.timetable}/schedule`, { params: { branchId } })
    return response.data.data as ScheduleOverview
  },

  resetDaySchedule: async (branchId: string, day: WeekDay) => {
    const response = await api.delete<any>(`${TT_PATHS.timetable}/schedule/${day}`, { params: { branchId } })
    return { message: response.data.message as string }
  },

  getOverview: async (branchId: string, by: 'class' | 'teacher') => {
    const response = await api.get<any>(`${TT_PATHS.timetable}/branch/${branchId}/overview`, { params: { by } })
    return response.data.data as TimetableOverview
  },

  // Lookups for the grid (limit is generous so big schools see every teacher)
  getClasses: async (branchId: string) => {
    const response = await api.get<any>(TT_PATHS.classes, { params: { branchId, page: 1, limit: 200 } })
    return { data: (response.data.data?.classes || []) as Array<{ id: string; name: string }> }
  },
  getSubjects: async (branchId: string) => {
    const response = await api.get<any>(TT_PATHS.subjects, { params: { branchId, page: 1, limit: 200 } })
    return { data: (response.data.data?.subjects || []) as Array<{ id: string; name: string }> }
  },
  getStaffs: async (branchId: string) => {
    const response = await api.get<any>(TT_PATHS.staffs, { params: { branchId, page: 1, limit: 200 } })
    return { data: (response.data.data?.staffs || []) as Array<{ id: string; fullname: string }> }
  },
  /** The class's subjects and who teaches each (used to pre-fill the teacher). */
  getClassSubjects: async (classId: string) => {
    const response = await api.get<any>(TT_PATHS.classDetail(classId))
    return (response.data.data?.subjectAssignments || []) as Array<{
      id: string
      subject: { id: string; name: string }
      teacher: { id: string; fullname: string } | null
    }>
  },

  toggleLockEntry: async (entryId: string, isLocked: boolean) => {
    const response = await api.patch<any>(
      `${TT_PATHS.timetable}/entry/${entryId}/lock`,
      { isLocked },
    )
    return response.data.data
  },
}

