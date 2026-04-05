import { ensureSentenceEnding } from './format'
import {
  SAMPLE_TEXTS,
  STYLE_WORD_BANKS,
  type StyleMode,
  type VariationStage,
} from './samples'

type GenerateLetterArgs = {
  samples?: string[]
  recipient: string
  style: StyleMode
  targetLength: number
}

type ChainKey = string
type Token = string
type TokenChain = Map<ChainKey, Token[]>
type SentenceRole = 'closing' | 'confession' | 'drift' | 'memory' | 'metaphor' | 'opening'
type SentenceTemplateId =
  | 'absence'
  | 'closing-soft'
  | 'contrast'
  | 'core-feeling'
  | 'object-shift'
  | 'memory-scene'
  | 'reaction'
  | 'uncertain'
  | 'confession'
  | 'trace'
  | 'voice-trace'
  | 'writing-act'
  | 'vow'
  | 'markov-clause'
  | 'name-call'

type GenerationHistory = {
  exactSentences: Set<string>
  recentClosers: string[]
  recentFingerprints: string[]
  recentKeywords: string[]
  recentMotifs: string[]
  recentPatterns: string[]
  recentSemanticSignatures: string[]
  recentSubjectPredicates: string[]
  recentParagraphs: string[][]
  recentParagraphFingerprints: string[]
  recentPhraseQueue: string[]
  recentSentenceTokens: Token[][]
  recentTemplates: SentenceTemplateId[]
  phraseCounts: Map<string, number>
  usageCounts: Map<string, number>
}

type SentenceContext = {
  call: string
  change: string
  emotion: string
  feeling: string
  markovClause: string
  motif: string
  name: string
  object: string
  place: string
  stage: VariationStage
  state: string
}

type SentenceTemplate = {
  build: (context: SentenceContext) => string
  id: SentenceTemplateId
  role: SentenceRole
  stages: VariationStage[]
  weight: number
}

const TARGET_TOLERANCE = 0.1
const MARKOV_STATE_SIZE = 2
const MAX_RETRIES = 6
const MARKOV_CLAUSE_RETRIES = 10
const MARKOV_MIN_WEIGHT = 0.12
const PATTERN_HISTORY_LIMIT = 3
const PARAGRAPH_HISTORY_LIMIT = 5
const PHRASE_HISTORY_LIMIT = 160
const RECENT_SENTENCE_LIMIT = 5
const RECENT_HISTORY_LIMIT = 5
const SEMANTIC_HISTORY_LIMIT = 8
const SUBJECT_PREDICATE_HISTORY_LIMIT = 8
const TOKEN_KEY_SEPARATOR = '\u0001'
const SENTENCE_SPLITTER = /(?<=[。！？])\s*/u
const WORD_FREQUENCY_PENALTY = 0.12
const PHRASE_PENALTY_2GRAM = 0.22
const PHRASE_PENALTY_3GRAM = 0.34
const SENTENCE_SIMILARITY_THRESHOLD = 0.58
const SENTENCE_SIMILARITY_PENALTY = 0.28
const ENDGAME_PENALTY_MULTIPLIER = 1.45
const WORD_SEGMENTER =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('ja', { granularity: 'word' })
    : null

const SENTENCE_TEMPLATES: SentenceTemplate[] = [
  {
    id: 'core-feeling',
    role: 'opening',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 5,
    build: ({ name, object, place }) =>
      `${name}を思う気持ちは、${place}に置いた${object}みたい`,
  },
  {
    id: 'object-shift',
    role: 'metaphor',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ change, object, state }) =>
      `${object}は${state}のに、見つめるほど${change}`,
  },
  {
    id: 'reaction',
    role: 'memory',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ emotion, motif }) => `${motif}に触れるたび、私は${emotion}`,
  },
  {
    id: 'uncertain',
    role: 'drift',
    stages: ['uncanny', 'madness'],
    weight: 3,
    build: ({ feeling, object }) =>
      `${object}なのか${feeling}なのか、もうよくわかりません`,
  },
  {
    id: 'confession',
    role: 'confession',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ name }) => `それでも${name}が好き`,
  },
  {
    id: 'trace',
    role: 'drift',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ change, motif, place }) =>
      `${motif}だけが、${place}でまだ${change}`,
  },
  {
    id: 'markov-clause',
    role: 'memory',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 3,
    build: ({ markovClause }) => `${markovClause}`,
  },
  {
    id: 'name-call',
    role: 'opening',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 3,
    build: ({ call, emotion, name, object }) =>
      `${call}${name}へ。${object}を見るだけで、私は${emotion}`,
  },
  {
    id: 'memory-scene',
    role: 'memory',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ emotion, name, place }) =>
      `${place}を通るたび、${name}のことを思い出して${emotion}`,
  },
  {
    id: 'writing-act',
    role: 'confession',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ feeling, name }) =>
      `${name}の名前を書くたび、${feeling}だけが静かに残る`,
  },
  {
    id: 'voice-trace',
    role: 'metaphor',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 3,
    build: ({ call, motif, name }) =>
      `${call}${name}の気配は、今も${motif}みたいに薄く残っている`,
  },
  {
    id: 'contrast',
    role: 'metaphor',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 3,
    build: ({ object, state }) =>
      `${object}は小さいのに、なぜか${state}`,
  },
  {
    id: 'absence',
    role: 'drift',
    stages: ['uncanny', 'madness'],
    weight: 3,
    build: ({ change, name, place }) =>
      `${name}のいないはずの${place}でさえ、気づけば${change}`,
  },
  {
    id: 'vow',
    role: 'closing',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 3,
    build: ({ call, name }) =>
      `${call}今日も私は、${name}が好きだと書いておきたい`,
  },
  {
    id: 'closing-soft',
    role: 'closing',
    stages: ['normal', 'uncanny', 'madness'],
    weight: 4,
    build: ({ feeling, name }) =>
      `最後に残るのは、${name}へ向かった${feeling}だけ`,
  },
]

