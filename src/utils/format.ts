import type { LengthOption } from './samples'

type LengthResult =
  | { isValid: true; value: number }
  | { errorMessage: string; isValid: false }

const PRESET_LENGTHS: Record<Exclude<LengthOption, 'custom'>, number> = {
  '100': 100,
  '500': 500,
  '1000': 1000,
  '10000': 10000,
}

export function normalizeRecipient(input: string): string {
  const trimmed = input.trim()
  return trimmed || 'あなた'
}

export function resolveTargetLength(option: LengthOption, customValue: string): LengthResult {
  if (option !== 'custom') {
    return {
      isValid: true,
      value: PRESET_LENGTHS[option],
    }
  }

  if (!customValue.trim()) {
    return {
      errorMessage: 'カスタム文字数を入力してください。',
      isValid: false,
    }
  }

  const parsed = Number(customValue)
  if (!Number.isFinite(parsed)) {
    return {
      errorMessage: 'カスタム文字数は数値で入力してください。',
      isValid: false,
    }
  }

  if (parsed < 50 || parsed > 20000) {
    return {
      errorMessage: 'カスタム文字数は 50〜20000 の範囲で指定してください。',
      isValid: false,
    }
  }

  return {
    isValid: true,
    value: Math.round(parsed),
  }
}

export function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim().replace(/[、,\s]+$/u, '')
  if (!trimmed) {
    return '好きです。'
  }

  return /[。！？]$/u.test(trimmed) ? `${trimmed.replace(/[！？]$/u, '。')}` : `${trimmed}。`
}

export function buildLetterText(recipient: string, body: string): string {
  return `${recipient}へ。\n\n${body}`
}
