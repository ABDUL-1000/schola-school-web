import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { DateRangeField } from '@/components/ui/date-field'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useOnboardingStore } from '@/hooks/stores/onboarding.store'
import { onboardingKeys, useSetupAcademicMutation } from '@/hooks/queries/onboarding.queries'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@/lib/toast'
import React, { useEffect, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { CalendarIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { levelOfName, restyleClassName, type NamingStyle } from '@/lib/class-names'

import { tr } from '@/lib/i18n'

const NAMING_STYLES: Array<{ value: NamingStyle; label: string }> = [
  { value: 'standard', label: 'Nursery 1 · Primary 1 · JSS 1 · SSS 1' },
  { value: 'basic', label: 'Nursery 1 · Basic 1 · Basic 7 · SSS 1' },
  { value: 'lmb', label: 'Lower Basic 1 · Middle Basic 1 · Basic 7 · SSS 1' },
]
export const Route = createFileRoute('/_authenticated/onboarding/academic')({
  component: AcademicStep,
})

const DEFAULT_TERMS = [
  { name: 'First Term', startDate: '', endDate: '' },
  { name: 'Second Term', startDate: '', endDate: '' },
  { name: 'Third Term', startDate: '', endDate: '' },
]

const CLASS_TEMPLATES = {
  NURSERY: ['Creche', 'Pre-Nursery', 'Nursery 1', 'Nursery 2'],
  PRIMARY: ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6'],
  SECONDARY: ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'],
  COMBINED: [
    'Creche', 'Pre-Nursery', 'Nursery 1', 'Nursery 2',
    'Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
    'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'
  ],
}

function AcademicStep() {
  const navigate = useNavigate()
  const { formData, updateFormData, setStep } = useOnboardingStore()
  const { mutateAsync: setupAcademic, isPending } = useSetupAcademicMutation()
  const queryClient = useQueryClient()
  const tertiary = !!formData.institutionType && formData.institutionType !== 'BASIC_SECONDARY'
  const [naming, setNaming] = useState<NamingStyle>('standard')
  // Switching style renames the classes already ticked (Primary 1 → Basic 1 → Middle Basic 1).
  const changeNaming = (style: NamingStyle) => {
    setNaming(style)
    updateFormData({ classes: formData.classes.map((c) => ({ ...c, name: restyleClassName(c.name, style), level: levelOfName(restyleClassName(c.name, style)) ?? c.level })) })
  }

  useEffect(() => {
    setStep(3)
    if (!formData.sessionName) {
      const year = new Date().getFullYear()
      updateFormData({
        sessionName: `${year}/${year + 1}`,
        terms: DEFAULT_TERMS,
      })
    }
    
    if (!tertiary && formData.classes.length === 0 && formData.schoolCategory && formData.schoolCategory.length > 0) {
      let combinedTemplates: Array<string> = []
      formData.schoolCategory.forEach(category => {
        const template = CLASS_TEMPLATES[category as keyof typeof CLASS_TEMPLATES]
        if (template) {
          combinedTemplates = [...combinedTemplates, ...template]
        }
      })
      
      const defaultClasses = combinedTemplates.map((name, index) => ({
        name,
        level: levelOfName(name) ?? name,
        sortOrder: index + 1,
      }))
      updateFormData({ classes: defaultClasses })
    }
  }, [setStep, formData.sessionName, formData.classes.length, formData.schoolCategory, updateFormData, tertiary])

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.sessionName || !formData.sessionStartDate || !formData.sessionEndDate) {
      toast.error(tr('Please complete session details'))
      return
    }

    if (!tertiary && formData.classes.length === 0) {
      toast.error(tr('Please select at least one class'))
      return
    }

    try {
      const promise = setupAcademic({
        sessionName: formData.sessionName,
        sessionStartDate: new Date(formData.sessionStartDate).toISOString(),
        sessionEndDate: new Date(formData.sessionEndDate).toISOString(),
        // Tertiary: the server creates the first and second semester itself.
        terms: tertiary ? [] : formData.terms.map(t => ({
          name: t.name,
          startDate: t.startDate ? new Date(t.startDate).toISOString() : new Date().toISOString(),
          endDate: t.endDate ? new Date(t.endDate).toISOString() : new Date().toISOString(),
        })),
        classes: tertiary ? [] : formData.classes,
      })

      toast.promise(promise, {
        loading: 'Setting up academic foundation...',
        success: 'Setup complete!',
        error: (err: any) => err?.message || 'Failed to complete setup',
      })

      await promise
      // Setup happens after approval, so this is the last step before the dashboard.
      await queryClient.invalidateQueries({ queryKey: onboardingKeys.status })
      await queryClient.invalidateQueries({ queryKey: ['tertiary'] })
      // Tertiary institutions continue on Academic setup, with a checklist of what to do next.
      if (tertiary) navigate({ to: '/dashboard/tertiary', search: { tab: 'structure' } })
      else navigate({ to: '/dashboard' })
    } catch (error) {
      console.error(error)
    }
  }

  const toggleClass = (className: string) => {
    const exists = formData.classes.find((c) => c.name === className)
    if (exists) {
      updateFormData({ classes: formData.classes.filter(c => c.name !== className) })
    } else {
      const newClass = { name: className, level: levelOfName(className) ?? className, sortOrder: formData.classes.length + 1 }
      updateFormData({ classes: [...formData.classes, newClass] })
    }
  }

  let templateList: Array<string> = []
  if (formData.schoolCategory && formData.schoolCategory.length > 0) {
    formData.schoolCategory.forEach(category => {
      const temp = CLASS_TEMPLATES[category as keyof typeof CLASS_TEMPLATES]
      if (temp) {
        templateList = [...templateList, ...temp]
      }
    })
  } else {
    templateList = CLASS_TEMPLATES['COMBINED']
  }
  templateList = templateList.map((n) => restyleClassName(n, naming))

  return (
    <form onSubmit={handleNext} className="space-y-6">
      <div className="space-y-4">
        <h3 className="font-semibold text-lg border-b pb-2">{tr('Academic Session')}</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2 col-span-2 md:col-span-1">
            <Label>{tr('Session Name')}</Label>
            <Input
              placeholder="e.g 2026/2027"
              value={formData.sessionName}
              onChange={(e) => updateFormData({ sessionName: e.target.value })}
              required
            />
          </div>
          <div className="hidden md:block"></div>
          
          <div className="space-y-2 col-span-2">
            <Label>{tr('Session dates')}</Label>
            <DateRangeField
              start={formData.sessionStartDate}
              end={formData.sessionEndDate}
              onChange={(start, end) => updateFormData({ sessionStartDate: start, sessionEndDate: end })}
              aria-label={tr('Session start and end dates')}
            />
          </div>
        </div>
      </div>

      {tertiary ? (
        <div className="space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
          <h3 className="font-semibold">{tr('Semesters')}</h3>
          <p className="text-muted-foreground">
            {tr('We’ll create a')}{' '}<b>{tr('First Semester')}</b> and <b>{tr('Second Semester')}</b>{' '}{tr('in this session. You can set their exact dates, add a summer semester, and open course registration later under Academic setup → Semesters.')}
          </p>
          <p className="text-muted-foreground">{tr('Next, you’ll add your faculties, departments, programmes and courses.')}</p>
        </div>
      ) : (
      <>
      <div className="space-y-4">
        <h3 className="font-semibold text-lg border-b pb-2">{tr('Terms / Semesters')}</h3>
        <p className="text-sm text-muted-foreground">{tr('You can set exact dates later.')}</p>
        <div className="space-y-3">
          {formData.terms.map((term, idx) => (
            <div key={idx} className="flex items-center gap-4">
              <Input
                value={term.name}
                onChange={(e) => {
                  const newTerms = [...formData.terms]
                  newTerms[idx].name = e.target.value
                  updateFormData({ terms: newTerms })
                }}
                className="w-1/2"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <h3 className="font-semibold text-lg border-b pb-2">{tr('Initial Classes')}</h3>
        <p className="text-sm text-muted-foreground">{tr('Select the classes your school currently offers. (You can add more later)')}</p>
        <div className="space-y-2">
          <Label>{tr('How does your school name its classes?')}</Label>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {NAMING_STYLES.map((s) => (
              <label key={s.value} className={cn('flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm', naming === s.value && 'border-primary bg-primary/5')}>
                <input type="radio" name="naming" className="accent-primary" checked={naming === s.value} onChange={() => changeNaming(s.value)} />
                {s.label}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{tr('You can rename any class later. Imports and promotion understand every style, so "JSS 1" in a spreadsheet finds your "Basic 7".')}</p>
        </div>
        
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {templateList.map((clsName) => {
            const isSelected = formData.classes.some(c => c.name === clsName)
            return (
              <label
                key={clsName}
                className="flex items-center space-x-2 border p-3 rounded-md cursor-pointer hover:bg-muted/50"
              >
                <Checkbox
                  checked={isSelected}
                  onCheckedChange={() => toggleClass(clsName)}
                />
                <span className="text-sm font-medium leading-none">{clsName}</span>
              </label>
            )
          })}
        </div>
      </div>
      </>
      )}

      <div className="flex gap-4 pt-4">
        <Button type="button" variant="outline" className="flex-1 h-11 md:h-12" onClick={() => navigate({ to: '/onboarding/branch' })}>
          {tr('Back')}
        </Button>
        <Button type="submit" className="flex-1 h-11 md:h-12" disabled={isPending}>
          {isPending ? 'Completing...' : 'Complete Registration'}
        </Button>
      </div>
    </form>
  )
}