function buildCorpus(style: StyleMode, recipient: string, customSamples?: string[]): string[] {
  const recipientVariants = [recipient, 'あなた', 'きみ']
  const sourceSamples = customSamples && customSamples.length > 0 ? customSamples : SAMPLE_TEXTS[style]
  return sourceSamples.map((sample, index) =>
    sample.replaceAll('{RECIPIENT}', recipientVariants[index % recipientVariants.length]),
  )
}

function tokenizeJapanese(text: string): Token[] {
  const normalized = text.replace(/\s+/gu, ' ').trim()
  if (!normalized) {
    return []
  }

  if (WORD_SEGMENTER) {
    return Array.from(WORD_SEGMENTER.segment(normalized))
      .map((segment) => segment.segment.trim())
      .filter(Boolean)
  }

  return normalized.match(/[一-龠々]+|[ぁ-んー]+|[ァ-ヶー]+|[A-Za-z0-9]+|[、。！？]/gu) ?? []
}

function normalizeJapaneseText(text: string): string {
  return text
    .replace(/\s+([、。！？])/gu, '$1')
    .replace(/([（「『【])\s+/gu, '$1')
    .replace(/\s+([）」』】])/gu, '$1')
    .replace(/\s+/gu, ' ')
    .replace(/([ぁ-んァ-ヶ一-龠々ー])\s+([ぁ-んァ-ヶ一-龠々ー])/gu, '$1$2')
    .replace(/([ぁ-んァ-ヶ一-龠々ー])\s+([、。！？])/gu, '$1$2')
    .replace(/([、。！？])\s+([ぁ-んァ-ヶ一-龠々ー])/gu, '$1$2')
    .trim()
}

function splitIntoSeedSentences(samples: string[]): string[] {
  return samples
    .flatMap((sample) => sample.split(SENTENCE_SPLITTER))
    .map((sentence) => normalizeJapaneseText(sentence))
    .filter((sentence) => sentence.length >= 8)
}

function createChainKey(tokens: Token[]): ChainKey {
  return tokens.join(TOKEN_KEY_SEPARATOR)
}

