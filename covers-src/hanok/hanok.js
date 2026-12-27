// Draws the hanok as SVG from a small 3D model, back to front.
// x runs along the front, y goes away from the viewer (the front is -y), z is up.
const S = 53, DIST = 80, YAW = -38 * Math.PI / 180, PITCH = 24 * Math.PI / 180, CX = 1268, CY = 615

const out = []
const n1 = n => Math.round(n * 10) / 10
const project = ([x, y, z]) => {
  const X = x * Math.cos(YAW) - y * Math.sin(YAW), Y = x * Math.sin(YAW) + y * Math.cos(YAW)
  const up = z * Math.cos(PITCH) + Y * Math.sin(PITCH), depth = Y * Math.cos(PITCH) - z * Math.sin(PITCH)
  const f = DIST / (DIST + depth)
  return [CX + S * f * X, CY - S * f * up]
}
const d = ps => 'M' + ps.map(p => project(p).map(n1).join(' ')).join('L')
const poly = (ps, fill, attrs = '') => out.push(`<path d="${d(ps)}Z" style="fill:${fill}" ${attrs}/>`)
const line = (ps, stroke, w, attrs = '') => out.push(`<path d="${d(ps)}" style="fill:none;stroke:${stroke}" stroke-width="${w}" ${attrs}/>`)
const dot = (p, r, fill, attrs = '') => {
  const [x, y] = project(p)
  out.push(`<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" style="fill:${fill}" ${attrs}/>`)
}
const sample = (a, b, n, f) => Array.from({ length: n + 1 }, (_, i) => f(a + (b - a) * i / n))

const flat = (x0, y0, x1, y1, z, fill, attrs) => poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], fill, attrs)
function box(x0, x1, y0, y1, z0, z1, [top, left, right]) {
  flat(x0, y0, x1, y1, z1, top)
  poly([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], left)
  poly([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], right)
}
const STONE = ['var(--stone)', 'var(--stone-l)', 'var(--stone-r)']
const GROUND = ['var(--ground)', 'var(--ground-l)', 'var(--ground-r)']

// A wall is a plane P(u, z); everything on it is a rectangle.
const frontWall = y => (u, z) => [u, y, z]
const sideWall = x => (u, z) => [x, u, z]
const rect = (P, u0, z0, u1, z1, fill, attrs) => poly([P(u0, z0), P(u1, z0), P(u1, z1), P(u0, z1)], fill, attrs)

// 띠살: uprights all the way, crossed by a few bars at the top, middle and bottom
function lattice(P, u0, z0, u1, z1, cols = 3) {
  const frame = 0.1, t = 0.07, gap = 0.22
  rect(P, u0, z0, u1, z1, 'var(--lattice)')
  const a = u0 + frame, b = u1 - frame, lo = z0 + frame, hi = z1 - frame
  rect(P, a, lo, b, hi, 'url(#paper)')
  for (let i = 1; i < cols; i++) {
    const u = a + (b - a) * i / cols
    rect(P, u - t / 2, lo, u + t / 2, hi, 'var(--lattice)')
  }
  for (const g of [0.12, 0.5, 0.88]) for (const j of [-0.5, 0.5]) {
    const z = lo + (hi - lo) * g + j * gap
    rect(P, a, z - t / 2, b, z + t / 2, 'var(--lattice)')
  }
}

