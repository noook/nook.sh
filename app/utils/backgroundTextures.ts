// PROTOTYPE (background textures), not meant for main as it is: the winner gets
// rewritten on its own, the rest is thrown away.

export type Rgb = [number, number, number]

export interface Scene {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  /** seconds since the texture started */
  t: number
  pointer: { x: number, y: number } | null
  strength: number
  ink: Rgb
  accent: Rgb
}

export interface Texture {
  id: string
  name: string
  note: string
  /** redraws on its own, not only when the pointer moves */
  moving?: boolean
  /** keeps what it has drawn between frames */
  keeps?: boolean
  /** frames to run at once when a kept texture is shown without motion */
  still?: number
  create: () => { draw: (s: Scene) => void, press?: (x: number, y: number) => void }
}

const rgba = ([r, g, b]: Rgb, a: number) => `rgba(${r},${g},${b},${Math.min(a, 1)})`

// The same sequence on every redraw, so resizing doesn't reshuffle the page.
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

const near = (s: Scene, x: number, y: number, radius: number) =>
  s.pointer ? Math.max(0, 1 - Math.hypot(x - s.pointer.x, y - s.pointer.y) / radius) : 0

const hanji: Texture = {
  id: 'hanji',
  name: 'Hanji paper',
  note: 'Mulberry paper: grain and long fibres. Still.',
  create() {
    let tile: HTMLCanvasElement | undefined
    let key = ''
    return {
      draw(s) {
        const k = `${s.ink}${s.strength}`
        if (k !== key) {
          key = k
          const random = seeded(7)
          tile = document.createElement('canvas')
          tile.width = tile.height = 420
          const c = tile.getContext('2d')!
          for (let i = 0; i < 2600; i++) {
            c.fillStyle = rgba(s.ink, (0.04 + random() * 0.1) * s.strength)
            c.fillRect(random() * 420, random() * 420, 1, 1)
          }
          c.lineWidth = 0.7
          for (let i = 0; i < 90; i++) {
            const x = random() * 420
            const y = random() * 420
            const a = random() * Math.PI * 2
            const len = 10 + random() * 34
            c.strokeStyle = rgba(s.ink, (0.04 + random() * 0.07) * s.strength)
            c.beginPath()
            c.moveTo(x, y)
            c.quadraticCurveTo(x + Math.cos(a + 0.7) * len * 0.5, y + Math.sin(a + 0.7) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len)
            c.stroke()
          }
        }
        s.ctx.fillStyle = s.ctx.createPattern(tile!, 'repeat')!
        s.ctx.fillRect(0, 0, s.w, s.h)
      },
    }
  },
}

const wind: Texture = {
  id: 'wind',
  name: 'Wind dots',
  note: 'A dot grid that drifts, and parts around the cursor.',
  moving: true,
  create: () => ({
    draw(s) {
      for (let x = 11; x < s.w; x += 22) {
        for (let y = 11; y < s.h; y += 22) {
          const angle = Math.sin(x / 190 + s.t * 0.35) + Math.cos(y / 150 - s.t * 0.27) * 2
          let dx = Math.cos(angle) * 5
          let dy = Math.sin(angle) * 5
          const n = near(s, x, y, 140)
          if (n && s.pointer) {
            const away = Math.atan2(y - s.pointer.y, x - s.pointer.x)
            dx += Math.cos(away) * n * 14
            dy += Math.sin(away) * n * 14
          }
          s.ctx.fillStyle = rgba(n > 0.15 ? s.accent : s.ink, (0.09 + Math.abs(Math.cos(angle)) * 0.12 + n * 0.4) * s.strength)
          s.ctx.fillRect(x + dx, y + dy, 2, 2)
        }
      }
    },
  }),
}