function buildTokenChain(sentences: string[]): { chain: TokenChain; starters: Token[][] } {
  const chain: TokenChain = new Map()
  const starters: Token[][] = []

  for (const sentence of sentences) {
    const tokens = tokenizeJapanese(sentence)
    if (tokens.length <= MARKOV_STATE_SIZE) {
      continue
    }

    starters.push(tokens.slice(0, MARKOV_STATE_SIZE))

    for (let index = 0; index <= tokens.length - (MARKOV_STATE_SIZE + 1); index += 1) {
      const state = tokens.slice(index, index + MARKOV_STATE_SIZE)
      const nextToken = tokens[index + MARKOV_STATE_SIZE]
      const key = createChainKey(state)

      if (!chain.has(key)) {
        chain.set(key, [])
      }
      chain.get(key)?.push(nextToken)
    }
  }

  return { chain, starters }
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

function getLengthWindow(targetLength: number): { maxLength: number; minLength: number } {
  const minLength = Math.max(24, Math.floor(targetLength * (1 - TARGET_TOLERANCE)))
  const maxLength = Math.max(minLength + 1, Math.ceil(targetLength * (1 + TARGET_TOLERANCE)))
  return { maxLength, minLength }
}

function getSentenceBudget(targetLength: number): number {
  return Math.max(24, Math.ceil(targetLength / 38) + 12)
}

function getParagraphBudget(targetLength: number): number {
  return Math.max(12, Math.ceil(targetLength / 120) + 6)
}

function pushRecent<T>(items: T[], value: T, limit = RECENT_HISTORY_LIMIT): void {
  items.push(value)
  if (items.length > limit) {
    items.shift()
  }
}

function registerUsage(history: GenerationHistory, value: string): void {
  history.usageCounts.set(value, (history.usageCounts.get(value) ?? 0) + 1)
}

function getStage(style: StyleMode, progress: number): VariationStage {
  if (style === 'madness') {
    if (progress < 0.25) return 'normal'
    if (progress < 0.65) return 'uncanny'
    return 'madness'
  }

  if (style === 'comic') {
    if (progress < 0.55) return 'normal'
    if (progress < 0.9) return 'uncanny'
    return Math.random() < 0.3 ? 'madness' : 'uncanny'
  }

  if (style === 'poem') {
    if (progress < 0.45) return 'normal'
    if (progress < 0.82) return 'uncanny'
    return Math.random() < 0.2 ? 'madness' : 'uncanny'
  }

  return progress < 0.72 ? 'normal' : 'uncanny'
}

function collectStageWords(words: Record<VariationStage, string[]>, stage: VariationStage): string[] {
  if (stage === 'normal') {
    return [...words.normal]
  }

  if (stage === 'uncanny') {
    return [...words.normal, ...words.uncanny]
  }

  return [...words.normal, ...words.uncanny, ...words.madness]
}

function weightedPick(values: string[], recentValues: string[], usage: Map<string, number>): string {
  const weighted = values.flatMap((value) => {
    const recentPenalty = recentValues.includes(value) ? 0.22 : 1
    const usagePenalty = 1 / (1 + (usage.get(value) ?? 0) * 0.55)
    const weight = Math.max(1, Math.round(recentPenalty * usagePenalty * 10))
    return Array.from({ length: weight }, () => value)
  })

  return pickRandom(weighted.length > 0 ? weighted : values)
}

function chooseWord(
  style: StyleMode,
  category: keyof typeof STYLE_WORD_BANKS[StyleMode],
  stage: VariationStage,
  history: GenerationHistory,
): string {
  const bank = STYLE_WORD_BANKS[style][category]
  const values = collectStageWords(bank, stage)
  return weightedPick(values, history.recentKeywords, history.usageCounts)
}

function chooseNominalEnding(stage: VariationStage): string {
  if (stage === 'normal') {
    return pickRandom(['です。', 'でした。'])
  }

  if (stage === 'uncanny') {
    return pickRandom(['です。', 'ようです。', '気がします。'])
  }

  return pickRandom(['です。', 'ようです。', '気がします。'])
}

function chooseConfessionEnding(stage: VariationStage): string {
  if (stage === 'normal') {
    return pickRandom(['です。', 'なんです。'])
  }

  if (stage === 'uncanny') {
    return pickRandom(['なんです。', 'のです。'])
  }

  return pickRandom(['なんです。', 'のです。'])
}

function chooseVerbEnding(stage: VariationStage): string {
  if (stage === 'normal') {
    return pickRandom(['。', 'んです。'])
  }

  if (stage === 'uncanny') {
    return pickRandom(['。', '気がします。', 'ようです。'])
  }

  return pickRandom(['。', '気がします。', 'のかもしれません。'])
}

function finalizeTemplateSentence(
  templateId: SentenceTemplateId,
  rawSentence: string,
  stage: VariationStage,
): string {
  const trimmed = normalizeJapaneseText(rawSentence).replace(/[。！？]+$/u, '').trim()

  if (!trimmed) {
    return '好きです。'
  }

  if (templateId === 'core-feeling') {
    return `${trimmed}${chooseNominalEnding(stage)}`
  }

  if (templateId === 'confession') {
    return `${trimmed}${chooseConfessionEnding(stage)}`
  }

  if (templateId === 'writing-act' || templateId === 'vow') {
    return `${trimmed}${chooseVerbEnding(stage)}`
  }

  if (templateId === 'closing-soft') {
    return `${trimmed}${chooseNominalEnding(stage)}`
  }

  return ensureSentenceEnding(trimmed)
}

function determineSentenceRole(progress: number, sentenceIndex: number): SentenceRole {
  if (sentenceIndex === 0) {
    return 'opening'
  }

  if (progress < 0.18) {
    return pickRandom(['opening', 'memory'])
  }

  if (progress < 0.42) {
    return pickRandom(['memory', 'metaphor'])
  }

  if (progress < 0.68) {
    return pickRandom(['metaphor', 'confession', 'drift'])
  }

  if (progress < 0.88) {
    return pickRandom(['drift', 'confession', 'memory'])
  }

  return pickRandom(['closing', 'confession', 'drift'])
}

function pickTemplate(
  stage: VariationStage,
  history: GenerationHistory,
  desiredRole: SentenceRole,
): SentenceTemplate {
  const candidates = SENTENCE_TEMPLATES.filter(
    (template) => template.stages.includes(stage) && template.role === desiredRole,
  )
  const source = candidates.length > 0
    ? candidates
    : SENTENCE_TEMPLATES.filter((template) => template.stages.includes(stage))
  const weighted = source.flatMap((template) => {
    const recentPenalty = history.recentTemplates.includes(template.id) ? 0.18 : 1
    const weight = Math.max(1, Math.round(template.weight * recentPenalty * 5))
    return Array.from({ length: weight }, () => template)
  })

  return pickRandom(weighted.length > 0 ? weighted : source)
}

function pickInitialState(starters: Token[][], recipient: string): Token[] {
  const recipientTokens = tokenizeJapanese(`${recipient}のこと`)
  if (recipientTokens.length >= MARKOV_STATE_SIZE) {
    starters = [recipientTokens.slice(0, MARKOV_STATE_SIZE), ...starters]
  }

  return pickRandom(starters)
}

function normalizeSentenceFingerprint(sentence: string): string {
  return sentence.replace(/[、。！？]/gu, '').replace(/\s+/gu, '')
}

function generateMarkovClause(
  chain: TokenChain,
  starters: Token[][],
  recipient: string,
  history: GenerationHistory,
  progress: number,
): string {
  if (starters.length === 0) {
    return `${recipient}のことを思い出します`
  }

  for (let attempt = 0; attempt < MARKOV_CLAUSE_RETRIES; attempt += 1) {
    let state = [...pickInitialState(starters, recipient)]
    const tokens = [...state]
    const steps = 4 + Math.floor(Math.random() * 5)
    const relaxPenalties = attempt >= Math.floor(MARKOV_CLAUSE_RETRIES * 0.7)

    for (let step = 0; step < steps; step += 1) {
      const nextCandidates = chain.get(createChainKey(state))
      if (!nextCandidates || nextCandidates.length === 0) {
        if (starters.length > 0 && relaxPenalties) {
          state = [...pickInitialState(starters, recipient)]
          tokens.push(...state)
          continue
        }
        break
      }

      const nextToken = weightedTokenPick(nextCandidates, state, tokens, history, progress, relaxPenalties)
      if (!nextToken) {
        break
      }
      if (['。', '！', '？'].includes(nextToken)) {
        break
      }

      tokens.push(nextToken)
      state = [...state.slice(1), nextToken]
    }

    const clause = normalizeJapaneseText(tokens.join(''))
      .replace(/[。！？]+$/u, '')
      .trim()
    const fingerprint = normalizeSentenceFingerprint(clause)

    if (clause.length >= 8 && !history.recentFingerprints.includes(fingerprint)) {
      return clause
    }
  }

  return `${recipient}のことを思うたび胸の奥がざわつきます`
}

function createHistory(): GenerationHistory {
  return {
    exactSentences: new Set(),
    recentClosers: [],
    recentFingerprints: [],
    recentKeywords: [],
    recentMotifs: [],
    recentPatterns: [],
    recentSemanticSignatures: [],
    recentSubjectPredicates: [],
    recentParagraphs: [],
    recentParagraphFingerprints: [],
    recentPhraseQueue: [],
    recentSentenceTokens: [],
    recentTemplates: [],
    phraseCounts: new Map(),
    usageCounts: new Map(),
  }
}

function shuffleArray<T>(items: T[]): T[] {
  const copied = [...items]

  for (let index = copied.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1))
    ;[copied[index], copied[swapIndex]] = [copied[swapIndex], copied[index]]
  }

  return copied
}

