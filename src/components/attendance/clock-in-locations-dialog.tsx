import { useState } from 'react'
import { Crosshair, ExternalLink, Loader2, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  useClockInLocationsQuery,
  useCreateClockInLocationMutation,
  useDeleteClockInLocationMutation,
  useUpdateClockInLocationMutation,
} from '@/hooks/queries/attendance.queries'
import type { ClockInLocation } from '@/hooks/api/attendance.api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { CustomSelect } from '@/components/ui/custom-select'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { confirmDialog } from '@/components/ui/confirm-dialog'
import { toast } from '@/lib/toast'

import { tr } from '@/lib/i18n'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  branches: Array<{ id: string; name: string }>
}

interface Draft {
  id?: string
  name: string
  coords: string
  radius: string
  branchId: string
}

const EMPTY: Draft = { name: '', coords: '', radius: '150', branchId: '' }
const errText = (e: any, fallback: string) => e?.response?.data?.message || fallback
const mapUrl = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`

/** "6.5244, 3.3792" (as Google Maps copies it) → numbers; null if it isn't a valid pair. */
function parseCoords(text: string): { latitude: number; longitude: number } | null {
  const parts = text.split(/[,\s]+/).filter(Boolean).map(Number)
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n))) return null
  const [latitude, longitude] = parts
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

/**
 * The places staff must be at to clock in. With none, staff clock in from
 * anywhere; with one or more, check-in needs their phone or browser location
 * inside one of them.
 */
export function ClockInLocationsDialog({ open, onOpenChange, branches }: Props) {
  const list = useClockInLocationsQuery(open)
  const create = useCreateClockInLocationMutation()
  const update = useUpdateClockInLocationMutation()
  const remove = useDeleteClockInLocationMutation()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [locating, setLocating] = useState(false)
  const [accuracy, setAccuracy] = useState<number | null>(null)

  const locations = list.data ?? []
  const saving = create.isPending || update.isPending
  const parsed = draft ? parseCoords(draft.coords) : null

  const edit = (l?: ClockInLocation) => {
    setAccuracy(null)
    setDraft(
      l
        ? { id: l.id, name: l.name, coords: `${l.latitude}, ${l.longitude}`, radius: String(l.radiusMeters), branchId: l.branchId ?? '' }
        : { ...EMPTY, name: locations.length ? '' : 'Main campus' },
    )
  }

  const useHere = () => {
    if (!('geolocation' in navigator)) {
      toast.error(tr('This browser can\'t share its location. Paste the coordinates from Google Maps instead.'))
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        setAccuracy(Math.round(pos.coords.accuracy))
        setDraft((d) => d && { ...d, coords: `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}` })
      },
      (err) => {
        setLocating(false)
        toast.error(err.code === err.PERMISSION_DENIED ? tr('Location is blocked for this site. Allow it in the browser, or paste the coordinates.') : tr('Couldn\'t get your location. Try again or paste the coordinates.'))
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    )
  }

  const save = () => {
    if (!draft || !parsed) return
    const payload = {
      name: draft.name.trim(),
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      radiusMeters: Number(draft.radius) || 150,
      branchId: draft.branchId || null,
    }
    const done = {
      onSuccess: () => {
        toast.success(draft.id ? tr('Location updated') : tr('Location added. Staff must now be there to clock in.'))
        setDraft(null)
      },
      onError: (e: any) => toast.error(errText(e, "Couldn't save the location")),
    }
    if (draft.id) update.mutate({ id: draft.id, ...payload }, done)
    else create.mutate(payload, done)
  }

  const drop = async (l: ClockInLocation) => {
    const last = locations.length === 1
    const ok = await confirmDialog({
      title: `Remove ${l.name}?`,
      description: last ? 'This is the only location. Once it’s removed, staff can clock in from anywhere.' : 'Staff will no longer be able to clock in there.',
      confirmText: 'Remove',
      danger: true,
    })
    if (!ok) return
    remove.mutate(l.id, {
      onSuccess: () => toast.success(tr('Location removed')),
      onError: (e: any) => toast.error(errText(e, "Couldn't remove the location")),
    })
  }

  const branchOptions = [{ label: 'All branches', value: '' }, ...branches.map((b) => ({ label: b.name, value: b.id }))]

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setDraft(null)
        onOpenChange(o)
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr('Clock-in locations')}</DialogTitle>
          <DialogDescription>
            {tr('Staff can only clock in when their phone or browser shows they are at one of these places. With no location set, they can clock in from anywhere.')}
          </DialogDescription>
        </DialogHeader>

        {draft ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="loc-name">{tr('Name')}</Label>
              <Input id="loc-name" value={draft.name} maxLength={120} placeholder={tr('e.g. Main campus')} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-coords">{tr('Coordinates (latitude, longitude)')}</Label>
              <div className="flex gap-2">
                <Input
                  id="loc-coords"
                  value={draft.coords}
                  placeholder="6.524379, 3.379206"
                  onChange={(e) => {
                    setAccuracy(null)
                    setDraft({ ...draft, coords: e.target.value })
                  }}
                />
                <Button type="button" variant="outline" onClick={useHere} disabled={locating} className="shrink-0 gap-1.5">
                  {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
                  {tr('Use where I am')}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {tr('Stand at the school and press “Use where I am”, or right-click the school in Google Maps and paste the numbers it copies.')}
              </p>
              {accuracy !== null ? (
                <p className={`text-xs ${accuracy > 100 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                  {tr('Accurate to about {{accuracy}} m.{{value}}', { accuracy: accuracy, value: accuracy > 100 ? tr('That’s rough. A phone outdoors gives a better reading, or paste the coordinates from Google Maps.') : '' })}
                </p>
              ) : null}
              {draft.coords && !parsed ? <p className="text-xs text-destructive">{tr('Enter two numbers, like 6.524379, 3.379206')}</p> : null}
              {parsed ? (
                <a href={mapUrl(parsed.latitude, parsed.longitude)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                  {tr('Check it on the map')}{' '}<ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="loc-radius">{tr('Allowed distance (metres)')}</Label>
                <Input id="loc-radius" type="number" min={25} max={2000} value={draft.radius} onChange={(e) => setDraft({ ...draft, radius: e.target.value })} />
                <p className="text-xs text-muted-foreground">{tr('How far from the pin staff can be. 100–200 m suits most schools.')}</p>
              </div>
              <div className="space-y-1.5">
                <Label>{tr('Applies to')}</Label>
                <CustomSelect value={draft.branchId} onValueChange={(v) => setDraft({ ...draft, branchId: v })} items={branchOptions} />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => setDraft(null)} disabled={saving}>
                {tr('Cancel')}
              </Button>
              <Button onClick={save} disabled={saving || !parsed || !draft.name.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin me-1.5" /> : null}
                {draft.id ? 'Save' : 'Add location'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-3">
            {list.isLoading ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : list.isError ? (
              <p className="text-sm text-destructive">{errText(list.error, "Couldn't load the locations")}</p>
            ) : !locations.length ? (
              <div className="rounded-lg border border-dashed p-5 text-center space-y-1">
                <MapPin className="h-6 w-6 mx-auto text-muted-foreground" />
                <p className="text-sm font-medium">{tr('No location set')}</p>
                <p className="text-xs text-muted-foreground">{tr('Staff can clock in from anywhere until you add one.')}</p>
              </div>
            ) : (
              <ul className="divide-y rounded-lg border">
                {locations.map((l) => (
                  <li key={l.id} className="flex items-start gap-3 p-3">
                    <MapPin className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-medium">{l.name}</span>
                        <Badge variant="secondary" className="text-[10px]">
                          {l.branch?.name ?? 'All branches'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {tr('Within {{radiusMeters}} m ·', { radiusMeters: l.radiusMeters })}
                        <a href={mapUrl(l.latitude, l.longitude)} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                          {l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}
                        </a>
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => edit(l)} aria-label={tr('Edit {{name}}', { name: l.name })}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => void drop(l)} disabled={remove.isPending} aria-label={tr('Remove {{name}}', { name: l.name })}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button onClick={() => edit()} className="gap-1.5">
                <Plus className="h-4 w-4" />{' '}{tr('Add location')}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