// The roof surface. L and W are the half length and half depth at the eaves, Lg the
// half length of the ridge. The gable stops at vg and the hips start (vg = 1: no hips).
// The ridge sags in the middle, the slope is concave, the corners lift.
function roof({ x: ox, y: oy, L, W, Lg, vg, H, E, lift, sag, step, rib, ridge, cap }) {
  const half = v => v <= vg ? Lg : Lg + (L - Lg) * (v - vg) / (1 - vg)
  const rise = v => vg >= 1 ? v * v : Math.max(0, (v - vg) / (1 - vg)) ** 1.4
  const drop = v => E + (H - E) * (1 - v) ** 1.3
  const F = (x, v, dz = 0) => [ox + x, oy - W * v, drop(v) + lift * rise(v) * Math.min(1, Math.abs(x) / half(v)) ** 2.6 + sag * (x / Lg) ** 2 * (1 - v) ** 2 + dz]
  const R = (y, v, dz = 0) => [ox + half(v), oy + y, drop(v) + lift * rise(v) * Math.min(1, Math.abs(y) / (W * v)) ** 2.6 + dz]
  const under = ps => [...ps, ...ps.slice().reverse().map(p => [p[0], p[1], p[2] - 0.16])]
  const round = 'stroke-linecap="round" stroke-linejoin="round"'
  const hip = (ps, w) => {
    line(ps, 'var(--ridge)', w, round)
    line(ps.map(p => [p[0], p[1], p[2] + 0.08]), 'var(--ridge-hi)', w * 0.26, round)
  }

  if (vg < 1) { // right slope, with the gable above it
    const eave = sample(-W, W, 30, y => R(y, 1))
    poly(under(eave), 'var(--fascia)')
    poly([...sample(vg, 1, 12, v => R(-W * v, v)), ...eave, ...sample(1, vg, 12, v => R(W * v, v))], 'var(--roof-r)')
    const n = Math.round(2 * W / step)
    for (let i = 1; i < n; i++) {
      const y = -W + 2 * W * i / n
      line(sample(Math.max(vg, Math.abs(y) / W), 1, 10, v => R(y, v)), 'var(--rib-r)', rib * 0.9)
      dot(R(y, 1), cap * 0.9, 'var(--cap)')
    }
    const edge = sample(-vg, vg, 24, t => [ox + Lg, oy + t * W, F(Lg, Math.abs(t))[2]])
    poly(edge, 'var(--gable)')
    for (const t of [-0.18, 0, 0.18]) line([[ox + Lg, oy + t * W, drop(vg)], [ox + Lg, oy + t * W, F(Lg, Math.abs(t))[2]]], 'var(--wood)', 4)
    line(edge, 'var(--wood)', 13, round)
    line([R(-W * vg, vg), R(W * vg, vg)], 'var(--ridge)', 11)
    hip(sample(vg, 1, 20, v => R(W * v, v, 0.1)), ridge * 0.7)
  }

  const eave = sample(-L, L, 48, x => F(x, 1))
  poly(under(eave), 'var(--fascia)')
  poly([...sample(-Lg, Lg, 24, x => F(x, 0)), ...sample(0, 1, 28, v => F(half(v), v)), ...eave.slice().reverse(), ...sample(1, 0, 28, v => F(-half(v), v))], 'var(--roof)')
  const n = Math.round(2 * L / step)
  for (let i = 1; i < n; i++) {
    const x = -L + 2 * L * i / n
    line(sample(Math.abs(x) <= Lg ? 0 : vg + (1 - vg) * (Math.abs(x) - Lg) / (L - Lg), 1, 16, v => F(x, v)), 'var(--rib)', rib, round)
    dot(F(x, 1), cap, 'var(--cap)')
  }
  hip(sample(0, 1, 28, v => F(-half(v), v, 0.1)), ridge * 0.8)
  hip(sample(0, 1, 28, v => F(half(v), v, 0.1)), ridge * 0.8)
  const top = sample(-Lg - 0.12, Lg + 0.12, 24, x => F(x, 0, 0.18))
  line(top, 'var(--ridge)', ridge * 1.6)
  line(top.map(p => [p[0], p[1], p[2] + 0.05]), 'var(--ridge-hi)', ridge * 0.1, 'opacity=".55"')
  line(top.map(p => [p[0], p[1], p[2] + 0.2]), 'var(--ridge-hi)', ridge * 0.3)
}

