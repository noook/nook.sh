// PROTOTYPE (background textures), not meant for main as it is: the winner gets
// rewritten on its own, the rest is thrown away.

export type Rgb = [number, number, number]

export interface Scene {
  ctx: CanvasRenderingContext2D
  w: number
  /** of the whole drawing, which can be longer than what the canvas shows */
  h: number
  /** the part of it on the canvas */
  top: number
  bottom: number
  /** seconds the texture has been moving */
  t: number
  pointer: { x: number, y: number } | null
  /** shown without motion (switched off, or reduced motion asked) */
  still: boolean
  strength: number
  ink: Rgb
  accent: Rgb
}

export interface Texture {
  id: string
  name: string
  note: string
  /** composed for one screen, so it stays put whatever the scroll setting */
  screen?: boolean
  /** redraws on its own, not only when the pointer moves */
  moving?: boolean
  /** frames per second when moving, 30 unless set lower to save work */
  fps?: number
  /** ignores the pointer, so moving it redraws nothing */
  inert?: boolean
  /** adds to what is already drawn instead of starting each frame blank */
  keeps?: boolean
  /** frames to run at once when a kept texture is shown without motion */
  still?: number
  create: () => {
    draw: (s: Scene) => void
    /** paint again everything a kept texture has drawn so far */
    repaint?: (s: Scene) => void
    press?: (x: number, y: number) => void
  }
}

const rgba = ([r, g, b]: Rgb, a: number) => `rgba(${r},${g},${b},${Math.min(a, 1)})`

// The same sequence on every redraw.
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

// A number that stays with a grid cell whatever the screen size.
const noise = (x: number, y: number) => Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1

const blend = (from: Rgb, to: Rgb, k: number) => from.map((v, i) => Math.round(v + (to[i]! - v) * Math.min(1, k))) as Rgb

// Where a grid starts so that both side margins match.
const centred = (length: number, gap: number) => (length - (Math.max(1, Math.floor(length / gap)) - 1) * gap) / 2

// The first row worth drawing, one above what is on the canvas.
const firstRow = (s: Scene, start: number, gap: number) => start + Math.max(0, Math.floor((s.top - start) / gap) - 1) * gap

const near = (s: Scene, x: number, y: number, radius: number) =>
  s.pointer ? Math.max(0, 1 - Math.hypot(x - s.pointer.x, y - s.pointer.y) / radius) : 0

const hanji: Texture = {
  id: 'hanji',
  name: 'Hanji paper',
  note: 'Mulberry paper: grain, long fibres, bits of bark and a few pressed blossoms. Still.',
  inert: true,
  create() {
    const side = 640
    let tile: HTMLCanvasElement | undefined
    let key = ''
    return {
      draw(s) {
        const k = `${s.ink}${s.accent}${s.strength}`
        if (k !== key) {
          key = k
          const random = seeded(7)
          tile = document.createElement('canvas')
          tile.width = tile.height = side * 2
          const c = tile.getContext('2d')!
          c.scale(2, 2)
          c.lineCap = 'round'
          // Whatever crosses an edge comes back on the other side: no seams.
          const wrapped = (x: number, y: number, paint: (x: number, y: number) => void) => {
            for (const dx of [-side, 0, side]) {
              for (const dy of [-side, 0, side]) paint(x + dx, y + dy)
            }
          }
          for (let i = 0; i < 6500; i++) {
            c.fillStyle = rgba(s.ink, (0.04 + random() * 0.1) * s.strength)
            c.fillRect(random() * side, random() * side, 0.8, 0.8)
          }
          for (let i = 0; i < 230; i++) {
            const a = random() * Math.PI * 2
            const len = i % 12 ? 8 + random() * 30 : 50 + random() * 60
            const bend = (random() - 0.5) * 1.6
            c.lineWidth = 0.4 + random() * 0.6
            c.strokeStyle = rgba(s.ink, (0.045 + random() * 0.08) * s.strength)
            wrapped(random() * side, random() * side, (x, y) => {
              c.beginPath()
              c.moveTo(x, y)
              c.quadraticCurveTo(x + Math.cos(a + bend) * len * 0.5, y + Math.sin(a + bend) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
              c.stroke()
            })
          }
          // Flecks of bark.
          for (let i = 0; i < 45; i++) {
            const [w, h, turn] = [1 + random() * 3, 0.8 + random() * 1.6, random() * Math.PI]
            c.fillStyle = rgba(s.ink, (0.08 + random() * 0.1) * s.strength)
            wrapped(random() * side, random() * side, (x, y) => {
              c.save()
              c.translate(x, y)
              c.rotate(turn)
              c.fillRect(0, 0, w, h)
              c.restore()
            })
          }
          // Blossoms pressed into the sheet.
          for (let i = 0; i < 5; i++) {
            const [r, turn] = [3 + random() * 2.5, random() * Math.PI]
            c.fillStyle = rgba(s.accent, 0.13 * s.strength)
            wrapped(random() * side, random() * side, (x, y) => {
              c.save()
              c.translate(x, y)
              c.rotate(turn)
              for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) c.fillRect(dx * r - r * 0.45, dy * r - r * 0.45, r * 0.9, r * 0.9)
              c.restore()
            })
          }
        }
        const pattern = s.ctx.createPattern(tile!, 'repeat')!
        pattern.setTransform(new DOMMatrix().scale(0.5))
        s.ctx.fillStyle = pattern
        s.ctx.fillRect(0, s.top, s.w, s.bottom - s.top)
      },
    }
  },
}

