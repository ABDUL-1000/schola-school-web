import { Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { tr } from '@/lib/i18n'

/** One grade: scores from `min` up to the next grade's start. */
export interface GradeBand {
  grade: string
  min: number
  remark: string
}
export type ScaleType = 'WAEC' | 'LETTER' | 'CUSTOM'

export const WAEC_BANDS: Array<GradeBand> = [
  { grade: 'A1', min: 75, remark: 'Excellent' },
  { grade: 'B2', min: 70, remark: 'Very Good' },
  { grade: 'B3', min: 65, remark: 'Good' },
  { grade: 'C4', min: 60, remark: 'Credit' },
  { grade: 'C5', min: 55, remark: 'Credit' },
  { grade: 'C6', min: 50, remark: 'Credit' },
  { grade: 'D7', min: 45, remark: 'Fair' },
  { grade: 'E8', min: 40, remark: 'Poor' },
  { grade: 'F9', min: 0, remark: 'Fail' },
]
export const LETTER_BANDS: Array<GradeBand> = [
  { grade: 'A', min: 80, remark: 'Excellent' },
  { grade: 'B', min: 70, remark: 'Very Good' },
  { grade: 'C', min: 60, remark: 'Good' },
  { grade: 'D', min: 50, remark: 'Pass' },
  { grade: 'E', min: 40, remark: 'Poor' },
  { grade: 'F', min: 0, remark: 'Fail' },
]

export const bandsFor = (type: ScaleType, custom: Array<GradeBand>) => (type === 'CUSTOM' ? custom : type === 'LETTER' ? LETTER_BANDS : WAEC_BANDS)

/** What's wrong with a custom scale, or null if it's fine (the server checks the same). */
export function scaleProblem(bands: Array<GradeBand>): string | null {
  if (!bands.length) return tr('Add at least one grade')
  if (bands.some((b) => !b.grade.trim())) return tr('Every row needs a grade, e.g. A')
  if (bands.some((b) => !Number.isFinite(b.min) || b.min < 0 || b.min > 100)) return tr('Scores must be between 0 and 100')
  if (new Set(bands.map((b) => b.grade.trim().toLowerCase())).size !== bands.length) return tr('Each grade can only appear once')
  if (new Set(bands.map((b) => b.min)).size !== bands.length) return tr("Two grades can't start at the same score")
  if (!bands.some((b) => b.min === 0)) return tr('The lowest grade must start at 0, so every score gets a grade')
  return null
}

/** "80 – 100" ranges for a scale, highest first. */
function ranges(bands: Array<GradeBand>) {
  const sorted = [...bands].sort((a, b) => b.min - a.min)
  return sorted.map((b, i) => ({ ...b, max: i === 0 ? 100 : Math.max(b.min, Math.ceil(sorted[i - 1].min) - 1) }))
}

export function GradeScaleEditor({
  type,
  bands,
  onType,
  onBands,
}: {
  type: ScaleType
  bands: Array<GradeBand>
  onType: (t: ScaleType) => void
  onBands: (b: Array<GradeBand>) => void
}) {
  const shown = ranges(bandsFor(type, bands))
  const problem = type === 'CUSTOM' ? scaleProblem(bands) : null
  const set = (i: number, patch: Partial<GradeBand>) => onBands(bands.map((b, j) => (j === i ? { ...b, ...patch } : b)))

  return (
    <div className="space-y-2">
      <Label className="text-xs font-semibold">{tr('Grading scale')}</Label>
      <select
        className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
        value={type}
        onChange={(e) => {
          const t = e.target.value as ScaleType
          // Start a custom scale from the one in use, so it's quick to adjust.
          if (t === 'CUSTOM' && !bands.length) onBands(bandsFor(type, []).map((b) => ({ ...b })))
          onType(t)
        }}
      >
        <option value="WAEC">{tr('WAEC / NECO: A1 to F9 (default)')}</option>
        <option value="LETTER">{tr('Letter: A to F')}</option>
        <option value="CUSTOM">{tr('Our own grades')}</option>
      </select>

      {type === 'CUSTOM' ? (
        <div className="space-y-2 rounded-md border p-3">
          <div className="grid grid-cols-[4.5rem_5rem_1fr_2rem] gap-2 text-[11px] font-medium text-muted-foreground">
            <span>{tr('Grade')}</span>
            <span>{tr('From (%)')}</span>
            <span>{tr('Remark')}</span>
            <span />
          </div>
          {bands.map((b, i) => (
            <div key={i} className="grid grid-cols-[4.5rem_5rem_1fr_2rem] items-center gap-2">
              <Input value={b.grade} maxLength={10} onChange={(e) => set(i, { grade: e.target.value })} className="h-8" aria-label={tr('Grade')} />
              <Input
                type="number"
                min={0}
                max={100}
                value={Number.isFinite(b.min) ? b.min : ''}
                onChange={(e) => set(i, { min: e.target.value === '' ? NaN : Number(e.target.value) })}
                className="h-8"
                aria-label={tr('From (%)')}
              />
              <Input value={b.remark} maxLength={50} onChange={(e) => set(i, { remark: e.target.value })} className="h-8" aria-label={tr('Remark')} />
              <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => onBands(bands.filter((_, j) => j !== i))} aria-label={tr('Remove grade')}>
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={() => onBands([...bands, { grade: '', min: NaN, remark: '' }])} disabled={bands.length >= 15}>
            <Plus className="me-1 size-4" />
            {tr('Add grade')}
          </Button>
          {problem ? <p className="text-xs text-destructive">{problem}</p> : null}
        </div>
      ) : null}

      {!problem ? (
        <div className="flex flex-wrap gap-1.5">
          {shown.map((b) => (
            <span key={b.grade} className="rounded-full bg-muted px-2 py-0.5 text-xs">
              <span className="font-semibold">{b.grade}</span> {b.min}–{b.max}
              {b.remark ? ` · ${tr(b.remark)}` : ''}
            </span>
          ))}
        </div>
      ) : null}
      <p className="text-[11px] text-muted-foreground">
        {tr('Used everywhere: teachers’ score sheets (web and app), CBT results, report sheets and report cards. Changing it re-grades this term’s results.')}
      </p>
    </div>
  )
}
