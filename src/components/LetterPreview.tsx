import type { RefObject } from 'react'

type LetterPreviewProps = {
  letterBody: string
  previewRef: RefObject<HTMLDivElement | null>
  recipient: string
}

const EMPTY_MESSAGE = `まだラブレターは生成されていません。
宛名と雰囲気を選んで、下のボタンから生成してください。`

export function LetterPreview({ letterBody, previewRef, recipient }: LetterPreviewProps) {
  return (
    <div className="letter-sheet" ref={previewRef}>
      <div className="sheet-decoration" aria-hidden="true" />
      <p className="sheet-kicker">love letter</p>
      <p className="letter-recipient">{recipient}へ。</p>
      <div className="letter-body" role="article">
        {letterBody || EMPTY_MESSAGE}
      </div>
    </div>
  )
}