function normalizeForSimilarity(text: string): string[] {
  return tokenizeJapanese(text.replace(/[。！？、]/gu, '')).filter((token) => token.length > 0)
}

function hasTwoSentenceRunOverlap(sentences: string[], previousParagraph: string[]): boolean {
  if (sentences.length < 2 || previousParagraph.length < 2) {
    return false
  }

  const currentPairs = new Set(
    sentences.slice(0, -1).map((sentence, index) => `${sentence}__${sentences[index + 1]}`),
  )
  const previousPairs = previousParagraph
    .slice(0, -1)
    .map((sentence, index) => `${sentence}__${previousParagraph[index + 1]}`)

  return previousPairs.some((pair) => currentPairs.has(pair))
}

function isParagraphTooSimilar(sentences: string[], history: GenerationHistory): boolean {
  const exactFingerprint = sentences.join('\n')
  if (history.recentParagraphFingerprints.includes(exactFingerprint)) {
    return true
  }

  const currentJoined = sentences.join('')
  const currentTokens = normalizeForSimilarity(currentJoined)
  const currentTokenSet = new Set(currentTokens)

  return history.recentParagraphs.some((previousParagraph) => {
    if (hasTwoSentenceRunOverlap(sentences, previousParagraph)) {
      return true
    }

    const previousTokens = normalizeForSimilarity(previousParagraph.join(''))
    const previousTokenSet = new Set(previousTokens)
    const intersectionSize = [...currentTokenSet].filter((token) => previousTokenSet.has(token)).length
    const unionSize = new Set([...currentTokenSet, ...previousTokenSet]).size
    const similarity = unionSize === 0 ? 0 : intersectionSize / unionSize

    return similarity >= 0.72
  })
}

function commitParagraph(sentences: string[], history: GenerationHistory): void {
  pushRecent(history.recentParagraphFingerprints, sentences.join('\n'), PARAGRAPH_HISTORY_LIMIT)
  history.recentParagraphs.push(sentences)
  if (history.recentParagraphs.length > PARAGRAPH_HISTORY_LIMIT) {
    history.recentParagraphs.shift()
  }
}

