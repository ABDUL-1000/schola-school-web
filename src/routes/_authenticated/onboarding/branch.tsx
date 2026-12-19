import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useOnboardingStore } from '@/hooks/stores/onboarding.store'
import { useSetupBranchesMutation } from '@/hooks/queries/onboarding.queries'
import { toast } from '@/lib/toast'
import React, { useEffect } from 'react'
import NaijaStates from 'naija-state-local-government'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Plus, Trash2 } from 'lucide-react'

import { tr } from '@/lib/i18n'

export const Route = createFileRoute('/_authenticated/onboarding/branch')({
  component: BranchStep,
})

function BranchStep() {
  const navigate = useNavigate()
  const { formData, updateFormData, setStep } = useOnboardingStore()
  const { mutateAsync: setupBranches, isPending } = useSetupBranchesMutation()

  useEffect(() => {
    setStep(2)
    // Initialize with one branch if empty
    if (formData.branches.length === 0) {
      updateFormData({
        branches: [
          {
            name: formData.schoolName || 'Main Campus',
            isHQ: true,
            address: '',
            state: '',
            city: '',
            phone: '',
          },
        ],
      })
    }
  }, [setStep, formData.branches.length, formData.schoolName, updateFormData])

  const handleNext = async (e: React.FormEvent) => {
    e.preventDefault()

    const isSingle = formData.schoolType === 'SINGLE_BRANCH'

    // Validate: only require all fields for MULTI_BRANCH layout
    if (!isSingle) {
      const hasEmpty = formData.branches.some(
        (b) => !b.name?.trim() || !b.state || !b.city || !b.address?.trim(),
      )
      if (hasEmpty) {
        toast.error(tr('Please fill all required branch fields'))
        return
      }
    }

    try {
      const branchesPayload = isSingle
        ? [
            {
              name:
                formData.branches[0]?.name?.trim() ||
                formData.schoolName ||
                'Main Campus',
              isHQ: true,
              address: formData.branches[0]?.address?.trim() || '',
              state: formData.branches[0]?.state || '',
              city: formData.branches[0]?.city || '',
              phone: formData.branches[0]?.phone?.trim() || '',
            },
          ]
        : formData.branches

      const promise = setupBranches({ branches: branchesPayload })
      toast.promise(promise, {
        loading: 'Configuring branches...',
        success: 'Branches configured!',
        error: (err: any) => err?.message || 'Failed to configure branches',
      })

      await promise
      navigate({ to: '/onboarding/academic' })
    } catch (error) {
      console.error(error)
    }
  }

  const addBranch = () => {
    updateFormData({
      branches: [
        ...formData.branches,
        {
          name: '',
          isHQ: false,
          address: '',
          state: '',
          city: '',
          phone: '',
        },
      ],
    })
  }

  const removeBranch = (index: number) => {
    const newBranches = [...formData.branches]
    if (newBranches[index].isHQ && newBranches.length > 1) {
      // Re-assign HQ if removing HQ
      const nextIndex = index === 0 ? 1 : 0
      newBranches[nextIndex].isHQ = true
    }
    newBranches.splice(index, 1)
    updateFormData({ branches: newBranches })
  }

  const updateBranchFields = (index: number, fields: Record<string, any>) => {
    const newBranches = [...formData.branches]
    newBranches[index] = { ...newBranches[index], ...fields }
    updateFormData({ branches: newBranches })
  }

  const updateBranch = (index: number, field: string, value: any) => {
    updateBranchFields(index, { [field]: value })
  }

  return (
    <form onSubmit={handleNext} className="space-y-6">
      {formData.schoolType === 'SINGLE_BRANCH' ? (
        <div className="space-y-4">
          <div className="bg-blue-50/50 p-4 rounded-md border border-blue-100 text-sm text-blue-800">
            {tr('You selected')}{' '}<strong>{tr('Single Branch')}</strong>{tr('. We will configure your')}
            <strong>{tr('Main Campus')}</strong>{tr('. You can optionally add location details below, or simply click')}{' '}<strong>{tr('Next Step')}</strong>{' '}{tr('to continue.')}
          </div>

          <div className="p-4 border rounded-md relative space-y-4 bg-card">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 col-span-2 md:col-span-1">
                <Label>{tr('Campus Name')}</Label>
                <Input
                  placeholder={tr('Main Campus')}
                  value={formData.branches[0]?.name || ''}
                  onChange={(e) => updateBranch(0, 'name', e.target.value)}
                />
              </div>
              <div className="space-y-2 col-span-2 md:col-span-1">
                <Label>{tr('Phone (Optional)')}</Label>
                <Input
                  placeholder="+234..."
                  value={formData.branches[0]?.phone || ''}
                  onChange={(e) => updateBranch(0, 'phone', e.target.value)}
                />
              </div>
              <div className="space-y-2 col-span-2">
                <Label>{tr('Address (Optional)')}</Label>
                <Input
                  placeholder={tr('123 School Street')}
                  value={formData.branches[0]?.address || ''}
                  onChange={(e) => updateBranch(0, 'address', e.target.value)}
                />
              </div>

              <div className="space-y-2 col-span-2 md:col-span-1">
                <Label>{tr('State (Optional)')}</Label>
                <Select
                  value={formData.branches[0]?.state || ''}
                  onValueChange={(val) => {
                    updateBranchFields(0, { state: val, city: '' })
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={tr('Select State')} />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {NaijaStates.states().map((s: string) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2 col-span-2 md:col-span-1">
                <Label>{tr('Local Government (Optional)')}</Label>
                <Select
                  value={formData.branches[0]?.city || ''}
                  onValueChange={(val) => updateBranch(0, 'city', val)}
                  disabled={!formData.branches[0]?.state}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={tr('Select LGA')} />
                  </SelectTrigger>
                  <SelectContent position="popper">
                    {(
                      (formData.branches[0]?.state
                        ? NaijaStates.lgas(formData.branches[0].state)?.lgas
                        : []) || []
                    ).map((lga: string) => (
                      <SelectItem key={lga} value={lga}>
                        {lga}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {formData.branches.map((branch, index) => (
            <div key={index} className="p-4 border rounded-md relative space-y-4 bg-card">
              {index > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute end-2 top-2 text-red-500 hover:bg-red-50"
                  onClick={() => removeBranch(index)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2 col-span-2 md:col-span-1">
                  <Label>{tr('Branch Name')}{' '}{branch.isHQ && tr('(HQ)')}</Label>
                  <Input
                    placeholder={tr('e.g Annex Campus')}
                    value={branch.name}
                    onChange={(e) => updateBranch(index, 'name', e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2 col-span-2 md:col-span-1">
                  <Label>{tr('Phone (Optional)')}</Label>
                  <Input
                    placeholder="+234..."
                    value={branch.phone}
                    onChange={(e) => updateBranch(index, 'phone', e.target.value)}
                  />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label>{tr('Address')}</Label>
                  <Input
                    placeholder={tr('123 School Street')}
                    value={branch.address}
                    onChange={(e) => updateBranch(index, 'address', e.target.value)}
                    required
                  />
                </div>
                
                <div className="space-y-2 col-span-2 md:col-span-1">
                  <Label>{tr('State')}</Label>
                  <Select
                    value={branch.state}
                    onValueChange={(val) => {
                      updateBranchFields(index, { state: val, city: '' })
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={tr('Select State')} />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {NaijaStates.states().map((s: string) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 col-span-2 md:col-span-1">
                  <Label>{tr('Local Government')}</Label>
                  <Select
                    value={branch.city}
                    onValueChange={(val) => updateBranch(index, 'city', val)}
                    disabled={!branch.state}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={tr('Select LGA')} />
                    </SelectTrigger>
                    <SelectContent position="popper">
                      {((branch.state ? NaijaStates.lgas(branch.state)?.lgas : []) || []).map((lga: string) => (
                        <SelectItem key={lga} value={lga}>{lga}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          ))}

          <Button type="button" variant="outline" onClick={addBranch} className="w-full border-dashed">
            <Plus className="h-4 w-4 me-2" />{' '}{tr('Add Another Branch')}
          </Button>
        </div>
      )}

      <div className="flex gap-4">
        <Button type="button" variant="outline" className="flex-1 h-11 md:h-12" onClick={() => navigate({ to: '/onboarding/profile' })}>
          {tr('Back')}
        </Button>
        <Button type="submit" className="flex-1 h-11 md:h-12" disabled={isPending}>
          {isPending ? 'Saving...' : 'Next Step'}
        </Button>
      </div>
    </form>
  )
}
