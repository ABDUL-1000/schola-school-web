import { createFileRoute } from '@tanstack/react-router'
import { ActivityLog } from '@/components/activity/activity-log'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/dashboard/activity')({
  component: ActivityPage,
})

/** Everything done in the school: by the school account, staff, students, parents and Schola support. */
function ActivityPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{tr('Activity log')}</h1>
        <p className="text-sm text-muted-foreground">
          {tr('Who did what, and when: changes made by your school account, staff, students and parents, plus sign-ins and failed sign-in attempts. Click an entry for the device and IP address.')}
        </p>
      </div>
      <ActivityLog endpoint="/school/activity" />
    </div>
  )
}