function countRecentPhrase(history: GenerationHistory, phrase: string): number {
  return history.phraseCounts.get(phrase) ?? 0
}

function registerPhrase(history: GenerationHistory, phrase: string): void {
  history.recentPhraseQueue.push(phrase)
  history.phraseCounts.set(phrase, countRecentPhrase(history, phrase) + 1)

  if (history.recentPhraseQueue.length > PHRASE_HISTORY_LIMIT) {
    const removed = history.recentPhraseQueue.shift()
    if (!removed) {
      return
    }

    const nextCount = countRecentPhrase(history, removed) - 1
    if (nextCount <= 0) {
      history.phraseCounts.delete(removed)
    } else {
      history.phraseCounts.set(removed, nextCount)
    }
  }
}

function extractPhrases(tokens: Token[]): string[] {
  const phrases: string[] = []

  for (let index = 0; index < tokens.length - 1; index += 1) {
    phrases.push(tokens.slice(index, index + 2).join(' '))
  }

  for (let index = 0; index < tokens.length - 2; index += 1) {
    phrases.push(tokens.slice(index, index + 3).join(' '))
  }

  return phrases
}

function calculateTokenOverlap(tokens: Token[], previousTokens: Token[]): number {
  const currentSet = new Set(tokens)
  const previousSet = new Set(previousTokens)
  const intersectionSize = [...currentSet].filter((token) => previousSet.has(token)).length
  const unionSize = new Set([...currentSet, ...previousSet]).size
  return unionSize === 0 ? 0 : intersectionSize / unionSize
}

function derivePatternSignature(sentence: string, templateId: SentenceTemplateId): string {
  const markers = [
    sentence.includes('たび') ? 'tabi' : '',
    sentence.includes('みたい') ? 'mitai' : '',
    sentence.includes('だけが') ? 'dakega' : '',
    sentence.includes('好き') ? 'suki' : '',
    sentence.includes('よくわかりません') ? 'uncertain' : '',
  ].filter(Boolean)

  const closerMarker = sentence.endsWith('気がします。')
    ? 'closer-kigasuru'
    : sentence.endsWith('のかもしれません。')
      ? 'closer-kamoshirenai'
      : sentence.endsWith('です。')
        ? 'closer-desu'
        : sentence.endsWith('でした。')
          ? 'closer-deshita'
          : 'closer-other'

  return [templateId, closerMarker, ...markers].join('|')
}

function deriveSemanticSignature(templateId: SentenceTemplateId, context: SentenceContext): string {
  const keywords = [
    templateId,
    context.motif,
    context.object,
    context.place,
    context.feeling,
    context.emotion,
  ]

  return keywords
    .map((value) => value.replace(/[。、「」！？]/gu, '').trim())
    .filter(Boolean)
    .join('|')
}

function isSemanticSignatureTooSimilar(signature: string, history: GenerationHistory): boolean {
  const parts = signature.split('|')
  const partSet = new Set(parts)

  return history.recentSemanticSignatures.some((previousSignature) => {
    if (previousSignature === signature) {
      return true
    }

    const previousSet = new Set(previousSignature.split('|'))
    const overlap = [...partSet].filter((part) => previousSet.has(part)).length
    return overlap >= 3
  })
}

function deriveSubjectPredicateSignature(templateId: SentenceTemplateId, context: SentenceContext): string {
  const subject = [context.name, context.motif, context.object, context.place].find(Boolean) ?? templateId
  const predicate = [context.change, context.emotion, context.feeling, context.state].find(Boolean) ?? templateId
  return `${subject.replace(/[。、「」！？]/gu, '').trim()}__${predicate.replace(/[。、「」！？]/gu, '').trim()}`
}

function hasFreshExpression(sentence: string, history: GenerationHistory): boolean {
  const tokens = tokenizeJapanese(sentence).filter(
    (token) => token.length > 1 && !['する', 'いる', 'ある', 'こと', 'もの'].includes(token),
  )
  return tokens.some((token) => !history.recentKeywords.includes(token))
}

function getRepetitionPenaltyMultiplier(progress: number): number {
  return progress >= 0.7 ? ENDGAME_PENALTY_MULTIPLIER : 1
}