const wind: Texture = {
  id: 'wind',
  name: 'Wind dots',
  note: 'A dot grid that drifts in gusts, and parts around the cursor.',
  moving: true,
  fps: 20,
  create: () => ({
    draw(s) {
      // One fill per shade: thousands of separate fills are slow on a big screen.
      const shades = new Map<string, Path2D>()
      for (let x = centred(s.w, 22); x < s.w; x += 22) {
        for (let y = firstRow(s, 11, 22); y < s.bottom + 22; y += 22) {
          const angle = Math.sin(x / 190 + s.t * 0.35) + Math.cos(y / 150 - s.t * 0.27) * 2
          // A wave of stronger air that crosses the page.
          const gust = Math.max(0, Math.sin((x + y * 0.5) / 240 - s.t * 0.8)) ** 4
          let dx = Math.cos(angle) * (4 + gust * 6)
          let dy = Math.sin(angle) * (4 + gust * 6)
          const n = near(s, x, y, 140)
          if (n && s.pointer) {
            const away = Math.atan2(y - s.pointer.y, x - s.pointer.x)
            dx += Math.cos(away) * n * 14
            dy += Math.sin(away) * n * 14
          }
          const alpha = Math.round((0.09 + Math.abs(Math.cos(angle)) * 0.08 + gust * 0.14 + n * 0.4) * 25) / 25
          const colour = rgba(n > 0.15 ? s.accent : s.ink, alpha * s.strength)
          let path = shades.get(colour)
          if (!path) shades.set(colour, path = new Path2D())
          const side = 1.7 + gust + n
          path.rect(x + dx - side / 2, y + dy - side / 2, side, side)
        }
      }
      for (const [colour, path] of shades) {
        s.ctx.fillStyle = colour
        s.ctx.fill(path)
      }
    },
  }),
}

const changsal: Texture = {
  id: 'changsal',
  name: 'Window lattice',
  note: '창살, the lattice of a hanok window. The cursor is a lamp behind the paper.',
  create() {
    const size = 96
    const a = size / 3
    const b = size - a
    let lines = new Path2D()
    let pegs = new Path2D()
    let built = ''
    const build = (w: number, h: number) => {
      lines = new Path2D()
      pegs = new Path2D()
      const start = Math.round(centred(w, size) - size / 2) - size
      for (let ox = start; ox < w; ox += size) {
        for (let oy = 0; oy < h; oy += size) {
          lines.rect(ox + a, oy + a, a, a)
          // Four arms turning round the middle square.
          for (const [x1, y1, x2, y2] of [[a, a, a, 0], [b, a, size, a], [b, b, b, size], [a, b, 0, b]] as const) {
            lines.moveTo(ox + x1, oy + y1)
            lines.lineTo(ox + x2, oy + y2)
          }
          lines.rect(ox, oy, size, size)
          // The wooden pegs where the laths meet the frame.
          for (const [x, y] of [[a, 0], [size, a], [b, size], [0, b], [0, 0]] as const) pegs.rect(ox + x - 2, oy + y - 2, 3, 3)
        }
      }
    }
    return {
      draw(s) {
        if (built !== `${s.w}x${s.h}`) {
          built = `${s.w}x${s.h}`
          build(s.w, s.h)
        }
        const { ctx, pointer } = s
        const lamp = (alpha: number) => {
          const light = ctx.createRadialGradient(pointer!.x, pointer!.y, 0, pointer!.x, pointer!.y, 280)
          light.addColorStop(0, rgba(s.accent, alpha * s.strength))
          light.addColorStop(0.5, rgba(s.accent, alpha * 0.45 * s.strength))
          light.addColorStop(1, rgba(s.accent, 0))
          return light
        }
        // The paper glows before the wood does.
        if (pointer) {
          ctx.fillStyle = lamp(0.05)
          ctx.fillRect(pointer.x - 280, pointer.y - 280, 560, 560)
        }
        ctx.lineWidth = 1
        ctx.translate(0.5, 0.5)
        ctx.strokeStyle = rgba(s.ink, 0.055 * s.strength)
        ctx.stroke(lines)
        ctx.fillStyle = rgba(s.ink, 0.09 * s.strength)
        ctx.fill(pegs)
        if (pointer) {
          // Only the lit square is stroked again.
          ctx.save()
          ctx.beginPath()
          ctx.rect(pointer.x - 280, pointer.y - 280, 560, 560)
          ctx.clip()
          ctx.strokeStyle = lamp(0.34)
          ctx.stroke(lines)
          ctx.fillStyle = lamp(0.45)
          ctx.fill(pegs)
          ctx.restore()
        }
        ctx.translate(-0.5, -0.5)
      },
    }
  },
}

