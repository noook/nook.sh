// The textures drawn behind the pages, by components/SiteBackground.vue. How each
// one is shown is settled in backgroundLooks.ts.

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
  /** brighten around the pointer, for those that can */
  lit: boolean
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
  /** brightens around the pointer, which may be `all` the pointer does */
  light?: 'all' | 'some'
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

const changsal: Texture = {
  id: 'changsal',
  name: 'Window lattice',
  note: '창살, the lattice of a hanok window. With the light on, the cursor is a lamp behind the paper.',
  light: 'all',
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
        const { ctx } = s
        const pointer = s.lit ? s.pointer : null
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
  note: 'The corner from the logo, scattered far apart. They turn towards the cursor.',
  light: 'some',
  create: () => ({
    draw(s) {
      // Every other row is shifted by half a gap: far apart, and no columns to
      // read down the page.
      const gap = 160
      const row = 80
      const size = 5
      const left = centred(s.w + gap / 2, gap)
      s.ctx.lineWidth = 1.25
      s.ctx.lineCap = 'square'
      const rest = new Path2D()
      for (let j = Math.max(0, Math.floor(s.top / row) - 1); j * row < s.bottom + row; j++) {
        const y = row * (j + 0.5)
        for (let x = left - (j % 2 ? 0 : gap / 2); x < s.w + size; x += gap) {
          const n = near(s, x, y, 320)
          if (!n || !s.pointer) {
            rest.moveTo(x - size, y - size)
            rest.lineTo(x + size, y - size)
            rest.lineTo(x + size, y + size)
            continue
          }
          // Eased, so the field bends instead of snapping at its edge.
          const k = n * n * (3 - 2 * n)
          const arm = size + k * 2
          const to = Math.atan2(s.pointer.y - y, s.pointer.x - x) + Math.PI / 4
          s.ctx.save()
          s.ctx.translate(x, y)
          // The short way round.
          s.ctx.rotate(Math.atan2(Math.sin(to), Math.cos(to)) * k)
          const glow = s.lit ? k : 0
          s.ctx.strokeStyle = rgba(blend(s.ink, s.accent, glow * 3), (0.16 + glow * 0.45) * s.strength)
          s.ctx.beginPath()
          s.ctx.moveTo(-arm, -arm)
          s.ctx.lineTo(arm, -arm)
          s.ctx.lineTo(arm, arm)
          s.ctx.stroke()
          s.ctx.restore()
        }
      }
      s.ctx.strokeStyle = rgba(s.ink, 0.16 * s.strength)
      s.ctx.stroke(rest)
    },
  }),
}

