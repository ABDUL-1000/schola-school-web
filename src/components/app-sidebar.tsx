'use client'

import * as React from 'react'
import {
  ClipboardCheck,
  GraduationCap,
  Users,
  FileSpreadsheet,
  PenTool,
  Settings2,
  Home,
  Megaphone,
  Briefcase,
  Landmark,
  Crown,
  Sparkles,
  School,
} from 'lucide-react'

import { NavMain } from '@/components/nav-main'
import { NavProjects } from '@/components/nav-projects'
import { NavUser } from '@/components/nav-user'
import { ModeToggle } from '@/components/mode-toggle'
import { Image } from '@unpic/react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from '@/components/ui/sidebar'
import { useProfileQuery } from '@/hooks/queries/profile.queries'
import { useInstitution } from '@/components/tertiary/api'

import { tr } from '@/lib/i18n'

const data = {
  navMain: [
    {
      title: 'Dashboard',
      url: '/dashboard',
      icon: Home,
      isActive: true,
    },
    {
      title: 'Management',
      url: '#',
      icon: Users,
      items: [
        {
          title: 'Staff / Teachers',
          url: '/dashboard/staff',
        },
        {
          title: 'Students',
          url: '/dashboard/students',
        },
        {
          title: 'Guardians',
          url: '/dashboard/guardians',
        },
        {
          title: 'Activity Log',
          url: '/dashboard/activity',
        },
        {
          title: 'ID Cards',
          url: '/dashboard/id-cards',
        },
        {
          title: 'Certificates',
          url: '/dashboard/certificates',
        },
        {
          title: 'Letters',
          url: '/dashboard/letters',
        },
        {
          title: 'Alumni',
          url: '/dashboard/alumni',
        },
        {
          title: 'Branches',
          url: '/dashboard/branches',
        },
        {
          title: 'Departments',
          url: '/dashboard/departments',
        },
        {
          title: 'Announcements',
          url: '/dashboard/announcements',
        },
        {
          title: 'School calendar',
          url: '/dashboard/calendar',
        },
      ],
    },
    {
      title: 'Academics',
      url: '#',
      icon: GraduationCap,
      items: [
        {
          title: 'Sessions',
          url: '/dashboard/sessions',
        },
        {
          title: 'Promotion',
          url: '/dashboard/promotion',
        },
        {
          title: 'Classes',
          url: '/dashboard/classes',
        },
        {
          title: 'Subjects',
          url: '/dashboard/subjects',
        },
        {
          title: 'Timetable',
          url: '/dashboard/timetable',
        },
        {
          title: 'Exam timetable',
          url: '/dashboard/exam-timetable',
        },
        {
          title: 'Lesson Notes',
          url: '/dashboard/lesson-notes',
        },
        {
          title: 'Lesson Plans',
          url: '/dashboard/lesson-plans',
        },
        {
          title: 'Assessments Config',
          url: '/dashboard/academics/assessments-config',
        },
      ],
    },
    {
      title: 'Attendance',
      url: '#',
      icon: ClipboardCheck,
      items: [
        {
          title: 'Student Attendance',
          url: '/dashboard/attendance/students',
        },
        {
          title: 'Attendance Analysis',
          url: '/dashboard/attendance/analysis',
        },
        {
          title: 'Holidays & Register',
          url: '/dashboard/attendance/calendar',
        },
        {
          title: 'Staff Attendance',
          url: '/dashboard/attendance/staff',
        },
      ],
    },
    {
      title: 'Assessments',
      url: '#',
      icon: PenTool,
      items: [
        {
          title: 'Exams & Tests',
          url: '/dashboard/exams',
        },
        {
          title: 'Offline Exam Centres',
          url: '/dashboard/exam-centres',
        },
        {
          title: 'Assignments',
          url: '/dashboard/assignments',
        },
        {
          title: 'Results / Gradebook',
          url: '/dashboard/results',
        },
        {
          title: 'Report Card Design',
          url: '/dashboard/academics/report-card-design',
        },
        {
          title: 'Question Bank',
          url: '/dashboard/question-bank',
        },
      ],
    },
    {
      title: 'HR & Payroll',
      url: '#',
      icon: Briefcase,
      items: [
        {
          title: 'Leave Requests',
          url: '/dashboard/hr/leaves',
        },
        {
          title: 'Payroll',
          url: '/dashboard/hr/payroll',
        },
        {
          title: 'Payroll Wallet',
          url: '/dashboard/hr/payroll?tab=wallet',
        },
        {
          title: 'Staff Salary Accounts',
          url: '/dashboard/hr/payroll?tab=accounts',
        },
      ],
    },
    {
      title: 'School Finance',
      url: '#',
      icon: Landmark,
      items: [
        {
          title: 'Finance Overview',
          url: '/dashboard/finance',
        },
        {
          title: 'Fee Schedules',
          url: '/dashboard/finance/structures',
        },
        {
          title: 'Fee Collection',
          url: '/dashboard/finance/payments',
        },
        {
          title: 'Fee Balances',
          url: '/dashboard/finance/balances',
        },
        {
          title: 'Reminders to Parents',
          url: '/dashboard/reminders',
        },
        {
          title: 'Operational Expenses',
          url: '/dashboard/finance/expenses',
        },
      ],
    },
  ],
  secondaryNav: [
    {
      name: 'Reports',
      url: '/dashboard/reports',
      icon: FileSpreadsheet,
    },
    {
      name: 'Settings',
      url: '/dashboard/settings',
      icon: Settings2,
    },
    {
      name: 'Plan & Upgrade',
      url: '/dashboard/plan',
      icon: Crown,
    },
    {
      name: 'AI for Teachers',
      url: '/dashboard/ai-teachers',
      icon: Sparkles,
    },
  ],
}

