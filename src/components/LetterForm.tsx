import type { ChangeEvent } from 'react'
import type { LengthOption, StyleMode } from '../utils/samples'

type LetterFormProps = {
  customLength: string
  errorMessage: string
  isGenerating: boolean
  lengthOption: LengthOption
  onCustomLengthChange: (value: string) => void
  onGenerate: () => void
  onLengthOptionChange: (value: LengthOption) => void
  onRecipientChange: (value: string) => void
  onStyleModeChange: (value: StyleMode) => void
  recipientInput: string
  styleMode: StyleMode
}

const LENGTH_OPTIONS: Array<{ label: string; value: LengthOption }> = [
  { label: '100文字', value: '100' },
  { label: '500文字', value: '500' },
  { label: '1000文字', value: '1000' },
  { label: '10000文字', value: '10000' },
  { label: 'カスタム', value: 'custom' },
]

const STYLE_OPTIONS: Array<{ label: string; note: string; value: StyleMode }> = [
  { label: '純愛寄り', note: '素直でやさしい', value: 'pure' },
  { label: 'ポエム寄り', note: '比喩がきらめく', value: 'poem' },
  { label: '狂気寄り', note: '重くて少し不穏', value: 'madness' },
  { label: 'ネタ寄り', note: '変だけど愛はある', value: 'comic' },
]

export function LetterForm({
  customLength,
  errorMessage,
  isGenerating,
  lengthOption,
  onCustomLengthChange,
  onGenerate,
  onLengthOptionChange,
  onRecipientChange,
  onStyleModeChange,
  recipientInput,
  styleMode,
}: LetterFormProps) {
  const handleRecipientChange = (event: ChangeEvent<HTMLInputElement>) => {
    onRecipientChange(event.target.value)
  }

  const handleLengthChange = (event: ChangeEvent<HTMLSelectElement>) => {
    onLengthOptionChange(event.target.value as LengthOption)
  }

  const handleCustomLengthChange = (event: ChangeEvent<HTMLInputElement>) => {
    onCustomLengthChange(event.target.value)
  }

  const handleStyleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onStyleModeChange(event.target.value as StyleMode)
  }

  return (
    <section className="form-panel">
      <div className="panel-header">
        <div>
          <p className="panel-label">入力</p>
          <h2>ラブレターの条件</h2>
        </div>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="recipient-input">
          誰宛に書くか
        </label>
        <input
          className="text-input"
          id="recipient-input"
          onChange={handleRecipientChange}
          placeholder="例: ○○ちゃん / 田中さん / 君"
          type="text"
          value={recipientInput}
        />
        <p className="field-note">未入力時は「あなた」を宛名として使います。</p>
      </div>

      <div className="field-group">
        <label className="field-label" htmlFor="length-select">
          文章量
        </label>
        <select
          className="select-input"
          id="length-select"
          onChange={handleLengthChange}
          value={lengthOption}
        >
          {LENGTH_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        {lengthOption === 'custom' ? (
          <div className="custom-length-row">
            <input
              className="text-input"
              inputMode="numeric"
              max={20000}
              min={50}
              onChange={handleCustomLengthChange}
              placeholder="50〜20000"
              type="number"
              value={customLength}
            />
            <span className="suffix">文字</span>
          </div>
        ) : null}
      </div>

      <fieldset className="field-group style-fieldset">
        <legend className="field-label">文体</legend>
        <div className="style-grid">
          {STYLE_OPTIONS.map((option) => (
            <label className="style-card" key={option.value}>
              <input
                checked={styleMode === option.value}
                name="style-mode"
                onChange={handleStyleChange}
                type="radio"
                value={option.value}
              />
              <span className="style-title">{option.label}</span>
              <span className="style-note">{option.note}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {errorMessage ? (
        <p className="error-message" aria-live="assertive">
          {errorMessage}
        </p>
      ) : null}

      <button
        className="primary-button generate-button"
        disabled={isGenerating}
        onClick={onGenerate}
        type="button"
      >
        {isGenerating ? '生成しています…' : 'ラブレター生成'}
      </button>
    </section>
  )
}