const baduk: Texture = {
  id: 'baduk',
  name: 'Baduk board',
  note: '바둑, with its star points and square stones. Click on empty space to play yours.',
  moving: true,
  inert: true,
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
  name: 'Plum branches',
  note: '매화 growing in from both sides, all the way down: buds, square blossoms, a few loose petals. Grows once.',
  moving: true,
  inert: true,
  keeps: true,
  still: 400,
  create() {
    type Tip = { x: number, y: number, a: number, depth: number }
    type Mark
      = | { kind: 'twig', x1: number, y1: number, x2: number, y2: number, width: number }
        | { kind: 'bud' | 'blossom' | 'petal', x: number, y: number, r: number, turn: number }
    let tips: Tip[] = []
    let planted = 0
    let left = Math.random() < 0.5
    const marks: Mark[] = []
    const paint = (s: Scene, m: Mark) => {
      const { ctx } = s
      const y = m.kind === 'twig' ? m.y1 : m.y
      if (y < s.top - 20 || y > s.bottom + 20) return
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
      if (m.kind !== 'blossom') {
        ctx.fillStyle = rgba(s.accent, (m.kind === 'bud' ? 0.3 : 0.2) * s.strength)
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
        // A branch every so often down the page, from one side then the other,
        // and more of them when the page turns out to be longer.
        // On a phone both sides meet over the text: shorter, further apart and
        // with few flowers.
        const narrow = s.w < 640
        const apart = narrow ? 300 : 190
        while (planted < s.h) {
          const y = planted + 40 + Math.random() * (apart - 80)
          tips.push({ x: left ? -5 : s.w + 5, y, a: left ? 0.15 : Math.PI - 0.15, depth: 0 })
          for (let i = 0; i < (narrow ? 2 : 5); i++) {
            add(s, { kind: 'petal', x: Math.random() * s.w, y: planted + Math.random() * apart, r: 2 + Math.random() * 2, turn: Math.random() * 1.57 })
          }
          left = !left
          planted += apart
        }
        const grown: Tip[] = []
        for (const tip of tips) {
          // Those out of sight wait, to be seen growing.
          if (tip.y < s.top - 100 || tip.y > s.bottom + 100 || Math.random() < 0.45) {
            grown.push(tip)
            continue
          }
          const a = tip.a + (Math.random() - 0.5) * 0.7
          const len = 4 + Math.random() * 10
          const x = tip.x + Math.cos(a) * len
          const y = tip.y + Math.sin(a) * len
          add(s, { kind: 'twig', x1: tip.x, y1: tip.y, x2: x, y2: y, width: Math.max(0.6, 3.6 * 0.91 ** tip.depth) })
          const depth = tip.depth + 1
          const inside = x > -50 && x < s.w + 50
          const keep = inside && depth < (narrow ? 25 : 36) && Math.random() < (depth < 16 ? 0.98 : 0.88)
          if (keep) grown.push({ x, y, a, depth })
          if (keep && Math.random() < (narrow ? 0.13 : 0.17)) grown.push({ x, y, a: a + (Math.random() < 0.5 ? -1 : 1), depth: depth + 5 })
          if (keep && depth > 5 && Math.random() < (narrow ? 0.11 : 0.2)) {
            const side = a + (Math.random() < 0.5 ? -1.57 : 1.57)
            const open = Math.random() < 0.35
            const away = open ? 6 : 3.5
            add(s, { kind: open ? 'blossom' : 'bud', x: x + Math.cos(side) * away, y: y + Math.sin(side) * away, r: open ? 2.4 + Math.random() * 1.6 : 2.5 + Math.random(), turn: a })
          }
          if (!keep && inside && (!narrow || Math.random() < 0.8)) add(s, { kind: 'blossom', x, y, r: 2.8 + Math.random() * 2.2, turn: Math.random() * 1.57 })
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
  light: 'all',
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
            const n = s.lit ? near(s, cx, cy, 200) : 0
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
  note: '산수: ridges in mist, pines, a moon and a few stars, different each time. The ridges slide past, the near ones faster.',
  moving: true,
  inert: true,
  create() {
    // Midpoint displacement: halve each segment and push the middle up or down.
    // It ends at the height it started from, so it can follow itself.
    const ridge = (rough: number) => {
      const end = Math.random()
      let points = [end, Math.random(), end]
      for (let i = 0; i < 7; i++) {
        points = points.flatMap((v, j) => j === points.length - 1 ? [v] : [v, (v + points[j + 1]!) / 2 + (Math.random() - 0.5) * rough / (i + 1.5) ** 1.75])
      }
      return points
    }
    const ridges = [0, 1, 2, 3, 4].map(i => ridge(1.3 - i * 0.12))
    const moon = 0.72 + Math.random() * 0.18
    const stars = Array.from({ length: 36 }, () => [Math.random(), Math.random() ** 1.6 * 0.5, 1 + Math.random() * 1.2, Math.random() * 6.28] as const)
    // Two small stands of pines, on the second and fourth ridge.
    const pines = [1, 3].map(i => ({ ridge: i, at: Math.random() < 0.5 ? 0.04 + Math.random() * 0.1 : 0.8 + Math.random() * 0.1, sizes: Array.from({ length: 3 + i }, () => 7 + Math.random() * 6 + i) }))
    return {
      draw(s) {
        const { ctx } = s
        for (const [x, y, r, phase] of stars) {
          ctx.fillStyle = rgba(s.ink, (0.14 + 0.07 * Math.sin(s.t * 0.7 + phase)) * s.strength)
          ctx.fillRect(x * s.w, 70 + y * s.h, r, r)
        }
        // On a phone it rises at the edge, clear of the heading.
        const mx = s.w < 640 ? s.w - 6 : s.w * moon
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
          // Two lengths of the ridge end to end, sliding left by one at most.
          const last = points.length - 1
          const long = s.w + 120
          const slid = (s.t * (1.5 + i * 1.5)) % long
          const at = (j: number) => [(j / last) * long - 60 - slid, base - (points[j % last]! - 0.5) * s.h * 0.24] as const
          ctx.beginPath()
          for (let j = 0; j <= last * 2; j++) ctx.lineTo(...at(j))
          ctx.strokeStyle = rgba(s.ink, (0.08 + i * 0.025) * s.strength)
          ctx.stroke()
          // Mist: thick under the crest, gone lower down.
          ctx.lineTo(at(last * 2)[0], s.h)
          ctx.lineTo(at(0)[0], s.h)
          const mist = ctx.createLinearGradient(0, base - s.h * 0.1, 0, base + s.h * 0.12)
          mist.addColorStop(0, rgba(s.ink, 0.035 * s.strength))
          mist.addColorStop(1, rgba(s.ink, 0))
          ctx.fillStyle = mist
          ctx.fill()
          for (const stand of pines.filter(p => p.ridge === i)) {
            [...stand.sizes, ...stand.sizes].forEach((h, n) => {
              const again = n >= stand.sizes.length
              const [x, y] = at(Math.round(stand.at * last) + (n % stand.sizes.length) * 3 + (again ? last : 0))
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
  light: 'all',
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
          const n = s.lit ? near(s, x, y, 160) : 0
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

export const textures: Texture[] = [hanji, changsal, corners, truchet, maze, sansu, baduk, life, river, maehwa]