const glow = (p, rx, ry, id, o = 1) => {
  const [x, y] = project(p)
  out.push(`<ellipse class="lit add" cx="${n1(x)}" cy="${n1(y)}" rx="${rx}" ry="${ry}" fill="url(#${id})" style="opacity:calc(var(--night) * ${o})"/>`)
}

const YARD = [-5.2, 5.9, -4.9, 2.9], SHED = [7.2, 10.8, -0.9, 2.5]
const base = ([x0, x1, y0, y1]) => box(x0, x1, y0, y1, -0.5, 0, GROUND)

out.push(`<defs>
  <filter id="soft" x="-30%" y="-40%" width="160%" height="180%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="blur" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="9"/></filter>
  <linearGradient id="paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--paper-top)"/><stop offset=".6" style="stop-color:var(--paper)"/></linearGradient>
  <radialGradient id="amber"><stop offset="0" stop-color="#ffb648" stop-opacity=".7"/><stop offset=".45" stop-color="#ff9a3c" stop-opacity=".24"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient>
  <radialGradient id="indigo"><stop offset="0" stop-color="#818cf8" stop-opacity=".75"/><stop offset=".5" stop-color="#6366f1" stop-opacity=".25"/><stop offset="1" stop-color="#6366f1" stop-opacity="0"/></radialGradient>
  <radialGradient id="sky"><stop offset="0" stop-color="#4f46e5" stop-opacity=".34"/><stop offset="1" stop-color="#4f46e5" stop-opacity="0"/></radialGradient>
</defs>
<ellipse class="lit" cx="1370" cy="560" rx="640" ry="500" fill="url(#sky)"/>`)

/* ---- the house ---- */
for (const [x0, x1, y0, y1] of [YARD, SHED]) flat(x0 + 0.2, y0 + 0.2, x1 - 0.1, y1, -1.3, 'var(--drop)', 'filter="url(#soft)"')
base(YARD)
// day: the roof's shadow on the ground
flat(-4.2, -3.9, 4.9, 2.6, 0.01, 'var(--cast)', 'filter="url(#blur)"')
// the two ways in: a wide pale path, and a few indigo stones
flat(-1.15, -4.9, 1.05, -2.6, 0.02, 'var(--path)')
for (const x of [4.4, 5.13]) flat(x, -0.75, x + 0.55, 0.45, 0.02, 'var(--side-path)')
box(-4.4, 3.7, -2.75, 2.5, 0, 0.5, STONE)
box(-1.15, 1.05, -3.35, -2.75, 0, 0.25, STONE)
box(3.7, 4.2, -0.8, 0.5, 0, 0.25, STONE)

const P = frontWall(-2), Q = sideWall(3), Z = 3.75, HEAD = 3.15
rect(P, -3.8, 0.5, 3, Z, 'var(--wall)')
rect(Q, -2, 0.5, 1.8, Z, 'var(--wall-r)')

// night: light through the paper falls on the stone and the yard
out.push('<g class="lit add" filter="url(#blur)">')
for (const [a, b] of [[-3.6, -1.4], [1.3, 2.9]]) poly([[a, -2.05, 0.5], [b, -2.05, 0.5], [b + 0.25, -2.75, 0.5], [a - 0.25, -2.75, 0.5]], '#ffab45', 'opacity=".5"')
for (const [a, b] of [[-3.7, -1.5], [1.3, 3]]) poly([[a, -2.9, 0], [b, -2.9, 0], [b + 0.4, -4.1, 0], [a - 0.4, -4.1, 0]], '#ff9a3c', 'opacity=".2"')
poly([[-0.7, -2.05, 0.5], [0.6, -2.05, 0.5], [0.95, -3.3, 0.25], [1.25, -4.8, 0], [-1.35, -4.8, 0], [-1.05, -3.3, 0.25]], '#ffc466', 'opacity=".6"')
poly([[3, -0.8, 0.5], [3, 0.5, 0.5], [4.2, 0.7, 0.25], [5.9, 0.9, 0], [5.9, -1.2, 0], [4.2, -1, 0.25]], '#6366f1', 'opacity=".7"')
out.push('</g>')

