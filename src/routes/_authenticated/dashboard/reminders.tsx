import { createFileRoute } from '@tanstack/react-router'
import { RemindersPanel } from '@/components/reminders/reminders-panel'

export const Route = createFileRoute('/_authenticated/dashboard/reminders')({
  component: () => (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Reminders</h1>
        <p className="text-sm text-muted-foreground">Remind parents about school fees, or send them any message. They get it in their parent portal and by email.</p>
      </div>
      <RemindersPanel base="/school/reminders" />
    </div>
  ),
})
