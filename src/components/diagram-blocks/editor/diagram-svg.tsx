import { memo, useMemo } from 'react'
import { renderBlock } from '../render'
import type { AnswerMode, DiagramBlock } from '../schema'
import { cn } from '@/lib/utils'

/**
 * A diagram block drawn by the shared renderer, on white like the printed paper.
 * The SVG is our own: text is drawn as outlines and pictures come from the built-in library.
 */
export const DiagramSvg = memo(function DiagramSvg({
  block,
  copy = 'student',
  answerMode,
  className,
  maxHeight,
}: {
  block: DiagramBlock | unknown
  copy?: 'student' | 'teacher'
  answerMode?: AnswerMode
  className?: string
  /** Shrink to fit this height (e.g. gallery thumbnails). */
  maxHeight?: number
}) {
  const html = useMemo(() => {
    const r = renderBlock(block, { copy, answerMode })
    if (!maxHeight || r.height <= maxHeight) return r.svg
    // Scale down with real numbers: an SVG with no size collapses to nothing inside a centred flex box.
    const k = maxHeight / r.height
    return r.svg.replace(/ width="[\d.]+" height="[\d.]+"/, ` width="${Math.round(r.width * k)}" height="${maxHeight}"`)
  }, [block, copy, answerMode, maxHeight])
  return (
    <div
      className={cn('max-w-full overflow-hidden bg-white text-black [&>svg]:h-auto [&>svg]:max-w-full', className)}
      style={maxHeight ? { maxHeight } : undefined}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
})
