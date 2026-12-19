import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { format } from 'date-fns'
import {
  useStaffAttendanceOverview,
  useDailyStaffAttendance,
  useMarkStaffAttendanceMutation,
  useBulkMarkStaffAttendanceMutation,
  useAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
  useStaffAttendanceProfileQuery,
  useStaffDevicesQuery,
} from '@/hooks/queries/attendance.queries'
import { ClockInSelfieDialog, StaffDevicesDialog } from '@/components/attendance/staff-devices-dialog'
import { useBranchesQuery } from '@/hooks/queries/branch.queries'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { CustomSelect } from '@/components/ui/custom-select'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { toast } from '@/lib/toast'
import {
  Users,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CalendarCheck,
  Receipt,
  Settings2,
  Search,
  History,
  Pencil,
  RotateCcw,
  CheckCheck,
  Calendar,
  Building2,
  Loader2,
  AlertCircle,
  FileSpreadsheet,
  MapPin,
  Smartphone,
  Camera,
} from 'lucide-react'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { ClockInLocationsDialog } from '@/components/attendance/clock-in-locations-dialog'
import { BranchSelect } from '@/components/pickers'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute(
  '/_authenticated/dashboard/attendance/staff',
)({
  // ?devices=1 opens the phone requests (link in the "new phone" notification/email).
  validateSearch: (s: Record<string, unknown>): { devices?: 1 } => (s.devices === 1 || s.devices === '1' ? { devices: 1 } : {}),
  component: StaffAttendancePage,
})

