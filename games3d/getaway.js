// Getaway. The crew stands on a stolen beer truck and steers it by leaning.
// p.x is a lean from -1 to 1, and p.y is how far down a player has ducked.
// The truck is a crew thing, so it lives at run.s, a beat in the past. The
// whole street is drawn at that moment too. Your own body moves at once, and
// the big arrow already shows what your thumb should do now.
const getawayLane = 4.6
const getawayZ = (s) => 21 * s + 0.22 * s * s
// The street runs downhill all the way.
const getawaySlope = 0.17
const getawayHill = (z) => -z * getawaySlope
const getawayTilt = Math.atan(getawaySlope)
const getawayInk = '#191822'
// Trail time is run.s, but frames come faster than ticks.
const getawayNow = (run, t) =>
  run.focus < 0 && run.players.some((p) => p.ghost)
    ? t
    : Math.max(run.s, t - run.delay)
// What a thumb should be doing at time t. A police car can change its mind.
function getawayCue(run, t) {
  const { list } = run.world
  // Wait until the truck is seen to pass, or the arrow points at the wreck.
  const h = list.find((h) => t < h.at + run.delay + 0.04)
  if (!h) return null
  const swapped = h.swap && t >= h.at - h.swap
  return {
    h,
    swapped,
    want: h.want === 'side' ? (swapped ? 1 : h.swap ? -1 : 1) * h.side : h.want,
  }
}
const getawayRight = (want, x, y) =>
  want === 'duck'
    ? y > 0.5
    : want === 'fork'
      ? y < 0.5 && Math.abs(x) > 0.45
      : y < 0.5 && (want ? x * want > 0.45 : Math.abs(x) < 0.4)
