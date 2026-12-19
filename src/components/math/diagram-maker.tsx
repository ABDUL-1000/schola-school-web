import { useMemo, useState } from 'react'
import { ImagePlus, Loader2, Shapes, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { GROUPS, H, TEMPLATES, W, drawLabelledPicture, svgDoc, svgToPng } from '@/components/math/diagrams'
import type { PictureLabel, Vals } from '@/components/math/diagrams'

import { tr } from '@/lib/i18n'

/**
 * "Diagram" maker: pick a ready-made diagram (triangle, cylinder, graph, circuit,
 * apparatus, Punnett square…), type its labels, and it's added to the question
 * as a picture. "Your picture" adds lettered labels to a photo or scan.
 * Shared by the school and staff portals (keep the copies the same).
 */

const defaults = (id: string): Vals => Object.fromEntries((TEMPLATES.find((t) => t.id === id)?.fields ?? []).map((f) => [f.key, f.def]))

/** Shrink a chosen photo so the saved diagram stays small. */
async function readPicture(file: File): Promise<{ src: string; w: number; h: number }> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * k)
    c.height = Math.round(img.naturalHeight * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return { src: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function DiagramDialog({ onClose, onAdd }: { onClose: () => void; onAdd: (file: File) => Promise<void> }) {
  const [group, setGroup] = useState<string>(GROUPS[0])
  const [id, setId] = useState(TEMPLATES[0].id)
  const [vals, setVals] = useState<Record<string, Vals>>({})
  const [picture, setPicture] = useState<{ src: string; w: number; h: number } | null>(null)
  const [labels, setLabels] = useState<Array<PictureLabel>>([])
  const [busy, setBusy] = useState(false)

  const isPicture = group === 'Your picture'
  const template = TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0]
  const v = vals[id] ?? defaults(id)
  const set = (key: string, value: string | boolean) => setVals((all) => ({ ...all, [id]: { ...(all[id] ?? defaults(id)), [key]: value } }))

  const inner = useMemo(() => (isPicture ? drawLabelledPicture(picture, labels) : template.draw(v)), [isPicture, picture, labels, template, v])
  const svg = svgDoc(inner)

  const pickGroup = (g: string) => {
    setGroup(g)
    const first = TEMPLATES.find((t) => t.group === g)
    if (first) setId(first.id)
  }

  const addLabel = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPicture || !picture) return
    const r = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * W
    const y = ((e.clientY - r.top) / r.height) * H
    if (x > 380 || labels.length >= 12) return
    setLabels((l) => [...l, { x, y, text: String.fromCharCode(65 + l.length) }])
  }

  const save = async () => {
    setBusy(true)
    try {
      const file = await svgToPng(svg, isPicture ? 'labelled-picture' : template.id)
      await onAdd(file)
      onClose()
    } catch {
      // The caller shows what went wrong; keep the window open to try again.
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-w-[min(56rem,calc(100vw-1rem))] gap-3 p-3 sm:max-w-4xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Shapes className="size-5 text-primary" />{' '}{tr('Add a diagram')}
          </DialogTitle>
          <DialogDescription>{tr('Pick a diagram, type its labels, and add it to the question as a picture.')}</DialogDescription>
        </DialogHeader>

        {/* Subjects */}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {GROUPS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => pickGroup(g)}
              className={cn('shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium sm:text-sm', group === g ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-muted')}
            >
              {g}
            </button>
          ))}
        </div>
        {!isPicture && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {TEMPLATES.filter((t) => t.group === group).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setId(t.id)}
                className={cn('shrink-0 rounded-md border px-2.5 py-1 text-xs sm:text-sm', id === t.id ? 'border-primary bg-primary/10 font-medium text-primary' : 'bg-background hover:bg-muted')}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <div
              className={cn('overflow-hidden rounded-lg border bg-white', isPicture && picture && 'cursor-crosshair')}
              onClick={addLabel}
              // The drawing is built from our own templates; text is escaped.
              dangerouslySetInnerHTML={{ __html: svg.replace(`width="${W}" height="${H}"`, 'width="100%" height="auto" style="display:block"') }}
            />
            {isPicture && picture && <p className="text-xs text-muted-foreground">{tr('Click on a part of the picture to point a label at it.')}</p>}
          </div>

          <div className="max-h-[42dvh] space-y-3 overflow-y-auto pe-1 md:max-h-[60dvh]">
            {isPicture ? (
              <>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-3 py-4 text-sm font-medium hover:border-primary hover:bg-primary/5">
                  <ImagePlus className="size-4 text-primary" /> {picture ? 'Choose another picture' : 'Choose a picture (photo or scan)'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      if (!f) return
                      setPicture(await readPicture(f))
                      setLabels([])
                    }}
                  />
                </label>
                <p className="text-xs text-muted-foreground">{tr('Good for biology (cells, organs, plants), agriculture tools, maps and apparatus photos: ask "What is the part labelled B?"')}</p>
                {labels.map((l, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input value={l.text} onChange={(e) => setLabels((all) => all.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} className="h-8" />
                    <Button type="button" size="icon" variant="ghost" className="size-8" onClick={() => setLabels((all) => all.filter((_, j) => j !== i))} title={tr('Remove label')}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </>
            ) : (
              template.fields.map((f) =>
                f.kind === 'toggle' ? (
                  <label key={f.key} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-primary" checked={v[f.key] === true} onChange={(e) => set(f.key, e.target.checked)} />
                    {f.label}
                  </label>
                ) : (
                  <div key={f.key} className="space-y-1">
                    <Label className="text-xs">{f.label}</Label>
                    {f.kind === 'select' ? (
                      <select value={String(v[f.key])} onChange={(e) => set(f.key, e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-sm">
                        {f.options?.map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input value={String(v[f.key] ?? '')} onChange={(e) => set(f.key, e.target.value)} className="h-9" />
                    )}
                    {f.hint && <p className="text-[11px] text-muted-foreground">{f.hint}</p>}
                  </div>
                ),
              )
            )}
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            <X className="me-1.5 size-4" />{' '}{tr('Cancel')}
          </Button>
          <Button type="button" onClick={() => void save()} disabled={busy || (isPicture && !picture)}>
            {busy ? <Loader2 className="me-1.5 size-4 animate-spin" /> : <ImagePlus className="me-1.5 size-4" />}
            {tr('Add to question')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** The "Diagram" button beside a question box. */
export function DiagramButton({ onAdd, size = 'sm', className }: { onAdd: (file: File) => Promise<void>; size?: 'sm' | 'icon'; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size={size === 'icon' ? 'icon' : 'sm'}
        className={cn(size === 'icon' ? 'h-8 w-8 shrink-0' : 'h-7 gap-1 px-2 text-xs', className)}
        onClick={() => setOpen(true)}
        title={tr('Add a diagram (shapes, graphs, circuits, apparatus…)')}
      >
        <Shapes className="h-3.5 w-3.5" />
        {size !== 'icon' && tr('Diagram')}
      </Button>
      {open && <DiagramDialog onClose={() => setOpen(false)} onAdd={onAdd} />}
    </>
  )
}
