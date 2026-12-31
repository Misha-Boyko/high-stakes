// Live crew races. Every phone builds the same course from a
// shared seed and starts it at the same moment.
//
// Your own character reacts at once. Teammates are replayed from the trail
// their phone shares, a beat behind. Whatever a crew moves together (a car, a
// gate, a rope) is worked out at that later moment from everybody's trail, so
// all phones agree on it. It simply feels heavy.
const arcadeW = 360,
  arcadeH = 420,
  frameH = 250,
  crewPanelY = 168,
  floorY = 210,
  tickRate = 1 / 60,
  ghostDelay = 0.6
const crewColors = ['#ffd068', '#8fd3ff']
function arcadeRandom(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}
const clamp = (n, low, high) => Math.max(low, Math.min(high, n))
const between = (random, low, high) => low + random() * (high - low)
const laneX = (p) =>
  180 + (p.idx - (p.size - 1) / 2) * Math.min(84, 300 / p.size)
// A guest decides once per obstacle whether they will get it right.
function guestNails(p, i) {
  p.plan[i] ??= p.random() < 0.3 + p.skill * 0.7
  return p.plan[i]
}
// States every game shares: 0 fine, 1 hurt, 2 finished, 3 working.
function hurt(p, run, seconds) {
  p.streak = 0
  p.state = 1
  p.until = run.t + seconds
  if (!p.me) return
  buzz(60)
  tone(130, 0.2, 0.06)
  run.shake = 1
}
function good(p, i) {
  p.n++
  if (i != null) p.mask |= 1 << i
  p.kick = 1
  p.streak = (p.streak ?? 0) + 1
  p.pop =
    p.streak < 3 ? 'NICE' : (p.streak > 6 ? 'ON FIRE ' : '') + '×' + p.streak
  p.popAt = 0
  // A streak climbs a scale, so you can hear it build.
  const notes = [523, 587, 659, 784, 880, 1047]
  if (p.me) tone(notes[Math.min(p.streak - 1, 5)], 0.08, 0.035)
}
const hitBit = (m, i) => (m.at.mask >> i) & 1
// Drag games: walk toward the finger.
function arcadeFollow(p, dt, input, speed, low, high) {
  if (input.x == null) return
  const reach = speed * dt
  p.x = clamp(p.x + clamp(input.x - p.x, -reach, reach), low, high)
}
// Timing games: tap when your next cue lands. Mashing makes you fumble.
function tapCue(p, run, input, cues, window) {
  while (p.next < cues.length && run.t > cues[p.next].at + window) {
    if (!p.judged) p.streak = 0
    p.judged = false
    p.next++
  }
  if (!input.taps) return
  // Even the fastest two notes are 480 ms apart. Ignore bounce and
  // repeated drumming until the player leaves a short gap between taps.
  const rapid = run.t - (p.lastTap ?? -1) < 0.26
  p.lastTap = run.t
  if (rapid || p.state === 1) return
  const cue = cues[p.next]
  const off = cue ? Math.abs(run.t - cue.at) : 9
  if (off <= window) {
    if (p.judged) return
    p.judged = true
    good(p, cue.i)
  } else {
    // On the safe, tapping somebody else's note spoils the next beat.
    // A near miss outside the timing window has a shorter recovery.
    const wrongLane =
      run.game.mine &&
      run.world.list.some(
        (note) =>
          !run.game.mine(note, p) && Math.abs(note.at - run.t) <= window,
      )
    hurt(p, run, wrongLane ? 0.62 : 0.4)
  }
}
function guestTap(p, run, cues) {
  const cue = cues[p.next]
  if (!cue || p.judged || !guestNails(p, cue.i)) return {}
  p.aim ??= {}
  p.aim[cue.i] ??= (p.random() - 0.5) * 0.12
  return { taps: run.t >= cue.at + p.aim[cue.i] ? 1 : 0 }
}
// Everyone has to get through. One stumble costs the crew a big share.
function crewClears(c, run, list, slack) {
  const next = list[c.next]
  if (!next || run.s < next.at + slack) return
  const share = c.members.reduce(
    (sum, m) => sum + m.share * hitBit(m, c.next),
    0,
  )
  const all = share > 0.999
  c.sum += all ? 1 : share * 0.6
  c.note = all ? 'ALL CLEAR' : 'TRIPPED UP'
  c.noteAt = run.s
  c.clean = all
  c.next++
}
const crewShare = (c, run) => (100 * c.sum) / run.world.list.length

