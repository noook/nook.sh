// Turns a list of typed jamo into hangul syllables, like the standard
// two-set (두벌식) input method. The keystrokes are the only state: the text is
// always derived from them, so deleting is just dropping the last one.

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

export function composeHangul(strokes: readonly string[]): Block[] {
  return strokes.reduce<Block[]>(add, [])
}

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