for (const [a, b] of [[-3.66, -2.5], [-2.5, -1.34], [1.24, 2.05], [2.05, 2.86]]) lattice(P, a, 0.7, b, HEAD)

// the front door: open, with the room behind it
out.push(`<clipPath id="open"><path d="${d([P(-1.06, 0.5), P(0.96, 0.5), P(0.96, HEAD), P(-1.06, HEAD)])}Z"/></clipPath><g clip-path="url(#open)">`)
rect(P, -1.1, 0.5, 1, HEAD, 'var(--room)')
flat(-2.8, -2, 1, -0.2, 0.5, 'var(--room-floor)')
rect(frontWall(-0.2), -2.2, 0.5, 1, 3.6, 'var(--room-back)')
for (const u of [-1.35, -0.55, 0.25]) rect(frontWall(-0.2), u - 0.04, 0.5, u + 0.04, 3.6, 'var(--room)', 'opacity=".6"')
for (const z of [1.3, 1.6]) rect(frontWall(-0.2), -2.2, z - 0.04, 1, z + 0.04, 'var(--room)', 'opacity=".6"')
out.push('</g>')
lattice(P, -1.06, 0.5, -0.56, HEAD, 2)
lattice(P, 0.46, 0.5, 0.96, HEAD, 2)

// the side door: narrow, shut, indigo
rect(Q, -0.95, 0.5, 0.65, 3.1, 'var(--wood-r)')
rect(Q, -0.8, 0.55, 0.5, 2.95, 'var(--door)')
rect(Q, -0.18, 0.55, -0.12, 2.95, 'var(--door-line)')
dot(Q(0.2, 1.55), 6.5, 'var(--knob)')

for (const u of [-3.8, -1.2, 1.1, 3]) rect(P, u - 0.14, 0.5, u + (u === 3 ? 0 : 0.14), Z, 'var(--wood)')
for (const u of [-2, 1.8]) rect(Q, u - (u < 0 ? 0 : 0.13), 0.5, u + 0.13, Z, 'var(--wood-r)')
rect(P, -3.94, HEAD, 3, 3.45, 'var(--wood)')
rect(Q, -2, HEAD, 1.93, 3.45, 'var(--wood-r)')
// the shade under the eaves
rect(P, -3.94, 2.6, 3, Z, 'var(--shade)', 'class="sun"')
rect(Q, -2, 2.6, 1.93, Z, 'var(--shade)', 'class="sun"')

glow([-2.4, -2.1, 1.8], 125, 115, 'amber', 0.5)
glow([2.05, -2.1, 1.9], 120, 125, 'amber', 0.5)
glow([-0.05, -2.3, 1.6], 150, 170, 'amber', 0.85)
glow([3.4, -0.15, 1.2], 105, 125, 'indigo', 0.5)

// 청사초롱: a lantern on each post of the open door
for (const u of [-1.2, 1.1]) {
  const [x, y] = project([u + 0.13, -2.2, 2.2]), w = 13, h = 21
  out.push(`<path d="M${n1(x)} ${n1(y - h - 26)}V${n1(y - h)}" style="stroke:var(--ridge)" stroke-width="3"/>
<path d="M${n1(x - w * 0.7)} ${n1(y - h)}H${n1(x + w * 0.7)}Q${n1(x + w * 1.25)} ${n1(y - h * 0.5)} ${n1(x + w * 1.15)} ${n1(y)}H${n1(x - w * 1.15)}Q${n1(x - w * 1.25)} ${n1(y - h * 0.5)} ${n1(x - w * 0.7)} ${n1(y - h)}Z" style="fill:var(--lantern-a)"/>
<path d="M${n1(x - w * 1.15)} ${n1(y)}H${n1(x + w * 1.15)}Q${n1(x + w * 1.25)} ${n1(y + h * 0.5)} ${n1(x + w * 0.7)} ${n1(y + h)}H${n1(x - w * 0.7)}Q${n1(x - w * 1.25)} ${n1(y + h * 0.5)} ${n1(x - w * 1.15)} ${n1(y)}Z" style="fill:var(--lantern-b)"/>`)
  glow([u + 0.13, -2.2, 2.3], 58, 58, 'amber', 0.8)
}

