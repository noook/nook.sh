import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { BACKSPACE, KOREAN_ROWS, composeHangul, readBlock, readKey, splitJamo } from '../app/utils/hangul.ts'

/** Types one keystroke per character and returns the text. */
const type = (keys: string) =>
  composeHangul([...keys].map(k => k === '⌫' ? BACKSPACE : k)).map(b => b.char).join('')

const cases = (table: Record<string, string>) => {
  for (const [keys, text] of Object.entries(table)) {
    it(`${keys} → ${text}`, () => assert.equal(type(keys), text))
  }
}

describe('syllables', () => {
  cases({ ㄱ: 'ㄱ', ㄱㅏ: '가', ㅎㅏㄴ: '한', ㅎㅏㄴㄱㅡㄹ: '한글', ㅏ: 'ㅏ', ㄱㄴ: 'ㄱㄴ' })
  cases({ 'ㅎㅏㄴ ㄱㅡㄹ': '한 글', 'ㄱ ㅏ': 'ㄱ ㅏ' })
})

describe('double consonants', () => {
  cases({ ㄲㅏ: '까', ㅃㅏㅇ: '빵', ㅇㅣㅆ: '있', ㅂㅏㄲ: '밖' })
  // Two presses are two consonants: doubles are typed with shift.
  cases({ ㄱㄱㅏ: 'ㄱ가', ㄱㅏㄱㄱ: '각ㄱ' })
  // ㄸ ㅃ ㅉ can't end a syllable.
  cases({ ㄱㅏㄸ: '가ㄸ', ㄱㅏㅃ: '가ㅃ', ㄱㅏㅉ: '가ㅉ' })
})

describe('compound vowels', () => {
  cases({ ㄱㅗㅏ: '과', ㅇㅗㅐ: '왜', ㅇㅗㅣ: '외', ㅇㅜㅓ: '워', ㅇㅜㅔ: '웨', ㅇㅜㅣ: '위', ㅇㅡㅣ: '의' })
  cases({ ㅗㅏ: 'ㅘ', ㄱㅏㅗ: '가ㅗ', ㄱㅗㅏㅣ: '과ㅣ' })
})

describe('compound finals', () => {
  cases({
    ㄴㅓㄱㅅ: '넋', ㅇㅏㄴㅈ: '앉', ㅁㅏㄴㅎ: '많', ㄷㅏㄹㄱ: '닭', ㅅㅏㄹㅁ: '삶', ㅇㅕㄹㅂ: '엷',
    ㅇㅗㄹㅅ: '옰', ㅎㅏㄹㅌ: '핥', ㅇㅡㄹㅍ: '읊', ㅇㅣㄹㅎ: '잃', ㅇㅓㅂㅅ: '없',
  })
  cases({ ㄷㅏㄹㄱㅅ: '닭ㅅ', ㄱㅏㄱㄴ: '각ㄴ' })
})

describe('a final moves to the next syllable when a vowel follows', () => {
  cases({ ㅇㅏㄴㅏ: '아나', ㅎㅏㄴㅡㄹ: '하늘', ㅇㅣㅆㅓ: '이써', ㄱㅏㅇㅗㅏ: '가와' })
  // Only the second half of a compound final moves.
  cases({ ㄷㅏㄹㄱㅏ: '달가', ㅇㅓㅂㅅㅓ: '업서', ㅇㅏㄴㅈㅏ: '안자' })
})

// ⌫ is the delete key. The expected texts are what libhangul 0.2.0 gives.
describe('delete', () => {
  /** The text after one delete, two, and so on until nothing is left. */
  const steps = (keys: string) => {
    const out: string[] = []
    do out.push(type(keys + '⌫'.repeat(out.length + 1)))
    while (out.at(-1))
    return out
  }

  it('takes the open syllable apart, one jamo at a time', () => {
    assert.deepEqual(steps('ㄷㅏㄹㄱ'), ['달', '다', 'ㄷ', ''])
    assert.deepEqual(steps('ㄱㅗㅏㄴ'), ['과', '고', 'ㄱ', ''])
  })
  it('leaves a moved final where it is', () => {
    assert.deepEqual(steps('ㅇㅏㄴㅏ'), ['아ㄴ', '아', ''])
    assert.deepEqual(steps('ㄷㅏㄹㄱㅏ'), ['달ㄱ', '달', ''])
  })
  it('removes a finished syllable whole', () => {
    assert.deepEqual(steps('ㅎㅏㄴㄱㅡㄹ'), ['한그', '한ㄱ', '한', ''])
  })
  cases({
    // A syllable reached by deleting is closed: nothing joins it.
    'ㅇㅏㄴㅏ⌫⌫ㄴ': '아ㄴ', 'ㄱㅏ ⌫ㄴ': '가ㄴ',
    // The one still open goes on composing.
    'ㅇㅏㄴㅏ⌫ㅏ': '아나', 'ㄱㅏㄴ⌫ㅇ': '강',
    '⌫⌫ㄱㅏ': '가',
  })
})

describe('blocks', () => {
  it('exposes the parts of each syllable', () => {
    assert.deepEqual(composeHangul([...'ㄷㅏㄹㄱ']), [{ lead: 'ㄷ', vowel: 'ㅏ', tail: 'ㄺ', char: '닭' }])
  })
  it('splits compounds back into keys', () => {
    assert.deepEqual(['ㅘ', 'ㄺ', 'ㄲ'].map(splitJamo), [['ㅗ', 'ㅏ'], ['ㄹ', 'ㄱ'], ['ㄲ']])
  })
})

describe('standard Korean layout', () => {
  const keys = KOREAN_ROWS.flat()
  const at = (letters: string) => [...letters].map(l => keys.find(k => k.latin === l))

  it('covers the 26 letters once', () => {
    assert.equal(new Set(keys.map(k => k.code)).size, 26)
  })
  it('puts jamo on the right physical keys', () => {
    assert.deepEqual(at('QKMB').map(k => k?.jamo), ['ㅂ', 'ㅏ', 'ㅡ', 'ㅠ'])
    assert.deepEqual(at('QWERTOP').map(k => k?.shifted), ['ㅃ', 'ㅉ', 'ㄸ', 'ㄲ', 'ㅆ', 'ㅒ', 'ㅖ'])
  })
})

describe('how a syllable is read', () => {
  // ㄹ is r before the vowel and l after it, ㅇ is silent before and ng after.
  const read: Record<string, string> = { ㅎㅏㄴ: 'han', ㄱㅡㄹ: 'geul', ㄹㅏ: 'ra', ㅇㅏㄹ: 'al', ㅂㅏㅇ: 'bang', ㅇㅏ: 'a', ㄷㅏㄹㄱ: 'dak', ㄱㅗㅏㄴ: 'gwan', ㅇㅗㅅ: 'ot', ㅃㅏㅇ: 'ppang', ㅅㅓ: 'seo', ㅇㅡㅣ: 'ui' }
  for (const [keys, latin] of Object.entries(read)) {
    it(`${keys} → ${latin}`, () => assert.equal(readBlock(composeHangul([...keys])[0]!), latin))
  }
  it('says nothing for a lone consonant', () => assert.equal(readBlock({ lead: 'ㄱ' }), ''))
  it('has a reading on every key, shifted ones included', () => {
    for (const key of KOREAN_ROWS.flat()) {
      assert.ok(readKey(key.jamo), key.jamo)
      if (key.shifted) assert.ok(readKey(key.shifted), key.shifted)
    }
  })
})