const arcade = [
  {
    name: 'Tug of War',
    how: 'Tap when the gold ring meets the green one. Pull together!',
    button: 'TAP on green',
    did: 'beats hit',
    roast: 'went off too early.',
    whole: true,
    make(random, secs) {
      const list = []
      for (let at = 1.6; at < secs - 0.7;) {
        list.push({ at, i: list.length })
        const pace = 0.95 - 0.3 * (at / secs)
        at += random() < 0.18 && list.length > 4 ? pace * 1.6 : pace
      }
      return { list }
    },
    init(p, run) {
      p.of = run.world.list.length
    },
    step(p, run, dt, input) {
      tapCue(p, run, input, run.world.list, 0.18)
    },
    guest: (p, run) => guestTap(p, run, run.world.list),
    crew(c, run) {
      const beat = run.world.list[c.next]
      if (!beat || run.s < beat.at + 0.3) return
      c.power = c.members.reduce((s, m) => s + m.share * hitBit(m, c.next), 0)
      c.sum += c.power
      c.clean = c.power > 0.999
      c.note = c.clean ? 'HEAVE!' : ''
      c.noteAt = run.s
      c.next++
      const [a, b] = run.crews
      if (a.next === b.next)
        run.rope = clamp((run.rope ?? 0) + (b.power - a.power) * 0.22, -1, 1)
    },
    result(c, run) {
      const lead = (run.rope ?? 0) * (c.team ? 1 : -1)
      return 70 * (c.sum / run.world.list.length) + 15 + 15 * lead
    },
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, arcadeH, 335, scenes.arena)
      // The crowd bounces on the beat.
      for (let i = 0; i < 26; i++) {
        const hop = Math.abs(Math.sin(t * 5 + i * 1.7)) * 7
        pen.fillStyle = ['#8c5a86', '#6d4c86', '#a06a72'][i % 3]
        circleAt(pen, 8 + i * 14, 268 + (i % 2) * 12 - hop, 9)
      }
      pen.fillStyle = '#5b3a22'
      pen.beginPath()
      pen.ellipse(180, 352, 46, 13, 0, 0, 7)
      pen.fill()
      run.pull = (run.pull ?? 0) + ((run.rope ?? 0) - (run.pull ?? 0)) * 0.08
      const beat = run.world.list.find((b) => b.at > t - 0.18)
      const left = beat ? beat.at - t : 9
      const hot = Math.abs(left) <= 0.18
      pen.lineWidth = 7
      pen.strokeStyle = hot ? '#8df07f' : '#ffffff40'
      pen.beginPath()
      pen.arc(180, 150, 54, 0, 7)
      pen.stroke()
      if (left < 1.2) {
        pen.lineWidth = 5
        pen.strokeStyle = '#ffd068'
        pen.beginPath()
        pen.arc(180, 150, 54 + Math.max(0, left) * 75, 0, 7)
        pen.stroke()
      }
      arcadeText(
        pen,
        hot ? 'PULL!' : beat ? 'READY' : '',
        180,
        160,
        30,
        hot ? '#8df07f' : '#c1bbd0',
      )
      // Both sides pull on one rope. Match their scores to the side
      // they're standing on, regardless of which phone is watching.
      const mine = run.players[run.focus]?.team
      for (const team of [0, 1]) {
        const x = team ? 311 : 49
        const label =
          mine == null
            ? team
              ? 'RIGHT'
              : 'LEFT'
            : mine === team
              ? 'US'
              : 'RIVALS'
        arcadeText(pen, label, x, 30, 17, crewColors[team])
        arcadeText(pen, arcadeCrew(run, team) + '%', x, 60, 28, '#fff2d9', 75)
      }
      const x = 180 + run.pull * 40
      pen.fillStyle = '#ffffff30'
      pen.fillRect(178, 285, 4, 60)
      pen.fillStyle = '#c79a5b'
      pen.fillRect(8, 316, 344, 6)
      pen.fillStyle = '#ff5f56'
      roundBox(pen, x - 7, 307, 14, 30, 3)
    },
    place(p, run) {
      const side = p.team ? 1 : -1
      const lean = (p.kick ?? 0) * 9 * side
      return [
        180 + (run.pull ?? 0) * 40 + side * (31 + p.idx * 27) + lean,
        338 + (p.idx % 2) * 7,
      ]
    },
  },
  {
    name: 'Getaway Car',
    how: 'Drag left or right. Your crew shares the steering.',
    button: 'DRAG to steer together',
    did: 'gaps called right',
    roast: 'drove like they were already three deep.',
    late: true,
    travel: 2.6,
    make(random, secs) {
      const list = []
      let gap = 180
      for (let at = 3; at < secs; at += 1.75 - 0.75 * (at / secs)) {
        gap = clamp(
          gap + between(random, 70, 165) * (random() < 0.5 ? -1 : 1),
          72,
          288,
        )
        list.push({ at, gap, half: 58 - 15 * (at / secs) })
      }
      return { list }
    },
    init(p, run) {
      p.x = 180
      p.of = run.world.list.length
    },
    step: (p, run, dt, input) => arcadeFollow(p, dt, input, 620, 20, 340),
    guest(p, run) {
      const i = run.world.list.findIndex((row) => row.at > run.t - 0.3)
      const row = run.world.list[i]
      if (!row) return {}
      const right = guestNails(p, i)
      return { x: right ? row.gap + (p.idx - 1) * 9 : 360 - row.gap }
    },
    setup: (c) => (c.x = 180),
    crew(c, run, dt) {
      const aim = c.members.reduce((sum, m) => sum + m.share * m.at.x, 0)
      c.x += (aim - c.x) * Math.min(1, 7 * dt)
      const row = run.world.list[c.next]
      if (!row || run.s < row.at) return
      const through = Math.abs(c.x - row.gap) < row.half - 13
      c.sum += +through
      for (const m of c.members)
        if (Math.abs(m.at.x - row.gap) < row.half) m.p.did++
      c.note = through ? 'CLEAN' : 'CRASH!'
      c.clean = through
      c.noteAt = run.s
      c.next++
    },
    result: crewShare,
    draw(pen, run, c, t) {
      pen.fillStyle = '#2a2c38'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#ffffff30'
      for (let i = -1; i < 6; i++)
        for (const x of [118, 238])
          pen.fillRect(x, i * 56 + ((t * 74) % 56), 5, 28)
      for (const { at, gap, half } of run.world.list) {
        const y = 158 - ((at - t) / this.travel) * 190
        if (y < -40 || y > frameH + 30) continue
        if (at === run.world.list[c.next]?.at) {
          pen.fillStyle = '#8df07f35'
          roundBox(pen, gap - half, y - 12, half * 2, 25, 7)
          pen.strokeStyle = '#b8ff9c'
          pen.lineWidth = 4
          pen.beginPath()
          pen.moveTo(gap - 10, y + 4)
          pen.lineTo(gap, y - 4)
          pen.lineTo(gap + 10, y + 4)
          pen.stroke()
        }
        for (const [from, to] of [
          [-8, gap - half],
          [gap + half, arcadeW + 8],
        ]) {
          pen.fillStyle = '#c33d54'
          roundBox(pen, from, y - 12, to - from, 25, 8)
          pen.fillStyle = '#ffd068'
          for (let x = from + 8; x < to - 8; x += 34)
            pen.fillRect(x, y - 3, 14, 6)
        }
      }
      const siren = Math.sin(t * 9) > 0
      for (const side of [0, 1]) {
        const light = pen.createRadialGradient(
          side * 360,
          260,
          0,
          side * 360,
          260,
          150,
        )
        light.addColorStop(0, siren === !!side ? '#ff3f5aa0' : '#3f7bffa0')
        light.addColorStop(1, '#0000')
        pen.fillStyle = light
        pen.fillRect(side * 180, 110, 180, 140)
      }
      const hit = c.noteAt > t - 0.5 && !c.clean
      pen.save()
      pen.translate(c.x, 158)
      if (hit) pen.rotate(Math.sin(t * 50) * 0.12)
      pen.fillStyle = '#100f1a'
      roundBox(pen, -17, -25, 34, 52, 8)
      pen.fillStyle = crewColors[c.team]
      roundBox(pen, -14, -23, 28, 48, 7)
      pen.fillStyle = '#23304a'
      roundBox(pen, -10, -10, 20, 11, 3)
      pen.fillStyle = '#fff6c9'
      pen.fillRect(-12, -24, 7, 4)
      pen.fillRect(5, -24, 7, 4)
      pen.fillStyle = '#ff5f56'
      pen.fillRect(-12, 21, 7, 4)
      pen.fillRect(5, 21, 7, 4)
      pen.restore()
      pen.strokeStyle = '#ffffff38'
      pen.lineWidth = 2
      for (const m of c.members) {
        pen.beginPath()
        pen.moveTo(m.p.x, 214)
        pen.lineTo(c.x, 184)
        pen.stroke()
      }
    },
    place: (p) => [p.x, 246],
  },
  {
    name: 'Hold the Gate',
    how: 'Take turns holding. Release to refill. After a slip, lift and press again.',
    button: 'HOLD. Rest in turns',
    did: '% of a fair share',
    roast: 'couldn’t keep it up.',
    make: () => ({ list: [] }),
    init(p) {
      p.x = laneX(p)
      p.grip = 1
      p.held = 0
      p.of = 100
    },
    step(p, run, dt, input) {
      if (!input.down || input.taps) p.slipped = false
      if (p.state === 1) p.grip = Math.min(1, p.grip + dt / 3)
      else if (input.down && !p.slipped) {
        p.state = 3
        p.held += dt
        p.grip -= dt / 3.6
        if (p.grip <= 0) {
          p.grip = 0
          p.slipped = true
          hurt(p, run, 1.7)
        }
      } else {
        p.state = 0
        p.grip = Math.min(1, p.grip + dt / 2.2)
      }
      p.y = p.grip * 100
      p.did = clamp(Math.round((100 * p.held) / (run.secs * 0.55)), 0, 100)
    },
    guest(p, run) {
      // Guests rest before they slip. A bad one just lets go.
      if (!guestNails(p, Math.floor(run.t / 4))) return {}
      if (p.grip < 0.12) p.resting = true
      if (p.grip > 0.92 - p.idx * 0.1) p.resting = false
      return { down: !p.resting && run.t > p.idx * 0.5 }
    },
    setup(c) {
      c.lift = 0
      c.open = 0
    },
    crew(c, run, dt) {
      c.force = c.members.reduce((s, m) => s + m.share * +(m.at.state === 3), 0)
      const strong = c.force >= 0.5
      c.lift = clamp(c.lift + (c.force - 0.45) * 1.3 * dt, 0, 1)
      if (c.lift > 0.3) c.open += c.lift * dt
      c.clean = strong
      if (strong !== c.was) c.noteAt = run.s
      c.note = strong ? '' : 'HOLD IT!'
      c.was = strong
    },
    result: (c, run) => (100 * c.open) / (run.secs * 0.75),
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, frameH, floorY, scenes.bank)
      pen.fillStyle = '#0c0b14'
      pen.fillRect(40, 40, 280, 116)
      if (c.lift > 0.3)
        for (let i = 0; i < 4; i++) {
          const x = 40 + ((t * 80 + i * 74) % 280)
          pen.fillStyle = '#69c96f'
          roundBox(pen, Math.min(x, 292), 134, 26, 17, 3)
          arcadeText(pen, '$', Math.min(x, 292) + 13, 148, 14, '#eaffdf')
        }
      const y = 156 - c.lift * 88
      pen.fillStyle = '#8d97ad'
      for (let x = 46; x < 318; x += 22) pen.fillRect(x, 40, 9, y - 40)
      pen.fillStyle = c.force >= 0.5 ? '#8df07f' : '#ff7a6b'
      roundBox(pen, 38, y - 6, 284, 12, 5)
      for (const m of c.members) {
        const { p } = m
        const grip = p.y / 100
        pen.fillStyle = '#0008'
        roundBox(pen, p.x - 20, 234, 40, 9, 4)
        pen.fillStyle =
          grip > 0.45 ? '#8df07f' : grip > 0.2 ? '#ffd068' : '#ff5f56'
        roundBox(pen, p.x - 20, 234, Math.max(4, 40 * grip), 9, 4)
        if (p.me && p.slipped)
          arcadeText(pen, 'RELEASE', clamp(p.x, 48, 312), 161, 18, '#ffcc7d')
        else if (p.me && (grip < 0.28 || p.state === 1))
          arcadeText(pen, 'REST', p.x, 161, 18, '#ffcc7d')
        if (p.state !== 3) continue
        pen.strokeStyle = crewColors[c.team]
        pen.lineWidth = 4
        pen.beginPath()
        pen.moveTo(p.x, 190)
        pen.lineTo(p.x, y + 5)
        pen.stroke()
      }
    },
    place: (p) => [p.x, 226],
  },
  {
    name: 'Pressure Plates',
    how: 'Tap a lit plate. Stay until the bar runs out. One person per plate.',
    button: 'TAP a free plate',
    did: 'plates covered',
    roast: 'couldn’t find the spot.',
    spot: (cell) => [40 + (cell % 6) * 56, 66 + Math.floor(cell / 6) * 58],
    make(random, secs) {
      const list = []
      for (let at = 0.9, i = 0; ; i++) {
        const drop = at + 2.7 - Math.min(i, 6) * 0.2
        if (drop > secs - 0.2) break
        const cells = Array.from({ length: 18 }, (_, c) => [random(), c])
          .sort((a, b) => a[0] - b[0])
          .map((c) => c[1])
        list.push({ at, drop, cells })
        at = drop + 0.75
      }
      return { list }
    },
    init(p, run) {
      p.x = laneX(p)
      p.y = 150
      p.of = run.world.list.length
    },
    step(p, run, dt, input) {
      if (input.x == null) return
      // Snap a touch anywhere on a tile to its center. The thumb can
      // lift right away without leaving the runner just outside the plate.
      const col = clamp(Math.round((input.x - 40) / 56), 0, 5)
      const row = clamp(Math.round((input.y - 66) / 58), 0, 2)
      const [x, y] = this.spot(row * 6 + col)
      const dx = x - p.x,
        dy = y - p.y,
        far = Math.hypot(dx, dy),
        reach = Math.min(far, 330 * dt)
      if (far < 1) return
      p.x = clamp(p.x + (dx / far) * reach, 14, 346)
      p.y = clamp(p.y + (dy / far) * reach, 40, 208)
    },
    guest(p, run) {
      const i = run.world.list.findIndex((w) => w.drop > run.t)
      const wave = run.world.list[i]
      if (!wave || run.t < wave.at + 0.3) return {}
      // A guest who blows it wanders over late, onto a teammate's plate.
      const right = guestNails(p, i)
      if (!right && run.t < wave.at + 0.9) return {}
      const plate = right ? p.idx : (p.idx + 1) % p.size
      const [x, y] = this.spot(wave.cells[plate])
      return { x, y }
    },
    crew(c, run) {
      const wave = run.world.list[c.next]
      if (!wave) return
      const plates = wave.cells.slice(0, c.members.length)
      const on = (m, cell) => {
        const [x, y] = this.spot(cell)
        return Math.abs(m.at.x - x) < 28 && Math.abs(m.at.y - y) < 29
      }
      for (const m of c.members) {
        const cell = plates.find((cell) => on(m, cell))
        if (cell !== m.cell) m.since = run.s
        m.cell = cell
      }
      if (run.s < wave.drop) return
      const covered = plates.map((cell) => c.members.some((m) => on(m, cell)))
      // Whoever stood there first gets the credit. Crowding in earns nothing.
      for (const cell of plates) {
        const there = c.members.filter((m) => on(m, cell))
        there.sort((a, b) => a.since - b.since)
        if (there.length) there[0].p.did++
      }
      const all = covered.every(Boolean)
      c.sum += all ? 1 : (0.6 * covered.filter(Boolean).length) / covered.length
      c.covered = covered
      c.clean = all
      c.note = all ? 'UNLOCKED' : 'ALARM!'
      c.noteAt = run.s
      c.next++
    },
    result: crewShare,
    draw(pen, run, c, t) {
      pen.fillStyle = '#241f38'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#322b4c'
      for (let cell = 0; cell < 18; cell++) {
        const [x, y] = this.spot(cell)
        roundBox(pen, x - 26, y - 27, 52, 54, 8)
      }
      const wave = run.world.list.find((w) => t < w.drop + 0.55)
      if (!wave || t < wave.at) return
      wave.cells.slice(0, c.members.length).forEach((cell) => {
        const [x, y] = this.spot(cell)
        const count = c.members.filter(
          ({ p }) => Math.abs(p.x - x) < 28 && Math.abs(p.y - y) < 29,
        ).length
        pen.fillStyle =
          count === 0 ? '#ffb13d' : count === 1 ? '#5fd068' : '#ff6861'
        roundBox(pen, x - 24, y - 25, 48, 50, 8)
        if (!count) arcadeText(pen, '!', x, y + 10, 30, '#fff')
      })
      pen.fillStyle = '#ffd068'
      const left = clamp((wave.drop - t) / (wave.drop - wave.at), 0, 1)
      pen.fillRect(12, 29, 336 * left, 5)
    },
    place: (p) => [p.x, p.y + 14],
  },
  {
    name: 'Bag Relay',
    how: 'Tap as each bag lands in your ring to pass it on.',
    button: 'TAP to catch and throw',
    did: 'bags passed on',
    roast: 'fumbled the sack.',
    hop: 1.1,
    make(random, secs) {
      const list = []
      for (
        let at = 1;
        at < secs - 5;
        at += between(random, 1.15, 1.9) - 0.4 * (at / secs)
      )
        list.push({ at, i: list.length })
      return { list }
    },
    init(p, run) {
      p.x = this.stand(p.idx, p.size)
      p.cues = run.world.list.map(({ at, i }) => ({
        at: at + this.hop * (p.idx + 1),
        i,
      }))
      p.of = p.cues.length
    },
    stand: (idx, size) => 62 + ((idx + 0.5) * 236) / size,
    step(p, run, dt, input) {
      // Nothing to catch when a teammate has already dropped it.
      const cue = p.cues[p.next]
      const lost = cue && run.crews[p.team].lost?.[cue.i]
      if (lost != null && lost < p.idx && !p.judged) {
        p.judged = true
        p.of--
      }
      tapCue(p, run, input, p.cues, 0.21)
    },
    guest: (p, run) => guestTap(p, run, p.cues),
    setup: (c) => (c.lost = {}),
    crew(c, run) {
      run.world.list.forEach(({ at, i }) => {
        if (c.lost[i] != null || i < c.next) return
        let passed = 0
        for (const m of c.members) {
          const due = at + this.hop * (m.p.idx + 1) + 0.24
          if (run.s < due) return
          if (hitBit(m, i)) {
            passed += m.share
            continue
          }
          c.lost[i] = m.p.idx
          // The further it got, the more of it is saved.
          c.sum += 0.25 + 0.45 * passed
          c.note = 'DROPPED!'
          c.clean = false
          c.noteAt = run.s
          return
        }
        c.next = i + 1
        c.sum++
        c.note = 'DELIVERED'
        c.clean = true
        c.noteAt = run.s
      })
    },
    result: crewShare,
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, frameH, floorY, scenes.alley)
      const size = c.members.length
      pen.fillStyle = '#7b5a3a'
      roundBox(pen, -8, 150, 44, 60, 6)
      pen.fillStyle = crewColors[c.team]
      roundBox(pen, 316, 146, 60, 58, 8)
      arcadeText(pen, 'VAN', 339, 182, 17, '#fff')
      const catcher = c.members.find((m) => m.p.me)?.p
      if (catcher) {
        const cue = catcher.cues[catcher.next]
        const open =
          cue &&
          !catcher.judged &&
          c.lost[cue.i] == null &&
          Math.abs(t - cue.at) <= 0.21
        pen.strokeStyle = open ? '#8df07f' : '#ffffff90'
        pen.lineWidth = open ? 5 : 3
        pen.beginPath()
        pen.arc(catcher.x, 158, 21, 0, Math.PI * 2)
        pen.stroke()
        if (open) arcadeText(pen, 'TAP', catcher.x, 120, 20, '#8df07f')
      }
      const xs = [14, ...c.members.map((m) => m.p.x), 336]
      for (const { at, i } of run.world.list) {
        const hop = (t - at) / this.hop
        if (hop < 0) continue
        const lost = c.lost[i]
        const from = Math.floor(hop)
        if (from > size) continue
        const share = hop - from
        let x = xs[from] + (xs[from + 1] - xs[from]) * share
        let y = 158 - Math.sin(share * Math.PI) * 78
        if (lost != null && from > lost) {
          if (from > lost + 1) continue
          x = xs[lost + 1] + 16 * share
          y = 158 + Math.min(1, share * 2.5) * 40
        }
        pen.fillStyle = '#c9a15e'
        circleAt(pen, x, y, 13)
        roundBox(pen, x - 5, y - 19, 10, 8, 2)
        arcadeText(pen, '$', x, y + 6, 17, '#3d2a10')
      }
    },
    place: (p) => [p.x, floorY],
  },
  {
    name: 'Balance the Safe',
    how: 'Lean against the wind. Keep the safe in the green.',
    button: 'DRAG to lean together',
    did: '% leaning right',
    roast: 'swung the wrong way.',
    late: true,
    make(random, secs) {
      const list = []
      let way = random() < 0.5 ? -1 : 1
      for (let at = 1; at < secs; at += between(random, 2, 3.2)) {
        list.push({ at, wind: way * between(random, 0.62, 0.86) })
        way *= random() < 0.75 ? -1 : 1
      }
      return { list }
    },
    wind(run, t) {
      let wind = 0
      for (const gust of run.world.list)
        if (gust.at <= t) wind = gust.wind * clamp((t - gust.at) / 0.6, 0.2, 1)
      return wind
    },
    init(p) {
      p.x = laneX(p)
      p.of = 100
    },
    step: (p, run, dt, input) => arcadeFollow(p, dt, input, 420, 24, 336),
    guest(p, run) {
      const c = run.crews[p.team]
      const want = -(this.wind(run, run.t) + (c.pos ?? 0) * 0.9)
      const right = guestNails(p, Math.floor(run.t / 2))
      return { x: 180 + clamp(want, -1, 1) * 150 * (right ? 1 : -1) }
    },
    setup(c) {
      c.pos = 0
      c.fallen = 0
      c.good = 0
    },
    crew(c, run, dt) {
      const wind = this.wind(run, run.s)
      const lean = c.members.reduce(
        (sum, m) => sum + (m.share * (m.at.x - 180)) / 150,
        0,
      )
      c.tilt = lean + wind
      const want = -(wind + c.pos * 0.9)
      for (const m of c.members) {
        m.p.helped ??= 0
        const own = (m.at.x - 180) / 150
        if (Math.abs(want) < 0.2 || own * want > 0.04) m.p.helped += dt
        m.p.did = clamp(Math.round((100 * m.p.helped) / run.secs), 0, 100)
      }
      if (c.fallen > 0) {
        c.fallen -= dt
        if (c.fallen <= 0) c.pos = 0
        return
      }
      c.pos += c.tilt * 1.2 * dt
      if (Math.abs(c.pos) < 0.46) c.good += dt
      if (Math.abs(c.pos) < 1) return
      c.fallen = 1.5
      c.note = 'CRASH!'
      c.clean = false
      c.noteAt = run.s
    },
    result: (c, run) => (100 * c.good) / (run.secs * 0.9),
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, frameH, 236, scenes.roof)
      // Show the wind as it blows right now. Your lean reaches the safe a beat
      // later, exactly when this gust does.
      const wind = this.wind(run, Math.min(run.t, run.secs))
      if (Math.abs(wind) > 0.05) {
        const way = wind > 0 ? 1 : -1
        arcadeText(pen, 'WIND', 180, 44, 14 + Math.abs(wind) * 16, '#9adcff')
        // Use geometry so missing arrow glyphs cannot hide the direction.
        pen.fillStyle = '#9adcff'
        pen.beginPath()
        pen.moveTo(180 + way * 57, 34)
        pen.lineTo(180 + way * 39, 23)
        pen.lineTo(180 + way * 39, 45)
        pen.fill()
        pen.fillStyle = '#9adcff50'
        for (let i = 0; i < 9; i++) {
          const x = (((i * 61 + way * t * 260) % 400) + 400) % 400
          pen.fillRect(x - 20, 60 + ((i * 37) % 100), 26, 2)
        }
      }
      pen.fillStyle = '#7462a3'
      pen.beginPath()
      pen.moveTo(180, 192)
      pen.lineTo(158, 238)
      pen.lineTo(202, 238)
      pen.fill()
      pen.save()
      pen.translate(180, 186)
      pen.rotate(clamp(c.tilt ?? 0, -1, 1) * 0.16)
      pen.fillStyle = '#c79a5b'
      roundBox(pen, -168, -2, 336, 10, 4)
      pen.fillStyle = '#5fd068'
      pen.fillRect(-68, -2, 136, 5)
      if (c.fallen <= 0) {
        const x = c.pos * 148
        pen.fillStyle = '#100f1a'
        roundBox(pen, x - 22, -84, 44, 40, 6)
        pen.fillStyle = '#8d97ad'
        roundBox(pen, x - 19, -81, 38, 34, 5)
        pen.fillStyle = '#ffd068'
        circleAt(pen, x, -64, 8)
      }
      pen.fillStyle = '#ffffff30'
      roundBox(pen, -160, -44, 320, 4, 2)
      pen.restore()
    },
    place(p, run) {
      const tilt = clamp(run.crews[p.team].tilt ?? 0, -1, 1) * 0.16
      return [p.x, 186 + (p.x - 180) * tilt]
    },
  },
  {
    name: 'Big Catch',
    how: 'Slide under the loot. Bags need one catcher, safes need everyone.',
    button: 'DRAG and pile under the safes',
    did: 'safes lifted',
    roast: 'showed up after everyone had finished.',
    fall: 2.5,
    make(random, secs) {
      const list = []
      let x = 180
      for (let at = 2.8; at < secs - 0.1; at += 1.4 - 0.55 * (at / secs)) {
        const heavy = list.length % 3 !== 2
        x = clamp(
          x + between(random, 70, 230) * (random() < 0.5 ? -1 : 1),
          40,
          320,
        )
        list.push({ at, x, heavy })
      }
      return {
        list,
        total: list.reduce((s, item) => s + (item.heavy ? 2 : 1), 0),
      }
    },
    init(p, run) {
      p.x = laneX(p)
      p.of = run.world.list.filter((item) => item.heavy).length
    },
    step: (p, run, dt, input) => arcadeFollow(p, dt, input, 430, 16, 344),
    guest(p, run) {
      const list = run.world.list
      const i = list.findIndex((item) => item.at > run.t)
      const item = list[i]
      if (!item) return {}
      const right = guestNails(p, i)
      if (!item.heavy) return p.idx === i % p.size && right ? { x: item.x } : {}
      return { x: right ? item.x + (p.idx - 1) * 12 : item.x > 180 ? 40 : 320 }
    },
    crew(c, run) {
      const item = run.world.list[c.next]
      if (!item || run.s < item.at) return
      const under = c.members.filter((m) => Math.abs(m.at.x - item.x) < 42)
      const force = under.length
      const caught = item.heavy ? force === c.members.length : force > 0
      if (item.heavy) c.sum += caught ? 2 : (1.2 * force) / c.members.length
      else c.sum += +caught
      if (item.heavy) for (const m of under) m.p.did++
      c.note = caught
        ? 'GOT IT'
        : item.heavy && force
          ? 'TOO HEAVY!'
          : 'MISSED!'
      c.clean = caught
      c.noteAt = run.s
      c.landed = { x: item.x, heavy: item.heavy, caught }
      c.next++
    },
    result: (c, run) => (100 * c.sum) / run.world.total,
    draw(pen, run, c, t) {
      arcadeFloor(pen, 0, frameH, floorY, scenes.street)
      const bag = (x, y, heavy) => {
        if (heavy) {
          pen.fillStyle = '#100f1a'
          roundBox(pen, x - 27, y - 26, 54, 46, 7)
          pen.fillStyle = '#8d97ad'
          roundBox(pen, x - 23, y - 22, 46, 38, 6)
          arcadeText(pen, 'ALL', x, y + 6, 20, '#ffd068')
        } else {
          pen.fillStyle = '#69c96f'
          circleAt(pen, x, y, 14)
          arcadeText(pen, '$', x, y + 6, 18, '#eaffdf')
        }
      }
      for (const item of run.world.list) {
        const left = item.at - t
        if (left > this.fall || left < 0) continue
        pen.fillStyle = '#00000048'
        pen.beginPath()
        pen.ellipse(item.x, floorY + 5, 42, 6, 0, 0, 7)
        pen.fill()
        if (item === run.world.list.find((x) => x.at >= t)) {
          const under = c.members.filter(
            (m) => Math.abs(m.p.x - item.x) < 42,
          ).length
          const ready = item.heavy ? under === c.members.length : under > 0
          pen.fillStyle = ready ? '#8df07f' : '#ffd068'
          roundBox(pen, item.x - 42, floorY + 9, 84, 5, 2)
          if (item.heavy)
            arcadeText(
              pen,
              under + '/' + c.members.length,
              item.x,
              floorY + 31,
              16,
              pen.fillStyle,
            )
        }
        bag(item.x, 20 + (1 - left / this.fall) * 140, item.heavy)
      }
      if (c.landed && c.noteAt > run.s - 0.5)
        bag(c.landed.x, c.landed.caught ? 146 : 200, c.landed.heavy)
    },
    place: (p) => [p.x, floorY + 6],
  },
  {
    name: 'Mega Drill',
    how: 'Tap steadily together. Ease off on orange and stop on red.',
    button: 'TAP steadily. Rest on red',
    did: 'useful taps',
    roast: 'couldn’t get it deep enough.',
    late: true,
    make: () => ({ list: [], goal: 76 }),
    init(p, run) {
      p.x = laneX(p)
      p.of = run.world.goal
    },
    step(p, run, dt, input) {
      if (!input.taps) return
      // One stroke needs time to finish. Repeated early taps stall it.
      const rapid = run.t - (p.lastTap ?? -1) < 0.13
      p.lastTap = run.t
      if (rapid) {
        p.slowUntil = run.t + 0.5
        return
      }
      p.n++
      p.kick = 1
      if (p.me) tone(180 + (p.n % 4) * 25, 0.04, 0.04)
    },
    guest(p, run) {
      const c = run.crews[p.team]
      const careful = guestNails(p, Math.floor(run.t / 3))
      if (careful && (c.heat > 0.52 || c.jam > 0)) return {}
      if (run.t < (p.wait ?? 0)) return {}
      p.wait = run.t + 1 / (careful ? 3 + p.skill * 3.6 : c.heat > 0.4 ? 14 : 1)
      return { taps: 1 }
    },
    setup(c) {
      c.heat = 0
      c.jam = 0
      c.depth = 0
    },
    crew(c, run, dt) {
      let force = 0,
        rate = 0
      for (const m of c.members) {
        const taps = Math.max(0, m.at.n - (m.seen ?? 0))
        m.seen = m.at.n
        if (c.jam <= 0) {
          force += m.share * taps
          rate += taps / c.members.length
          m.p.did += c.heat > 0.72 ? 0 : taps
        }
      }
      if (c.jam > 0) {
        c.jam -= dt
        c.heat = clamp(c.jam / 2.6, 0.1, 1)
        return
      }
      // Every tap heats the drill the same, and more once it runs warm. In the
      // red a tap does nothing else.
      const red = c.heat > 0.72
      if (!red) c.depth += force
      c.heat = Math.max(
        0,
        c.heat + rate * (c.heat > 0.5 ? 0.15 : 0.09) - 0.45 * dt,
      )
      if (c.heat < 1) return
      c.jam = 2.6
      c.note = 'OVERHEATED!'
      c.clean = false
      c.noteAt = run.s
    },
    result: (c, run) => (100 * c.depth) / run.world.goal,
    draw(pen, run, c, t) {
      pen.fillStyle = '#4a3428'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#5d4433'
      for (let i = 0; i < 26; i++)
        pen.fillRect((i * 83) % 350, 80 + ((i * 47) % 160), 12, 5)
      pen.fillStyle = '#2b2444'
      pen.fillRect(0, 0, arcadeW, 84)
      pen.fillStyle = '#ffbd50'
      pen.fillRect(0, 230, arcadeW, 20)
      const tip = 112 + clamp(c.depth / run.world.goal, 0, 1) * 116
      const rattle = c.jam > 0 ? 0 : Math.sin(t * 70) * 1.5
      pen.fillStyle = '#17110f'
      pen.fillRect(158, 84, 44, tip - 92)
      pen.fillStyle = c.jam > 0 ? '#ff5f56' : '#b9c3d6'
      pen.beginPath()
      pen.moveTo(160 + rattle, tip - 26)
      pen.lineTo(200 + rattle, tip - 26)
      pen.lineTo(180 + rattle, tip + 4)
      pen.fill()
      pen.fillRect(172 + rattle, 84, 16, Math.max(0, tip - 108))
      pen.fillStyle = '#0008'
      roundBox(pen, 74, 9, 240, 16, 7)
      pen.fillStyle =
        c.heat > 0.72 ? '#ff4d4d' : c.heat > 0.5 ? '#ffb13d' : '#79e08b'
      roundBox(pen, 74, 9, Math.max(8, 240 * clamp(c.heat, 0, 1)), 16, 7)
      pen.fillStyle = '#ff7a6b'
      pen.fillRect(245, 7, 3, 20)
      const slow = c.members.some(({ p }) => p.me && p.slowUntil > run.t)
      if (slow || c.heat > 0.72 || c.jam > 0)
        arcadeText(
          pen,
          c.jam > 0 ? 'COOLING' : slow ? 'SLOW DOWN' : 'EASE OFF!',
          194,
          24,
          18,
          '#fff',
        )
    },
    place: (p) => [p.x, 84],
  },
  {
    name: 'Night Guard',
    how: 'Hold on green. Lift on yellow. Get caught and everyone slides back.',
    button: 'HOLD on green. Lift on yellow',
    did: '% of the way',
    roast: 'got caught creeping.',
    linked: true,
    make(random, secs) {
      const list = []
      let open = 0
      for (let at = 0; at < secs;) {
        const go = between(random, 1.3, 2.7)
        const stop = between(random, 1, 1.8)
        // Sometimes he only scratches his neck.
        const fake = go > 1.9 && random() < 0.6 ? at + go * 0.45 : -9
        list.push({ go: at, warn: at + go - 0.36, stop: at + go, fake })
        open += Math.min(go, secs - at)
        at += go + stop
      }
      return { list, speed: 1 / (0.78 * open) }
    },
    // Which turn the guard is on, and whether he is looking.
    guard(run, t) {
      let i = run.world.list.length - 1
      while (i > 0 && run.world.list[i].go > t) i--
      const turn = run.world.list[i]
      return {
        i,
        looking: t >= turn.stop,
        warning: t >= turn.warn || (t >= turn.fake && t < turn.fake + 0.3),
      }
    },
    init(p) {
      p.x = laneX(p)
      p.y = 0
      p.caught = -1
      p.of = 100
    },
    step(p, run, dt, input) {
      // Each alarm pulls every runner back, even someone already at the door.
      if (p.setback > 0) {
        const slide = Math.min(p.setback, dt * 460)
        p.y = Math.max(0, p.y - slide)
        p.setback -= slide
        p.did = Math.round(p.y / 10)
        if (p.state === 2) p.state = 0
        return
      }
      if (p.state === 2) return
      const { i, looking } = this.guard(run, run.t)
      if (!input.down || p.state === 1) return
      if (looking) {
        // A short grace, so a finger already lifting is never punished.
        if (p.caught === i || run.t < run.world.list[i].stop + 0.17) return
        p.caught = i
        p.mask |= 1 << i
        return hurt(p, run, 0.9)
      }
      p.y = Math.min(1000, p.y + 1000 * run.world.speed * dt)
      p.did = Math.round(p.y / 10)
      if (p.y === 1000) {
        p.state = 2
        if (p.me) fanfare()
      }
    },
    guest(p, run) {
      const { i, looking, warning } = this.guard(run, run.t)
      const right = guestNails(p, i)
      const late = run.t < run.world.list[i].stop + 0.35
      return { down: looking ? !right && late : !(warning && right) }
    },
    setup(c) {
      c.busts = 0
      c.alarms = 0
    },
    crew(c, run) {
      const busts = c.members.reduce(
        (sum, m) =>
          sum + run.world.list.filter((_, i) => hitBit(m, i)).length * m.share,
        0,
      )
      const alarms = c.members.reduce((bits, m) => bits | m.at.mask, 0)
      if (alarms & ~c.alarms) {
        c.alarms |= alarms
        for (const m of c.members) m.p.setback = 110
        c.note = 'TEAM PULLED BACK!'
        c.clean = false
        c.noteAt = run.s
      }
      c.busts = busts
      c.far = c.members.reduce((sum, m) => sum + (m.share * m.at.y) / 10, 0)
    },
    result: (c) => (c.far ?? 0) - 5 * c.busts,
    draw(pen, run, c, t) {
      const { looking, warning } = this.guard(run, t)
      pen.fillStyle = looking ? '#4a1822' : '#1d2b33'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#ffffff0a'
      for (let y = 80; y < frameH; y += 36) pen.fillRect(0, y, arcadeW, 18)
      if (looking) {
        pen.fillStyle = '#ff5f5638'
        pen.beginPath()
        pen.moveTo(180, 44)
        pen.lineTo(-60, frameH)
        pen.lineTo(420, frameH)
        pen.fill()
      }
      pen.fillStyle = '#ffbd50'
      pen.fillRect(0, 76, arcadeW, 5)
      const facing = warning && !looking ? Math.sin(t * 40) * 4 : 0
      pen.fillStyle = '#33415e'
      roundBox(pen, 160 + facing, 42, 40, 32, 9)
      pen.fillStyle = looking || warning ? '#ffd3a0' : '#22304a'
      circleAt(pen, 180 + facing, 34, 15)
      pen.fillStyle = '#22304a'
      roundBox(pen, 162 + facing, 16, 36, 10, 5)
      if (looking) {
        pen.fillStyle = '#ff2f3f'
        circleAt(pen, 174, 34, 3.2)
        circleAt(pen, 186, 34, 3.2)
      }
      const [word, color] = looking
        ? ['FREEZE!', '#ff7a6b']
        : warning
          ? ['LIFT!', '#ffd068']
          : ['HOLD!', '#8df07f']
      arcadeText(pen, word, 288, 58, 25, color)
      arcadeRope(pen, c, (p) => this.place(p))
    },
    place: (p) => [p.x, 240 - (p.y / 1000) * 134],
  },
  {
    name: 'Chain Run',
    how: 'Tap over orange. Stay low under red. Drag sideways to pull the team.',
    button: 'Tap to jump · Drag to pull',
    linked: true,
    tug: true,
    did: 'cleared',
    roast: 'got tied up and loved it.',
    speed: 190,
    make(random, secs) {
      const list = []
      for (let at = 1.8; at < secs - 0.75;) {
        const high = list.length > 1 && random() < 0.3
        list.push({ at, high })
        at += between(random, 0.92, 1.6 - 0.5 * (at / secs))
      }
      return { list }
    },
    init(p, run) {
      p.home = 150 + p.idx * 36 - (p.size - 1) * 10
      p.x = p.home
      p.y = 0
      p.vy = 0
      p.of = run.world.list.length
    },
    step(p, run, dt, input) {
      // A short flick persists long enough to reach the other phones. The
      // z component of the existing trail carries the player's pull, -100..100.
      if (input.flick) {
        p.flick = input.flick
        p.flickUntil = run.t + 0.18
      }
      const direction = input.pull || (run.t < p.flickUntil ? p.flick : 0)
      const force = p.state === 1 ? 0 : clamp(direction, -1, 1)
      p.z += (100 * force - p.z) * dt * 16
      const c = run.crews[p.team]
      const reach = p.state === 1 ? -9 : p.z * 0.085
      const target = p.home + c.shift + reach
      p.x += clamp((target - p.x) * dt * 19, -dt * 120, dt * 105)
      if (p.y <= 0 && input.taps && (p.state !== 1 || run.t > p.until - 0.3)) {
        p.vy = 500
        if (p.me) tone(390, 0.07, 0.03)
      }
      p.y += p.vy * dt
      p.vy -= 1450 * dt
      if (p.y <= 0) p.y = p.vy = 0
      const next = run.world.list[p.next]
      if (!next) return
      // Where this obstacle stands, measured from the player.
      const gap = (next.at - run.t) * this.speed - (p.x - 150)
      if (
        Math.abs(gap) < 17 &&
        !p.tripped &&
        (next.high ? p.y > 34 : p.y < 30)
      ) {
        p.tripped = true
        hurt(p, run, 0.65)
      }
      if (gap < -17) {
        if (!p.tripped) good(p, p.next)
        p.tripped = false
        p.next++
      }
    },
    guest(p, run) {
      const next = run.world.list[p.next]
      if (!next) return {}
      const eta = next.at - run.t - (p.x - 150) / this.speed
      const right = guestNails(p, p.next)
      const lead = next.high || right ? 0.34 : 0.05
      const jump = next.high ? !right : true
      return {
        taps: jump && eta < lead && eta > lead - 0.05 ? 1 : 0,
        pull: right && run.crews[p.team].snag > 0.2 ? 0.36 : 0,
      }
    },
    setup(c) {
      c.shift = 0
      c.speed = 0
      c.snag = 0
    },
    crew(c, run, dt) {
      let pull = 0
      for (const m of c.members) {
        const tripped = m.at.state === 1
        // A stumble catches the chain once. Multiple falls can't pin the crew.
        if (tripped && !m.tripped) c.snag = 1
        m.tripped = tripped
        pull += m.share * clamp(m.at.z / 100, -1, 1)
      }
      c.snag = Math.max(0, c.snag - dt / 0.54)
      c.pull = clamp(pull * 72, -38, 38)
      const target = clamp(c.pull - 50 * Math.min(1, c.snag * 2), -44, 38)
      c.speed = clamp(
        c.speed + ((target - c.shift) * 145 - c.speed * 19) * dt,
        -118,
        99,
      )
      c.shift += dt * c.speed
      crewClears(c, run, run.world.list, 0.66)
    },
    result: crewShare,
    draw(pen, run, c, t) {
      arcadeFloor(pen, t * 190, frameH, floorY, scenes.hall)
      for (const { at, high } of run.world.list) {
        const x = 150 + (at - t) * 190
        if (x < -30 || x > arcadeW + 30) continue
        if (high) {
          pen.fillStyle = '#3a3350'
          pen.fillRect(x - 5, 0, 10, floorY - 95)
          glow(pen, '#ff4d6d', () => pen.fillRect(x - 13, floorY - 98, 26, 40))
        } else
          glow(pen, '#ff9d3c', () => pen.fillRect(x - 6, floorY - 30, 12, 30))
      }
      drawLinks(
        pen,
        c,
        (p) => this.place(p, run),
        c.snag > 0,
        Math.abs(c.pull) / 38,
      )
      const mine = c.members.find((m) => m.p.me)?.p
      const next = run.world.list[mine?.next]
      if (next && mine.y === 0) {
        const eta = next.at - t - (mine.x - 150) / this.speed
        if (eta < 0.5 && eta > 0.16)
          arcadeText(
            pen,
            next.high ? 'STAY LOW' : 'JUMP!',
            mine.x,
            138,
            20,
            next.high ? '#ff899b' : '#ffce75',
          )
      }
      // The stripe follows the chain's real displacement. The notch at
      // center stays fixed so the pull is legible against a moving floor.
      if (Math.abs(c.shift) > 2 || Math.abs(mine?.z ?? 0) > 10) {
        const color = c.snag > 0 ? '#ff8265' : '#ffda76'
        const offset = c.shift
        pen.fillStyle = '#171328'
        roundBox(pen, 130, 230, 100, 6, 3)
        pen.fillStyle = color
        pen.fillRect(180, 230, offset, 6)
        circleAt(pen, 180 + offset, 233, 5)
        pen.fillStyle = '#fff4ce'
        pen.fillRect(179, 227, 2, 12)
      }
    },
    place(p, run) {
      // Don't subtract 600 ms of scrolling from remote runners. That would
      // put a teammate offscreen, a whole obstacle behind the chain.
      const x =
        p.ghost && run.focus >= 0 && p.team === run.players[run.focus]?.team
          ? p.home +
            run.crews[p.team].shift +
            (p.state === 1 ? -9 : clamp(p.z, -100, 100) * 0.085)
          : p.x
      return [x, floorY - p.y]
    },
  },
  {
    name: 'Vent Squad',
    how: 'Tap to rise. Fly through gaps together. A tight chain pulls teammates up or down.',
    button: 'TAP to flap',
    did: 'vents cleared',
    roast: 'couldn’t fit it in the hole.',
    speed: 150,
    linked: true,
    make(random, secs) {
      const list = []
      let y = 130
      for (let at = 2.4; at < secs - 0.4; at += 1.55 - 0.2 * (at / secs)) {
        y = clamp(y + between(random, -56, 56), 84, 174)
        list.push({ at, y, half: 70 - 14 * (at / secs) })
      }
      return { list }
    },
    init(p, run) {
      p.x = 136 + p.idx * 36 - (p.size - 1) * 12
      p.y = 130
      p.vy = 0
      p.of = run.world.list.length
    },
    step(p, run, dt, input) {
      p.live ||= input.taps > 0 || run.t > 1.3
      const next = run.world.list[p.next]
      const gap = next ? (next.at - run.t) * this.speed - (p.x - 136) : 999
      if (p.state === 1) {
        // Drift back to the middle of the vent that got you.
        p.y += ((next?.y ?? p.y) - p.y) * Math.min(1, 5 * dt)
        p.vy = 0
      } else if (p.live) {
        if (input.taps) {
          p.vy = -235
          if (p.me) tone(430, 0.05, 0.03)
        }
        p.vy += 740 * dt
        p.y = clamp(p.y + (p.vy + (p.lift ?? 0)) * dt, 18, frameH - 14)
        if (p.y <= 18) p.vy = Math.max(0, p.vy)
        if (p.y >= frameH - 14) p.vy = Math.min(0, p.vy)
        if (Math.abs(gap) < 23 && Math.abs(p.y - next.y) > next.half - 10) {
          p.tripped = true
          hurt(p, run, 9)
        }
      }
      if (gap < -34) {
        if (!p.tripped) good(p, p.next)
        p.tripped = false
        p.next++
        if (p.state === 1) p.state = 0
      }
    },
    guest(p, run) {
      const next = run.world.list[p.next]
      if (!next) return { taps: p.y > 150 && p.vy > 0 ? 1 : 0 }
      const close = next.at - run.t < 0.5
      const off =
        close && !guestNails(p, p.next) ? (next.y > 130 ? -80 : 80) : 0
      return { taps: p.y > next.y + 14 + off && p.vy > -40 ? 1 : 0 }
    },
    crew(c, run, dt) {
      for (const m of c.members) m.tug = 0
      for (let i = 1; i < c.members.length; i++) {
        const a = c.members[i - 1],
          b = c.members[i]
        const dy = b.at.y - a.at.y
        const pull = Math.sign(dy) * clamp((Math.abs(dy) - 25) * 1.55, 0, 72)
        a.tug += pull
        b.tug -= pull
      }
      for (const { p, tug } of c.members) {
        p.lift = (p.lift ?? 0) + (clamp(tug, -85, 85) - (p.lift ?? 0)) * dt * 15
      }
      crewClears(c, run, run.world.list, 0.6)
    },
    result: crewShare,
    draw(pen, run, c, t) {
      pen.fillStyle = '#222b3a'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.fillStyle = '#ffffff0b'
      for (let i = -1; i < 7; i++)
        pen.fillRect(i * 70 - ((t * 75) % 70), 0, 4, frameH)
      for (const { at, y, half } of run.world.list) {
        const x = 136 + (at - t) * 150
        if (x < -40 || x > arcadeW + 40) continue
        for (const [top, height] of [
          [0, y - half],
          [y + half, frameH],
        ]) {
          pen.fillStyle = '#7d8aa3'
          pen.fillRect(x - 13, top, 26, height)
          pen.fillStyle = '#aab6cb'
          pen.fillRect(x - 13, top, 7, height)
        }
        pen.fillStyle = '#ff9d3c'
        pen.fillRect(x - 18, y - half - 9, 36, 9)
        pen.fillRect(x - 18, y + half, 36, 9)
      }
      drawLinks(pen, c, this.place)
    },
    place: (p) => [p.x, p.y + 13],
  },
  {
    name: 'Crack the Safe',
    how: 'Tap as notes hit the box in your lane. Everyone taps on gold.',
    button: 'TAP your own notes',
    did: 'notes hit',
    roast: 'fingered all the wrong notes.',
    make(random, secs) {
      const list = []
      for (
        let at = 1.8;
        at < secs - 0.5 && list.length < 30;
        at += 0.62 - 0.14 * (at / secs)
      )
        list.push({
          at,
          i: list.length,
          all: list.length % 5 === 4,
          who: random(),
        })
      return { list }
    },
    mine: (note, p) => note.all || Math.floor(note.who * p.size) === p.idx,
    init(p, run) {
      p.x = laneX(p)
      p.cues = run.world.list.filter((note) => this.mine(note, p))
      p.of = p.cues.length
    },
    step: (p, run, dt, input) => tapCue(p, run, input, p.cues, 0.18),
    guest: (p, run) => guestTap(p, run, p.cues),
    crew(c, run) {
      const note = run.world.list[c.next]
      if (!note || run.s < note.at + 0.32) return
      const due = c.members.filter((m) => this.mine(note, m.p))
      const all = due.length
      const hit = due.reduce((sum, m) => sum + hitBit(m, note.i), 0)
      const clean = hit === all
      c.streak = clean ? (c.streak ?? 0) + 1 : 0
      c.sum += clean ? 1 : (0.6 * hit) / (all || 1)
      if (!clean || c.streak % 5 === 0) {
        c.note = clean ? c.streak + ' IN A ROW' : 'CLUNK!'
        c.clean = clean
        c.noteAt = run.s
      }
      c.next++
    },
    result: crewShare,
    draw(pen, run, c, t) {
      pen.fillStyle = '#1b1730'
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.save()
      pen.translate(180, 112)
      pen.rotate((c.sum * 0.7) % 6.3)
      pen.strokeStyle = '#ffffff12'
      pen.lineWidth = 12
      pen.beginPath()
      pen.arc(0, 0, 92, 0, 7)
      for (let i = 0; i < 6; i++) {
        pen.moveTo(0, 0)
        pen.lineTo(Math.cos(i * 1.047) * 92, Math.sin(i * 1.047) * 92)
      }
      pen.stroke()
      pen.restore()
      for (const { p } of c.members) {
        pen.fillStyle = p.me ? '#ffffff2d' : '#ffffff0c'
        roundBox(pen, p.x - 30, 26, 60, 178, 9)
        if (p.me) {
          pen.strokeStyle = '#ffffffaa'
          pen.lineWidth = 2
          pen.stroke()
        }
        pen.lineWidth = 4
        const cue = p.cues[p.next]
        pen.strokeStyle =
          cue && Math.abs(cue.at - t) <= 0.18 ? '#8df07f' : '#ffffff70'
        pen.beginPath()
        pen.roundRect(p.x - 28, 158, 56, 30, 9)
        pen.stroke()
        for (const note of p.cues) {
          const left = note.at - t
          if (left > 1.5 || left < -0.12) continue
          if ((p.mask >> note.i) & 1) continue
          pen.fillStyle = note.all ? '#ffbd50' : '#bbdfff'
          roundBox(pen, p.x - 24, 163 - left * 100, 48, 20, 7)
        }
      }
    },
    place: (p) => [p.x, 244],
  },
]

