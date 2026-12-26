<script setup lang="ts">
// How one syllable block is built: each jamo sits in its place inside the
// square, next to the assembled syllable. The keys are the standard Korean
// layout, consonants apart from vowels: side by side, stacked on a phone.
import { computed, onMounted } from 'vue'
import { useHangulTyping } from '../../composables/useHangulTyping'
import { KOREAN_ROWS, isVowel, readBlock, readKey, readLead, readTail, readVowel, readWord, splitJamo } from '../../utils/hangul'

const { blocks, current, composing, shifted, held, jamoOf, press, space, remove, clear, toggleShift, demonstrate } = useHangulTyping()

// For someone who reads no Korean: the page first types 한 by itself, which
// shows which keys to press and where their letters go.
onMounted(() => demonstrate(['KeyG', 'KeyK', 'KeyS']))

// After a space, keep showing an empty block, ready for the next syllable.
const lead = computed(() => current.value?.lead)
const vowels = computed(() => current.value?.vowel ? splitJamo(current.value.vowel) : [])
const tails = computed(() => current.value?.tail ? splitJamo(current.value.tail) : [])

/** The text cut at its spaces, which stay as groups of their own. */
const groups = computed(() => {
  const list: { space: boolean, start: number, blocks: typeof blocks.value }[] = []
  blocks.value.forEach((block, i) => {
    const space = block.char === ' '
    const last = list.at(-1)
    if (last && last.space === space) last.blocks.push(block)
    else list.push({ space, start: i, blocks: [block] })
  })
  return list
})

/** Where the vowel goes: right of the initial, under it, or both. */
const shape = computed(() => {
  if (vowels.value.length === 2) return 'around'
  return 'ㅗㅛㅜㅠㅡ'.includes(vowels.value[0] ?? ' ') ? 'under' : 'right'
})

const PLACES = {
  right: { lead: 'row-span-2', vowels: ['row-span-2'] },
  under: { lead: 'col-span-2', vowels: ['col-span-2'] },
  // The second half of a compound vowel stands to the right of the rest.
  around: { lead: '', vowels: ['col-start-1 row-start-2', 'col-start-2 row-start-1 row-span-2'] },
}

const halves = [false, true].map(vowel => ({
  vowel,
  rows: KOREAN_ROWS.map(row => row.filter(key => isVowel(key.jamo) === vowel)),
}))

const actions = computed(() => [
  { name: 'shift', run: toggleShift, lit: shifted.value, pressed: shifted.value },
  { name: 'space', run: space, lit: held.value === 'Space' },
  { name: 'delete', run: remove, lit: held.value === 'Backspace' },
  { name: 'clear', run: clear, lit: false },
])

const slot = 'relative grid min-h-0 min-w-0 place-items-center overflow-hidden border-2'
const slotState = (filled: unknown, vowel = false) => {
  if (!filled) return 'border-dashed border-accented'
  return vowel ? 'bg-elevated border-primary text-primary' : 'bg-elevated border-accented text-highlighted'
}
const label = 'absolute top-0.5 left-1 whitespace-nowrap font-mono text-[length:max(0.625rem,2.8cqw)] leading-snug tracking-tight text-muted'
const sound = 'absolute right-1 bottom-0.5 font-mono text-[length:max(0.75rem,6cqw)] leading-none text-muted'
const glyph = 'pt-2 text-[length:20cqw] leading-none'
const key = 'min-w-0 cursor-pointer touch-manipulation select-none rounded-(--ui-radius) border leading-none focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-(--ui-primary)'
</script>