const corners: Texture = {
  id: 'corners',
  name: 'ㄱ field',
  note: 'The corner from the logo, repeated. They turn towards the cursor.',
  create: () => ({
    draw(s) {
      s.ctx.lineWidth = 1.25
      s.ctx.lineCap = 'square'
      const rest = new Path2D()
      for (let x = centred(s.w, 36); x < s.w; x += 36) {
        for (let y = firstRow(s, 18, 36); y < s.bottom + 36; y += 36) {
          const n = near(s, x, y, 220)
          if (!n || !s.pointer) {
            rest.moveTo(x - 3, y - 3)
            rest.lineTo(x + 3, y - 3)
            rest.lineTo(x + 3, y + 3)
            continue
          }
          // Eased, so the field bends instead of snapping at its edge.
          const k = n * n * (3 - 2 * n)
          const arm = 3 + k * 2
          s.ctx.save()
          s.ctx.translate(x, y)
          s.ctx.rotate(Math.atan2(Math.sin(Math.atan2(s.pointer.y - y, s.pointer.x - x) + Math.PI / 4), Math.cos(Math.atan2(s.pointer.y - y, s.pointer.x - x) + Math.PI / 4)) * k)
          s.ctx.strokeStyle = rgba(blend(s.ink, s.accent, k * 3), (0.13 + k * 0.45) * s.strength)
          s.ctx.beginPath()
          s.ctx.moveTo(-arm, -arm)
          s.ctx.lineTo(arm, -arm)
          s.ctx.lineTo(arm, arm)
          s.ctx.stroke()
          s.ctx.restore()
        }
      }
      s.ctx.strokeStyle = rgba(s.ink, 0.13 * s.strength)
      s.ctx.stroke(rest)
    },
  }),
}

const jamo: Texture = {
  id: 'jamo',
  name: 'Jamo',
  note: 'Hangul letters, barely there. Now and then a few of them spell a word.',
  moving: true,
  fps: 12,
  create() {
    const letters = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅓㅗㅜㅡㅣ']
    const words = ['한옥', '한글', '하늘', '바람', '나무', '우리', '마음', '안녕', '달빛', '사랑']
    type Word = { text: string, col: number, row: number, born: number }
    let spelled: Word[] = []
    let next = 1
    let count = 0
    return {
      draw(s) {
        s.ctx.font = '500 14px "Spoqa Han Sans Neo", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
        s.ctx.textAlign = 'center'
        s.ctx.textBaseline = 'middle'
        const start = centred(s.w, 52)
        const cols = Math.max(1, Math.floor(s.w / 52))
        if (s.still) {
          spelled = []
        }
        else if (s.t > next) {
          next = s.t + 3.5
          const text = words[count++ % words.length]!
          // On what is in view, or it would be spelled where nobody looks.
          const row = Math.floor((s.top + Math.random() * (s.bottom - s.top) - 24) / 52)
          // Beside the text column when a margin is wide enough to hold it.
          const margin = Math.floor(((s.w - 672) / 2 - start) / 52)
          const col = margin >= text.length
            ? Math.floor(Math.random() * (margin - text.length + 1)) + (Math.random() < 0.5 ? 0 : cols - margin)
            : Math.floor(Math.random() * Math.max(1, cols - text.length))
          spelled.push({ text, col, row: Math.max(0, row), born: s.t })
          spelled = spelled.filter(w => s.t - w.born < 6)
        }
        const lit = new Map<string, [string, number]>()
        for (const word of spelled) {
          const age = s.t - word.born
          const fade = Math.max(0, Math.min(1, age, (6 - age) / 2))
          Array.from(word.text).forEach((syllable, i) => lit.set(`${word.col + i},${word.row}`, [syllable, fade]))
        }
        for (let col = 0; col < cols; col++) {
          const x = start + col * 52
          for (let y = firstRow(s, 24, 52); y < s.bottom + 52; y += 52) {
            const row = Math.round((y - 24) / 52)
            const [syllable, glow] = lit.get(`${col},${row}`) ?? ['', 0]
            const letter = glow > 0.3 ? syllable : letters[Math.floor(noise(col, row) * letters.length)]!
            const n = near(s, x, y, 180)
            // A word fades in over the letters it replaces.
            const alpha = glow > 0.3 ? 0.085 + glow * 0.34 : 0.085 * (1 - glow * 3)
            s.ctx.fillStyle = rgba(blend(s.ink, s.accent, Math.max(n * 3, glow * 2)), Math.max(0, alpha + n * 0.45) * s.strength)
            s.ctx.fillText(letter, x, y - n * 4)
          }
        }
      },
    }
  },
}