function weightedTokenPick(
  candidates: Token[],
  state: Token[],
  generatedTokens: Token[],
  history: GenerationHistory,
  progress: number,
  relaxPenalties: boolean,
): Token | null {
  const repetitionMultiplier = getRepetitionPenaltyMultiplier(progress)
  const weighted = candidates.flatMap((candidate) => {
    let weight = 1
    const usageCount = history.usageCounts.get(candidate) ?? 0
    weight *= Math.max(MARKOV_MIN_WEIGHT, 1 / (1 + usageCount * WORD_FREQUENCY_PENALTY))

    const twoGram = [...state.slice(-1), candidate].join(' ')
    const threeGram = [...state, candidate].join(' ')
    const twoGramPenalty = countRecentPhrase(history, twoGram) * PHRASE_PENALTY_2GRAM * repetitionMultiplier
    const threeGramPenalty = countRecentPhrase(history, threeGram) * PHRASE_PENALTY_3GRAM * repetitionMultiplier
    weight *= Math.max(MARKOV_MIN_WEIGHT, 1 - twoGramPenalty - threeGramPenalty)

    if (!relaxPenalties && generatedTokens.length >= 3) {
      const draftTokens = [...generatedTokens, candidate].filter((token) => !['、', '。', '！', '？'].includes(token))
      const highestOverlap = history.recentSentenceTokens.reduce((maxOverlap, previousTokens) => {
        return Math.max(maxOverlap, calculateTokenOverlap(draftTokens, previousTokens))
      }, 0)
      if (highestOverlap >= SENTENCE_SIMILARITY_THRESHOLD) {
        weight *= Math.max(
          MARKOV_MIN_WEIGHT,
          1 -
            (highestOverlap - SENTENCE_SIMILARITY_THRESHOLD + 0.1) *
              SENTENCE_SIMILARITY_PENALTY *
              repetitionMultiplier,
        )
      }
    }

    const copies = Math.max(0, Math.round(weight * 12))
    return Array.from({ length: copies }, () => candidate)
  })

  if (weighted.length === 0) {
    return relaxPenalties
      ? pickRandom(candidates)
      : weightedTokenPick(candidates, state, generatedTokens, history, progress, true)
  }

  return pickRandom(weighted)
}

function commitSentenceTokens(sentence: string, templateId: SentenceTemplateId, history: GenerationHistory): void {
  const tokens = tokenizeJapanese(sentence).filter((token) => !['、', '。', '！', '？'].includes(token))
  pushRecent(history.recentSentenceTokens, tokens, RECENT_SENTENCE_LIMIT)
  pushRecent(history.recentPatterns, derivePatternSignature(sentence, templateId), PATTERN_HISTORY_LIMIT)

  for (const phrase of extractPhrases(tokens)) {
    registerPhrase(history, phrase)
  }
}

function commitFallbackSentence(sentence: string, history: GenerationHistory): void {
  const normalized = ensureSentenceEnding(normalizeJapaneseText(sentence))
  const fingerprint = normalizeSentenceFingerprint(normalized)
  const tokens = tokenizeJapanese(normalized).filter((token) => !['、', '。', '！', '？'].includes(token))

  history.exactSentences.add(normalized)
  pushRecent(history.recentFingerprints, fingerprint)
  pushRecent(history.recentSentenceTokens, tokens, RECENT_SENTENCE_LIMIT)

  for (const token of tokens) {
    if (token.length > 1) {
      pushRecent(history.recentKeywords, token)
    }
    registerUsage(history, token)
  }

  for (const phrase of extractPhrases(tokens)) {
    registerPhrase(history, phrase)
  }
}

function commitSemanticSignature(signature: string, history: GenerationHistory): void {
  pushRecent(history.recentSemanticSignatures, signature, SEMANTIC_HISTORY_LIMIT)
}

function commitSubjectPredicateSignature(signature: string, history: GenerationHistory): void {
  pushRecent(history.recentSubjectPredicates, signature, SUBJECT_PREDICATE_HISTORY_LIMIT)
}

function isSentenceTooSimilar(sentence: string, history: GenerationHistory): boolean {
  const tokens = tokenizeJapanese(sentence).filter((token) => !['、', '。', '！', '？'].includes(token))
  return history.recentSentenceTokens.some(
    (previousTokens) => calculateTokenOverlap(tokens, previousTokens) >= SENTENCE_SIMILARITY_THRESHOLD,
  )
}

function buildSentenceContext(
  recipient: string,
  style: StyleMode,
  stage: VariationStage,
  chain: TokenChain,
  starters: Token[][],
  history: GenerationHistory,
  progress: number,
): SentenceContext {
  const motif = chooseWord(style, 'motifs', stage, history)

  return {
    call: chooseWord(style, 'calls', stage, history),
    change: chooseWord(style, 'changes', stage, history),
    emotion: chooseWord(style, 'emotions', stage, history),
    feeling: chooseWord(style, 'feelings', stage, history),
    markovClause: generateMarkovClause(chain, starters, recipient, history, progress),
    motif,
    name: recipient,
    object: chooseWord(style, 'objects', stage, history),
    place: chooseWord(style, 'places', stage, history),
    stage,
    state: chooseWord(style, 'states', stage, history),
  }
}