const SECONDARY_ONLY = new Set([
  '/dashboard/students',
  '/dashboard/departments',
  '/dashboard/promotion',
  '/dashboard/classes',
  '/dashboard/subjects',
  '/dashboard/academics/assessments-config',
  '/dashboard/results',
  '/dashboard/academics/report-card-design',
])

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: profile, isLoading: isProfileLoading } = useProfileQuery()

  console.log('Profile >>>', profile)

  const schoolInfo = {
    name: profile?.schoolName || 'School Name',
    email: profile?.email || 'admin@school.com',
    logo: profile?.logo || '',
  }

  // Every school has at least one branch (its main campus) that staff, classes and
  // students belong to, so Branches is shown to single-campus schools too.
  // Universities, polytechnics and colleges of education also get their academic setup.
  const { data: institution } = useInstitution()
  const dynamicNavMain = institution?.tertiary
    ? [
        data.navMain[0],
        {
          title: 'Academic Setup',
          url: '#',
          icon: School,
          items: [
            { title: 'Faculties & Programmes', url: '/dashboard/tertiary?tab=structure' },
            { title: 'Courses & Curriculum', url: '/dashboard/tertiary?tab=courses' },
            { title: 'Semesters', url: '/dashboard/tertiary?tab=semesters' },
            { title: 'Grading Rules', url: '/dashboard/tertiary?tab=rules' },
          ],
        },
        {
          title: 'Students & Results',
          url: '#',
          icon: GraduationCap,
          items: [
            { title: 'Students', url: '/dashboard/tertiary?tab=students' },
            { title: 'Lecturers & Advisers', url: '/dashboard/tertiary?tab=staffing' },
            { title: 'Course Registration', url: '/dashboard/tertiary?tab=registration' },
            { title: 'Results', url: '/dashboard/tertiary?tab=results' },
            { title: 'Graduation', url: '/dashboard/tertiary?tab=graduation' },
          ],
        },
        // Class-based pages don't apply to a tertiary institution.
        ...data.navMain
          .slice(1)
          .map((g) => ({ ...g, items: g.items?.filter((i) => !SECONDARY_ONLY.has(i.url)) }))
          .filter((g) => !g.items || g.items.length > 0),
      ]
    : data.navMain

  return (
    <Sidebar collapsible="icon" variant="sidebar" {...props}>
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-4 group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0 group-data-[collapsible=icon]:justify-center">
          <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-white shrink-0">
            <Image
              src="/logo.png?v=2"
              alt={tr('Schola Logo')}
              className="size-6 object-contain"
              width={24}
              height={24}
            />
          </div>
          <div className="flex flex-1 items-center justify-between overflow-hidden transition-all duration-300 group-data-[collapsible=icon]:w-0 group-data-[collapsible=icon]:flex-none group-data-[collapsible=icon]:opacity-0">
            <div className="grid flex-1 text-start text-sm leading-tight text-white">
              <span className="truncate font-bold tracking-wider text-base group-data-[collapsible=icon]:hidden">{tr('Schola')}</span>
              <span className="truncate text-[10px] uppercase tracking-wider text-white/70">
                {tr('School Dashboard')}
              </span>
            </div>
            <ModeToggle />
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={dynamicNavMain} />
        <NavProjects projects={data.secondaryNav} />
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={{
            name: schoolInfo.name,
            email: schoolInfo.email,
            avatar: schoolInfo.logo,
          }}
          isLoading={isProfileLoading}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