const changsal: Texture = {
  id: 'changsal',
  name: 'Window lattice',
  note: '창살, the lattice of a hanok window. The cursor is a lamp behind it.',
  create: () => ({
    draw(s) {
      const size = 96
      const a = size / 3
      const b = size - a
      const path = new Path2D()
      for (let ox = 0; ox < s.w; ox += size) {
        for (let oy = 0; oy < s.h; oy += size) {
          path.rect(ox + a, oy + a, a, a)
          // Four arms turning round the middle square.
          for (const [x1, y1, x2, y2] of [[a, a, a, 0], [b, a, size, a], [b, b, b, size], [a, b, 0, b]] as const) {
            path.moveTo(ox + x1, oy + y1)
            path.lineTo(ox + x2, oy + y2)
          }
          path.rect(ox, oy, size, size)
        }
      }
      s.ctx.lineWidth = 1
      s.ctx.translate(0.5, 0.5)
      s.ctx.strokeStyle = rgba(s.ink, 0.055 * s.strength)
      s.ctx.stroke(path)
      if (s.pointer) {
        const lamp = s.ctx.createRadialGradient(s.pointer.x, s.pointer.y, 0, s.pointer.x, s.pointer.y, 280)
        lamp.addColorStop(0, rgba(s.accent, 0.34 * s.strength))
        lamp.addColorStop(1, rgba(s.accent, 0))
        s.ctx.strokeStyle = lamp
        s.ctx.stroke(path)
      }
      s.ctx.translate(-0.5, -0.5)
    },
  }),
}

const corners: Texture = {
  id: 'corners',
  name: 'ㄱ field',
  note: 'The corner from the logo, repeated. They turn towards the cursor.',
  create: () => ({
    draw(s) {
      s.ctx.lineWidth = 1.25
      for (let x = 18; x < s.w; x += 36) {
        for (let y = 18; y < s.h; y += 36) {
          const n = near(s, x, y, 220)
          const to = s.pointer ? Math.atan2(s.pointer.y - y, s.pointer.x - x) + Math.PI / 4 : 0
          s.ctx.save()
          s.ctx.translate(x, y)
          s.ctx.rotate(to * n)
          s.ctx.strokeStyle = rgba(n > 0.2 ? s.accent : s.ink, (0.13 + n * 0.45) * s.strength)
          s.ctx.beginPath()
          s.ctx.moveTo(-3, -3)
          s.ctx.lineTo(3, -3)
          s.ctx.lineTo(3, 3)
          s.ctx.stroke()
          s.ctx.restore()
        }
      }
    },
  }),
}