const baduk: Texture = {
  id: 'baduk',
  name: 'Baduk board',
  note: '바둑, with its star points and square stones. Click on empty space to play yours.',
  moving: true,
  fps: 24,
  create() {
    const gap = 34
    const life = 40
    let stones: { col: number, row: number, born: number, black: boolean }[] = []
    let next = 0
    let now = 0
    let black = true
    let cols = 1
    let start = 17
    const place = (col: number, row: number) => {
      stones = stones.filter(p => p.col !== col || p.row !== row)
      stones.push({ col, row, born: now, black })
      black = !black
    }
    return {
      press: (x, y) => place(Math.round((x - start) / gap), Math.round((y - 17) / gap)),
      draw(s) {
        now = s.t
        start = Math.round(centred(s.w, gap))
        cols = Math.max(1, Math.floor(s.w / gap))
        const rows = Math.ceil(s.h / gap)
        const top = Math.max(0, Math.floor((s.top - 17) / gap) - 1)
        const bottom = Math.ceil(s.bottom / gap) + 1
        s.ctx.lineWidth = 1
        s.ctx.strokeStyle = rgba(s.ink, 0.06 * s.strength)
        s.ctx.beginPath()
        for (let col = 0; col < cols; col++) {
          s.ctx.moveTo(start + col * gap + 0.5, s.top)
          s.ctx.lineTo(start + col * gap + 0.5, s.bottom)
        }
        for (let row = top; row < bottom; row++) {
          s.ctx.moveTo(0, 17.5 + row * gap)
          s.ctx.lineTo(s.w, 17.5 + row * gap)
        }
        s.ctx.stroke()
        // 화점, the marked points.
        s.ctx.fillStyle = rgba(s.ink, 0.2 * s.strength)
        for (let col = 3; col < cols; col += 6) {
          for (let row = 3; row < bottom; row += 6) s.ctx.fillRect(start + col * gap - 2, 15 + row * gap, 5, 5)
        }
        // A board already in play when you arrive.
        if (!stones.length) {
          for (let i = 0; i < (cols * rows) / 45; i++) {
            place(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows))
            stones.at(-1)!.born = -Math.random() * life * 0.7 - 1
          }
        }
        if (s.t > next) {
          next = s.t + 1.4
          // Next to a stone already there, more often than not: games cluster.
          const by = Math.random() < 0.65 ? stones[Math.floor(Math.random() * stones.length)] : undefined
          const step = () => Math.floor(Math.random() * 3) - 1
          place(
            by ? Math.max(0, Math.min(cols - 1, by.col + step())) : Math.floor(Math.random() * cols),
            by ? Math.max(0, by.row + step()) : top + Math.floor(Math.random() * Math.max(1, Math.min(rows, bottom) - top)),
          )
        }
        stones = stones.filter(p => s.t - p.born < life)
        for (const p of stones) {
          const age = s.t - p.born
          const fade = s.still ? 1 : Math.min(1, age * 4, (life - age) / 8)
          const x = start + p.col * gap + 0.5
          const y = 17.5 + p.row * gap
          // A stone lands a touch large and settles, and the board rings.
          const side = 14 + (s.still ? 0 : Math.max(0, 0.35 - age) * 16)
          s.ctx.beginPath()
          s.ctx.rect(x - side / 2, y - side / 2, side, side)
          if (p.black) {
            s.ctx.fillStyle = rgba(s.accent, 0.24 * fade * s.strength)
            s.ctx.fill()
          }
          else {
            s.ctx.strokeStyle = rgba(s.ink, 0.26 * fade * s.strength)
            s.ctx.stroke()
          }
          if (!s.still && age < 0.9) {
            const ring = 14 + age * 34
            s.ctx.strokeStyle = rgba(s.accent, 0.3 * (1 - age / 0.9) * s.strength)
            s.ctx.strokeRect(x - ring / 2, y - ring / 2, ring, ring)
          }
        }
      },
    }
  },
}

