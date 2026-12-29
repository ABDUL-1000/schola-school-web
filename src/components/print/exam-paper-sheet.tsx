import type { PrintOptions, PrintableExam } from './exam-print.types'
import { startsRtl } from '@/lib/rtl'
import { defaultPrintOptions, schoolAddress, schoolContacts, typeLabel } from './exam-print.types'
import { optionDiagram, printParts } from './diagram-print'
import { MathText } from '@/components/math/math-text'
import { DiagramSvg } from '@/components/diagram-blocks/editor/diagram-svg'
import { cn } from '@/lib/utils'

/**
 * The exam/test exactly as it should look on paper (A4), with the school
 * letterhead, session and term. Used on screen and for browser printing.
 */
export function ExamPaperSheet({ data, options = defaultPrintOptions(data) }: { data: PrintableExam; options?: PrintOptions }) {
  const { school, paper } = data
  const large = options.large
  let n = 0

  return (
    // The paper follows its own writing, not the screen language: an Arabic title makes it right to left.
    <article
      dir={startsRtl(paper.title) ? 'rtl' : 'ltr'}
      className={cn(
        'exam-sheet mx-auto w-full min-w-[330px] max-w-[210mm] bg-white p-4 leading-relaxed text-black shadow-sm ring-1 ring-black/10 print:min-w-0 print:max-w-none print:shadow-none print:ring-0',
        // Large print (nursery / lower primary): 14 pt text, 16 pt headings, 2 cm margins (the page itself adds 14 mm).
        large ? 'text-[15px] sm:p-[20mm] sm:text-[14pt] print:px-[6mm] print:py-0 print:text-[14pt]' : 'text-[11.5px] sm:p-[14mm] sm:text-[13px] print:p-0 print:text-[13px]',
      )}
    >
      {/* Letterhead */}
      {options.schoolHeader && (
      <header className="flex items-center gap-2 border-b-2 border-black pb-3 sm:gap-4 print:gap-4">
        {school?.logo ? (
          <img src={school.logo} alt="" className="size-12 shrink-0 object-contain sm:size-20 print:size-20" crossOrigin="anonymous" />
        ) : (
          <div className="size-12 shrink-0 sm:size-20 print:size-20" />
        )}
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-sm font-extrabold uppercase leading-tight tracking-wide sm:text-xl print:text-xl">{school?.schoolName}</h1>
          {schoolAddress(school) && <p className="text-[10px] sm:text-xs print:text-xs">{schoolAddress(school)}</p>}
          {schoolContacts(school) && <p className="text-[10px] sm:text-xs print:text-xs">{schoolContacts(school)}</p>}
          {paper.branch?.name && <p className="text-[10px] italic sm:text-xs print:text-xs">{paper.branch.name}</p>}
        </div>
        <div className="size-12 shrink-0 sm:size-20 print:size-20" />
      </header>
      )}

      {large && (
        <div className="mt-3">
          <p className="text-center text-[16pt] font-bold uppercase leading-tight">
            {paper.term ? `${paper.term.name} — ` : ''}
            {typeLabel(paper.type)}
          </p>
          <p className="text-center text-[16pt] font-bold leading-tight">{paper.title}</p>
          <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-1 border-b border-black pb-2">
            <span className="flex min-w-[40%] flex-1 items-end gap-1">
              <b>Name:</b>
              <span className="mb-1 flex-1 border-b border-black" />
            </span>
            <span><b>Subject:</b> {paper.subjectName}</span>
            <span><b>Class:</b> {paper.className}</span>
          </div>
        </div>
      )}

      {!large && (
      <>
      <div className="mt-3 text-center">
        {paper.term && (
          <p className="text-xs font-bold uppercase sm:text-sm print:text-sm">
            {paper.term.sessionName} Academic Session — {paper.term.name}
          </p>
        )}
        <p className="mt-1 text-sm font-bold uppercase underline underline-offset-4 sm:text-base print:text-base">
          {typeLabel(paper.type)}: {paper.title}
        </p>
      </div>

      <div className="mt-3 overflow-x-auto print:overflow-visible">
      <table className="w-full min-w-[440px] border-collapse text-[11px] sm:text-xs print:min-w-0 print:text-xs">
        <tbody>
          <tr>
            <td className="border border-black px-2 py-1"><b>Subject:</b> {paper.subjectName}</td>
            <td className="border border-black px-2 py-1"><b>Class:</b> {paper.className}</td>
            <td className="border border-black px-2 py-1"><b>Time:</b> {paper.durationMinutes ? `${paper.durationMinutes} mins` : '—'}</td>
            <td className="border border-black px-2 py-1"><b>Marks:</b> {paper.totalMarks ?? '—'}</td>
          </tr>
          <tr>
            <td className="border border-black px-2 py-2" colSpan={3}><b>Name:</b> ____________________________________________</td>
            <td className="border border-black px-2 py-2"><b>Reg. No:</b> ____________</td>
          </tr>
        </tbody>
      </table>
      </div>
      </>
      )}

      {paper.showAnswers && (
        <p className={cn('mt-3 rounded border border-black px-2 py-1 text-center font-bold uppercase', large ? 'text-[12pt]' : 'text-xs')}>
          Marking guide — not for students
        </p>
      )}

      {paper.instructions && (
        <p className={cn('mt-3', large ? 'text-[12pt]' : 'text-xs')}>
          <b>INSTRUCTIONS:</b> <MathText inline text={paper.instructions} />
        </p>
      )}

      {paper.attachment && (
        <p className="mt-3 text-xs italic print:hidden">
          This paper includes an attached file:{' '}
          <a href={paper.attachment.url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
            {paper.attachment.name || 'open attachment'}
          </a>
        </p>
      )}

      <div className="mt-4 space-y-5">
        {paper.sections.map((section, si) => (
          <section key={si} className="break-inside-avoid-page">
            <h2 className={large ? 'text-[16pt] font-bold uppercase' : 'text-xs font-bold uppercase sm:text-sm print:text-sm'}>{section.title}</h2>
            {section.instructions && <MathText className={large ? 'text-[12pt] italic' : 'text-xs italic'} text={section.instructions} />}
            <ol className={large ? 'mt-3 space-y-5' : 'mt-2 space-y-3'}>
              {section.questions.map((q, qi) => {
                n += 1
                // Text and diagrams in order; the first text sits beside the number and the marks.
                const parts = printParts(q)
                const lead = parts[0].kind === 'text' ? parts[0].text : ''
                const rest = parts[0].kind === 'text' ? parts.slice(1) : parts
                return (
                  // An Arabic question reads right to left: number on the right, marks and options mirrored.
                  <li key={qi} dir={startsRtl(lead) ? 'rtl' : 'ltr'} className="flex gap-2 break-inside-avoid">
                    <span className={cn('shrink-0 font-semibold', large ? 'w-8' : 'w-5 sm:w-6 print:w-6')}>{n}.</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-3">
                        <MathText className="min-w-0 break-words" text={lead} />
                        {q.marks ? <span className={cn('shrink-0', large ? 'text-[12pt]' : 'text-xs')}>[{q.marks}]</span> : null}
                      </div>
                      {rest.map((p, pi) =>
                        p.kind === 'text' ? (
                          p.text.trim() ? <MathText key={pi} className="mt-1 break-words" text={p.text} /> : null
                        ) : (
                          // True print size: diagram units are CSS pixels.
                          <div key={pi} dir="ltr" className="mt-2 break-inside-avoid">
                            <DiagramSvg block={p.diagram} copy={paper.showAnswers ? 'teacher' : 'student'} answerMode={q.answerMode} />
                          </div>
                        ),
                      )}
                      {q.images && q.images.length > 0 && (
                        <div className="my-1.5 flex flex-wrap gap-3">
                          {q.images.map((src, ii) => (
                            <img key={ii} src={src} alt={`Diagram for question ${n}`} className="max-h-52 max-w-[min(100%,340px)] object-contain" />
                          ))}
                        </div>
                      )}
                      {q.options.length > 0 && (
                        <div className="mt-1 grid grid-cols-1 gap-x-6 gap-y-0.5 min-[420px]:grid-cols-2 print:grid-cols-2">
                          {q.options.map((o, oi) => {
                            const right = paper.showAnswers && q.answer === o
                            const pic = optionDiagram(q, oi)
                            // A picture option prints only the picture; the teacher's copy rings the right one.
                            return pic ? (
                              <span key={oi} dir="ltr" className="my-1 inline-flex items-center gap-2">
                                ({String.fromCharCode(97 + oi)})
                                <span className={cn('inline-block rounded p-0.5', right && 'ring-2 ring-[#1d4ed8]')}>
                                  <DiagramSvg block={pic} copy={paper.showAnswers ? 'teacher' : 'student'} answerMode={q.answerMode} maxHeight={large ? 110 : 80} />
                                </span>
                                {right && <span className="text-xs text-[#1d4ed8]">answer</span>}
                              </span>
                            ) : (
                              <span key={oi} className={right ? 'font-bold underline' : ''}>
                                ({String.fromCharCode(97 + oi)}) <MathText inline text={o} />
                              </span>
                            )
                          })}
                        </div>
                      )}
                      {paper.showAnswers && q.answer && q.options.length === 0 && (
                        <p className="mt-1 text-xs italic"><b>Answer:</b> <MathText inline text={q.answer} /></p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>
        ))}
      </div>

      <footer className="mt-8 border-t border-black pt-2 text-center text-[10px]">
        {paper.subjectName} · {paper.className} · Set by {paper.teacherName} · {school?.schoolName}
      </footer>
    </article>
  )
}
