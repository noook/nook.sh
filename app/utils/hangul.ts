// Turns a list of typed jamo into hangul syllables, like the standard
// two-set (두벌식) input method. The keystrokes, deletions included, are the
// only state: the text is always derived from them.
//
// Deleting works like libhangul: only the syllable still being composed comes
// apart jamo by jamo. A syllable that was left behind is ordinary text,
// deleted whole and never reopened, so a consonant that moved to the next
// syllable doesn't move back.

export interface Block {
  lead?: string
  vowel?: string
  tail?: string
  /** What to display: a syllable, a lone jamo or a space. */
  char: string
}

// Unicode order: a syllable's code point is computed from these indexes.
const LEADS = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const TAILS = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

const COMPOUND_VOWELS: Readonly<Record<string, string>> = {
  ㅗㅏ: 'ㅘ', ㅗㅐ: 'ㅙ', ㅗㅣ: 'ㅚ', ㅜㅓ: 'ㅝ', ㅜㅔ: 'ㅞ', ㅜㅣ: 'ㅟ', ㅡㅣ: 'ㅢ',
}

const COMPOUND_TAILS: Readonly<Record<string, string>> = {
  ㄱㅅ: 'ㄳ', ㄴㅈ: 'ㄵ', ㄴㅎ: 'ㄶ', ㄹㄱ: 'ㄺ', ㄹㅁ: 'ㄻ', ㄹㅂ: 'ㄼ',
  ㄹㅅ: 'ㄽ', ㄹㅌ: 'ㄾ', ㄹㅍ: 'ㄿ', ㄹㅎ: 'ㅀ', ㅂㅅ: 'ㅄ',
}

/** The two keys behind a compound vowel or final, or the jamo itself. */
export function splitJamo(jamo: string): string[] {
  const pair = [...Object.entries(COMPOUND_VOWELS), ...Object.entries(COMPOUND_TAILS)]
    .find(([, compound]) => compound === jamo)
  return pair ? [...pair[0]] : [jamo]
}

function render({ lead, vowel, tail }: Omit<Block, 'char'>): string {
  if (lead && vowel) {
    const code = (LEADS.indexOf(lead) * VOWELS.length + VOWELS.indexOf(vowel)) * TAILS.length
      + TAILS.indexOf(tail ?? '')
    return String.fromCharCode(0xAC00 + code)
  }
  return lead ?? vowel ?? ' '
}

const block = (parts: Omit<Block, 'char'>): Block => ({ ...parts, char: render(parts) })

/** Adds one jamo (or a space) after the blocks typed so far. */
function add(blocks: Block[], jamo: string): Block[] {
  const last = blocks.at(-1)
  const before = blocks.slice(0, -1)

  if (VOWELS.includes(jamo)) {
    if (last?.tail) {
      // The final consonant (or the second half of a compound one) moves on
      // to start the syllable that this vowel belongs to: 안 + ㅏ → 아나.
      const parts = splitJamo(last.tail)
      const moved = parts.pop()!
      return [...before, block({ ...last, tail: parts[0] }), block({ lead: moved, vowel: jamo })]
    }
    if (last?.vowel) {
      const compound = COMPOUND_VOWELS[last.vowel + jamo]
      if (compound) return [...before, block({ ...last, vowel: compound })]
    }
    else if (last?.lead) {
      return [...before, block({ ...last, vowel: jamo })]
    }
    return [...blocks, block({ vowel: jamo })]
  }

  if (LEADS.includes(jamo)) {
    if (last?.lead && last.vowel) {
      const single = TAILS.includes(jamo) ? jamo : undefined
      const tail = last.tail ? COMPOUND_TAILS[last.tail + jamo] : single
      if (tail) return [...before, block({ ...last, tail })]
    }
    return [...blocks, block({ lead: jamo })]
  }

  return [...blocks, block({})]
}

