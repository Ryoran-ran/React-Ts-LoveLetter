import { startTransition, useMemo, useRef, useState } from 'react'
import './App.css'
import { LetterForm } from './components/LetterForm'
import { LetterPreview } from './components/LetterPreview'
import { copyLetterToClipboard, downloadLetterAsImage } from './utils/exportLetter'
import { buildLetterText, normalizeRecipient, resolveTargetLength } from './utils/format'
import { generateLoveLetter } from './utils/markov'
import type { LengthOption, StyleMode } from './utils/samples'

const DEFAULT_LENGTH_OPTION: LengthOption = '500'
const DEFAULT_STYLE: StyleMode = 'pure'

function App() {
  const [recipientInput, setRecipientInput] = useState('')
  const [lengthOption, setLengthOption] = useState<LengthOption>(DEFAULT_LENGTH_OPTION)
  const [customLength, setCustomLength] = useState('1200')
  const [styleMode, setStyleMode] = useState<StyleMode>(DEFAULT_STYLE)
  const [letterBody, setLetterBody] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [statusMessage, setStatusMessage] = useState('条件を選んで、少し不思議なラブレターを生成できます。')
  const [isGenerating, setIsGenerating] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const previewRef = useRef<HTMLDivElement>(null)

  const recipient = useMemo(() => normalizeRecipient(recipientInput), [recipientInput])
  const fullLetter = useMemo(
    () => buildLetterText(recipient, letterBody),
    [recipient, letterBody],
  )

  const handleGenerate = () => {
    const resolvedLength = resolveTargetLength(lengthOption, customLength)

    if (!resolvedLength.isValid) {
      setErrorMessage(resolvedLength.errorMessage)
      setStatusMessage('入力内容を見直してください。')
      return
    }

    setErrorMessage('')
    setStatusMessage('ラブレターを調合しています…')
    setIsGenerating(true)

    window.setTimeout(() => {
      const generated = generateLoveLetter({
        recipient,
        style: styleMode,
        targetLength: resolvedLength.value,
      })

      startTransition(() => {
        setLetterBody(generated)
        setStatusMessage('新しいラブレターを生成しました。')
        setIsGenerating(false)
      })
    }, 0)
  }

  const handleCopy = async () => {
    if (!letterBody) {
      setStatusMessage('先にラブレターを生成してください。')
      return
    }

    const result = await copyLetterToClipboard(fullLetter)
    setStatusMessage(result.message)
  }

  const handleDownload = async () => {
    if (!letterBody || !previewRef.current) {
      setStatusMessage('先にラブレターを生成してください。')
      return
    }

    setIsExporting(true)
    const result = await downloadLetterAsImage(previewRef.current)
    setStatusMessage(result.message)
    setIsExporting(false)
  }

  return (
    <main className="app-shell">
      <section className="hero-card">
        <p className="eyebrow">Markov Love Letter Generator</p>
        <h1>ふしぎで可愛いラブレター工房</h1>
        <p className="hero-copy">
          宛名と文体を選ぶだけで、少し照れていて、少し変で、ちょっと忘れにくい
          ラブレターを生成します。
        </p>
      </section>

      <div className="content-grid">
        <LetterForm
          customLength={customLength}
          errorMessage={errorMessage}
          isGenerating={isGenerating}
          lengthOption={lengthOption}
          onCustomLengthChange={setCustomLength}
          onGenerate={handleGenerate}
          onLengthOptionChange={setLengthOption}
          onRecipientChange={setRecipientInput}
          onStyleModeChange={setStyleMode}
          recipientInput={recipientInput}
          styleMode={styleMode}
        />

        <section className="preview-panel">
          <div className="panel-header">
            <div>
              <p className="panel-label">出力</p>
              <h2>便箋プレビュー</h2>
            </div>
            <p className="status-chip" aria-live="polite">
              {statusMessage}
            </p>
          </div>

          <div className="action-row">
            <button className="secondary-button" onClick={handleCopy} type="button">
              コピーする
            </button>
            <button
              className="primary-button"
              disabled={isExporting}
              onClick={handleDownload}
              type="button"
            >
              {isExporting ? '画像化しています…' : 'ラブレター風の画像を生成する'}
            </button>
          </div>

          <LetterPreview letterBody={letterBody} recipient={recipient} previewRef={previewRef} />
        </section>
      </div>
    </main>
  )
}

export default App
