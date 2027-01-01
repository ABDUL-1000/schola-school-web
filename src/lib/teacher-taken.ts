import { choiceDialog, confirmDialog } from '@/components/ui/confirm-dialog'

/**
 * One teacher per subject per class. When another teacher already has it the
 * server answers 409 TEACHER_TAKEN; these helpers ask whether to replace them.
 */

export interface TeacherTaken {
  classId: string
  className: string
  subjectId: string
  subject: string
  teacher: { id: string; fullname: string }
}

/** The subjects that already have another teacher, or null when the error is something else. */
export function takenOf(e: unknown): Array<TeacherTaken> | null {
  const d = (e as { response?: { data?: { data?: { code?: string; taken?: Array<TeacherTaken> } } } } | null)?.response?.data?.data
  return d?.code === 'TEACHER_TAKEN' ? (d.taken ?? []) : null
}

const lines = (taken: Array<TeacherTaken>) => taken.map((t) => `• ${t.subject} in ${t.className}: ${t.teacher.fullname}`).join('\n')

/**
 * Ask before replacing. With `canSkip` (some of the chosen classes are free),
 * the school can also leave the taken ones out. Resolves 'replace', 'skip' or null.
 */
export async function askReplace(taken: Array<TeacherTaken>, opts: { newTeacher?: string; canSkip?: boolean } = {}): Promise<'replace' | 'skip' | null> {
  const who = opts.newTeacher ?? 'the new teacher'
  const one = taken.length === 1 ? taken[0] : null
  const title = one ? `${one.subject} in ${one.className} is taught by ${one.teacher.fullname}` : `${taken.length} of these already have a teacher`
  const description = `${one ? '' : `${lines(taken)}\n\n`}A subject has one teacher per class. Replace to hand ${one ? 'it' : 'them'} over to ${who}; their lessons on the timetable move over too.`
  if (opts.canSkip) {
    const pick = await choiceDialog({ title, description, confirmText: 'Replace', altText: 'Skip those' })
    return pick === 'confirm' ? 'replace' : pick === 'alt' ? 'skip' : null
  }
  return (await confirmDialog({ title, description, confirmText: 'Replace' })) ? 'replace' : null
}
