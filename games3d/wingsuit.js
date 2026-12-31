// Wingsuit. Everyone flies at the same speed, so only x and y are free.
const windSpeed = 27
arcade.push({
  name: 'Wingsuit',
  how: 'Fly through gold rings. Dodge striped beams. Get everyone through for a bonus.',
  button: 'Drag anywhere to steer',
  did: 'rings threaded',
  roast: 'missed the hole every time.',
  three: true,
  stick: 'all',
  unit: 100,
  make(random, secs) {
    const list = [],
      beams = []
    let x = 0,
      y = 0
    for (let at = 2.6, i = 0; at < secs - 0.6; i++) {
      const turn = random() * 6.3,
        far = between(random, 3.5, 6.6)
      x = clamp(x + Math.cos(turn) * far, -7.5, 7.5)
      y = clamp(y + Math.sin(turn) * far * 0.75, -4.6, 5)
      list.push({ at, i, x, y, size: 3.15 - 0.7 * (at / secs) })
      const pause = 1.55 - 0.3 * (at / secs)
      if (i > 2 && at + pause < secs - 0.6 && random() < 0.5)
        beams.push({
          at: at + pause / 2,
          flat: random() < 0.5,
          x: 0,
          y: 0,
          i: beams.length,
        })
      at += pause
    }
    // Each beam crosses the straight line between its two rings.
    for (const beam of beams) {
      const b = list.find((ring) => ring.at > beam.at)
      const a = b && list[b.i - 1]
      beam.x = a ? (a.x + b.x) / 2 : 0
      beam.y = a ? (a.y + b.y) / 2 : 0
    }
    return { list, beams }
  },
  init(p, run) {
    p.x = (p.idx - (p.size - 1) / 2) * 1.6
    p.y = 0
    p.vx = p.vy = 0
    p.of = run.world.list.length
    p.beam = 0
  },
  step(p, run, dt, input) {
    const free = p.state !== 1
    const grip = Math.min(1, 8 * dt)
    p.vx += ((free ? (input.mx ?? 0) : 0) * 12.5 - p.vx) * grip
    p.vy += ((free ? (input.mz ?? 0) : -0.3) * 11 - p.vy) * grip
    p.x = clamp(p.x + p.vx * dt, -10, 10)
    p.y = clamp(p.y + p.vy * dt, -6.5, 7)
    const ring = run.world.list[p.next]
    if (ring && run.t >= ring.at) {
      if (Math.hypot(p.x - ring.x, p.y - ring.y) < ring.size - 0.15)
        good(p, ring.i)
      else p.streak = 0
      p.next++
    }
    const beam = run.world.beams[p.beam]
    if (beam && run.t >= beam.at) {
      p.beam++
      const off = beam.flat ? Math.abs(p.y - beam.y) : Math.abs(p.x - beam.x)
      if (off < 1.05) hurt(p, run, 0.7)
    }
  },
  guest(p, run) {
    const ring = run.world.list[p.next]
    if (!ring) return {}
    const right = guestNails(p, ring.i)
    let x = right ? ring.x + (p.idx - (p.size - 1) / 2) * 0.7 : -ring.x || 6,
      y = right ? ring.y : -ring.y
    const beam = run.world.beams[p.beam]
    if (beam && beam.at < ring.at && right) {
      // Go round it on the nearer side first.
      if (beam.flat) y = beam.y + (p.y > beam.y ? 1.7 : -1.7)
      else x = beam.x + (p.x > beam.x ? 1.7 : -1.7)
    }
    return {
      mx: clamp((x - p.x) * 0.9 - p.vx * 0.05, -1, 1),
      mz: clamp((y - p.y) * 0.9 - p.vy * 0.05, -1, 1),
    }
  },
  crew: (c, run) => crewClears(c, run, run.world.list, 0.3),
  result: crewShare,
  view(p, run, t) {
    const z = t * windSpeed
    return [
      [p.x * 0.8, p.y * 0.8 + 1.5, z - 7.5],
      [p.x * 0.9, p.y * 0.88 + 0.2, z + 10],
    ]
  },
  sky: '#7cc4e8',
  reach: 150,
  scene(run, team, t, eye) {
    const z = t * windSpeed
    city3(z, -52, 21, ['#5f7fa8', '#7d90b8', '#54719c', '#8f86b5'])
    box3([0, -52, z + 60], [220, 1, 260], '#4d6480')
    for (let i = Math.floor(z / 30); i < z / 30 + 6; i++) {
      const side = i % 2 ? 1 : -1
      for (const [dx, dy, size] of [
        [0, 0, 5],
        [3, 0.6, 4],
        [-3, -0.3, 3.6],
      ])
        ball3(
          [side * (13 + (i % 3) * 2) + dx, 8 + (i % 4) * 2 + dy, i * 30],
          [size * 1.4, size * 0.7, size],
          '#ffffff',
          0.5,
        )
    }
    const c = run.crews[team]
    for (const ring of run.world.list) {
      const far = (ring.at - t) * windSpeed
      if (far < -8 || far > 125) continue
      const next = ring.at > t && ring.at - t < 1.7
      const color =
        far < 0 && c.next > ring.i
          ? c.clean
            ? '#8df07f'
            : '#ff5f56'
          : next
            ? '#ffe04d'
            : '#ff9d3c'
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * 6.2832
        box3(
          [
            ring.x + Math.cos(a) * ring.size,
            ring.y + Math.sin(a) * ring.size,
            ring.at * windSpeed,
          ],
          [0.34, ring.size * 0.34, 0.5],
          color,
          next ? 1 : 0.6,
          [0, 0, a],
        )
      }
    }
    for (const beam of run.world.beams) {
      const far = (beam.at - t) * windSpeed
      if (far < -8 || far > 100) continue
      const size = beam.flat ? [44, 1.1, 1.1] : [1.1, 60, 1.1]
      box3(
        [beam.flat ? 0 : beam.x, beam.flat ? beam.y : -4, beam.at * windSpeed],
        size,
        '#e0374f',
        0.35,
      )
      for (let k = -4; k < 5; k++) {
        const at = beam.flat
          ? [k * 4.5, beam.y, beam.at * windSpeed]
          : [beam.x, k * 4.5, beam.at * windSpeed]
        box3(
          at,
          beam.flat ? [1.6, 1.16, 1.16] : [1.16, 1.6, 1.16],
          '#ffffff',
          0.35,
        )
      }
    }
    // Streaks of air, so the speed shows.
    for (let i = 0; i < 26; i++) {
      const x = Math.sin(i * 91.7) * 12,
        y = Math.cos(i * 47.3) * 8
      const depth = (((i * 17.3 - t * 55) % 60) + 60) % 60
      box3([x, y, z + depth - 5], [0.03, 0.03, 2.4], '#ffffff', 1)
    }
  },
  hud(pen, run, c, frame, looks, spot, me) {
    if (!me || run.done != null) return
    const target = run.world.list[me.next]
    if (!target) return
    const at = spot([target.x, target.y, target.at * windSpeed])
    if (!at || guide3(pen, at, '#ffe04d')) return
    const aligned =
      Math.hypot(me.x - target.x, me.y - target.y) < target.size - 0.15
    pen.lineWidth = 2
    pen.strokeStyle = '#14243a'
    pen.fillStyle = aligned ? '#93ffbd' : '#ffe04d'
    circleAt(pen, at[0], at[1], aligned ? 5 : 3.5)
    pen.stroke()
  },
  body(run, p, look, x, y, z, t) {
    const lean = clamp((x - (p.wasX ?? x)) * -5, -0.8, 0.8)
    p.wasX = x
    p.lean = (p.lean ?? 0) * 0.85 + lean * 0.15
    const roll = p.state === 1 && !calmArcade() ? run.clock * 12 : p.lean
    hero3(run, p, look, [x, y - 0.2, t * windSpeed - 0.6], 0, 1.35, roll, 'fly')
    return [x, y + 0.8, t * windSpeed]
  },
})