// How each jamo is read, in the official romanization (Revised Romanization of Korean). A consonant is read
// differently before the vowel and after it: ㄹ is `r` in 라 and `l` in 알.
const readings = (jamo: string[], latin: string) => Object.fromEntries(latin.split(' ').map((l, i) => [jamo[i], l]))
const LEAD_READINGS = readings(LEADS, 'g kk n d tt r m b pp s ss - j jj ch k t p h')
const VOWEL_READINGS = readings(VOWELS, 'a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i')
const TAIL_READINGS = readings(TAILS.slice(1), 'k k k n n n t l k m l l l p l m p p t t ng t t k t p t')

/** What a key says before anything is typed: both readings where they differ most. */
export function readKey(jamo: string): string {
  if (jamo === 'ㄹ') return 'r/l'
  if (jamo === 'ㅇ') return 'ng'
  return LEAD_READINGS[jamo] ?? VOWEL_READINGS[jamo] ?? ''
}

export const readLead = (jamo: string) => LEAD_READINGS[jamo] ?? ''
export const readVowel = (jamo: string) => VOWEL_READINGS[jamo] ?? ''
export const readTail = (jamo: string) => TAIL_READINGS[jamo] ?? ''

/** One syllable on its own. In a word, neighbours can change the sound (한국어 is `hangugeo`), so words aren't read. */
export function readBlock({ lead, vowel, tail }: Pick<Block, 'lead' | 'vowel' | 'tail'>): string {
  if (!vowel) return ''
  const first = lead ? readLead(lead).replace('-', '') : ''
  return first + readVowel(vowel) + (tail ? readTail(tail) : '')
}

/** The keystroke that deletes. */
export const BACKSPACE = '\b'

export interface Composition {
  blocks: Block[]
  /** The jamo typed into the last block while it can still change. */
  open: string[]
}

function type({ blocks, open }: Composition, stroke: string): Composition {
  if (stroke === BACKSPACE) {
    const rest = open.slice(0, -1)
    const before = blocks.slice(0, -1)
    return { blocks: [...before, ...rest.reduce<Block[]>(add, [])], open: rest }
  }
  if (stroke === ' ') return { blocks: add(blocks, stroke), open: [] }

  // Only an open syllable can change; after a deletion the last one is closed.
  const next = open.length ? add(blocks, stroke) : [...blocks, ...add([], stroke)]
  if (next.length === blocks.length) return { blocks: next, open: [...open, stroke] }
  // A new syllable. It starts with this jamo, after a final that moved over.
  const { lead } = next.at(-1)!
  return { blocks: next, open: lead && lead !== stroke ? [lead, stroke] : [stroke] }
}

export function compose(strokes: readonly string[]): Composition {
  return strokes.reduce<Composition>(type, { blocks: [], open: [] })
}

export const composeHangul = (strokes: readonly string[]): Block[] => compose(strokes).blocks

export const isVowel = (jamo: string) => VOWELS.includes(jamo)

export interface HangulKey {
  /** KeyboardEvent.code, the physical key: works whatever layout the OS is set to. */
  code: string
  latin: string
  jamo: string
  shifted?: string
}

const row = (latin: string, jamo: string, shifted: Record<string, string> = {}): HangulKey[] =>
  [...jamo].map((j, i) => {
    const letter = latin[i]!
    return { code: `Key${letter}`, latin: letter, jamo: j, shifted: shifted[j] }
  })

/** The three letter rows of the standard Korean layout (KS X 5002). */
export const KOREAN_ROWS: readonly (readonly HangulKey[])[] = [
  row('QWERTYUIOP', 'ㅂㅈㄷㄱㅅㅛㅕㅑㅐㅔ', { ㅂ: 'ㅃ', ㅈ: 'ㅉ', ㄷ: 'ㄸ', ㄱ: 'ㄲ', ㅅ: 'ㅆ', ㅐ: 'ㅒ', ㅔ: 'ㅖ' }),
  row('ASDFGHJKL', 'ㅁㄴㅇㄹㅎㅗㅓㅏㅣ'),
  row('ZXCVBNM', 'ㅋㅌㅊㅍㅠㅜㅡ'),
]
