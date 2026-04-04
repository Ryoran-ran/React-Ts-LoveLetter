import { ensureSentenceEnding } from './format'
import { SAMPLE_TEXTS, type StyleMode } from './samples'

type GenerateLetterArgs = {
  recipient: string
  style: StyleMode
  targetLength: number
}

type ChainMap = Map<string, string[]>

const MAX_RETRIES = 4
const MAX_STEP_MULTIPLIER = 4
const SENTENCE_ENDINGS = new Set(['。', '！', '？'])
const SOFT_ENDINGS = new Set(['。', '！', '？', '…'])
const RECIPIENT_INSERTIONS = ['あなた', 'きみ', '{RECIPIENT}']
const TARGET_TOLERANCE = 0.1

function buildCorpus(style: StyleMode, recipient: string): string[] {
  return SAMPLE_TEXTS[style].map((sample, index) => {
    const variant = RECIPIENT_INSERTIONS[index % RECIPIENT_INSERTIONS.length]
    return sample.replaceAll('{RECIPIENT}', index % 2 === 0 ? recipient : variant)
  })
}

function buildChain(samples: string[]): { chain: ChainMap; starters: string[] } {
  const chain: ChainMap = new Map()
  const starters: string[] = []

  for (const sample of samples) {
    const text = sample.trim()
    if (text.length < 3) {
      continue
    }

    for (let index = 0; index < text.length - 2; index += 1) {
      const gram = text.slice(index, index + 2)
      const nextChar = text[index + 2]

      if (!chain.has(gram)) {
        chain.set(gram, [])
      }
      chain.get(gram)?.push(nextChar)
    }

    for (let index = 0; index < text.length - 2; index += 1) {
      if (index === 0 || SENTENCE_ENDINGS.has(text[index - 1])) {
        starters.push(text.slice(index, index + 2))
      }
    }
  }

  return { chain, starters }
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

function chooseInitialState(starters: string[], recipient: string): string {
  const recipientLead = [`${recipient}の`, `${recipient}へ`, '好きで', '会える']
  const mixedStarters = [...recipientLead, ...starters.filter((starter) => starter.length >= 2)]
  const picked = pickRandom(mixedStarters)
  return picked.slice(0, 2)
}

function getLengthWindow(targetLength: number): { maxLength: number; minLength: number } {
  const minLength = Math.max(24, Math.floor(targetLength * (1 - TARGET_TOLERANCE)))
  const maxLength = Math.max(minLength + 1, Math.ceil(targetLength * (1 + TARGET_TOLERANCE)))

  return { maxLength, minLength }
}

function shouldEncourageEnding(
  currentLength: number,
  minLength: number,
  targetLength: number,
  maxLength: number,
  nextChar: string,
): boolean {
  if (currentLength < minLength) {
    return false
  }

  if (currentLength >= targetLength && SOFT_ENDINGS.has(nextChar)) {
    return true
  }

  if (currentLength >= maxLength && SOFT_ENDINGS.has(nextChar)) {
    return true
  }

  return currentLength > maxLength
}

function injectRecipient(text: string, recipient: string, targetLength: number): string {
  if (text.includes(recipient) || targetLength < 120) {
    return text
  }

  const pivot = Math.max(8, Math.min(text.length - 1, Math.floor(targetLength * 0.35)))
  return `${text.slice(0, pivot)}${recipient}、${text.slice(pivot)}`
}

function isOverlyRepetitive(text: string): boolean {
  if (text.length < 24) {
    return true
  }

  const chunk = text.slice(-18)
  const uniqueChars = new Set(chunk.split(''))
  if (uniqueChars.size <= 4) {
    return true
  }

  return /(.)\1{5,}/u.test(text) || /(..+)\1{3,}/u.test(text)
}

function generateMarkovText(chain: ChainMap, starters: string[], recipient: string, targetLength: number): string {
  // 日本語は分かち書きされていないので、軽量に始めるため文字単位 2-gram で扱う。
  let currentState = chooseInitialState(starters, recipient)
  let result = currentState
  let steps = 0
  const { maxLength, minLength } = getLengthWindow(targetLength)
  const maxSteps = Math.max(targetLength * MAX_STEP_MULTIPLIER, targetLength + 120)

  while (steps < maxSteps) {
    const nextCandidates = chain.get(currentState)
    if (!nextCandidates || nextCandidates.length === 0) {
      break
    }

    let nextChar = pickRandom(nextCandidates)
    if (result.length >= targetLength && Math.random() < 0.55) {
      const endingCandidate = nextCandidates.find((candidate) => SOFT_ENDINGS.has(candidate))
      if (endingCandidate) {
        nextChar = endingCandidate
      }
    }

    result += nextChar
    steps += 1

    if (shouldEncourageEnding(result.length, minLength, targetLength, maxLength, nextChar)) {
      break
    }

    currentState = `${currentState[1]}${nextChar}`
  }

  return injectRecipient(result, recipient, targetLength)
}

function composeTextWithinLength(
  chain: ChainMap,
  starters: string[],
  recipient: string,
  targetLength: number,
): string {
  const { maxLength, minLength } = getLengthWindow(targetLength)
  let combined = ''
  let segmentCount = 0

  while (combined.length < minLength && segmentCount < 6) {
    const remaining = Math.max(minLength - combined.length, 32)
    const segmentTarget = Math.min(
      maxLength - combined.length,
      Math.max(remaining, Math.floor(targetLength * 0.45)),
    )
    const nextSegment = generateMarkovText(chain, starters, recipient, segmentTarget)

    if (!nextSegment) {
      break
    }

    combined += nextSegment
    segmentCount += 1

    if (combined.length >= maxLength) {
      break
    }
  }

  return combined
}

function finalizeGeneratedText(text: string, targetLength: number): string {
  let normalized = text
    .replace(/\s+/gu, '')
    .replace(/([。！？])\1+/gu, '$1')
    .replace(/、{2,}/gu, '、')

  const { maxLength, minLength } = getLengthWindow(targetLength)
  const hardLimit = maxLength
  if (normalized.length > hardLimit) {
    const cutPoint = normalized.slice(0, hardLimit).search(/[。！？](?!.*[。！？])/u)
    if (cutPoint > 0) {
      normalized = normalized.slice(0, cutPoint + 1)
    } else {
      normalized = normalized.slice(0, hardLimit)
    }
  }

  const ended = ensureSentenceEnding(normalized)
  if (ended.length < minLength) {
    return ended
  }

  return ended
}

function buildFallback(recipient: string, style: StyleMode, targetLength: number): string {
  const templates: Record<StyleMode, string> = {
    pure: `${recipient}のことを思うたび、今日の空気が少しやさしくなります。うまく言えないけれど、会えた日の記憶を大切に抱えながら、これからも静かに好きでいたいです。`,
    poem: `${recipient}を思う気持ちは、夜の窓辺に置いた小さな星みたいです。触れれば消えそうなのに、見つめるほどに明るくなって、心の奥をやわらかく照らします。`,
    madness: `${recipient}の不在まで愛しく感じるほど、私の心はあなた寄りに傾いています。静かな時間ほど想いは濃くなって、それでも最後にはやさしく名前を呼びたくなります。`,
    comic: `${recipient}が好きです。たとえるなら、冷蔵庫の奥に残っていたプリンを見つけた時くらいうれしいです。変なたとえでも本気なのは伝わってほしいです。`,
  }

  const base = templates[style]
  const { maxLength, minLength } = getLengthWindow(targetLength)
  if (base.length >= minLength) {
    return base.slice(0, maxLength)
  }

  let expanded = base
  while (expanded.length < minLength) {
    expanded += base
  }

  return expanded.slice(0, maxLength)
}

export function generateLoveLetter({ recipient, style, targetLength }: GenerateLetterArgs): string {
  const samples = buildCorpus(style, recipient)
  const { chain, starters } = buildChain(samples)
  const { maxLength, minLength } = getLengthWindow(targetLength)

  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const generated = finalizeGeneratedText(
      composeTextWithinLength(chain, starters, recipient, targetLength),
      targetLength,
    )

    if (
      !isOverlyRepetitive(generated) &&
      generated.length >= minLength &&
      generated.length <= maxLength
    ) {
      return generated
    }
  }

  return finalizeGeneratedText(buildFallback(recipient, style, targetLength), targetLength)
}
