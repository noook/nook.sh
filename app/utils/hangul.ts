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

/** One syllable on its own. Inside a word its neighbours can change the sound: see `readWord`. */
export function readBlock({ lead, vowel, tail }: Pick<Block, 'lead' | 'vowel' | 'tail'>): string {
  if (!vowel) return ''
  const first = lead ? readLead(lead).replace('-', '') : ''
  return first + readVowel(vowel) + (tail ? readTail(tail) : '')
}

const NASALS: Readonly<Record<string, string>> = { k: 'ng', t: 'n', p: 'm' }
const ASPIRATED: Readonly<Record<string, string>> = { ㄱ: 'k', ㄷ: 't', ㅂ: 'p', ㅈ: 'ch' }
const PALATAL: Readonly<Record<string, string>> = { ㄷ: 'j', ㅌ: 'ch' }

/** How a final and the consonant after it are read together, as [final, initial]. */
function readJoint(tail: string, next: Block): [string, string] {
  const lead = next.lead!
  const vowel = next.vowel!
  const parts = splitJamo(tail)
  const last = parts.at(-1)!
  const stays = parts.length > 1 ? readTail(parts[0]!) : ''

  if (lead === 'ㅇ') {
    if (last === 'ㅇ') return ['ng', '']
    // ㅎ is silent before a vowel: 좋아 joa, 많아 mana.
    if (last === 'ㅎ') return ['', parts.length > 1 ? readLead(parts[0]!) : '']
    // Otherwise the consonant is read with the vowel: 한국어 hangugeo, 같이 gachi.
    return [stays, ('ㅣㅕ'.includes(vowel) && PALATAL[last]) || readLead(last)]
  }

  if (last === 'ㅎ') {
    if (ASPIRATED[lead]) return [stays, ASPIRATED[lead]]
    if (lead === 'ㅅ') return [stays, 's']
  }

  if (lead === 'ㅎ') {
    // Merging with ㅎ is written in verbs (잡혀 japyeo) but not in nouns (묵호
    // mukho). 히 and 혀 are nearly always a verb's, so they decide.
    const verb = vowel === 'ㅣ' || (vowel === 'ㅕ' && (!next.tail || next.tail === 'ㅆ'))
    if (last === 'ㅈ' || (last === 'ㄷ' && verb)) return [stays, 'ch']
    if (tail === 'ㅅ' || tail === 'ㅆ') return ['', 't']
    if ((last === 'ㄱ' || last === 'ㅂ') && (verb || stays)) return [stays, ASPIRATED[last]!]
  }

  // The ㅎ of ㄶ and ㅀ is gone by now: 않는 anneun, 뚫는 ttulleun.
  const sound = readTail(last === 'ㅎ' && parts.length > 1 ? parts[0]! : tail)
  if (lead === 'ㄹ') return 'ln'.includes(sound) ? ['l', 'l'] : [NASALS[sound] ?? sound, 'n']
  if (lead === 'ㄴ' && sound === 'l') return ['l', 'l']
  if (lead === 'ㄴ' || lead === 'ㅁ') return [NASALS[sound] ?? sound, readLead(lead)]
  return [sound, readLead(lead)]
}

/**
 * A whole word, with the sound changes between syllables that the official
 * romanization writes. What only a dictionary knows is not covered: an added
 * ㄴ (학여울 hangnyeoul) or compounds that resist a rule (신문로 sinmunno).
 */
export function readWord(blocks: readonly Block[]): string {
  let word = ''
  let initial: string | undefined
  blocks.forEach((current, i) => {
    const { lead, vowel, tail } = current
    if (!vowel) return
    word += (initial ?? (lead ? readLead(lead).replace('-', '') : '')) + readVowel(vowel)
    initial = undefined
    if (!tail) return
    const next = blocks[i + 1]
    if (next?.lead && next.vowel) {
      const [final, start] = readJoint(tail, next)
      word += final
      initial = start
    }
    else {
      word += readTail(tail)
    }
  })
  return word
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