// 장독: jars in the corner of the yard
for (const [x, y, r] of [[-4.35, -3.3, 0.34], [-3.65, -3.75, 0.42], [-4.45, -4.15, 0.3]]) {
  const [cx, cy] = project([x, y, r * 1.05]), R = r * S
  out.push(`<ellipse cx="${n1(cx + 5)}" cy="${n1(cy + R * 0.95)}" rx="${n1(R * 1.05)}" ry="${n1(R * 0.38)}" style="fill:var(--cast)"/>
<path d="M${n1(cx - R * 0.6)} ${n1(cy - R)}Q${n1(cx - R * 1.35)} ${n1(cy)} ${n1(cx - R * 0.6)} ${n1(cy + R)}H${n1(cx + R * 0.6)}Q${n1(cx + R * 1.35)} ${n1(cy)} ${n1(cx + R * 0.6)} ${n1(cy - R)}Z" style="fill:var(--jar)"/>
<ellipse cx="${n1(cx)}" cy="${n1(cy - R)}" rx="${n1(R * 0.78)}" ry="${n1(R * 0.3)}" style="fill:var(--jar-hi)"/>`)
}

roof({ x: -0.4, y: -0.1, L: 4.7, W: 3.2, Lg: 3.1, vg: 0.48, H: 6.05, E: 3.55, lift: 0.8, sag: 0.4, step: 0.47, rib: 10, ridge: 19, cap: 6 })
// the lamplight catches the eave above the door
{
  const [x, y] = project([-0.05, -3.3, 3.45])
  out.push(`<ellipse class="add" cx="${n1(x)}" cy="${n1(y)}" rx="170" ry="38" fill="url(#amber)" transform="rotate(17 ${n1(x)} ${n1(y)})" style="opacity:calc(var(--night) * .55)"/>`)
}

/* ---- the shed: nearest to us, on a base of its own ---- */
base(SHED)
{
  const x0 = 7.85, x1 = 10.15, y0 = -0.1, y1 = 1.8, P = frontWall(y0), Q = sideWall(x1)
  box(x0 - 0.2, x1 + 0.2, y0 - 0.25, y1 + 0.2, 0, 0.2, STONE)
  rect(P, x0, 0.2, x1, 1.95, 'var(--plank)')
  rect(Q, y0, 0.2, y1, 1.95, 'var(--plank-r)')
  poly([[x1, y0, 1.95], [x1, y1, 1.95], [x1, (y0 + y1) / 2, 2.9]], 'var(--plank-r)')
  for (let i = 1; i < 6; i++) {
    const u = x0 + (x1 - x0) * i / 6
    rect(P, u - 0.03, 0.2, u + 0.03, 1.95, 'var(--plank-line)')
  }
  rect(P, x0 + 0.25, 0.2, x0 + 1.05, 1.6, 'var(--plank-door)')
  rect(P, x0 + 1.35, 0.8, x0 + 2.05, 1.5, 'var(--plank-door)')
  rect(P, x0 + 1.43, 0.88, x0 + 1.97, 1.42, 'var(--window)')
  rect(P, x0, 1.6, x1, 1.95, 'var(--shade)')
  glow([x0 + 1.7, y0 - 0.1, 1.1], 70, 60, 'amber', 0.75)
  roof({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, L: 1.6, W: 1.4, Lg: 1.6, vg: 1, H: 3.1, E: 1.9, lift: 0.12, sag: 0.12, step: 0.4, rib: 8, ridge: 12, cap: 5 })
}

document.getElementById('art').innerHTML = out.join('\n')