// A run is one game in progress. Players are listed by seat, crews by team.
function arcadeRun(options) {
  const { k, seed, secs, team, me = -1, skills = null } = options
  const { away = [] } = options
  const game = arcade[k]
  const run = { k, secs, game, t: 0, s: 0, focus: me, shake: 0 }
  run.over = false
  // Guests play on this phone, so there is hardly anything to wait for.
  run.delay = options.delay ?? (skills ? 0.1 : ghostDelay)
  run.world = game.make(arcadeRandom(seed), secs)
  run.input = { taps: 0, down: false, x: null, y: null, dx: 0, dy: 0 }
  run.players = team.map((side, seat) => {
    const mates = team
      .map((_, j) => j)
      .filter((j) => team[j] === side && (!away.includes(j) || j === seat))
    const p = { seat, team: side, idx: mates.indexOf(seat), size: mates.length }
    Object.assign(p, { x: 180, y: 0, z: 0, state: 0, n: 0, mask: 0 })
    Object.assign(p, { next: 0, did: null })
    Object.assign(p, { popAt: 9, plan: {}, trail: [], cursor: 0, of: 1 })
    p.me = seat === me
    p.ghost = !p.me && !skills
    p.skill = skills?.[seat] ?? 0
    p.random = arcadeRandom(seed + seat * 7919)
    game.init(p, run)
    p.first = arcadeSample(run, p)
    return p
  })
  run.crews = [0, 1].map((side) => {
    const c = { team: side, next: 0, sum: 0, note: '', noteAt: -9, clean: true }
    const present = run.players.filter(
      (p) => p.team === side && !away.includes(p.seat),
    )
    c.members = present.map((p) => ({
      p,
      share: 1 / present.length,
      at: { x: p.x, y: p.y, z: p.z, state: 0, n: 0, mask: 0 },
    }))
    game.setup?.(c, run)
    return c
  })
  return run
}
// Flat games count in pixels. 3D games count in metres or radians, so their
// trails are sent in finer steps.
function arcadeSample(run, p) {
  const { unit = 1 } = run.game
  const [x, y, z] = [p.x * unit, p.y * unit, p.z * unit]
  return [run.t * 1000, x, y, p.state, p.n, p.mask, z].map(Math.round)
}
function arcadeRecord(run) {
  const done = run.t + tickRate > run.secs
  for (const p of run.players) {
    if (p.ghost) continue
    const last = p.trail.at(-1)
    if (!last || done || run.t * 1000 - last[0] >= 65)
      p.trail.push(arcadeSample(run, p))
  }
}
// Where a player was at time s, from what their phone has shared so far.
function arcadeAt(p, s, out, unit = 1) {
  const at = s * 1000,
    { trail } = p
  while (p.cursor < trail.length && trail[p.cursor][0] <= at) p.cursor++
  const a = trail[p.cursor - 1] ?? p.first,
    b = trail[p.cursor] ?? a
  const share = b[0] > a[0] ? clamp((at - a[0]) / (b[0] - a[0]), 0, 1) : 0
  // Nobody glides back from a fall. They just reappear.
  const jump = Math.abs(b[6] - a[6]) > 300 && unit > 1 ? 0 : share
  out.x = (a[1] + (b[1] - a[1]) * jump) / unit
  out.y = (a[2] + (b[2] - a[2]) * jump) / unit
  out.z = (a[6] + (b[6] - a[6]) * jump) / unit
  out.state = a[3]
  out.n = a[4]
  out.mask = a[5]
}
function arcadeStep(run, to) {
  const { game, input } = run
  while (run.t + tickRate <= Math.min(to, run.secs) + 1e-9) {
    run.t += tickRate
    for (const p of run.players) {
      if (p.ghost) continue
      if (p.state === 1 && run.t >= p.until) p.state = 0
      const moves = p.me
        ? game.three
          ? { ...input, ...stickFor(run) }
          : input
        : game.guest(p, run)
      game.step(p, run, tickRate, { taps: 0, x: null, ...moves })
    }
    input.taps = input.dx = input.dy = input.flick = 0
    arcadeRecord(run)
    // Tethers and opposing teams feed back into the next local tick. Keep
    // physics in order even when the screen skips a few frames.
    if (game.linked) advanceCrews(run, run.t)
  }
  advanceCrews(run, to)
  // The shared part runs a beat behind, so let it catch up before scoring.
  if (
    run.done == null &&
    (run.finishedAt != null || to >= run.secs + run.delay + 0.7)
  ) {
    const [a, b] = [0, 1].map((side) => arcadeCrew(run, side))
    run.won = a === b ? -1 : +(b > a)
    run.done = to
  }
  // Leave a moment to see who won before the results go out.
  if (to >= run.done + 1.1) run.over = true
}
function advanceCrews(run, to) {
  const { game } = run
  while (run.s + tickRate <= Math.min(to - run.delay, run.secs + 1) + 1e-9) {
    run.s += tickRate
    for (const p of run.players)
      if (p.ghost) {
        const { n, mask } = p
        arcadeAt(p, run.s, p, game.unit)
        if (p.n > n || p.mask > mask) p.kick = 1
      }
    for (const c of run.crews) {
      for (const m of c.members) {
        if (m.p.ghost) Object.assign(m.at, pickMoves(m.p))
        else arcadeAt(m.p, run.s, m.at, game.unit)
      }
      if (c.members.length) game.crew(c, run, tickRate)
    }
    game.resolve?.(run, tickRate)
  }
}
const pickMoves = ({ x, y, z, state, n, mask }) => ({
  x,
  y,
  z,
  state,
  n,
  mask,
})
const arcadeCrew = (run, side) =>
  !run.crews[side].members.length
    ? 0
    : clamp(Math.round(run.game.result(run.crews[side], run)), 0, 100)