const maehwa: Texture = {
  id: 'maehwa',
  screen: true,
  name: 'Plum branches',
  note: '매화 growing in from the edges: buds first, square blossoms at the tips. Grows once.',
  moving: true,
  inert: true,
  keeps: true,
  still: 400,
  create() {
    type Tip = { x: number, y: number, a: number, depth: number }
    type Mark
      = | { kind: 'twig', x1: number, y1: number, x2: number, y2: number, width: number }
        | { kind: 'bud' | 'blossom', x: number, y: number, r: number, turn: number }
    let tips: Tip[] | undefined
    const marks: Mark[] = []
    const paint = (s: Scene, m: Mark) => {
      const { ctx } = s
      if (m.kind === 'twig') {
        ctx.strokeStyle = rgba(s.ink, 0.17 * s.strength)
        ctx.lineWidth = m.width
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(m.x1, m.y1)
        ctx.lineTo(m.x2, m.y2)
        ctx.stroke()
        return
      }
      ctx.save()
      ctx.translate(m.x, m.y)
      ctx.rotate(m.turn)
      if (m.kind === 'bud') {
        ctx.fillStyle = rgba(s.accent, 0.3 * s.strength)
        ctx.fillRect(-m.r / 2, -m.r / 2, m.r, m.r)
      }
      else {
        // Four petals round a heart.
        ctx.fillStyle = rgba(s.accent, 0.3 * s.strength)
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) ctx.fillRect((dx - 0.5) * m.r, (dy - 0.5) * m.r, m.r * 0.94, m.r * 0.94)
        ctx.fillStyle = rgba(s.ink, 0.3 * s.strength)
        ctx.fillRect(-1, -1, 2, 2)
      }
      ctx.restore()
    }
    const add = (s: Scene, m: Mark) => {
      marks.push(m)
      paint(s, m)
    }
    return {
      repaint(s) {
        for (const m of marks) paint(s, m)
      },
      draw(s) {
        tips ??= [
          { x: s.w + 5, y: s.h * (0.1 + Math.random() * 0.25), a: Math.PI, depth: 0 },
          { x: -5, y: s.h * (0.55 + Math.random() * 0.3), a: 0, depth: 0 },
          { x: s.w * (0.6 + Math.random() * 0.3), y: s.h + 5, a: -Math.PI / 2, depth: 0 },
        ]
        const grown: Tip[] = []
        for (const tip of tips) {
          if (Math.random() < 0.45) {
            grown.push(tip)
            continue
          }
          const a = tip.a + (Math.random() - 0.5) * 0.7
          const len = 4 + Math.random() * 10
          const x = tip.x + Math.cos(a) * len
          const y = tip.y + Math.sin(a) * len
          add(s, { kind: 'twig', x1: tip.x, y1: tip.y, x2: x, y2: y, width: Math.max(0.6, 3.6 * 0.91 ** tip.depth) })
          const depth = tip.depth + 1
          const inside = x > -50 && x < s.w + 50 && y > -50 && y < s.h + 50
          const keep = inside && depth < 34 && Math.random() < (depth < 14 ? 0.97 : 0.86)
          if (keep) grown.push({ x, y, a, depth })
          if (keep && tips.length < 90 && Math.random() < 0.16) grown.push({ x, y, a: a + (Math.random() < 0.5 ? -1 : 1), depth: depth + 5 })
          if (keep && depth > 8 && Math.random() < 0.09) {
            const side = a + (Math.random() < 0.5 ? -1.57 : 1.57)
            add(s, { kind: 'bud', x: x + Math.cos(side) * 3.5, y: y + Math.sin(side) * 3.5, r: 2.5 + Math.random(), turn: a })
          }
          if (!keep && inside) add(s, { kind: 'blossom', x, y, r: 2.6 + Math.random() * 1.8, turn: Math.random() * 1.57 })
        }
        tips = grown
      },
    }
  },
}

const truchet: Texture = {
  id: 'truchet',
  name: 'Hex pipes',
  note: 'Hexagon tiles whose arcs join up. They turn now and then, lit as they go; click to turn one.',
  moving: true,
  fps: 24,
  create() {
    const R = 30
    const W = R * Math.sqrt(3)
    const turns = new Map<string, { at: number, to: number }>()
    let next = 1
    let start = 0
    const tile = (col: number, row: number) => {
      const key = `${col},${row}`
      let v = turns.get(key)
      if (!v) {
        const k = Math.floor(noise(col + 0.5, row + 0.5) * 6)
        turns.set(key, v = { at: k, to: k })
      }
      return v
    }
    return {
      press: (x, y) => {
        const row = Math.round(y / (R * 1.5))
        tile(Math.round((x - start - (row % 2 ? W / 2 : 0)) / W), row).to++
      },
      draw(s) {
        start = (s.w % W) / 2
        const top = Math.max(0, Math.floor(s.top / (R * 1.5)) - 1)
        const bottom = Math.ceil(Math.min(s.bottom, s.h) / (R * 1.5)) + 1
        if (s.t > next) {
          next = s.t + 0.35
          tile(Math.floor(Math.random() * (s.w / W)), top + Math.floor(Math.random() * (bottom - top))).to++
        }
        s.ctx.lineWidth = 1
        s.ctx.lineCap = 'round'
        // Every quiet tile is stroked in one go.
        const rest = new Path2D()
        for (let row = top; row < bottom; row++) {
          for (let col = -1; col * W < s.w + W; col++) {
            const cx = start + col * W + (row % 2 ? W / 2 : 0)
            const cy = row * R * 1.5
            const v = tile(col, row)
            v.at += (v.to - v.at) * (s.still ? 1 : 0.15)
            const turning = Math.min(1, (v.to - v.at) * 1.6)
            const n = near(s, cx, cy, 200)
            const own = n > 0 || turning > 0.03
            const path = own ? new Path2D() : rest
            for (const k of [0, 2, 4]) {
              // An arc round a corner of the hexagon, from one edge's middle to the next.
              const a = (k + v.at) * Math.PI / 3
              const vx = cx + Math.cos(a + Math.PI / 6) * R
              const vy = cy + Math.sin(a + Math.PI / 6) * R
              const from = a + Math.PI * 5 / 6
              path.moveTo(vx + Math.cos(from) * R / 2, vy + Math.sin(from) * R / 2)
              path.arc(vx, vy, R / 2, from, from + Math.PI * 2 / 3)
            }
            if (own) {
              const k = Math.max(n * 1.5, turning)
              s.ctx.strokeStyle = rgba(blend(s.ink, s.accent, k * 2), (0.085 + Math.max(n * 0.3, turning * 0.22)) * s.strength)
              s.ctx.stroke(path)
            }
          }
        }
        s.ctx.strokeStyle = rgba(s.ink, 0.085 * s.strength)
        s.ctx.stroke(rest)
      },
    }
  },
}