function buildEmergencySentence(
  recipient: string,
  style: StyleMode,
  stage: VariationStage,
  history: GenerationHistory,
): string | null {
  const object = chooseWord(style, 'objects', stage, history)
  const feeling = chooseWord(style, 'feelings', stage, history)
  const place = chooseWord(style, 'places', stage, history)
  const emotion = chooseWord(style, 'emotions', stage, history)

  const candidates = [
    `${recipient}のことを思うたび、${place}の空気まで少し変わる気がします。`,
    `${object}より静かなものがあるなら、それはたぶん${recipient}へ向いた気持ちです。`,
    `${feeling}だけを胸に残したまま、私はまだ${recipient}を好きでいます。`,
    `${recipient}を思い出すたび、うまく言えないまま${emotion}。`,
    `${place}に残る気配を見るたび、言葉より先に本音が近づいてきます。`,
  ]

  for (const sentence of shuffleArray(candidates)) {
    if (
      !history.exactSentences.has(sentence) &&
      !history.recentFingerprints.includes(normalizeSentenceFingerprint(sentence)) &&
      !isSentenceTooSimilar(sentence, history) &&
      hasFreshExpression(sentence, history)
    ) {
      return sentence
    }
  }

  return null
}

function commitSentenceContext(
  templateId: SentenceTemplateId,
  sentence: string,
  context: SentenceContext,
  history: GenerationHistory,
): void {
  const keywords = [
    context.call,
    context.change,
    context.emotion,
    context.feeling,
    context.markovClause,
    context.motif,
    context.object,
    context.place,
    context.state,
    templateId,
  ]

  for (const keyword of keywords) {
    registerUsage(history, keyword)
    pushRecent(history.recentKeywords, keyword)
  }

  pushRecent(history.recentMotifs, context.motif)
  pushRecent(history.recentFingerprints, normalizeSentenceFingerprint(sentence))
  pushRecent(history.recentTemplates, templateId)
  history.exactSentences.add(sentence)
}

function buildSentence(
  recipient: string,
  style: StyleMode,
  stage: VariationStage,
  chain: TokenChain,
  starters: Token[][],
  history: GenerationHistory,
  progress: number,
  sentenceIndex: number,
): string | null {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const desiredRole = determineSentenceRole(progress, sentenceIndex)
    const template = pickTemplate(stage, history, desiredRole)
    const context = buildSentenceContext(recipient, style, stage, chain, starters, history, progress)
    const rawSentence = normalizeJapaneseText(template.build(context))
    const sentence = finalizeTemplateSentence(template.id, rawSentence, stage)
    const fingerprint = normalizeSentenceFingerprint(sentence)
    const semanticSignature = deriveSemanticSignature(template.id, context)
    const subjectPredicateSignature = deriveSubjectPredicateSignature(template.id, context)

    if (history.exactSentences.has(sentence)) {
      continue
    }

    if (history.recentFingerprints.includes(fingerprint)) {
      continue
    }

    if (history.recentTemplates[history.recentTemplates.length - 1] === template.id) {
      continue
    }

    if (history.recentMotifs[history.recentMotifs.length - 1] === context.motif) {
      continue
    }

    if (history.recentPatterns.includes(derivePatternSignature(sentence, template.id))) {
      continue
    }

    if (isSemanticSignatureTooSimilar(semanticSignature, history)) {
      continue
    }

    if (history.recentSubjectPredicates.includes(subjectPredicateSignature)) {
      continue
    }

    if (isSentenceTooSimilar(sentence, history)) {
      continue
    }

    if (!hasFreshExpression(sentence, history)) {
      continue
    }

    commitSentenceContext(template.id, sentence, context, history)
    commitSentenceTokens(sentence, template.id, history)
    commitSemanticSignature(semanticSignature, history)
    commitSubjectPredicateSignature(subjectPredicateSignature, history)
    return sentence
  }

  return buildEmergencySentence(recipient, style, stage, history)
}

function clampTextToLength(text: string, targetLength: number): string {
  let normalized = normalizeJapaneseText(text)
    .replace(/([。！？])\1+/gu, '$1')
    .replace(/、{2,}/gu, '、')

  const { maxLength } = getLengthWindow(targetLength)
  if (normalized.length <= maxLength) {
    return ensureSentenceEnding(normalized)
  }

  const truncated = normalized.slice(0, maxLength)
  const sentenceBoundary = Math.max(
    truncated.lastIndexOf('。'),
    truncated.lastIndexOf('！'),
    truncated.lastIndexOf('？'),
  )

  normalized = sentenceBoundary >= Math.floor(maxLength * 0.7) ? truncated.slice(0, sentenceBoundary + 1) : truncated
  return ensureSentenceEnding(normalized)
}

function buildFallback(recipient: string, style: StyleMode, targetLength: number): string {
  const { minLength } = getLengthWindow(targetLength)
  const history = createHistory()
  let combined = ''
  let guard = 0
  const paragraphBudget = getParagraphBudget(targetLength)

  while (combined.length < minLength && guard < paragraphBudget) {
    const paragraph = buildFallbackParagraph(recipient, style, history)
    combined += paragraph.join('')
    for (const sentence of paragraph) {
      commitFallbackSentence(sentence, history)
    }
    commitParagraph(paragraph, history)
    guard += 1
  }

  return clampTextToLength(combined, targetLength)
}