function StaffAttendancePage() {
  const [selectedDate, setSelectedDate] = useState<string>(
    format(new Date(), 'yyyy-MM-dd'),
  )
  const [selectedBranchId, setSelectedBranchId] = useState<string>('')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Queries
  const { data: branches } = useBranchesQuery()
  const {
    data: overviewData,
    isLoading: isOverviewLoading,
    refetch: refetchOverview,
  } = useStaffAttendanceOverview(selectedDate, selectedBranchId || undefined)

  const {
    data: dailyData,
    isLoading: isDailyLoading,
    refetch: refetchDaily,
  } = useDailyStaffAttendance(selectedDate, selectedBranchId || undefined)

  const { data: settingsData, refetch: refetchSettings } =
    useAttendanceSettingsQuery()

  // Mutations
  const markMutation = useMarkStaffAttendanceMutation()
  const bulkMarkMutation = useBulkMarkStaffAttendanceMutation()
  const updateSettingsMutation = useUpdateAttendanceSettingsMutation()

  // Dialog states
  const [overrideModalOpen, setOverrideModalOpen] = useState(false)
  const [selectedStaffForOverride, setSelectedStaffForOverride] = useState<any>(null)
  const [overrideForm, setOverrideForm] = useState({
    status: 'PRESENT',
    checkinTime: '',
    checkoutTime: '',
    lateMinutes: 0,
    lateFee: 0,
    remark: '',
  })

  const [settingsModalOpen, setSettingsModalOpen] = useState(false)
  const [locationsOpen, setLocationsOpen] = useState(false)
  const search = Route.useSearch()
  const [devicesOpen, setDevicesOpen] = useState(search.devices === 1)
  const waitingPhones = (useStaffDevicesQuery().data ?? []).filter((d) => d.status === 'PENDING').length
  const [selfieFor, setSelfieFor] = useState<{ id: string; name: string } | null>(null)
  const [settingsForm, setSettingsForm] = useState({
    workdayStartTime: '08:00',
    workdayClosingTime: '16:00',
    lateArrivalThresholdMinutes: 15,
    staffLateFee: 500,
    clockInSelfie: false,
    allowWebClockIn: true,
  })

  const [historyModalOpen, setHistoryModalOpen] = useState(false)
  const [selectedStaffForHistory, setSelectedStaffForHistory] = useState<any>(null)
  const { data: staffHistoryData, isLoading: isStaffHistoryLoading } =
    useStaffAttendanceProfileQuery(selectedStaffForHistory?.id)

  const overview = overviewData?.overview || {
    totalStaff: 0,
    presentCount: 0,
    lateCount: 0,
    absentCount: 0,
    excusedCount: 0,
    unmarkedCount: 0,
    totalAttended: 0,
    attendanceRate: 0,
    totalLateFees: 0,
  }

  // Filter staff by search query
  const roster = (dailyData?.roster || []).filter((item: any) => {
    if (!searchQuery.trim()) return true
    const query = searchQuery.toLowerCase()
    return (
      item.staff.fullname.toLowerCase().includes(query) ||
      item.staff.email.toLowerCase().includes(query) ||
      (item.staff.department?.name || '').toLowerCase().includes(query)
    )
  })

  // Open override modal
  const handleOpenOverride = (item: any) => {
    setSelectedStaffForOverride(item)
    const att = item.attendance
    setOverrideForm({
      status: att?.status || 'PRESENT',
      checkinTime: att?.checkinTime
        ? format(new Date(att.checkinTime), "yyyy-MM-dd'T'HH:mm")
        : `${selectedDate}T08:00`,
      checkoutTime: att?.checkoutTime
        ? format(new Date(att.checkoutTime), "yyyy-MM-dd'T'HH:mm")
        : '',
      lateMinutes: att?.lateMinutes || 0,
      lateFee: att?.lateFee || 0,
      remark: att?.remark || '',
    })
    setOverrideModalOpen(true)
  }

  // Submit override
  const handleSaveOverride = () => {
    if (!selectedStaffForOverride) return
    markMutation.mutate(
      {
        staffId: selectedStaffForOverride.staff.id,
        date: selectedDate,
        status: overrideForm.status as any,
        checkinTime: overrideForm.checkinTime || undefined,
        checkoutTime: overrideForm.checkoutTime || undefined,
        lateMinutes: Number(overrideForm.lateMinutes),
        lateFee: Number(overrideForm.lateFee),
        remark: overrideForm.remark,
      },
      {
        onSuccess: () => {
          toast.success(tr('Staff attendance updated successfully!'))
          setOverrideModalOpen(false)
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || tr('Failed to update attendance'))
        },
      },
    )
  }

  // Open settings
  const handleOpenSettings = () => {
    if (settingsData) {
      setSettingsForm({
        workdayStartTime: settingsData.workdayStartTime || '08:00',
        workdayClosingTime: settingsData.workdayClosingTime || '16:00',
        lateArrivalThresholdMinutes: settingsData.lateArrivalThresholdMinutes ?? 15,
        staffLateFee: settingsData.staffLateFee ?? 500,
        clockInSelfie: settingsData.clockInSelfie ?? false,
        allowWebClockIn: settingsData.allowWebClockIn ?? true,
      })
    }
    setSettingsModalOpen(true)
  }

  // Save settings
  const handleSaveSettings = () => {
    updateSettingsMutation.mutate(
      {
        workdayStartTime: settingsForm.workdayStartTime,
        workdayClosingTime: settingsForm.workdayClosingTime,
        lateArrivalThresholdMinutes: Number(settingsForm.lateArrivalThresholdMinutes),
        staffLateFee: Number(settingsForm.staffLateFee),
        clockInSelfie: settingsForm.clockInSelfie,
        allowWebClockIn: settingsForm.allowWebClockIn,
      },
      {
        onSuccess: () => {
          toast.success(tr('School attendance policy updated!'))
          setSettingsModalOpen(false)
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || tr('Failed to update settings'))
        },
      },
    )
  }

  // Bulk mark unmarked as Absent
  const handleMarkUnmarkedAbsent = async () => {
    const unmarkedStaffIds = (dailyData?.roster || [])
      .filter((r: any) => !r.attendance)
      .map((r: any) => r.staff.id)

    if (unmarkedStaffIds.length === 0) {
      toast.info(tr('All staff already have attendance marked for this date.'))
      return
    }

    if (
      !(await confirmDialog({
        title: `Mark ${unmarkedStaffIds.length} staff absent?`,
        description: `Everyone not yet marked for ${selectedDate} will be marked ABSENT.`,
        confirmText: 'Mark absent',
      }))
    ) {
      return
    }

    bulkMarkMutation.mutate(
      {
        staffIds: unmarkedStaffIds,
        date: selectedDate,
        status: 'ABSENT',
        remark: 'System marked: Unannounced absence at close of day',
      },
      {
        onSuccess: () => {
          toast.success(tr('Marked {{length}} staff as absent.', { length: unmarkedStaffIds.length }))
        },
        onError: (err: any) => {
          toast.error(err?.response?.data?.message || tr('Bulk mark failed'))
        },
      },
    )
  }

  const renderStatusBadge = (attendance: any) => {
    if (!attendance) {
      return (
        <Badge variant="outline" className="text-[11px] text-muted-foreground bg-muted/30">
          {tr('Not Clocked In')}
        </Badge>
      )
    }

    switch (attendance.status) {
      case 'PRESENT':
        return (
          <Badge className="bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 border-emerald-500/20 text-[11px] gap-1 font-medium">
            <CheckCircle2 className="h-3 w-3" />{' '}{tr('On Time')}
          </Badge>
        )
      case 'LATE':
        return (
          <Badge className="bg-amber-500/10 text-amber-600 hover:bg-amber-500/20 border-amber-500/20 text-[11px] gap-1 font-medium">
            <Clock className="h-3 w-3" />{' '}{tr('Late (')}{attendance.lateMinutes}m)
          </Badge>
        )
      case 'EXCUSED':
        return (
          <Badge className="bg-blue-500/10 text-blue-600 hover:bg-blue-500/20 border-blue-500/20 text-[11px] gap-1 font-medium">
            <CalendarCheck className="h-3 w-3" />{' '}{tr('Excused')}
          </Badge>
        )
      case 'ABSENT':
        return (
          <Badge className="bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 border-rose-500/20 text-[11px] gap-1 font-medium">
            <AlertTriangle className="h-3 w-3" />{' '}{tr('Absent')}
          </Badge>
        )
      default:
        return (
          <Badge variant="outline" className="text-[11px]">
            {attendance.status}
          </Badge>
        )
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {tr('Staff & Teacher Attendance')}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            {tr('Monitor daily teacher clock-ins, punctuality metrics, late penalties, and policy enforcement.')}
          </p>
        </div>

        {/* Wraps on phones: two buttons per row, the bulk action full width underneath. */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={handleOpenSettings}
            className="text-xs gap-1.5 h-9"
          >
            <Settings2 className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{tr('Attendance Policy')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocationsOpen(true)}
            className="text-xs gap-1.5 h-9"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{tr('Clock-in Locations')}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDevicesOpen(true)}
            className="text-xs gap-1.5 h-9"
          >
            <Smartphone className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{tr('Staff Phones')}</span>
            {waitingPhones > 0 && (
              <span className="rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">{waitingPhones}</span>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkUnmarkedAbsent}
            disabled={bulkMarkMutation.isPending || overview.unmarkedCount === 0}
            className="col-span-2 text-xs gap-1.5 h-9 text-rose-600 border-rose-500/30 hover:bg-rose-500/10"
          >
            <AlertCircle className="h-3.5 w-3.5" />{' '}{tr('Mark Remaining Absent')}
          </Button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 rounded-xl border bg-card shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{tr('Attendance Date')}</Label>
          <div className="relative">
            <Input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="h-9 text-xs"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{tr('Campus / Branch')}</Label>
          <BranchSelect
            allowAll
            allLabel="All Branches / Campuses"
            className="w-full"
            value={selectedBranchId}
            onChange={setSelectedBranchId}
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{tr('Search Teacher')}</Label>
          <div className="relative">
            <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={tr('Search by name or email...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ps-8 h-9 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Top 5 KPI Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 bg-card border rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs">
            <span>{tr('Total Staff')}</span>
            <Users className="h-4 w-4 text-primary/70" />
          </div>
          <div className="text-xl font-bold">{overview.totalStaff}</div>
          <p className="text-[10px] text-muted-foreground">{tr('Employed teachers')}</p>
        </div>

        <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400 text-xs font-medium">
            <span>{tr('On Time')}</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-emerald-600">{overview.presentCount}</div>
          <p className="text-[10px] text-emerald-600/80">{tr('Before grace cutoff')}</p>
        </div>

        <div className="p-3.5 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-amber-700 dark:text-amber-400 text-xs font-medium">
            <span>{tr('Late Arrivals')}</span>
            <Clock className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-xl font-bold text-amber-600">{overview.lateCount}</div>
          <p className="text-[10px] text-amber-600/80">{tr('After 08:15 AM')}</p>
        </div>

        <div className="p-3.5 bg-rose-500/10 border border-rose-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-rose-700 dark:text-rose-400 text-xs font-medium">
            <span>{tr('Absent')}</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="text-xl font-bold text-rose-600">{overview.absentCount}</div>
          <p className="text-[10px] text-rose-600/80">
            {overview.unmarkedCount > 0 ? `${overview.unmarkedCount} unmarked` : 'Marked absent'}
          </p>
        </div>

        <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-blue-700 dark:text-blue-400 text-xs font-medium">
            <span>{tr('Excused / Leave')}</span>
            <CalendarCheck className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-blue-600">{overview.excusedCount}</div>
          <p className="text-[10px] text-blue-600/80">{tr('Official duty or sick')}</p>
        </div>

        <div className="p-3.5 bg-purple-500/10 border border-purple-500/20 rounded-xl space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-purple-700 dark:text-purple-400 text-xs font-medium">
            <span>{tr('Late Fees')}</span>
            <Receipt className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-purple-600">
            ₦{Number(overview.totalLateFees || 0).toLocaleString()}
          </div>
          <p className="text-[10px] text-purple-600/80">{tr('Payroll deductions')}</p>
        </div>
      </div>

      {/* Staff Daily Attendance Roster */}
      <div className="border rounded-xl bg-card shadow-sm overflow-hidden">
        <div className="p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-sm">
              {tr('Daily Staff Roster — {{value}}', { value: format(new Date(selectedDate), 'EEEE, MMMM d, yyyy') })}
            </h3>
            <p className="text-xs text-muted-foreground">
              {tr('Review arrival times, departure times, and punctuality status for each staff member.')}
            </p>
          </div>
          <div className="text-xs text-muted-foreground">
            {tr('Attendance Rate:')}
            <strong className="text-foreground text-sm font-bold">
              {overview.attendanceRate}%
            </strong>
          </div>
        </div>

        {isDailyLoading ? (
          <div className="py-16 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />{' '}{tr('Loading staff roster...')}
          </div>
        ) : roster.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-xs">
            {tr('No staff found matching your criteria.')}
          </div>
        ) : (
          <>
          {/* Phones: one card per staff member instead of an 8-column table. */}
          <ul className="divide-y md:hidden">
            {roster.map((item: any) => {
              const staff = item.staff
              const att = item.attendance
              return (
                <li key={staff.id} className="space-y-3 p-4">
                  <div className="flex items-start gap-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarImage src={staff.profileImage} />
                      <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                        {staff.fullname.split(' ').map((n: string) => n[0]).slice(0, 2).join('')}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-foreground">{staff.fullname}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {staff.roles} · {staff.branch?.name || tr('Main Campus')}
                      </div>
                    </div>
                    <div className="shrink-0">{renderStatusBadge(att)}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-[11px]">
                    <div>
                      <div className="text-muted-foreground">{tr('Clock in')}</div>
                      <div className="flex items-center gap-1 font-mono font-medium">
                        {att?.checkinTime ? format(new Date(att.checkinTime), 'hh:mm a') : '—'}
                        {att?.hasSelfie && (
                          <button type="button" aria-label={tr('See clock-in selfie')} className="text-primary" onClick={() => setSelfieFor({ id: att.id, name: staff.fullname })}>
                            <Camera className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      {att?.device && <div className="truncate text-[10px] text-muted-foreground">{att.device.label}</div>}
                    </div>
                    <div>
                      <div className="text-muted-foreground">{tr('Clock out')}</div>
                      <div className="font-mono font-medium">{att?.checkoutTime ? format(new Date(att.checkoutTime), 'hh:mm a') : '—'}</div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">{tr('Late fee')}</div>
                      <div className={att?.lateFee > 0 ? 'font-mono font-semibold text-rose-600' : 'font-mono text-muted-foreground'}>
                        ₦{Number(att?.lateFee || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  {att?.remark && <p className="text-[11px] text-muted-foreground break-words">{att.remark}</p>}
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleOpenOverride(item)} className="h-8 text-xs gap-1">
                      <Pencil className="h-3 w-3" />{' '}{tr('Edit')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedStaffForHistory(staff)
                        setHistoryModalOpen(true)
                      }}
                      className="h-8 text-xs gap-1 text-primary"
                    >
                      <History className="h-3 w-3" />{' '}{tr('History')}
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-xs text-start">
              <thead className="bg-muted/50 text-muted-foreground font-semibold border-b">
                <tr>
                  <th className="py-3 px-4">{tr('Staff Member')}</th>
                  <th className="py-3 px-4">{tr('Role & Campus')}</th>
                  <th className="py-3 px-4">{tr('Status')}</th>
                  <th className="py-3 px-4">{tr('Clock In')}</th>
                  <th className="py-3 px-4">{tr('Clock Out')}</th>
                  <th className="py-3 px-4">{tr('Late Fee')}</th>
                  <th className="py-3 px-4">{tr('Remarks')}</th>
                  <th className="py-3 px-4 text-end">{tr('Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {roster.map((item: any) => {
                  const staff = item.staff
                  const att = item.attendance

                  return (
                    <tr key={staff.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={staff.profileImage} />
                            <AvatarFallback className="text-[10px] font-bold bg-primary/10 text-primary">
                              {staff.fullname
                                .split(' ')
                                .map((n: string) => n[0])
                                .slice(0, 2)
                                .join('')}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <div className="font-semibold text-foreground">{staff.fullname}</div>
                            <div className="text-[11px] text-muted-foreground font-mono">{staff.email}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-medium text-foreground">{staff.roles}</div>
                        <div className="text-[11px] text-muted-foreground">{staff.branch?.name || tr('Main Campus')}</div>
                      </td>

                      <td className="py-3 px-4">{renderStatusBadge(att)}</td>

                      <td className="py-3 px-4 font-mono font-medium">
                        <div className="flex items-center gap-1.5">
                          {att?.checkinTime ? format(new Date(att.checkinTime), 'hh:mm a') : '—'}
                          {att?.hasSelfie && (
                            <button type="button" aria-label={tr('See clock-in selfie')} title={tr('See clock-in selfie')} className="text-primary hover:opacity-70" onClick={() => setSelfieFor({ id: att.id, name: staff.fullname })}>
                              <Camera className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {att?.device && <div className="font-sans text-[10px] font-normal text-muted-foreground">{att.device.label}</div>}
                      </td>

                      <td className="py-3 px-4 font-mono font-medium">
                        {att?.checkoutTime ? format(new Date(att.checkoutTime), 'hh:mm a') : '—'}
                      </td>

                      <td className="py-3 px-4">
                        {att?.lateFee > 0 ? (
                          <span className="font-semibold text-rose-600 font-mono">
                            ₦{Number(att.lateFee).toLocaleString()}
                          </span>
                        ) : (
                          <span className="text-muted-foreground font-mono">₦0</span>
                        )}
                      </td>

                      <td className="py-3 px-4 max-w-[160px] truncate text-muted-foreground">
                        {att?.remark || '—'}
                      </td>

                      <td className="py-3 px-4 text-end">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenOverride(item)}
                            className="h-7 text-[11px] gap-1 px-2 text-foreground"
                          >
                            <Pencil className="h-3 w-3 text-muted-foreground" />{' '}{tr('Edit')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setSelectedStaffForHistory(staff)
                              setHistoryModalOpen(true)
                            }}
                            className="h-7 text-[11px] gap-1 px-2 text-primary"
                          >
                            <History className="h-3 w-3" />{' '}{tr('History')}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>

      {/* Modal: Mark / Override Attendance */}
      <Dialog open={overrideModalOpen} onOpenChange={setOverrideModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tr('Mark / Override Staff Attendance')}</DialogTitle>
            <DialogDescription>
              {tr('Update punctuality status, arrival timestamps, and remarks for')}
              {selectedStaffForOverride?.staff?.fullname}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Attendance Status')}</Label>
              <CustomSelect
                value={overrideForm.status}
                onValueChange={(val) => {
                  setOverrideForm((prev) => ({
                    ...prev,
                    status: val,
                    lateFee: val === 'LATE' ? settingsData?.staffLateFee || 500 : 0,
                  }))
                }}
                items={[
                  { label: 'Present (On Time)', value: 'PRESENT' },
                  { label: 'Late Arrival', value: 'LATE' },
                  { label: 'Absent', value: 'ABSENT' },
                  { label: 'Excused / Official Leave', value: 'EXCUSED' },
                ]}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">{tr('Check-In Time')}</Label>
                <Input
                  type="datetime-local"
                  value={overrideForm.checkinTime}
                  onChange={(e) => setOverrideForm({ ...overrideForm, checkinTime: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{tr('Check-Out Time (Optional)')}</Label>
                <Input
                  type="datetime-local"
                  value={overrideForm.checkoutTime}
                  onChange={(e) => setOverrideForm({ ...overrideForm, checkoutTime: e.target.value })}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {overrideForm.status === 'LATE' && (
              <div className="grid grid-cols-2 gap-3 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg">
                <div className="space-y-1">
                  <Label className="text-xs text-amber-700 dark:text-amber-300">{tr('Minutes Late')}</Label>
                  <Input
                    type="number"
                    value={overrideForm.lateMinutes}
                    onChange={(e) => setOverrideForm({ ...overrideForm, lateMinutes: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-amber-700 dark:text-amber-300">{tr('Late Penalty Fee (₦)')}</Label>
                  <Input
                    type="number"
                    value={overrideForm.lateFee}
                    onChange={(e) => setOverrideForm({ ...overrideForm, lateFee: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Administrative Remarks / Justification')}</Label>
              <Input
                placeholder={tr('e.g. Official duty representing school at state ministry')}
                value={overrideForm.remark}
                onChange={(e) => setOverrideForm({ ...overrideForm, remark: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOverrideModalOpen(false)}>
              {tr('Cancel')}
            </Button>
            <Button
              size="sm"
              onClick={handleSaveOverride}
              disabled={markMutation.isPending}
            >
              {markMutation.isPending ? 'Saving...' : 'Save Attendance'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Attendance Policy Settings */}
      <ClockInLocationsDialog
        open={locationsOpen}
        onOpenChange={setLocationsOpen}
        branches={(branches || []).map((b: any) => ({ id: b.id, name: b.name }))}
      />

      <StaffDevicesDialog open={devicesOpen} onOpenChange={setDevicesOpen} />
      <ClockInSelfieDialog attendanceId={selfieFor?.id ?? null} name={selfieFor?.name ?? ''} onClose={() => setSelfieFor(null)} />

      <Dialog open={settingsModalOpen} onOpenChange={setSettingsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{tr('Staff Attendance Policy & Thresholds')}</DialogTitle>
            <DialogDescription>
              {tr('Configure the school bell times, late arrival grace period, and payroll penalty deductions.')}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Workday Start Time (HH:mm)')}</Label>
              <Input
                type="time"
                value={settingsForm.workdayStartTime}
                onChange={(e) => setSettingsForm({ ...settingsForm, workdayStartTime: e.target.value })}
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                {tr('Teachers arriving after this time + grace period will be flagged as Late.')}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Grace Period (Minutes)')}</Label>
              <Input
                type="number"
                value={settingsForm.lateArrivalThresholdMinutes}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, lateArrivalThresholdMinutes: Number(e.target.value) })
                }
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                {tr('Allowed leeway window before late penalties apply (e.g. 15 minutes).')}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Workday Closing Time (HH:mm)')}</Label>
              <Input
                type="time"
                value={settingsForm.workdayClosingTime}
                onChange={(e) => setSettingsForm({ ...settingsForm, workdayClosingTime: e.target.value })}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">{tr('Late Arrival Penalty Fee (₦)')}</Label>
              <Input
                type="number"
                value={settingsForm.staffLateFee}
                onChange={(e) => setSettingsForm({ ...settingsForm, staffLateFee: Number(e.target.value) })}
                className="h-9 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                {tr('Deducted automatically from staff payroll report upon late arrival.')}
              </p>
            </div>

            {/* Stop staff clocking in for each other. */}
            <div className="space-y-3 rounded-lg border p-3">
              <div className="text-xs font-semibold">{tr('Clock-in checks')}</div>
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox
                  checked={settingsForm.clockInSelfie}
                  onCheckedChange={(v) => setSettingsForm({ ...settingsForm, clockInSelfie: v === true })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-xs font-medium">{tr('Take a selfie when clocking in')}</span>
                  <span className="block text-[11px] text-muted-foreground">{tr('Free. You can see each selfie on this page; they\'re deleted after 60 days.')}</span>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-3">
                <Checkbox
                  checked={settingsForm.allowWebClockIn}
                  onCheckedChange={(v) => setSettingsForm({ ...settingsForm, allowWebClockIn: v === true })}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-xs font-medium">{tr('Allow clocking in from the staff website')}</span>
                  <span className="block text-[11px] text-muted-foreground">{tr('Turn off to make staff use the Schola Staff app on their own phone.')}</span>
                </span>
              </label>
              <p className="text-[11px] text-muted-foreground">
                {tr('Always on: each person clocks in from their own phone (new phones need your approval under Staff Phones), one phone can\'t clock in two people on the same day, and the app asks for the phone\'s fingerprint or PIN.')}
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setSettingsModalOpen(false)}>
              {tr('Cancel')}
            </Button>
            <Button
              size="sm"
              onClick={handleSaveSettings}
              disabled={updateSettingsMutation.isPending}
            >
              {updateSettingsMutation.isPending ? 'Saving...' : 'Save Policy'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Teacher Punctuality History */}
      <Dialog open={historyModalOpen} onOpenChange={setHistoryModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              <span>{tr('Teacher Punctuality & Attendance History')}</span>
            </DialogTitle>
            <DialogDescription>
              {tr('Complete monthly clock-in and punctuality profile for')}
              <strong className="text-foreground">{selectedStaffForHistory?.fullname}</strong> (
              {selectedStaffForHistory?.email})
            </DialogDescription>
          </DialogHeader>

          {isStaffHistoryLoading ? (
            <div className="py-12 text-center text-xs text-muted-foreground flex items-center justify-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />{' '}{tr('Loading punctuality history...')}
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              {/* Profile Summary Cards */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs">
                  <div className="text-emerald-700 dark:text-emerald-400 font-medium">{tr('On Time')}</div>
                  <div className="text-lg font-bold text-emerald-600 mt-0.5">
                    {staffHistoryData?.overview?.onTimeArrivals || 0}
                  </div>
                </div>

                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-xs">
                  <div className="text-amber-700 dark:text-amber-400 font-medium">{tr('Late')}</div>
                  <div className="text-lg font-bold text-amber-600 mt-0.5">
                    {staffHistoryData?.overview?.lateArrivals || 0}
                  </div>
                </div>

                <div className="p-3 bg-purple-500/10 border border-purple-500/20 rounded-lg text-xs">
                  <div className="text-purple-700 dark:text-purple-400 font-medium">{tr('Late Fees')}</div>
                  <div className="text-lg font-bold text-purple-600 mt-0.5">
                    ₦{Number(staffHistoryData?.overview?.totalLateFees || 0).toLocaleString()}
                  </div>
                </div>

                <div className="p-3 bg-primary/10 border border-primary/20 rounded-lg text-xs">
                  <div className="text-primary font-medium">{tr('Punctuality')}</div>
                  <div className="text-lg font-bold text-primary mt-0.5">
                    {staffHistoryData?.overview?.attendanceRate || 100}%
                  </div>
                </div>
              </div>

              {/* Records List */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  {tr('Monthly Punch Log ({{value}})', { value: staffHistoryData?.records?.length || 0 })}
                </div>

                {staffHistoryData?.records && staffHistoryData.records.length > 0 ? (
                  <div className="divide-y border rounded-lg overflow-hidden bg-background text-xs">
                    {staffHistoryData.records.map((r: any) => (
                      <div
                        key={r.id}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-muted/30"
                      >
                        <div>
                          <div className="font-semibold text-foreground">
                            {format(new Date(r.date), 'EEE, MMM d, yyyy')}
                          </div>
                          <div className="text-[11px] text-muted-foreground flex items-center gap-2 mt-0.5">
                            <span>
                              {tr('Clock In:')}
                              <strong>
                                {r.checkinTime ? format(new Date(r.checkinTime), 'hh:mm a') : '—'}
                              </strong>
                            </span>
                            <span>&bull;</span>
                            <span>
                              {tr('Clock Out:')}
                              <strong>
                                {r.checkoutTime ? format(new Date(r.checkoutTime), 'hh:mm a') : '—'}
                              </strong>
                            </span>
                            {r.remark && (
                              <>
                                <span>&bull;</span>
                                <span className="italic">"{r.remark}"</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div>{renderStatusBadge(r)}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 text-center text-xs text-muted-foreground border border-dashed rounded-lg">
                    {tr('No attendance records for this month.')}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setHistoryModalOpen(false)}>
              {tr('Close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