const jamo: Texture = {
  id: 'jamo',
  name: 'Jamo',
  note: 'Hangul letters, barely there. They light up near the cursor.',
  moving: true,
  create() {
    const letters = [...'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎㅏㅓㅗㅜㅡㅣ']
    return {
      draw(s) {
        const random = seeded(11)
        s.ctx.font = '500 14px "Spoqa Han Sans Neo", "Apple SD Gothic Neo", "Noto Sans KR", sans-serif'
        s.ctx.textAlign = 'center'
        s.ctx.textBaseline = 'middle'
        for (let x = 24; x < s.w; x += 52) {
          for (let y = 24; y < s.h; y += 52) {
            const letter = letters[Math.floor(random() * letters.length)]!
            const phase = random() * 60
            const n = near(s, x, y, 180)
            // Each letter breathes once a minute, on its own beat.
            const blink = Math.max(0, 1 - Math.abs(((s.t + phase) % 60) - 3) / 3)
            s.ctx.fillStyle = rgba(n > 0.2 || blink > 0.2 ? s.accent : s.ink, (0.085 + n * 0.45 + blink * 0.3) * s.strength)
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
  note: '바둑: stones are placed one by one. Click on empty space to play yours.',
  moving: true,
  create() {
    const gap = 34
    const life = 40
    let stones: { col: number, row: number, born: number, black: boolean }[] = []
    let next = 0
    let now = 0
    let black = true
    let cols = 1
    let rows = 1
    const place = (col: number, row: number) => {
      stones = stones.filter(p => p.col !== col || p.row !== row)
      stones.push({ col, row, born: now, black })
      black = !black
    }
    return {
      press: (x, y) => place(Math.round((x - 17) / gap), Math.round((y - 17) / gap)),
      draw(s) {
        now = s.t
        cols = Math.ceil(s.w / gap)
        rows = Math.ceil(s.h / gap)
        s.ctx.lineWidth = 1
        s.ctx.strokeStyle = rgba(s.ink, 0.06 * s.strength)
        s.ctx.beginPath()
        for (let x = 17.5; x < s.w; x += gap) {
          s.ctx.moveTo(x, 0)
          s.ctx.lineTo(x, s.h)
        }
        for (let y = 17.5; y < s.h; y += gap) {
          s.ctx.moveTo(0, y)
          s.ctx.lineTo(s.w, y)
        }
        s.ctx.stroke()
        // A board already in play when you arrive.
        if (!stones.length) {
          for (let i = 0; i < (cols * rows) / 45; i++) {
            place(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows))
            stones.at(-1)!.born = -Math.random() * life * 0.7
          }
        }
        if (s.t > next) {
          next = s.t + 1.4
          place(Math.floor(Math.random() * cols), Math.floor(Math.random() * rows))
        }
        stones = stones.filter(p => s.t - p.born < life)
        for (const p of stones) {
          const age = s.t - p.born
          const fade = Math.min(1, age * 2.5, (life - age) / 8)
          s.ctx.beginPath()
          s.ctx.arc(17.5 + p.col * gap, 17.5 + p.row * gap, 8, 0, Math.PI * 2)
          if (p.black) {
            s.ctx.fillStyle = rgba(s.accent, 0.2 * fade * s.strength)
            s.ctx.fill()
          }
          else {
            s.ctx.strokeStyle = rgba(s.ink, 0.22 * fade * s.strength)
            s.ctx.stroke()
          }
        }
      },
    }
  },
}

const maehwa: Texture = {
  id: 'maehwa',
  name: 'Plum branches',
  note: '매화 growing in from the edges, the antfu idea with blossoms. Grows once.',
  moving: true,
  keeps: true,
  create() {
    type Tip = { x: number, y: number, a: number, depth: number }
    let tips: Tip[] | undefined
    let last = 0
    return {
      draw(s) {
        if (!tips) {
          tips = [
            { x: s.w + 5, y: s.h * (0.1 + Math.random() * 0.25), a: Math.PI, depth: 0 },
            { x: -5, y: s.h * (0.55 + Math.random() * 0.3), a: 0, depth: 0 },
            { x: s.w * (0.6 + Math.random() * 0.3), y: s.h + 5, a: -Math.PI / 2, depth: 0 },
          ]
        }
        if (s.t - last < 0.03) return
        last = s.t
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
          s.ctx.strokeStyle = rgba(s.ink, 0.17 * s.strength)
          s.ctx.lineWidth = Math.max(0.6, 2.4 - tip.depth * 0.07)
          s.ctx.beginPath()
          s.ctx.moveTo(tip.x, tip.y)
          s.ctx.lineTo(x, y)
          s.ctx.stroke()
          const depth = tip.depth + 1
          const inside = x > -50 && x < s.w + 50 && y > -50 && y < s.h + 50
          const keep = inside && depth < 34 && Math.random() < (depth < 14 ? 0.97 : 0.86)
          if (keep) grown.push({ x, y, a, depth })
          if (keep && tips.length < 90 && Math.random() < 0.16) grown.push({ x, y, a: a + (Math.random() < 0.5 ? -1 : 1), depth: depth + 5 })
          if (!keep && inside) {
            // Five round petals where a twig ends.
            s.ctx.fillStyle = rgba(s.accent, 0.3 * s.strength)
            for (let i = 0; i < 5; i++) {
              s.ctx.beginPath()
              s.ctx.arc(x + Math.cos(i * 1.2566) * 3.2, y + Math.sin(i * 1.2566) * 3.2, 2.3, 0, Math.PI * 2)
              s.ctx.fill()
            }
          }
        }
        tips = grown
      },
    }
  },
}

const truchet: Texture = {
  id: 'truchet',
  name: 'Hex pipes',
  note: 'Hexagon tiles whose arcs join up. They turn now and then; click to turn one.',
  moving: true,
  create() {
    const R = 30
    const W = R * Math.sqrt(3)
    const turns = new Map<string, { at: number, to: number }>()
    let next = 1
    const tile = (key: string) => {
      let v = turns.get(key)
      if (!v) {
        const k = Math.floor(Math.random() * 6)
        turns.set(key, v = { at: k, to: k })
      }
      return v
    }
    const cell = (x: number, y: number) => {
      const row = Math.round(y / (R * 1.5))
      return `${Math.round((x - (row % 2 ? W / 2 : 0)) / W)},${row}`
    }
    return {
      press: (x, y) => { tile(cell(x, y)).to++ },
      draw(s) {
        if (s.t > next) {
          next = s.t + 0.35
          const keys = [...turns.keys()]
          const key = keys[Math.floor(Math.random() * keys.length)]
          if (key) tile(key).to++
        }
        s.ctx.lineWidth = 1
        for (let row = 0; row * R * 1.5 < s.h + R; row++) {
          for (let col = 0; col * W < s.w + W; col++) {
            const cx = col * W + (row % 2 ? W / 2 : 0)
            const cy = row * R * 1.5
            const v = tile(`${col},${row}`)
            v.at += (v.to - v.at) * 0.12
            const n = near(s, cx, cy, 200)
            s.ctx.strokeStyle = rgba(n > 0.2 ? s.accent : s.ink, (0.085 + n * 0.3) * s.strength)
            s.ctx.beginPath()
            for (const k of [0, 2, 4]) {
              // An arc round a corner of the hexagon, from one edge's middle to the next.
              const a = (k + v.at) * Math.PI / 3
              const vx = cx + Math.cos(a + Math.PI / 6) * R
              const vy = cy + Math.sin(a + Math.PI / 6) * R
              const from = a + Math.PI * 5 / 6
              s.ctx.moveTo(vx + Math.cos(from) * R / 2, vy + Math.sin(from) * R / 2)
              s.ctx.arc(vx, vy, R / 2, from, from + Math.PI * 2 / 3)
            }
            s.ctx.stroke()
          }
        }
      },
    }
  },
}

const maze: Texture = {
  id: 'maze',
  name: 'Maze',
  note: '미로, carved in front of you. Right angles only, a new one each time.',
  moving: true,
  keeps: true,
  still: 1500,
  create() {
    const gap = 24
    let seen: Set<number> | undefined
    const stack: [number, number][] = []
    return {
      draw(s) {
        const cols = Math.ceil(s.w / gap)
        const rows = Math.ceil(s.h / gap)
        if (!seen) {
          const start: [number, number] = [Math.floor(Math.random() * cols), 0]
          seen = new Set([start[0]])
          stack.push(start)
        }
        s.ctx.lineWidth = 1
        for (let step = 0; step < 8 && stack.length; step++) {
          const [c, r] = stack.at(-1)!
          const open = ([[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]] as [number, number][])
            .filter(([x, y]) => x >= 0 && x < cols && y >= 0 && y < rows && !seen!.has(y * cols + x))
          const to = open[Math.floor(Math.random() * open.length)]
          if (!to) {
            stack.pop()
            continue
          }
          seen.add(to[1] * cols + to[0])
          stack.push(to)
          // From the accent on the left to the text colour on the right.
          const m = Math.min(1, c / cols)
          const colour = s.accent.map((v, i) => Math.round(v + (s.ink[i]! - v) * m)) as Rgb
          s.ctx.strokeStyle = rgba(colour, 0.14 * s.strength)
          s.ctx.beginPath()
          s.ctx.moveTo(c * gap + 12.5, r * gap + 12.5)
          s.ctx.lineTo(to[0] * gap + 12.5, to[1] * gap + 12.5)
          s.ctx.stroke()
        }
      },
    }
  },
}

const sansu: Texture = {
  id: 'sansu',
  name: 'Mountains',
  note: '산수: ridge lines and a moon, different each time. They shift with the cursor.',
  create() {
    // Midpoint displacement: halve each segment and push the middle up or down.
    const ridge = (rough: number) => {
      let points = [Math.random(), Math.random(), Math.random()]
      for (let i = 0; i < 7; i++) {
        points = points.flatMap((v, j) => j === points.length - 1 ? [v] : [v, (v + points[j + 1]!) / 2 + (Math.random() - 0.5) * rough / (i + 1.5) ** 1.4])
      }
      return points
    }
    const ridges = [0, 1, 2, 3, 4].map(i => ridge(1.3 - i * 0.12))
    const moon = 0.72 + Math.random() * 0.18
    return {
      draw(s) {
        const lean = s.pointer ? s.pointer.x / s.w - 0.5 : 0
        s.ctx.lineWidth = 1
        s.ctx.strokeStyle = rgba(s.accent, 0.3 * s.strength)
        s.ctx.beginPath()
        s.ctx.arc(s.w * moon - lean * 8, s.h * 0.2, 34, 0, Math.PI * 2)
        s.ctx.stroke()
        ridges.forEach((points, i) => {
          const base = s.h * (0.62 + i * 0.085)
          s.ctx.beginPath()
          points.forEach((v, j) => {
            const x = (j / (points.length - 1)) * (s.w + 120) - 60 - lean * (i + 1) * 14
            const y = base - (v - 0.5) * s.h * 0.24
            if (j) s.ctx.lineTo(x, y)
            else s.ctx.moveTo(x, y)
          })
          s.ctx.strokeStyle = rgba(s.ink, (0.08 + i * 0.025) * s.strength)
          s.ctx.stroke()
          s.ctx.lineTo(s.w + 120, s.h)
          s.ctx.lineTo(-120, s.h)
          s.ctx.fillStyle = rgba(s.ink, 0.012 * s.strength)
          s.ctx.fill()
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
  keeps: true,
  still: 90,
  create() {
    let drops: { x: number, y: number, age: number }[] | undefined
    return {
      draw(s) {
        const spawn = () => ({ x: Math.random() * s.w, y: Math.random() * s.h, age: Math.random() * 120 })
        drops ??= Array.from({ length: Math.round(s.w * s.h / 5000) }, spawn)
        // Old strokes fade out.
        s.ctx.globalCompositeOperation = 'destination-out'
        s.ctx.fillStyle = 'rgba(0,0,0,0.045)'
        s.ctx.fillRect(0, 0, s.w, s.h)
        s.ctx.globalCompositeOperation = 'source-over'
        s.ctx.lineWidth = 1
        drops.forEach((p, i) => {
          let a = (Math.sin(p.x / 260 + s.t * 0.05) + Math.cos(p.y / 190) + Math.sin((p.x + p.y) / 340)) * 1.6
          const n = near(s, p.x, p.y, 160)
          if (n && s.pointer) a += n * (Math.atan2(p.y - s.pointer.y, p.x - s.pointer.x) + Math.PI / 2 - a)
          const x = p.x + Math.cos(a) * 1.8
          const y = p.y + Math.sin(a) * 1.8
          s.ctx.strokeStyle = rgba(i % 9 ? s.ink : s.accent, 0.16 * s.strength)
          s.ctx.beginPath()
          s.ctx.moveTo(p.x, p.y)
          s.ctx.lineTo(x, y)
          s.ctx.stroke()
          Object.assign(p, ++p.age > 120 || x < 0 || y < 0 || x > s.w || y > s.h ? { ...spawn(), age: 0 } : { x, y })
        })
      },
    }
  },
}

const life: Texture = {
  id: 'life',
  name: 'Game of life',
  note: 'Conway’s cells as tiny ㅁ. Click on empty space to seed some.',
  moving: true,
  create() {
    const gap = 16
    let cells = new Set<string>()
    const age = new Map<string, number>()
    let next = 0
    let cols = 0
    let rows = 0
    const seed = (x: number, y: number, r: number) => {
      for (let i = -r; i <= r; i++) {
        for (let j = -r; j <= r; j++) {
          if (Math.random() < 0.45) cells.add(`${x + i},${y + j}`)
        }
      }
    }
    return {
      press: (x, y) => seed(Math.floor(x / gap), Math.floor(y / gap), 3),
      draw(s) {
        cols = Math.ceil(s.w / gap)
        rows = Math.ceil(s.h / gap)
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
          for (const k of cells) age.set(k, 1)
        }
        for (const [key, v] of age) {
          if (!cells.has(key)) {
            if (v < 0.08) {
              age.delete(key)
              continue
            }
            age.set(key, v * 0.9)
          }
          const [x, y] = key.split(',').map(Number) as [number, number]
          const n = near(s, x * gap, y * gap, 160)
          s.ctx.strokeStyle = rgba(n > 0.2 ? s.accent : s.ink, (0.15 + n * 0.3) * v * s.strength)
          s.ctx.lineWidth = 1
          s.ctx.strokeRect(x * gap + 4.5, y * gap + 4.5, 7, 7)
        }
      },
    }
  },
}

export const textures: Texture[] = [hanji, changsal, corners, jamo, truchet, maze, sansu, baduk, life, wind, river, maehwa]