function buildFallbackParagraph(recipient: string, style: StyleMode, history: GenerationHistory): string[] {
  const pureViewpoints = {
    confession: [
      `今日も私は、静かな声で${recipient}が好きだと書いておきます。`,
      `書いてしまえば少し楽になるのに、書くたびにまた${recipient}が好きになります。`,
      `${recipient}に向けて好きと書くたび、心の奥が少しだけ整います。`,
    ],
    feeling: [
      `照れくさい言葉より先に、本当の気持ちだけが残ります。`,
      `本当の気持ちは、うまく言えないほど静かです。`,
      `言葉はまだ照れくさいのに、気持ちだけはまっすぐこちらを向いています。`,
    ],
    light: [
      `${recipient}を思うたび、心の奥にやさしい灯りがともります。`,
      `やさしい灯りは小さいのに、なぜか今夜も消えません。`,
      `心の奥でついた灯りだけが、帰り道の空気より長く残ります。`,
    ],
    voice: [
      `静かな声にしたほうが、この気持ちはきちんと届く気がします。`,
      `大きな言葉にできないぶん、静かな声だけが少しずつ本当になります。`,
      `声をひそめるほど、好きだという気持ちの輪郭だけがはっきりします。`,
    ],
  }

  const defaultViewpoints: Record<string, string[]> = {
    confession: [
      `${recipient}へ向かう言葉だけが、今夜も静かに残っています。`,
      `${recipient}の名前を書くたび、気持ちのかたちは少しずつ変わります。`,
      `それでも最後には、やっぱり${recipient}が好きだと言いたくなります。`,
    ],
    feeling: [
      `気持ちは同じなのに、言い方だけが毎回少しずつ揺れます。`,
      `本当の想いほど、まっすぐには並んでくれません。`,
      `うまく言えないままでも、感情だけは確かにここにあります。`,
    ],
    light: [
      `${recipient}を思うと、見えない灯りみたいなものが胸のどこかに残ります。`,
      `小さな比喩のほうが、かえって本音を隠しきれません。`,
      `消えそうなものほど、なぜか長くこちらを見ています。`,
    ],
    voice: [
      `静かな言い方ほど、この気持ちには似合っている気がします。`,
      `強い声よりも、ためらう声のほうが本当のことを言えます。`,
      `言葉の端がやわらかいまま、気持ちだけが少し重くなっていきます。`,
    ],
  }

  const viewpoints = style === 'pure' ? pureViewpoints : defaultViewpoints
  const keys = Object.keys(viewpoints)

  for (let attempt = 0; attempt < 16; attempt += 1) {
    const orderedKeys = shuffleArray(keys).slice(0, 3)
    const sentences = orderedKeys.map((key) => {
      const candidates = shuffleArray(viewpoints[key as keyof typeof viewpoints])
      const fresh = candidates.find((sentence) => {
        if (history.exactSentences.has(sentence)) {
          return false
        }

        if (history.recentFingerprints.includes(normalizeSentenceFingerprint(sentence))) {
          return false
        }

        if (isSentenceTooSimilar(sentence, history)) {
          return false
        }

        return hasFreshExpression(sentence, history)
      })

      return fresh ?? candidates.find((sentence) => !history.exactSentences.has(sentence)) ?? candidates[0]
    })

    if (!isParagraphTooSimilar(sentences, history)) {
      return sentences
    }
  }

  return shuffleArray(keys)
    .slice(0, 3)
    .map((key) => {
      const candidates = viewpoints[key as keyof typeof viewpoints]
      return candidates.find((sentence) => !history.exactSentences.has(sentence)) ?? candidates[0]
    })
}

export function generateLoveLetter({ recipient, samples, style, targetLength }: GenerateLetterArgs): string {
  const normalizedSamples = samples?.map((sample) => sample.trim()).filter((sample) => sample.length > 0)
  const corpus = buildCorpus(style, recipient, normalizedSamples)
  const seedSentences = splitIntoSeedSentences(corpus)
  const { chain, starters } = buildTokenChain(seedSentences)
  const { maxLength, minLength } = getLengthWindow(targetLength)
  const sentenceBudget = getSentenceBudget(targetLength)

  for (let attempt = 0; attempt < MAX_RETRIES; attempt += 1) {
    const history = createHistory()
    let body = ''
    let sentenceCount = 0

    while (body.length < minLength && sentenceCount < sentenceBudget) {
      const progress = body.length / Math.max(minLength, 1)
      const stage = getStage(style, progress)
      const sentence = buildSentence(
        recipient,
        style,
        stage,
        chain,
        starters,
        history,
        progress,
        sentenceCount,
      )

      if (!sentence) {
        break
      }

      if (body.length + sentence.length > maxLength && body.length >= minLength) {
        break
      }

      body += sentence
      sentenceCount += 1
    }

    const finalized = clampTextToLength(body, targetLength)
    if (finalized.length >= minLength && finalized.length <= maxLength) {
      return finalized
    }
  }

  return buildFallback(recipient, style, targetLength)
}