const maze: Texture = {
  id: 'maze',
  name: 'Maze',
  note: '미로, carved in front of you, with a small square at each dead end. A new one each time.',
  moving: true,
  inert: true,
  keeps: true,
  still: 2500,
  create() {
    const gap = 24
    type Cell = [col: number, row: number]
    const seen = new Set<string>()
    const walls: { from: Cell, to: Cell, mix: number }[] = []
    let stack: Cell[] = []
    let size = ''
    let start = 12
    let forward = false
    // A step to itself marks a dead end.
    const carve = (s: Scene, { from, to, mix }: typeof walls[number]) => {
      // From the accent on the left to the text colour on the right.
      const colour = blend(s.accent, s.ink, mix)
      const x = start + to[0] * gap + 0.5
      const y = 12.5 + to[1] * gap
      if (from === to) {
        s.ctx.fillStyle = rgba(colour, 0.24 * s.strength)
        s.ctx.fillRect(x - 2.5, y - 2.5, 5, 5)
        return
      }
      s.ctx.lineWidth = 1
      s.ctx.lineCap = 'butt'
      s.ctx.strokeStyle = rgba(colour, 0.14 * s.strength)
      s.ctx.beginPath()
      s.ctx.moveTo(start + from[0] * gap + 0.5, 12.5 + from[1] * gap)
      s.ctx.lineTo(x, y)
      s.ctx.stroke()
    }
    const add = (s: Scene, from: Cell, to: Cell) => {
      walls.push({ from, to, mix: Math.min(1, to[0] / (s.w / gap)) })
      carve(s, walls.at(-1)!)
    }
    return {
      repaint(s) {
        start = Math.round(centred(s.w, gap))
        for (const wall of walls) carve(s, wall)
      },
      draw(s) {
        start = Math.round(centred(s.w, gap))
        const cols = Math.max(1, Math.floor(s.w / gap))
        const rows = Math.ceil(s.h / gap)
        if (!seen.size) {
          const first: Cell = [Math.floor(Math.random() * cols), Math.floor(s.top / gap)]
          seen.add(first.join())
          stack.push(first)
        }
        // A bigger screen than before: carry on from what is there.
        else if (size !== `${cols},${rows}`) {
          stack = [...seen].map(key => key.split(',').map(Number) as Cell)
        }
        size = `${cols},${rows}`
        // A long page is carved faster, to get there.
        const pace = Math.max(8, Math.round(cols * rows / 250))
        for (let step = 0; step < pace && stack.length;) {
          const from = stack.at(-1)!
          const [c, r] = from
          const open = ([[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as Cell[])
            .filter(([x, y]) => x >= 0 && x < cols && y >= 0 && y < rows && !seen.has(`${x},${y}`))
          const to = open[Math.floor(Math.random() * open.length)]
          if (!to) {
            if (forward) add(s, from, from)
            forward = false
            stack.pop()
            continue
          }
          forward = true
          seen.add(to.join())
          stack.push(to)
          add(s, from, to)
          step++
        }
      },
    }
  },
}

const sansu: Texture = {
  id: 'sansu',
  screen: true,
  name: 'Mountains',
  note: '산수: ridges in mist, pines, a moon and a few stars, different each time. They shift with the cursor.',
  create() {
    // Midpoint displacement: halve each segment and push the middle up or down.
    const ridge = (rough: number) => {
      let points = [Math.random(), Math.random(), Math.random()]
      for (let i = 0; i < 7; i++) {
        points = points.flatMap((v, j) => j === points.length - 1 ? [v] : [v, (v + points[j + 1]!) / 2 + (Math.random() - 0.5) * rough / (i + 1.5) ** 1.75])
      }
      return points
    }
    const ridges = [0, 1, 2, 3, 4].map(i => ridge(1.3 - i * 0.12))
    const moon = 0.72 + Math.random() * 0.18
    const stars = Array.from({ length: 36 }, () => [Math.random(), Math.random() ** 1.6 * 0.5, 1 + Math.random() * 1.2] as const)
    // Two small stands of pines, on the second and fourth ridge.
    const pines = [1, 3].map(i => ({ ridge: i, at: Math.random() < 0.5 ? 0.04 + Math.random() * 0.1 : 0.8 + Math.random() * 0.1, sizes: Array.from({ length: 3 + i }, () => 7 + Math.random() * 6 + i) }))
    return {
      draw(s) {
        const { ctx } = s
        const lean = s.pointer ? s.pointer.x / s.w - 0.5 : 0
        ctx.fillStyle = rgba(s.ink, 0.18 * s.strength)
        for (const [x, y, r] of stars) ctx.fillRect(x * s.w - lean * 4, 70 + y * s.h, r, r)
        // On a phone it rises at the edge, clear of the heading.
        const mx = s.w < 640 ? s.w - 6 : s.w * moon - lean * 8
        const my = s.h * 0.2
        const halo = ctx.createRadialGradient(mx, my, 30, mx, my, 90)
        halo.addColorStop(0, rgba(s.accent, 0.07 * s.strength))
        halo.addColorStop(1, rgba(s.accent, 0))
        ctx.fillStyle = halo
        ctx.beginPath()
        ctx.arc(mx, my, 90, 0, Math.PI * 2)
        ctx.arc(mx, my, 30, 0, Math.PI * 2, true)
        ctx.fill()
        ctx.lineWidth = 1
        ctx.lineJoin = 'round'
        ctx.strokeStyle = rgba(s.accent, 0.34 * s.strength)
        ctx.fillStyle = rgba(s.accent, 0.05 * s.strength)
        ctx.beginPath()
        ctx.arc(mx, my, 30, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ridges.forEach((points, i) => {
          const base = s.h * (0.62 + i * 0.085)
          const at = (j: number) => [(j / (points.length - 1)) * (s.w + 120) - 60 - lean * (i + 1) * 14, base - (points[j]! - 0.5) * s.h * 0.24] as const
          ctx.beginPath()
          points.forEach((_, j) => j ? ctx.lineTo(...at(j)) : ctx.moveTo(...at(j)))
          ctx.strokeStyle = rgba(s.ink, (0.08 + i * 0.025) * s.strength)
          ctx.stroke()
          // Mist: thick under the crest, gone lower down.
          ctx.lineTo(s.w + 120, s.h)
          ctx.lineTo(-120, s.h)
          const mist = ctx.createLinearGradient(0, base - s.h * 0.1, 0, base + s.h * 0.12)
          mist.addColorStop(0, rgba(s.ink, 0.035 * s.strength))
          mist.addColorStop(1, rgba(s.ink, 0))
          ctx.fillStyle = mist
          ctx.fill()
          for (const stand of pines.filter(p => p.ridge === i)) {
            stand.sizes.forEach((h, n) => {
              const [x, y] = at(Math.min(points.length - 1, Math.round(stand.at * (points.length - 1)) + n * 3))
              ctx.beginPath()
              ctx.moveTo(x, y)
              ctx.lineTo(x, y - h)
              for (const k of [0.35, 0.65, 0.95]) {
                ctx.moveTo(x - h * 0.34 * k, y - h * (1 - k) - 1)
                ctx.lineTo(x, y - h * (1 - k) - h * 0.24)
                ctx.lineTo(x + h * 0.34 * k, y - h * (1 - k) - 1)
              }
              ctx.strokeStyle = rgba(s.ink, (0.16 + i * 0.025) * s.strength)
              ctx.stroke()
            })
          }
        })
      },
    }
  },
}

const river: Texture = {
  id: 'river',
  name: 'River',
  note: 'Short strokes following an invisible current. The cursor stirs it.',
  moving: true,
  create() {
    // Each drop keeps its own tail: fading the whole canvas instead leaves a
    // smudge that never quite clears.
    const length = 32
    type Drop = { trail: [number, number][], age: number }
    let drops: Drop[] | undefined
    let shown = 0
    return {
      draw(s) {
        const height = s.bottom - s.top
        const spawn = (): Drop => ({ trail: [[Math.random() * s.w, s.top + Math.random() * height]], age: Math.random() * 90 })
        const flow = () => drops!.forEach((p, i) => {
          const [px, py] = p.trail.at(-1)!
          // A tired drop stops, and its tail runs out before it starts again.
          if (++p.age > 120 || px < 0 || px > s.w || py < s.top - 100 || py > s.bottom + 100) {
            p.trail.shift()
            if (!p.trail.length) drops![i] = spawn()
            return
          }
          let a = (Math.sin(px / 260 + s.t * 0.05) + Math.cos(py / 190) + Math.sin((px + py) / 340)) * 1.6
          const n = near(s, px, py, 160)
          if (n && s.pointer) a += n * (Math.atan2(py - s.pointer.y, px - s.pointer.x) + Math.PI / 2 - a)
          p.trail.push([px + Math.cos(a) * 1.8, py + Math.sin(a) * 1.8])
          if (p.trail.length > length) p.trail.shift()
        })
        // The water is where you look: moved far away, it starts again there.
        const jumped = Math.abs(s.top - shown) > height / 2
        shown = s.top
        if (!drops || jumped) {
          drops = Array.from({ length: Math.round(s.w * height / 5000) }, spawn)
          for (let i = 0; i < length; i++) flow()
        }
        else if (!s.still) {
          flow()
        }
        // Four steps of fading from the tail to the head, in two colours.
        const paths = Array.from({ length: 8 }, () => new Path2D())
        const heads = new Path2D()
        drops.forEach((p, i) => {
          const colour = i % 9 ? 0 : 4
          const skipped = length - p.trail.length
          for (let j = 1; j < p.trail.length; j++) {
            const path = paths[colour + Math.floor((skipped + j) * 4 / length)]!
            path.moveTo(...p.trail[j - 1]!)
            path.lineTo(...p.trail[j]!)
          }
          const head = p.trail.at(-1)
          if (colour && head) heads.rect(head[0] - 1.5, head[1] - 1.5, 3, 3)
        })
        s.ctx.lineWidth = 1
        s.ctx.lineCap = 'round'
        paths.forEach((path, i) => {
          s.ctx.strokeStyle = rgba(i < 4 ? s.ink : s.accent, 0.17 * ((i % 4) + 1) / 4 * s.strength)
          s.ctx.stroke(path)
        })
        s.ctx.fillStyle = rgba(s.accent, 0.3 * s.strength)
        s.ctx.fill(heads)
      },
    }
  },
}

const life: Texture = {
  id: 'life',
  name: 'Game of life',
  note: 'Conway’s cells as tiny ㅁ. Old ones fill in. Click on empty space to seed some.',
  moving: true,
  fps: 20,
  create() {
    const gap = 16
    let cells = new Set<string>()
    // How visible a cell is, and how many generations it has lived.
    const shown = new Map<string, { v: number, age: number }>()
    let next = 0
    let start = 8
    const seed = (x: number, y: number, r: number) => {
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          if (Math.random() >= 0.45) continue
          cells.add(`${x + i},${y + j}`)
          shown.set(`${x + i},${y + j}`, { v: 0.2, age: 0 })
        }
      }
    }
    return {
      press: (x, y) => seed(Math.round((x - start) / gap), Math.round((y - 8) / gap), 3),
      draw(s) {
        start = Math.round(centred(s.w, gap))
        const cols = Math.max(1, Math.floor(s.w / gap))
        const rows = Math.ceil(s.h / gap)
        if (s.t >= next) {
          next = s.t + 0.4
          const count = new Map<string, number>()
          for (const key of cells) {
            const [x, y] = key.split(',').map(Number) as [number, number]
            for (let i = -1; i <= 1; i++) {
              for (let j = -1; j <= 1; j++) {
                if (i || j) {
                  const k = `${(x + i + cols) % cols},${(y + j + rows) % rows}`
                  count.set(k, (count.get(k) ?? 0) + 1)
                }
              }
            }
          }
          cells = new Set([...count].filter(([k, n]) => n === 3 || (n === 2 && cells.has(k))).map(([k]) => k))
          while (cells.size < cols * rows * 0.05) seed(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows), 3)
          for (const k of cells) {
            const cell = shown.get(k)
            if (cell) cell.age++
            else shown.set(k, { v: 0.2, age: 0 })
          }
        }
        s.ctx.lineWidth = 1
        for (const [key, cell] of shown) {
          if (cells.has(key)) {
            cell.v = s.still ? 1 : Math.min(1, cell.v + 0.2)
          }
          else {
            cell.v *= 0.82
            if (cell.v < 0.08) {
              shown.delete(key)
              continue
            }
          }
          const [col, row] = key.split(',').map(Number) as [number, number]
          const x = start + col * gap
          const y = 8 + row * gap
          if (y < s.top - gap || y > s.bottom + gap) continue
          const n = near(s, x, y, 160)
          const colour = blend(s.ink, s.accent, n * 3)
          // Born small, grown to size, and shrinking as it dies.
          const side = 3 + 4 * cell.v
          s.ctx.strokeStyle = rgba(colour, (0.15 + n * 0.3) * cell.v * s.strength)
          s.ctx.strokeRect(x - side / 2 + 0.5, y - side / 2 + 0.5, side, side)
          if (cell.age > 3) {
            s.ctx.fillStyle = rgba(s.accent, 0.14 * cell.v * s.strength)
            s.ctx.fillRect(x - side / 2 + 1, y - side / 2 + 1, side - 1, side - 1)
          }
        }
      },
    }
  },
}

export const textures: Texture[] = [hanji, changsal, corners, jamo, truchet, maze, sansu, baduk, life, wind, river, maehwa]