arcade.push({
  name: 'Getaway',
  how: 'Lean together. Steer the beer truck down the green lane.',
  button: 'DRAG to lean · DOWN to duck',
  did: 'dodges leaned right',
  roast: 'leaned the wrong way. The beer remembers.',
  three: true,
  stick: 'all',
  thumb: 'LEAN',
  unit: 100,
  make(random, secs) {
    // Easy ones first, then a new trick every time. The order shifts a little.
    const mix = (a) =>
      a
        .map((v) => [random(), v])
        .sort((a, b) => a[0] - b[0])
        .map((v) => v[1])
    const [one, two] = mix(['stalls', 'cows'])
    const [low, wash] = mix(['bridge', 'pants'])
    const plan = [
      one,
      two,
      low,
      'fork',
      'train',
      'cops',
      ...mix(['squeeze', wash]),
      'fork',
      'final',
    ]
    const pause = (kind, i) => (kind === 'cops' ? 2.6 : 2.05 - i * 0.03)
    const total = plan
      .slice(1)
      .reduce((sum, kind, i) => sum + pause(kind, i), 0)
    const pace = (secs - 1.6 - 2.7) / total
    const list = []
    let at = 2.7,
      side = random() < 0.5 ? 1 : -1,
      same = 0
    plan.forEach((kind, i) => {
      if (i) at += pause(kind, i - 1) * pace
      const want =
        { bridge: 'duck', pants: 'duck', squeeze: 0, fork: 'fork' }[kind] ??
        'side'
      if (want === 'side' || want === 'fork') {
        const stay = random() < 0.25 && same < 1
        same = stay ? same + 1 : 0
        if (!stay) side = -side
      }
      list.push({
        i,
        at,
        kind,
        want,
        side,
        swap: kind === 'cops' ? 1.3 : 0,
        z: getawayZ(at),
        worth: kind === 'final' ? 2 : 1,
      })
    })
    return { list, total: list.reduce((sum, h) => sum + h.worth, 0) }
  },
  init(p, run) {
    p.x = p.y = p.z = 0
    p.did = p.rest = 0
    p.of = run.world.list.length
  },
  step(p, run, dt, input) {
    const mx = input.mx ?? 0,
      mz = input.mz ?? 0
    const duck = mz < -0.45 && -mz > Math.abs(mx) * 0.9
    // A thumb that lifts to get a better grip keeps its lean for a moment.
    p.rest = mx || mz ? 0 : p.rest + dt
    const pull = p.rest > 0 && p.rest < 0.25 ? 0 : Math.min(1, 13 * dt)
    p.x += ((duck ? 0 : clamp(mx * 1.15, -1, 1)) - p.x) * pull
    p.y += (+duck - p.y) * pull
    if (!p.me) return
    // A click the moment your lean is right.
    const cue = getawayCue(run, run.t)
    const right = !!cue && getawayRight(cue.want, p.x, p.y)
    if (right && cue.want !== 0 && !p.right) tone(660, 0.06, 0.03)
    p.right = right
    if (cue && p.heard !== cue.h.i + +cue.swapped * 50) {
      p.heard = cue.h.i + +cue.swapped * 50
      tone(cue.swapped ? 300 : 440, 0.09, 0.03)
    }
  },
  guest(p, run) {
    const cue = getawayCue(run, run.t)
    if (!cue) return {}
    const id = cue.h.i + (cue.swapped ? 40 : 0)
    // It takes a moment to notice a new arrow.
    if (p.saw !== id) {
      p.saw = id
      p.sawAt = run.t + 0.18 + p.random() * 0.17
    }
    if (run.t < p.sawAt) return p.last ?? {}
    const right = guestNails(p, id)
    const { want } = cue
    if (want === 'duck') p.last = right ? { mz: -1 } : { mx: p.x > 0 ? 1 : -1 }
    else if (want === 0) p.last = right ? {} : { mx: p.seat % 2 ? 1 : -1 }
    else if (want === 'fork') {
      // Go for the beer only once there is some to win back.
      const side = run.crews[p.team].lost >= 1 ? cue.h.side : -cue.h.side
      p.last = { mx: right ? side : -side }
    } else p.last = { mx: right ? want : -want }
    return p.last
  },
  setup(c, run) {
    Object.assign(c, { x: 0, v: 0, lost: 0, hits: [], landed: [], hop: null })
    for (const m of c.members) Object.assign(m, { good: 0, bonk: -9 })
  },
  crew(c, run, dt) {
    const { list } = run.world
    const aim = c.members.reduce((sum, m) => sum + m.share * m.at.x, 0)
    const was = c.x
    c.x += (aim - c.x) * Math.min(1, 5.5 * dt)
    c.v = (c.x - was) / dt
    const h = list[c.next]
    if (!h) return
    // A dodge counts if you held it for part of the last half second.
    const want = h.want === 'side' ? h.side : h.want
    if (run.s > h.at - 0.45)
      for (const m of c.members)
        if (getawayRight(want, m.at.x, m.at.y)) m.good += dt
    if (run.s < h.at + (want === 'duck' ? 0.16 : 0)) return
    let clear = 0
    const wrong = []
    for (const m of c.members) {
      const fine = m.good > 0.14
      if (fine) m.p.did++
      else wrong.push(m.p.seat)
      if (want === 'duck' && fine) clear += m.share
      if (want === 'duck' && !fine) m.bonk = run.s
      m.good = 0
    }
    if (want !== 'duck') {
      const off = want ? c.x * want : 0.9 - Math.abs(c.x) * 1.6
      clear = off > 0.62 ? 1 : off > 0.14 ? 0.5 : 0
    }
    let beer = false
    if (want === 'fork') {
      // One open lane is wide. The other is tight, but it has free beer.
      const rich = c.x * h.side
      beer = rich > 0.72
      clear = beer || rich < -0.4 ? 1 : rich > 0.42 || rich < -0.12 ? 0.5 : 0
      if (beer) c.lost = Math.max(0, c.lost - 1)
    }
    c.lost += (1 - clear) * h.worth
    c.clean = clear > 0.99
    c.hits.push({ h, beer, s: run.s, clear, wrong, x: c.x, lost: c.lost })
    if (h.kind === 'train' || h.kind === 'final')
      c.hop = {
        s: run.s,
        long: h.kind === 'final' ? 1.15 : 0.8,
        high: (h.kind === 'final' ? 4.6 : 3.2) * (clear ? 1 : 0.55),
      }
    c.next++
    if (!c.members.some((m) => m.p.me)) return
    run.shake = c.clean ? 0.25 : 1.3 - clear * 0.6
    if (c.clean) tone(h.kind === 'final' ? 1047 : 784, 0.14, 0.04)
    else {
      buzz(clear ? 40 : 90)
      tone(clear ? 150 : 90, 0.28, 0.07)
    }
  },
  result: (c, run) => 100 * (1 - c.lost / run.world.total),
  view(p, run, t) {
    const s = getawayNow(run, t)
    const c = run.crews[p.team]
    const z = getawayZ(s),
      y = getawayHill(z)
    const { y: up } = getawayPose(c, s)
    return [
      [c.x * 2.4, y + 8.9 + up * 0.35, z - 7.6],
      [c.x * 3, y + 1 + up * 0.5, z + 6.5],
    ]
  },
  sky: '#ffb48f',
  reach: 150,
  scene(run, team, t) {
    const s = getawayNow(run, t)
    const c = run.crews[team]
    getawayStreet(run, s)
    for (const h of run.world.list) {
      const far = h.z - getawayZ(s)
      if (far > -26 && far < 125) getawayHazard(run, c, h, s)
    }
    getawayTruck(run, c, s)
    getawayCops(c, s)
  },
  body(run, p, look, x, y, z, t) {
    const s = getawayNow(run, t)
    const c = run.crews[p.team]
    const m = c.members.find((m) => m.p === p)
    if (!m) return null
    const pose = getawayPose(c, s)
    // You always stand at the back, nearest the camera.
    const mates = c.members.map((m) => m.p)
    const mine = mates.findIndex((p) => p.me)
    const n = mates.length
    const row = (mates.indexOf(p) - Math.max(0, mine) + n) % n
    // Staggered, so nobody hides behind a friend.
    const column = n > 1 ? (row % 2 ? 0.42 : -0.42) : 0
    const spot = [
      x * 1.15 + column,
      2.75 - y * 0.72,
      -0.75 + (n > 1 ? (row * 3.6) / (n - 1) : 1.5),
    ]
    const [dx, dy, dz] = spin3(spot, ...pose.turn)
    const at = [pose.at[0] + dx, pose.at[1] + dy, pose.at[2] + dz]
    // Anyone who changes their mind flails, whatever the reason.
    const rush = Math.abs(x - (p.wasX ?? x)) * 9
    p.wasX = x
    p.panic = Math.max(rush, (p.panic ?? 0) * 0.93)
    const ouch = s - m.bonk
    const down = ouch >= 0 && ouch < 0.8 ? Math.sin((ouch / 0.8) * Math.PI) : 0
    if (ouch >= 0 && ouch < 0.2 && p.bonked !== m.bonk) {
      p.bonked = m.bonk
      burst3(run, [at[0], at[1] + 1.4, at[2]], ['#ffe04d', '#ffffff'], 14, 6)
    }
    const wave = Math.min(1, p.panic) * Math.sin(run.clock * 26 + p.seat) * 0.18
    hero3(
      run,
      p,
      look,
      at,
      pose.turn[0],
      pose.turn[1] - down * 1.3,
      pose.turn[2] - x * 0.62 + wave,
      p.panic > 0.25 || down || pose.y > 0.3 ? 'air' : 'run',
      0.12,
    )
    if (p.me)
      tube3(
        [at[0], at[1] + 0.05, at[2]],
        [1.15, 0.06, 1.15],
        '#ffffff',
        1,
        pose.turn,
      )
    return [at[0] + x * 0.8, at[1] + 1.7, at[2]]
  },
  hud: (...args) => getawayHud(...args),
})
// Where the truck is, and which way it is tipping.
function getawayPose(c, s) {
  const z = getawayZ(s)
  let up = 0,
    nose = 0
  if (c.hop) {
    const share = (s - c.hop.s) / c.hop.long
    if (share > 0 && share < 1) {
      up = 4 * share * (1 - share) * c.hop.high
      nose = (share - 0.5) * 0.6
    }
  }
  const hit = c.hits.at(-1)
  const age = hit ? s - hit.s : 9
  const jolt =
    hit && hit.clear < 1 && age < 0.8 ? (0.8 - age) * (1.2 - hit.clear) : 0
  return {
    y: up,
    at: [
      c.x * getawayLane,
      getawayHill(z) + up + jolt * 0.5 * Math.abs(Math.sin(age * 14)),
      z,
    ],
    turn: [
      clamp(c.v * 0.1, -0.35, 0.35),
      getawayTilt + nose,
      clamp(-c.v * 0.07, -0.2, 0.2) -
        c.x * 0.05 +
        Math.sin(age * 22) * jolt * 0.35,
    ],
  }
}
function getawayTruck(run, c, s) {
  const { at, turn } = getawayPose(c, s)
  const part = (shape, off, size, color, shine = 0) => {
    const d = spin3(off, ...turn)
    put3(
      shape,
      [at[0] + d[0], at[1] + d[1], at[2] + d[2]],
      size,
      color,
      shine,
      turn,
    )
  }
  const crew = crewColors[c.team]
  part('box', [0, 1.65, 1], [3.3, 1.9, 4.6], '#f6ead2')
  part('box', [0, 1.7, 1], [3.36, 0.6, 4.62], crew, 0.3)
  part('box', [0, 2.66, 1], [3.5, 0.18, 4.8], '#d9583b')
  part('box', [0, 1.3, 4.1], [3, 1.7, 1.6], crew, 0.2)
  part('box', [0, 0.75, 0.4], [3.1, 0.3, 7.4], getawayInk)
  part('box', [0, 0.98, -2.3], [3.3, 0.2, 2.1], '#7a4a2c')
  for (const side of [-1, 1]) {
    part('box', [side * 1.62, 1.5, -2.3], [0.12, 0.25, 2.1], '#7a4a2c')
    part('box', [side * 1.3, 0.8, -3.4], [0.5, 0.25, 0.1], '#ff4d4d', 1)
    for (const z of [-2.2, 3.2])
      put3(
        'ball',
        [0, 1, 2].map((i) => at[i] + spin3([side * 1.6, 0.5, z], ...turn)[i]),
        [0.45, 1.05, 1.05],
        getawayInk,
      )
  }
  // The beer is the score. Every crash throws some off the back.
  const total = run.world.total
  const place = (k) => [
    ((k % 4) - 1.5) * 0.76,
    1.45 + Math.floor(k / 8) * 0.8,
    -1.85 - (Math.floor(k / 4) % 2) * 0.85,
  ]
  const left = Math.ceil((1 - c.lost / total) * 16 - 0.01)
  for (let k = 0; k < left; k++) {
    const p = place(k)
    part('tube', p, [0.7, 0.76, 0.7], '#ffb52e', 0.25)
    part('tube', p, [0.74, 0.14, 0.74], '#6b4326')
  }
  let had = 16
  for (const hit of c.hits) {
    const keep = Math.ceil((1 - hit.lost / total) * 16 - 0.01)
    const age = s - hit.s
    if (age < 1.1)
      for (let k = keep; k < had; k++) {
        const side = (k % 4) - 1.5
        const z = getawayZ(hit.s) - 2 + age * 15
        const y = getawayHill(z) + Math.max(0.4, 2.4 + age * 8 - age * age * 13)
        tube3(
          [hit.x * getawayLane + side * (1 + age * 4), y, z],
          [0.7, 0.76, 0.7],
          '#ffb52e',
          0.3,
          [age * 5, age * 9 + k, k],
        )
      }
    had = keep
  }
}
// Two police cars on your tail. Whatever you dodge, they hit.
function getawayCops(c, s) {
  const hit = c.hits.at(-1)
  const age = hit ? s - hit.s : 9
  for (const side of [-1, 1]) {
    const crash =
      hit?.clear > 0 && age < 1 && hit.h.want === 'side' && side !== hit.h.side
    const back = age < 1.8 && age >= 1 ? (1.8 - age) * 8 : 0
    const z =
      getawayZ(s) -
      1.5 -
      back +
      Math.sin(s * 2.1 + side) * 0.7 -
      (crash ? age * 6 : 0)
    const x = crash
      ? side * 5
      : clamp(c.x * getawayLane + side * 4.1, -7.2, 7.2)
    if (Math.abs(x - c.x * getawayLane) < 2.6) continue
    const y = getawayHill(z) + (crash ? age * 13 - age * age * 9 : 0)
    getawayCop(
      [x, y, z],
      [
        Math.sin(s * 3 + side) * 0.08,
        getawayTilt + (crash ? age * 6 : 0),
        crash ? age * 5 * side : 0,
      ],
      s,
    )
  }
}
function getawayCop(at, turn, s) {
  const part = (off, size, color, shine = 0) => {
    const d = spin3(off, ...turn)
    box3([at[0] + d[0], at[1] + d[1], at[2] + d[2]], size, color, shine, turn)
  }
  const on = Math.sin(s * 9) > 0
  part([0, 0.65, 0], [1.9, 0.75, 4], '#2b4fb8')
  part([0, 0.7, 0], [1.96, 0.5, 1.6], '#ffffff')
  part([0, 1.25, -0.1], [1.6, 0.6, 1.9], '#20253d')
  part(
    [-0.42, 1.68, -0.1],
    [0.75, 0.3, 0.5],
    on ? '#ff3f5a' : '#7a2030',
    on ? 1 : 0,
  )
  part(
    [0.42, 1.68, -0.1],
    [0.75, 0.3, 0.5],
    on ? '#20407a' : '#3f8bff',
    on ? 0 : 1,
  )
}
function getawayStreet(run, s) {
  const z = getawayZ(s)
  const end = run.world.list.at(-1)
  const gap = [end.z + 1, end.z + getawayZ(end.at + 1.1) - end.z - 3]
  // A strip of street, cut where the bridge is out.
  const strip = (x, w, from, to, color, lift, shine = 0) => {
    for (const [a, b] of [
      [from, Math.min(to, gap[0])],
      [Math.max(from, gap[1]), to],
    ]) {
      if (b - a < 0.1) continue
      const mid = (a + b) / 2
      box3(
        [x, getawayHill(mid) + lift - 0.25, mid],
        [w, 0.5, (b - a) / Math.cos(getawayTilt)],
        color,
        shine,
        [0, getawayTilt, 0],
      )
    }
  }
  strip(0, 80, z - 20, z + 170, '#e5a878', -0.25)
  strip(0, 16, z - 20, z + 170, '#5a5468', 0)
  for (const side of [-1, 1])
    strip(side * 8.3, 0.7, z - 20, z + 170, '#f3e3cf', 0.25)
  for (let i = Math.floor((z - 8) / 7); i < z / 7 + 11; i++)
    for (const x of [-2.5, 2.5])
      strip(x, 0.22, i * 7, i * 7 + 2.6, '#d8cfe0', 0.03, 0.5)
  if (gap[0] - z < 160) {
    const y = getawayHill(gap[1]) - 5
    box3(
      [0, y, (gap[0] + gap[1]) / 2],
      [160, 0.4, gap[1] - gap[0] + 1],
      '#37a9d6',
      0.5,
    )
    for (let i = 0; i < 7; i++)
      box3(
        [Math.sin(i * 7) * 9, y + 0.25, gap[0] + 2 + i * 2.6],
        [4, 0.1, 0.4],
        '#c8f3ff',
        1,
      )
  }
  const paint = [
    '#ff8f70',
    '#ffd27a',
    '#8fd0b0',
    '#f7f0df',
    '#e77f9b',
    '#83b5dd',
  ]
  for (let i = Math.floor((z - 6) / 10); i < z / 10 + 11; i++)
    for (const side of [-1, 1]) {
      const at = i * 10
      if (at > gap[0] - 5 && at < gap[1] + 5) continue
      const n = Math.abs(Math.sin(i * 12.9 + side * 4.1) * 43758) % 1
      const tall = 7 + n * 7
      const y = getawayHill(at)
      const x = side * (14.2 + n * 1.5)
      box3(
        [x, y + tall / 2 - 1, at],
        [8, tall, 8.6],
        paint[Math.floor(n * 60 + i + 99) % 6],
        2,
      )
      box3([x, y + tall - 0.8, at], [8.8, 0.5, 9.3], '#a8503f')
      if (i % 3 === 0 && at > z + 2) {
        tube3([side * 8.6, y + 2.4, at], [0.16, 4.8, 0.16], getawayInk)
        ball3([side * 8.6, y + 5, at], [0.7, 0.7, 0.7], '#fff2b8', 1)
      }
    }
  ball3([18, getawayHill(z + 190) + 34, z + 200], [34, 34, 34], '#fff0b5', 1)
}
function getawayHazard(run, c, h, s) {
  const y = getawayHill(h.z)
  const hit = c.hits.find((hit) => hit.h === h)
  const age = hit ? s - hit.s : -1
  // The police car crosses the road at the same moment as the arrow flips.
  const from = h.at - h.swap - run.delay
  const cross = h.swap ? clamp((s - from + 0.1) / 0.45, 0, 1) : 1
  const side = h.swap ? h.side * (cross * 2 - 1) : h.side
  const safe = side < 0 ? -1 : 1
  const wreck = hit && hit.clear < 1
  // Things in the way fly off when the truck ploughs through.
  const fly = (x, k) => {
    if (!wreck || age < 0 || Math.abs(x - hit.x * getawayLane) > 3.4)
      return [x, 0, 0]
    return [
      x + (x - hit.x * getawayLane + 0.3) * age * 4,
      age * 13 - age * age * 14,
      age * (7 + k),
    ]
  }
  // Green carpets show the way through, from the last hazard to this one.
  const before = run.world.list[h.i - 1]?.z ?? 0
  const lanes = { duck: [], fork: [-1, 1], 0: [0] }[h.want] ?? [safe]
  for (const lane of lanes)
    for (let i = 0; i < 9; i++) {
      const z = h.z - 3 - i * 5
      if (z < getawayZ(s) - 6 || z < before + 4) continue
      const lit = (((Math.floor(s * 7) + i) % 3) + 3) % 3 === 0
      const rich = h.want === 'fork' && lane === h.side
      box3(
        [lane * (rich ? 5.1 : getawayLane), getawayHill(z) + 0.05, z],
        [rich ? 2.6 : 4.2, 0.08, 3.4],
        rich ? (lit ? '#fff3b0' : '#ffc02e') : lit ? '#c9ff9e' : '#3fe06a',
        0.95,
        [0, getawayTilt, 0],
      )
      // The beer hangs in the air until somebody takes it.
      if (rich && i < 4 && !(hit?.beer && age >= 0))
        tube3(
          [lane * 5.1, getawayHill(z) + 1.7 + Math.sin(s * 5 + i) * 0.25, z],
          [1.3, 1.5, 1.3],
          '#ffb52e',
          0.6,
          [s * 3, 0, 0.25],
        )
    }
  if (h.kind === 'fork') {
    // A fruit truck, parked nearer the tight lane.
    const [x, up, spin] = fly(h.side * 0.75, 1)
    const turn = [0, getawayTilt, spin]
    box3([x, y + 1.9 + up, h.z + 1], [3.5, 3.4, 4], '#8d3fa8', 0.2, turn)
    for (let k = -2; k < 3; k++)
      box3(
        [x + k * 0.7, y + 1.9 + up, h.z - 1.05],
        [0.36, 3.2, 0.1],
        k % 2 ? '#ffffff' : '#ffd21f',
        0.6,
        turn,
      )
  }
  if (wreck && !h.burst?.[c.team]) {
    h.burst = { ...h.burst, [c.team]: true }
    const colors = {
      stalls: ['#ff5f56', '#8df07f', '#ffb52e'],
      cows: ['#ffffff', getawayInk],
    }[h.kind] ?? ['#ffb52e', '#ffffff', '#ff5f56']
    burst3(run, [c.x * getawayLane, y + 2.5, h.z + 1], colors, 24, 13)
  }
  if (h.kind === 'stalls')
    for (const k of [0, 1, 2]) {
      const [x, up, spin] = fly(-side * (6.4 - k * 3.1), k)
      const at = [x, y + up, h.z]
      box3([at[0], at[1] + 0.7, at[2]], [2.8, 1.4, 1.8], '#a3663b', 0, [
        spin,
        0,
        spin,
      ])
      for (let j = 0; j < 4; j++) {
        box3(
          [at[0] - 1.05 + j * 0.7, at[1] + 3.1, at[2] - 0.2],
          [0.7, 0.25, 2.8],
          j % 2 ? '#ffffff' : '#e63950',
          0.3,
          [0, -0.25, spin],
        )
        ball3(
          [at[0] - 0.95 + j * 0.62, at[1] + 1.55, at[2] - 0.4],
          [0.7, 0.7, 0.7],
          ['#ff8a2a', '#7ddc5a', '#ff4d4d'][k],
          0.3,
        )
      }
      for (const e of [-1.2, 1.2])
        box3(
          [at[0] + e, at[1] + 1.6, at[2] - 0.8],
          [0.14, 3.2, 0.14],
          '#ffffff',
        )
    }
  if (h.kind === 'cows')
    for (const k of [0, 1, 2]) {
      const [x, up, spin] = fly(-side * (6.2 - k * 3), k)
      const at = [
        x,
        y + up + Math.abs(Math.sin(s * 5 + k)) * 0.12,
        h.z + (k % 2),
      ]
      const part = (off, size, color, shape = 'box') => {
        const d = spin3(off, 0, spin, spin)
        put3(
          shape,
          at.map((v, i) => v + d[i]),
          size,
          color,
          0.1,
          [0, spin, spin],
        )
      }
      part([0, 1.5, 0], [2.5, 1.35, 1.3], '#ffffff')
      part([0.5, 1.6, 0], [0.8, 1.2, 1.36], getawayInk)
      part([-0.75, 1.9, 0], [0.6, 0.7, 1.36], getawayInk)
      part([-1.45, 2.2, -0.1], [0.8, 0.85, 0.9], '#ffffff')
      part([-1.7, 2, -0.1], [0.5, 0.45, 0.95], '#ff9fb5')
      part([-1.4, 2.75, -0.1], [0.2, 0.3, 1.2], '#e8c88a')
      part([0.3, 0.8, 0], [0.7, 0.4, 0.7], '#ff9fb5', 'ball')
      for (const e of [-0.9, 0.9]) part([e, 0.45, 0], [0.35, 0.9, 1], '#ffffff')
    }
  if (h.kind === 'cops')
    for (const k of [0, 1]) {
      const [x, up, spin] = fly(-side * (5.7 - k * 4.1), k)
      const shake = cross === 0 && s > from - 0.6 ? Math.sin(s * 40) * 0.12 : 0
      getawayCop([x + shake, y + up, h.z + k * 0.8], [1.571 + spin, 0, spin], s)
    }
  if (h.kind === 'train' || h.kind === 'final') {
    // The way over is a ramp on the green side.
    const x = h.side * getawayLane
    box3([x, y + 0.55, h.z - 2.6], [4, 0.3, 6], '#ff8a2a', 0.3, [0, -0.16, 0])
    for (let k = 0; k < 3; k++)
      box3(
        [x, y + 0.42 + k * 0.32, h.z - 4.3 + k * 1.9],
        [3.4, 0.3, 0.7],
        '#ffffff',
        0.8,
        [0, -0.16, 0],
      )
    for (let k = 0; k < 4; k++) {
      const [bx, up, spin] = fly(-h.side * (6.4 - k * 2.5), k)
      box3(
        [bx, y + 1.1 + up, h.z - 0.5],
        [2.3, 1, 0.4],
        k % 2 ? '#ffffff' : '#e63950',
        0.4,
        [0, spin, spin],
      )
    }
  }
  if (h.kind === 'train') {
    const z = h.z + 8
    const slide = (s - h.at) * 9
    for (let k = -3; k < 4; k++) {
      const x = k * 7.4 + slide
      box3(
        [x, getawayHill(z) + 1.5, z],
        [6.9, 2.3, 2.6],
        ['#8d3fa8', '#2f9e8f', '#d9583b'][(k + 3) % 3],
        0.1,
      )
      box3([x, getawayHill(z) + 2.75, z], [7, 0.25, 2.8], '#f3e3cf')
      box3([x, getawayHill(z) + 1.8, z - 1.32], [5.4, 0.7, 0.1], '#fff2b8', 0.8)
    }
  }
  if (h.kind === 'squeeze')
    for (const e of [-1, 1]) {
      const [x, up, spin] = fly(e * 5.7, e)
      const turn = [0, getawayTilt, spin]
      box3([x, y + 2.3 + up, h.z + 2], [4.6, 3.6, 7], '#3aa0c9', 0.1, turn)
      box3([x, y + 2.3 + up, h.z - 1.55], [4.2, 3.2, 0.1], '#ffffff', 0.2, turn)
      for (let k = -1; k < 2; k++)
        box3(
          [x + k * 1.3, y + 2.3 + up, h.z - 1.65],
          [0.6, 3.2, 0.1],
          '#e63950',
          0.4,
          turn,
        )
    }
  if (h.kind === 'bridge' || h.kind === 'pants') {
    for (const e of [-1, 1]) box3([e * 7.6, y + 3, h.z], [1, 7, 1], '#8a5a44')
    if (h.kind === 'bridge') {
      for (let k = -4; k < 5; k++)
        box3(
          [k * 1.66, y + 4.7, h.z],
          [1.66, 1.1, 1.2],
          k % 2 ? getawayInk : '#ffd21f',
          0.6,
        )
    } else {
      // Somebody's washing day.
      box3([0, y + 5.6, h.z], [15, 0.12, 0.12], '#ffffff')
      const sway = Math.sin(s * 5) * 0.12
      for (const [x, color] of [
        [-4.6, '#ff7eb6'],
        [0, '#ffffff'],
        [4.6, '#8fd3ff'],
      ]) {
        box3([x, y + 5.1, h.z], [3.4, 0.9, 0.25], color, 0.5, [0, sway, 0])
        for (const e of [-1, 1])
          box3([x + e, y + 4.45, h.z + sway], [1.4, 0.8, 0.25], color, 0.5, [
            0,
            sway,
            0,
          ])
        for (const e of [-1, 0, 1])
          ball3(
            [x + e * 0.95, y + 5.05, h.z - 0.12],
            [0.45, 0.45, 0.2],
            '#ff4d6d',
            0.6,
          )
      }
    }
  }
}
// The big arrow. It is the only thing you have to look at.
function getawayHud(pen, run, c, frame, looks, spot, me) {
  const cue = getawayCue(run, run.t)
  const small = frame.h < 300
  const middle = 180
  const top = frame.y + (small ? 56 : 84)
  if (cue && run.done == null && run.t < run.secs) {
    const id = cue.h.i + (cue.swapped ? 50 : 0)
    c.cueAt = c.cue === id ? c.cueAt : run.clock
    c.cue = id
    const age = run.clock - c.cueAt
    const right = me && getawayRight(cue.want, me.x, me.y)
    const pop = 1 + Math.max(0, 0.22 - age) * 2
    const { want } = cue
    // The first two hazards teach the arrow. Then you read the road, and it
    // only comes back for somebody who is about to get it wrong.
    const late = me && !right && run.t > cue.h.at - 0.95
    const arrow = cue.h.i < 2 || late
    pen.save()
    pen.translate(middle, top)
    pen.scale(pop * (small ? 0.62 : 1), pop * (small ? 0.62 : 1))
    const nudge = right ? 0 : Math.sin(run.clock * 9) * 6
    const draw = (turn, x) => {
      pen.save()
      pen.translate(x, 0)
      pen.rotate(turn)
      pen.translate(nudge, 0)
      pen.beginPath()
      for (const [x, y] of [
        [-46, -15],
        [2, -15],
        [2, -38],
        [50, 0],
        [2, 38],
        [2, 15],
        [-46, 15],
      ])
        pen.lineTo(x, y)
      pen.closePath()
      pen.lineJoin = 'round'
      pen.lineWidth = 11
      pen.strokeStyle = '#100f1a'
      pen.stroke()
      pen.fillStyle = right
        ? '#6dff7a'
        : cue.swapped && age < 0.6
          ? '#ff6b5e'
          : '#ffe04d'
      pen.fill()
      pen.restore()
    }
    if (!arrow) {
      // Nothing to point at.
    } else if (want === 'fork') {
      draw(Math.PI, -56)
      draw(0, 56)
    } else if (want === 0) {
      draw(0, -56)
      draw(Math.PI, 56)
    } else draw(want === 'duck' ? Math.PI / 2 : want > 0 ? 0 : Math.PI, 0)
    pen.restore()
    // The arrow says left and right by itself.
    const word =
      want === 'duck'
        ? 'DUCK!'
        : want === 0
          ? 'LET GO!'
          : want === 'fork'
            ? 'PICK A SIDE!'
            : cue.swapped
              ? 'OTHER WAY!'
              : ''
    const busy = c.hits.length && run.s - c.hits.at(-1).s < 1
    if (word && !(busy && !cue.swapped))
      arcadeText(
        pen,
        word,
        middle,
        top + (arrow ? (small ? 42 : 66) : 6),
        (small ? 22 : arrow ? 28 : 40) * pop,
        right ? '#8df07f' : '#fff',
      )
  }
  const hit = c.hits.at(-1)
  const s = run.s
  if (!hit || s - hit.s > 1 || run.done != null) return
  const age = s - hit.s
  const { clear, h, wrong } = hit
  const good = { duck: 'CLEAR!', train: 'CHOO LATER!', final: 'MADE IT!' }
  const bad = {
    stalls: 'FRUIT SALAD!',
    cows: 'HOLY COW!',
    cops: 'BUSTED!',
    train: 'TRAINWRECK!',
    squeeze: 'TOO WIDE!',
    final: 'SPLASH!',
    bridge: 'BONK!',
    pants: 'PANTS!',
    fork: wrong.length ? 'JUICED!' : 'PICK ONE!',
  }
  const text = hit.beer
    ? 'FREE BEER!'
    : clear > 0.99
      ? (good[h.kind] ?? (h.want === 'duck' ? 'CLEAR!' : 'SMOOTH!'))
      : clear > 0 && h.want !== 'duck'
        ? 'SCRAPED IT'
        : bad[h.kind]
  const y = frame.y + (small ? 180 : 156) - age * 10
  arcadeText(
    pen,
    text,
    middle,
    y,
    (small ? 26 : 36) + Math.max(0, 0.14 - age) * 160,
    clear > 0.99 ? '#8df07f' : clear ? '#ffd068' : '#ff7a6b',
  )
  // Name the loose cannons. A mole will blame the arrow, like everyone else.
  if (clear > 0.99 || !wrong.length) return
  const names = wrong.map((j) =>
    j === run.focus ? 'YOU' : looks[j].name.toUpperCase(),
  )
  const who = names.length > 2 ? 'EVERYBODY' : names.join(' & ')
  arcadeText(
    pen,
    who + (h.want === 'duck' ? ' FORGOT TO DUCK' : ' PANICKED'),
    middle,
    y + (small ? 18 : 24),
    small ? 15 : 18,
    '#fff',
  )
}