<template>
  <div
    class="mx-auto grid max-w-3xl grid-cols-1 gap-1.5 sm:gap-4"
    :data-text="blocks.map(b => b.char).join('')"
  >
    <!-- Reversed, so that a long text keeps its end in view. -->
    <output
      class="flex h-14 flex-row-reverse overflow-hidden sm:h-18"
      aria-live="polite"
      lang="ko"
    >
      <span class="mr-auto flex shrink-0 gap-1.5">
        <span
          v-for="group in groups"
          :key="group.start"
          class="grid shrink-0 content-start gap-1"
        >
          <span class="flex gap-1.5">
            <span
              v-for="(block, i) in group.blocks"
              :key="i"
              class="grid h-9 place-items-center border text-2xl sm:h-12 sm:text-3xl"
              :class="[
                group.space ? 'w-4 border-transparent' : 'w-10 sm:w-11',
                composing && group.start + i === blocks.length - 1 ? 'border-primary text-primary' : !group.space && 'border-accented text-highlighted',
              ]"
            >{{ block.char }}</span>
          </span>
          <span
            v-if="!group.space"
            data-word
            lang="ko-Latn"
            class="whitespace-nowrap font-mono text-xs leading-4 text-primary sm:text-sm"
          >{{ readWord(group.blocks) }}</span>
        </span>
      </span>
    </output>

    <!-- The logo's two corners frame the block: ㄴ bottom-left, ㄱ top-right. -->
    <div class="relative mx-auto grid w-full max-w-[calc(2*clamp(9rem,100svh_-_32.25rem,22rem)+1.75rem)] grid-cols-2 gap-3 p-2 sm:max-w-[calc(2*clamp(9rem,100svh_-_32.25rem,22rem)+2.5rem)] sm:gap-4 sm:p-3 before:absolute before:bottom-0 before:left-0 before:size-10 before:border-b-6 before:border-l-6 before:border-(--ui-primary) after:absolute after:top-0 after:right-0 after:size-10 after:border-t-6 after:border-r-6 after:border-(--ui-text-highlighted)">
      <div class="grid aspect-square min-w-0 grid-cols-2 grid-rows-3 gap-1.5 [container-type:size]">
        <div
          data-position="initial"
          :class="[slot, slotState(lead), PLACES[shape].lead]"
        >
          <span :class="label">initial <span lang="ko">초성</span></span>
          <span
            lang="ko"
            :class="glyph"
          >{{ lead }}</span>
          <span
            v-if="lead"
            :class="sound"
          >{{ readLead(lead) }}</span>
        </div>
        <div
          v-for="(jamo, i) in vowels.length ? vowels : ['']"
          :key="i"
          data-position="vowel"
          :class="[slot, slotState(jamo, true), PLACES[shape].vowels[i]]"
        >
          <span :class="label">vowel <span lang="ko">중성</span></span>
          <span
            lang="ko"
            :class="glyph"
          >{{ jamo }}</span>
          <span
            v-if="jamo && vowels.length === 1"
            :class="sound"
          >{{ readVowel(jamo) }}</span>
        </div>
        <div class="col-span-2 row-start-3 flex min-h-0 gap-1.5">
          <div
            v-for="(jamo, i) in tails.length ? tails : ['']"
            :key="i"
            data-position="final"
            class="flex-1"
            :class="[slot, slotState(jamo)]"
          >
            <span :class="label">final <span lang="ko">종성</span></span>
            <span
              lang="ko"
              :class="glyph"
            >{{ jamo }}</span>
            <span
              v-if="jamo && tails.length === 1"
              :class="sound"
            >{{ readTail(jamo) }}</span>
          </div>
        </div>
      </div>
      <div
        class="relative grid aspect-square min-w-0 place-items-center text-highlighted [container-type:size]"
      >
        <span
          data-syllable
          lang="ko"
          aria-hidden="true"
          class="-translate-y-[7cqw] text-[length:72cqw] leading-none"
        >{{ current?.char }}</span>
        <span
          data-reading
          class="absolute inset-x-0 bottom-0 text-center font-mono text-[length:max(1rem,13cqw)] leading-none text-primary"
        >{{ current ? readBlock(current) : '' }}</span>
      </div>
    </div>

    <div
      class="grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2 sm:gap-y-2"
      data-keys
      @mousedown.prevent
    >
      <div
        v-for="half in halves"
        :key="String(half.vowel)"
        class="grid content-start gap-1"
      >
        <div
          v-for="(row, r) in half.rows"
          :key="r"
          class="grid grid-cols-5 gap-1"
        >
          <button
            v-for="k in row"
            :key="k.code"
            type="button"
            class="relative h-11 text-2xl sm:h-[clamp(2.75rem,7svh,4.25rem)] sm:text-3xl"
            :class="[key, half.vowel ? 'border-primary' : 'border-accented', held !== k.code && (half.vowel ? 'text-primary' : 'text-highlighted'), held === k.code ? 'bg-(--ui-primary) text-inverted' : 'bg-default active:bg-accented']"
            :aria-label="jamoOf(k)"
            @click="press(k)"
          >
            <span lang="ko">{{ jamoOf(k) }}</span>
            <span
              class="absolute right-1 bottom-0.5 font-mono text-[0.625rem] leading-none"
              :class="held === k.code ? '' : 'text-muted'"
            >{{ readKey(jamoOf(k)) }}</span>
          </button>
        </div>
      </div>
      <div class="grid grid-cols-[1fr_2fr_1fr_1fr] gap-1 sm:col-span-2">
        <button
          v-for="action in actions"
          :key="action.name"
          type="button"
          class="h-11 font-mono text-xs font-medium"
          :class="[key, action.pressed ? 'border-primary bg-primary text-inverted' : ['border-accented text-highlighted', action.lit ? 'bg-accented' : 'bg-default active:bg-accented']]"
          :aria-pressed="action.name === 'shift' ? shifted : undefined"
          @click="action.run"
        >
          {{ action.name }}
        </button>
      </div>
    </div>
  </div>
</template>
