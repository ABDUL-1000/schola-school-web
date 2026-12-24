import type { ApiResponse } from '@/types'
import { api } from '@/lib/api'

export interface AttendanceOverview {
  totalStudent: number
  presentStudent: number
  absentStudent: number
  date: string
}

export type AttendanceType = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED'

export interface AttendanceRecord {
  student: {
    id: string
    fullname: string | null
    firstName: string | null
    lastName: string | null
    regNumber: string | null
    profileImage: string | null
  }
  attendance: {
    id: string
    status: AttendanceType
    remark: string | null
    date: string
    teacher?: {
      fullname: string | null
    } | null
  } | null
}

export const attendanceApi = {
  getClassOverview: async (classId: string, date?: string) => {
    const params = date ? { date } : {}
    const response = await api.get<ApiResponse<AttendanceOverview>>(
      `/school/attendance/class/${classId}/overview`,
      { params }
    )
    return response.data.data
  },

  getClassAttendanceRecords: async (classId: string, date?: string) => {
    const params = date ? { date } : {}
    const response = await api.get<ApiResponse<Array<AttendanceRecord>>>(
      `/school/attendance/class/${classId}/records`,
      { params }
    )
    return response.data.data
  },

  // Staff Attendance Management (Admin)
  getStaffAttendanceOverview: async (date?: string, branchId?: string) => {
    const params: any = {}
    if (date) params.date = date
    if (branchId) params.branchId = branchId
    const response = await api.get<ApiResponse<{
      date: string
      overview: {
        totalStaff: number
        presentCount: number
        lateCount: number
        absentCount: number
        excusedCount: number
        unmarkedCount: number
        totalAttended: number
        attendanceRate: number
        totalLateFees: number
      }
    }>>('/school/attendance/staff/overview', { params })
    return response.data.data
  },

  getDailyStaffAttendance: async (date?: string, branchId?: string, departmentId?: string) => {
    const params: any = {}
    if (date) params.date = date
    if (branchId) params.branchId = branchId
    if (departmentId) params.departmentId = departmentId
    const response = await api.get<ApiResponse<{
      date: string
      roster: Array<{
        staff: {
          id: string
          fullname: string
          email: string
          phone: string
          profileImage: string | null
          roles: string
          title: string | null
          branch: { id: string; name: string } | null
          department: { id: string; name: string } | null
        }
        attendance: {
          id: string
          status: AttendanceType
          checkinTime: string | null
          checkoutTime: string | null
          lateMinutes: number
          lateFee: number
          markedBy: string | null
          remark: string | null
        } | null
      }>
    }>>('/school/attendance/staff/daily', { params })
    return response.data.data
  },

  markStaffAttendance: async (payload: {
    staffId: string
    date: string
    status: AttendanceType
    checkinTime?: string
    checkoutTime?: string
    remark?: string
    lateMinutes?: number
    lateFee?: number
  }) => {
    const response = await api.post<ApiResponse<any>>('/school/attendance/staff/mark', payload)
    return response.data
  },

  bulkMarkStaffAttendance: async (payload: {
    staffIds: Array<string>
    date: string
    status: AttendanceType
    remark?: string
  }) => {
    const response = await api.post<ApiResponse<any>>('/school/attendance/staff/bulk-mark', payload)
    return response.data
  },

  getAttendanceSettings: async () => {
    const response = await api.get<ApiResponse<{
      workdayStartTime: string
      workdayClosingTime: string
      lateArrivalThresholdMinutes: number
      staffLateFee: number
      /** Staff take a selfie when they clock in (kept 60 days). */
      clockInSelfie?: boolean
      /** Staff may clock in from the staff website, not only the app. */
      allowWebClockIn?: boolean
    }>>('/school/attendance/staff/settings')
    return response.data.data
  },

  updateAttendanceSettings: async (payload: {
    workdayStartTime?: string
    workdayClosingTime?: string
    lateArrivalThresholdMinutes?: number
    staffLateFee?: number
    clockInSelfie?: boolean
    allowWebClockIn?: boolean
  }) => {
    const response = await api.put<ApiResponse<any>>('/school/attendance/staff/settings', payload)
    return response.data
  },

  getStaffAttendanceProfile: async (staffId: string, month?: number, year?: number) => {
    const params: any = {}
    if (month) params.month = month
    if (year) params.year = year
    const response = await api.get<ApiResponse<{
      staff: any
      overview: {
        onTimeArrivals: number
        lateArrivals: number
        absentDays: number
        excusedDays: number
        totalLateFees: number
        attendanceRate: number
        month: number
        year: number
      }
      records: Array<any>
    }>>(`/school/attendance/staff/${staffId}/history`, { params })
    return response.data.data
  },

  // Where staff must be to clock in
  listClockInLocations: async () => {
    const response = await api.get<ApiResponse<Array<ClockInLocation>>>('/school/attendance/staff/locations')
    return response.data.data
  },

  createClockInLocation: async (payload: ClockInLocationInput) => {
    const response = await api.post<ApiResponse<ClockInLocation>>('/school/attendance/staff/locations', payload)
    return response.data
  },

  updateClockInLocation: async ({ id, ...payload }: ClockInLocationInput & { id: string }) => {
    const response = await api.patch<ApiResponse<ClockInLocation>>(`/school/attendance/staff/locations/${id}`, payload)
    return response.data
  },

  deleteClockInLocation: async (id: string) => {
    const response = await api.delete<ApiResponse<null>>(`/school/attendance/staff/locations/${id}`)
    return response.data
  },

  /** Phones and browsers staff clock in from (waiting requests first). */
  listStaffDevices: async (params: { status?: StaffDeviceStatus; staffId?: string } = {}) => {
    const response = await api.get<ApiResponse<Array<StaffDevice>>>('/school/attendance/staff/devices', { params })
    return response.data.data
  },

  decideStaffDevice: async ({ id, action }: { id: string; action: 'APPROVE' | 'REJECT' | 'REVOKE' }) => {
    const response = await api.post<ApiResponse<{ message: string }>>(`/school/attendance/staff/devices/${id}/decide`, { action })
    return response.data
  },

  /** A link to a clock-in selfie that works for 10 minutes. */
  getClockInSelfie: async (attendanceId: string) => {
    const response = await api.get<ApiResponse<{ url: string; takenAt: string | null }>>(`/school/attendance/staff/records/${attendanceId}/selfie`)
    return response.data.data
  },
}

export type StaffDeviceStatus = 'APPROVED' | 'PENDING' | 'REJECTED' | 'REVOKED'
export interface StaffDevice {
  id: string
  kind: 'APP' | 'WEB'
  label: string
  status: StaffDeviceStatus
  requestedAt: string
  decidedAt: string | null
  lastUsedAt: string | null
  staff: { id: string; fullname: string; profileImage: string | null; title: string | null }
}

/** A place staff must be at to clock in. */
export interface ClockInLocation {
  id: string
  name: string
  latitude: number
  longitude: number
  radiusMeters: number
  branchId: string | null
  branch?: { id: string; name: string } | null
}

export interface ClockInLocationInput {
  name: string
  latitude: number
  longitude: number
  radiusMeters: number
  /** null = every branch */
  branchId: string | null
}