function arcadeOutcome(run, p) {
  const n = clamp(Math.round(p.did ?? p.n), 0, 999)
  const of = clamp(Math.round(p.of), 0, 999)
  const score = of ? clamp(Math.round((100 * n) / of), 0, 100) : 100
  return { score, n: Math.min(n, of || n), of, crew: arcadeCrew(run, p.team) }
}
function arcadeReceive(run, live) {
  for (const [seat, moves] of Object.entries(live)) {
    const p = run.players[seat]
    if (!p?.ghost) continue
    p.seen = true
    const last = p.trail.at(-1)?.[0] ?? -1
    p.trail.push(...moves.filter((m) => m[0] > last))
  }
}

function arcadeText(pen, text, x, y, size, color, width = arcadeW) {
  pen.font = `${size}px Big, Impact, sans-serif`
  pen.textAlign = 'center'
  pen.lineWidth = Math.max(3, size / 6)
  pen.lineJoin = 'round'
  pen.strokeStyle = '#100f1acc'
  pen.strokeText(text, x, y, width)
  pen.fillStyle = color
  pen.fillText(text, x, y, width)
}
function circleAt(pen, x, y, size) {
  pen.beginPath()
  pen.arc(x, y, size, 0, 7)
  pen.fill()
}
function roundBox(pen, x, y, w, h, corner) {
  pen.beginPath()
  pen.roundRect(x, y, w, h, corner)
  pen.fill()
}
function glow(pen, color, shape) {
  pen.save()
  pen.shadowColor = color
  pen.shadowBlur = 14
  pen.fillStyle = color
  shape()
  pen.restore()
}
// [sky, shapes behind, ground, ground edge, what stands behind]
const scenes = {
  arena: ['#43264a', '#5a3560', '#4e7a3e', '#69a052', 'lights'],
  bank: ['#173438', '#21494d', '#2f6a62', '#4b9486', 'pillars'],
  alley: ['#1c2140', '#2b3260', '#4a4f73', '#666c98', 'city'],
  street: ['#35204a', '#4d2f63', '#53455f', '#8a7398', 'city'],
  roof: ['#14284a', '#1f3a66', '#5b6480', '#838fb0', 'city'],
  hall: ['#2b2444', '#3a3158', '#5a4a80', '#8b75c4', 'pillars'],
}
function arcadeFloor(pen, scroll, height, floor, scene) {
  const [sky, back, ground, edge, kind] = scene
  pen.fillStyle = sky
  pen.fillRect(0, 0, arcadeW, height)
  const drift = scroll * 0.4
  if (kind === 'lights')
    for (let i = 0; i < 4; i++) {
      pen.fillStyle = '#ffffff0b'
      pen.beginPath()
      pen.moveTo(45 + i * 90, 0)
      pen.lineTo(i * 90 - 30, floor)
      pen.lineTo(i * 90 + 120, floor)
      pen.fill()
    }
  if (kind === 'city') {
    pen.fillStyle = '#fff3c4'
    circleAt(pen, 318, 48, 17)
    for (let i = 0; i < 8; i++) {
      const tall = 60 + ((i * 53) % 75)
      const x = i * 48 - 8
      pen.fillStyle = back
      pen.fillRect(x, floor - tall, 42, tall)
      pen.fillStyle = '#ffd06838'
      for (let w = 0; w < 6; w++)
        if ((i * 7 + w * 5) % 3)
          pen.fillRect(
            x + 8 + (w % 2) * 16,
            floor - tall + 12 + (w >> 1) * 20,
            9,
            10,
          )
    }
  }
  if (kind === 'pillars')
    for (let i = -1; i < 6; i++) {
      const x = i * 90 - (drift % 90)
      pen.fillStyle = back
      pen.fillRect(x + 12, 0, 32, floor)
      pen.fillRect(x + 4, floor - 16, 48, 16)
    }
  pen.fillStyle = ground
  pen.fillRect(0, floor, arcadeW, height)
  pen.fillStyle = edge
  pen.fillRect(0, floor, arcadeW, 4)
  for (let i = -1; i < 9; i++)
    pen.fillRect(i * 48 - (scroll % 48), floor + 14, 24, 4)
}
// Belts sag between nearby players and straighten under load.
function drawLinks(pen, c, place, caught = false, load = 0) {
  pen.save()
  pen.lineCap = 'round'
  pen.lineJoin = 'round'
  for (let i = 1; i < c.members.length; i++) {
    const a = c.members[i - 1].p,
      b = c.members[i].p
    const [x, y] = place(a),
      [u, v] = place(b)
    const stretch = clamp(
      Math.max(load, (Math.hypot(u - x, v - y) - 38) / 38),
      0,
      1,
    )
    const snag = caught || a.state === 1 || b.state === 1
    const bend = snag ? 0 : (1 - stretch) * 14
    pen.beginPath()
    pen.moveTo(x, y - 11)
    pen.quadraticCurveTo((x + u) / 2, (y + v) / 2 - 11 + bend, u, v - 11)
    pen.strokeStyle = '#141222'
    pen.lineWidth = 7
    pen.stroke()
    pen.strokeStyle = snag ? '#ff704f' : stretch > 0.32 ? '#ffbd3e' : '#c0cae1'
    pen.lineWidth = 3.8
    pen.stroke()
    pen.setLineDash([2, 5])
    pen.lineWidth = 1.6
    pen.strokeStyle = snag ? '#ffdbc6' : '#fff7dd'
    pen.stroke()
    pen.setLineDash([])
  }
  pen.restore()
}
function arcadeRope(pen, c, place) {
  pen.strokeStyle = '#d8b06f'
  pen.lineWidth = 3
  pen.beginPath()
  c.members.forEach(({ p }, i) => {
    const [x, y] = place(p)
    if (i) pen.lineTo(x, y - 9)
    else pen.moveTo(x, y - 9)
  })
  pen.stroke()
}
const calmArcade = () =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function spray(run, team, x, y, colors, count, speed = 150) {
  if (calmArcade()) return
  run.bits ??= []
  for (let i = 0; i < count && run.bits.length < 220; i++) {
    const turn = Math.random() * 6.3,
      force = speed * (0.3 + Math.random() * 0.7)
    run.bits.push({
      team,
      x,
      y,
      vx: Math.cos(turn) * force,
      vy: Math.sin(turn) * force - speed * 0.6,
      life: 0.5 + Math.random() * 0.5,
      size: 3 + Math.random() * 4,
      color: colors[i % colors.length],
    })
  }
}
function drawBits(pen, run, team) {
  if (!run.bits) return
  for (const b of run.bits) {
    if (b.team !== team) continue
    b.life -= run.beat60 / 60
    b.vy += (420 * run.beat60) / 60
    b.x += (b.vx * run.beat60) / 60
    b.y += (b.vy * run.beat60) / 60
    pen.globalAlpha = clamp(b.life * 3, 0, 1)
    pen.fillStyle = b.color
    pen.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size * 0.7)
  }
  pen.globalAlpha = 1
  run.bits = run.bits.filter((b) => b.life > 0)
}
const confetti = ['#d4ff61', '#ffd068', '#ff7eb6', '#8fd3ff', '#fff']
// Compare with the last frame, so ghosts set off the same fireworks you do.
function arcadeJuice(run, frame, inside, spots, own) {
  inside.forEach((p, i) => {
    const [x, y] = spots[i]
    if (p.n > (p.shownN ?? 0)) {
      if (run.k === 7)
        spray(run, frame.team, 180, 120, ['#8a6447', '#c08a5c'], 2, 170)
      else spray(run, frame.team, x, y - 14, [crewColors[p.team], '#fff'], 6)
    }
    if (p.state === 1 && p.shownState !== 1)
      spray(run, frame.team, x, y - 20, ['#ff7a6b', '#ffd068'], 9, 190)
    if (p.state === 2 && p.shownState !== 2)
      spray(run, frame.team, x, y - 20, confetti, 24, 230)
    p.shownN = p.n
    p.shownState = p.state
  })
  for (const c of run.crews) {
    if (frame.team >= 0 && c.team !== frame.team) continue
    if (c.noteAt === c.shownAt || c.noteAt < 0) continue
    const quiet = !c.note || c.noteAt < (c.loudAt ?? -9) + 0.7
    c.shownAt = c.noteAt
    if (quiet) continue
    c.loudAt = c.noteAt
    const mine = run.focus < 0 || run.players[run.focus].team === c.team
    if (c.clean) {
      c.cheer = 1
      const x = run.game.whole ? (c.team ? 280 : 80) : 180
      spray(run, frame.team, x, run.game.whole ? 300 : 80, confetti, 18, 220)
    } else {
      c.flash = 1
      if (own && mine) run.shake = 1
    }
    if (mine && run.sounds)
      tone(c.clean ? 1175 : 98, c.clean ? 0.16 : 0.3, 0.035)
  }
}
// One little burglar. Feet stand on y.
function arcadeHero(pen, run, p, x, y, look, named, mood) {
  const down = p.state === 1
  const now = run.clock + p.seat * 0.7
  const kick = p.kick ?? 0
  p.kick = Math.max(0, kick - 0.12 * run.beat60)
  // How it moves on screen decides where it looks and whether it runs.
  const dx = clamp(x - (p.lastX ?? x), -8, 8)
  const dy = y - (p.lastY ?? y)
  p.lastX = x
  p.lastY = y
  p.face = (p.face ?? 0) * 0.8 + clamp(dx, -3, 3) * 0.2
  const running =
    Math.abs(dx) + Math.abs(dy) > 0.35 || (run.k === 9 && y > floorY - 2)
  const hop = mood > 0 && !down ? Math.abs(Math.sin(now * 11)) * 13 * mood : 0
  const squash =
    1 + kick * 0.16 + (mood < 0 ? 0.18 : 0) + Math.sin(now * 5) * 0.025
  pen.save()
  if ((p.ghost && !p.seen) || (!p.me && !named)) pen.globalAlpha = 0.65
  pen.translate(x, y - hop)
  if (down) pen.rotate(Math.sin(run.clock * 18) * 0.35)
  else pen.rotate(clamp(p.face * 0.07, -0.2, 0.2))
  // Feet
  const stride = running ? Math.sin(now * 22) * 4 : 0
  pen.fillStyle = '#100f1a'
  roundBox(pen, -10, -4 + Math.min(0, stride), 8, 6, 3)
  roundBox(pen, 2, -4 + Math.min(0, -stride), 8, 6, 3)
  pen.translate(0, -2)
  pen.scale(squash, 1 / squash)
  pen.strokeStyle = '#0d0c1a'
  pen.lineWidth = p.me ? 8 : 3
  pen.beginPath()
  pen.roundRect(-12, -29, 24, 29, 10)
  pen.stroke()
  if (p.me) {
    pen.strokeStyle = '#fff'
    pen.lineWidth = 5
    pen.stroke()
  }
  pen.fillStyle = look.color
  roundBox(pen, -12, -29, 24, 29, 10)
  pen.fillStyle = '#ffffff40'
  roundBox(pen, -8, -27, 9, 3, 1.5)
  pen.fillStyle = '#191822'
  pen.fillRect(-12, -22, 24, 8)
  pen.fillStyle = crewColors[look.team]
  pen.fillRect(-12, -6, 24, 4)
  if (down) arcadeText(pen, '× ×', 0, -13, 12, '#fff')
  else {
    const look = clamp(p.face, -2, 2)
    const lid = now % 3.1 < 0.1 ? 0.4 : 2.9
    pen.fillStyle = '#fff'
    for (const eye of [-4.5, 5]) {
      pen.beginPath()
      pen.ellipse(eye + look, -18, 2.9, lid, 0, 0, 7)
      pen.fill()
    }
  }
  // Mouth: grinning, gritting or gutted.
  pen.strokeStyle = '#191822'
  pen.lineWidth = 2
  pen.beginPath()
  if (down || mood < 0) pen.arc(0, -7, 3, 3.5, 5.9)
  else if (p.state === 3) {
    pen.moveTo(-3, -10)
    pen.lineTo(3, -10)
  } else pen.arc(0, -12, 3.4, 0.3, 2.85)
  pen.stroke()
  pen.restore()
  if (!named) return
  const label = p.me ? 'YOU' : look.name
  const tint = p.me ? '#fff' : crewColors[look.team]
  const textY = y + (p.labelBelow ? 34 : -36) - hop
  const inset = p.me ? 19 : 26
  const textX = clamp(x, inset, arcadeW - inset)
  // Keep the local label on screen and out of the way of the bag.
  if (p.me || textY > 13)
    arcadeText(
      pen,
      label,
      textX,
      run.k === 4 ? y + 22 : textY < 15 ? y + 18 : textY,
      p.me ? 16 : 14,
      tint,
      p.me ? 34 : 50,
    )
  p.popAt += run.beat60 / 60
  if (!p.me || p.popAt > 0.45 || textY < 44 || run.k === 4 || run.k === 11)
    return
  const hot = p.streak > 2
  arcadeText(
    pen,
    p.pop,
    clamp(x, 38, arcadeW - 38),
    y - 52 - p.popAt * 34,
    hot ? 20 : 15,
    hot ? '#ffd068' : '#8df07f',
  )
}
// Your crew gets the big picture and the rivals a smaller one above it. A TV
// shows both crews the same size.
function arcadeFrames(run) {
  if (run.game.whole) return [{ team: -1, x: 0, y: 0, scale: 1 }]
  if (run.focus < 0)
    return [0, 1].map((team) => ({ team, x: 31, y: team * 211, scale: 0.828 }))
  const own = run.players[run.focus].team
  return [
    { team: 1 - own, x: 81, y: 0, scale: 0.55 },
    { team: own, x: 0, y: crewPanelY, scale: 1 },
  ]
}
// Keep hit targets clear. Put crew feedback in the strip between arenas.
function arcadeMeters(pen, run, clock) {
  const mine = run.players[run.focus].team
  const c = run.crews[mine]
  for (const side of [0, 1]) {
    const team = side ? 1 - mine : mine
    const x = side ? 319 : 40
    const color = crewColors[team]
    const score = arcadeCrew(run, team)
    arcadeText(pen, side ? 'RIVALS' : 'US', x, 51, 16, color)
    arcadeText(pen, score + '%', x, 81, 28, '#fff2d9', 72)
    pen.fillStyle = '#393549'
    roundBox(pen, x - 28, 90, 56, 6, 3)
    pen.fillStyle = color
    if (score) roundBox(pen, x - 28, 90, score * 0.56, 6, 3)
  }
  const left = Math.ceil(run.secs - clock)
  const cue = c.note && run.s - c.noteAt < 0.65 ? c.note : ''
  arcadeText(
    pen,
    cue || run.game.button,
    180,
    159,
    19,
    !cue ? '#fff2d9' : c.clean ? '#95f388' : '#ff9175',
  )
  if (left > 0 && left <= 5)
    arcadeText(pen, left + 's', 321, 128, 24, '#ff987f')
}
function arcadeDraw(pen, run, clock, looks) {
  const { game } = run
  // Frames since the last draw, so a 120 Hz phone animates at the same speed.
  run.beat60 = clamp((clock - (run.clock ?? clock)) * 60, 0, 4)
  run.clock = clock
  const live = run.players.some((p) => p.ghost)
  pen.fillStyle = '#100f1a'
  pen.fillRect(0, 0, arcadeW, arcadeH)
  if (game.three) arcadeDraw3(pen, run, clock, looks)
  for (const frame of game.three ? [] : arcadeFrames(run)) {
    const inside = run.players
      .filter((p) => frame.team < 0 || p.team === frame.team)
      .sort((a, b) => !!a.me - !!b.me)
    // A crew nobody here belongs to is shown entirely at the later moment.
    const own = inside.some((p) => p.me) || !live
    const t = clamp(own && !game.late ? clock : run.s, 0, run.secs)
    const late = own && live && !game.late ? run.delay : 0
    const c = run.crews[Math.max(0, frame.team)]
    pen.save()
    pen.translate(frame.x, frame.y)
    pen.scale(frame.scale, frame.scale)
    pen.beginPath()
    pen.rect(0, 0, arcadeW, game.whole ? arcadeH : frameH)
    pen.clip()
    if (run.shake > 0 && own && !calmArcade()) {
      pen.translate(Math.sin(clock * 90) * 5 * run.shake, 0)
      run.shake = Math.max(0, run.shake - 0.05 * run.beat60)
    }
    game.draw(pen, run, c, t, late)
    const spots = inside.map((p) => game.place(p, run, p.ghost ? late : 0))
    arcadeJuice(run, frame, inside, spots, own)
    inside.forEach((p, i) => {
      const [x, y] = spots[i]
      const crew = run.crews[p.team]
      // Hopping would fight the controls in the two jumping games.
      let mood = game.speed ? 0 : (crew.cheer ?? 0)
      if (run.done != null && run.won >= 0) mood = run.won === p.team ? 1 : -1
      // Never let teammate labels cover your avatar. Hide names in a
      // crowd and keep the rival overview free of tiny text.
      const named =
        p.me ||
        (frame.scale > 0.7 &&
          !spots.some(
            ([a, b], j) =>
              j !== i &&
              Math.abs(a - x) < 48 &&
              ((j > i && Math.abs(b - y) < 34) || (b < y && b > y - 54)),
          ))
      arcadeHero(pen, run, p, x, y, looks[p.seat], named, mood)
    })
    if (
      run.done != null &&
      run.won === c.team &&
      !game.whole &&
      Math.random() < 0.3
    )
      spray(run, frame.team, 40 + Math.random() * 280, 40, confetti, 4, 160)
    for (const crew of run.crews)
      if (frame.team < 0 || crew === c)
        crew.cheer = Math.max(0, (crew.cheer ?? 0) - 0.025 * run.beat60)
    drawBits(pen, run, frame.team)
    game.drawAim?.(pen, run)
    if (c.flash > 0 && !game.whole) {
      pen.fillStyle = '#ff3f4a'
      pen.globalAlpha = c.flash * 0.28
      pen.fillRect(0, 0, arcadeW, frameH)
      pen.globalAlpha = 1
      c.flash = Math.max(0, c.flash - 0.06 * run.beat60)
    }
    if (!game.whole && run.focus < 0 && run.done == null) {
      const age = run.s - c.noteAt
      if (c.note && age < 0.9)
        arcadeText(
          pen,
          c.note,
          180,
          68 - age * 14,
          // Slams in, then settles.
          34 + Math.max(0, 0.14 - age) * 160,
          c.clean ? '#8df07f' : '#ff7a6b',
        )
      arcadeText(
        pen,
        arcadeCrew(run, frame.team) + '%',
        30,
        22,
        19,
        crewColors[frame.team],
      )
    }
    pen.restore()
  }
  if (!game.whole && !game.three && run.focus >= 0) {
    arcadeMeters(pen, run, clock)
    return
  }
  const left = run.secs - clock
  if (!game.ownClock && left > 0 && left <= 5) {
    if (game.whole)
      arcadeText(pen, Math.ceil(left) + 's', 180, 399, 26, '#ff987f')
    else arcadeText(pen, String(Math.ceil(left)), 330, 42, 36, '#ff7a6b')
  }
}
