// Live crew games for Double Agent. Every phone builds the same course from a
// shared seed and starts it at the same moment.
//
// Everyone plays for themselves, and a crew scores the average of its players.
// Your own character reacts at once. The others are replayed from the trail
// their phone shares, a beat behind. Whatever a crew does share (a rope, a
// truck) is worked out at that later moment from everybody's trail, so all
// phones agree on it.
//
// A game marked `pooled` works out everybody's own score in crew(). In the
// others each phone keeps its own score and shares it.
const arcadeW = 360,
  arcadeH = 420,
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
// A wide screen spreads everybody out.
const spreadX = (run, x) => 180 + (x - 180) * (1 + run.pad / 180)
// A guest decides once per obstacle whether they will get it right.
function guestNails(p, i) {
  p.plan[i] ??= p.random() < 0.3 + p.skill * 0.7
  return p.plan[i]
}
// States every game shares: 0 fine, 1 hurt, 2 finished, 3 working, 4 out.
function hurt(p, run, seconds) {
  p.streak = 0
  p.state = 1
  p.until = run.t + seconds
  if (!p.me) return
  buzz(60)
  tone(130, 0.2, 0.06)
  run.shake = 1
}
// In a game marked `stand` everybody has a few lives, and the last one
// standing wins. Lasting is worth 70 points and lives left are worth the rest.
const standLives = 3
function loseLife(p, run) {
  if (!p.lives) return
  p.lives--
  hurt(p, run, 0.9)
  if (p.lives) return
  p.state = 4
  if (p.me) tone(82, 0.7, 0.07)
}
const standScore = (p, lasted) =>
  Math.round(70 * Math.min(1, lasted / p.secs) + (30 * p.lives) / standLives)
function good(p, i) {
  p.n++
  if (p.mugs && p.mugs.includes(i)) grabMug(p)
  // Long lists run past the bits, and only the short ones are ever read.
  if (i < 31) p.mask |= 1 << i
  p.kick = 1
  p.streak = (p.streak ?? 0) + 1
  p.pop =
    p.streak < 3 ? 'NICE' : (p.streak > 6 ? 'ON FIRE ' : '') + '×' + p.streak
  p.popAt = 0
  // A streak climbs a scale, so you can hear it build.
  const notes = [523, 587, 659, 784, 880, 1047]
  if (p.me) tone(notes[Math.min(p.streak - 1, 5)], 0.08, 0.035)
}
// Beers hide in every game. Each one is a sip to give away afterwards.
const mugLimit = 2
function grabMug(p) {
  if (p.beers >= mugLimit) return
  p.beers++
  p.mugAge = 0
  if (!p.me) return
  buzz([30, 40, 30])
  tone(1480, 0.12, 0.05)
  tone(1960, 0.2, 0.04)
}
// Hide them in the items a player gets to, one early and one late.
function hideMugs(run, random) {
  const { list = [], par = list.length } = run.world
  const { mugFits = () => true } = run.game
  const spots = list.map((item, i) => [item, i]).slice(1, par)
  const fits = spots.filter(([item]) => mugFits(item)).map((s) => s[1])
  const part = fits.length / mugLimit
  return Array.from(
    { length: Math.min(mugLimit, fits.length) },
    (_, n) => fits[Math.floor((n + random()) * Math.max(1, part))],
  )
}
// Beers that stand about in the world. Touch one to take it.
function takeMugs(p, run, reach = 1.1) {
  run.spots.forEach((spot, i) => {
    if ((p.took >> i) & 1 || run.t < spot.from || run.t > spot.to) return
    const { x, y = 0, z } = spot
    if (Math.hypot(p.x - x, p.z - z) > reach || Math.abs(p.y - y) > 1.6) return
    p.took |= 1 << i
    grabMug(p)
  })
}
const hitBit = (m, i) => (m.at.mask >> i) & 1
// Tells the crew how everybody did at an obstacle.
function crewClears(c, run, list, slack) {
  const next = list[c.next]
  if (!next || run.s < next.at + slack) return
  const share = c.members.reduce(
    (sum, m) => sum + m.share * hitBit(m, c.next),
    0,
  )
  const all = share > 0.999
  c.note = all ? 'ALL CLEAR' : 'TRIPPED UP'
  c.noteAt = run.s
  c.clean = all
  c.next++
}

const arcade = []

// A run is one game in progress. Players are listed by seat, crews by team.
function arcadeRun(options) {
  const { k, seed, secs, team, me = -1, skills = null } = options
  const { away = [], beers = false, thumbs = false } = options
  const game = arcade[k]
  const run = { k, secs, game, t: 0, s: 0, focus: me, shake: 0 }
  // On a phone typing is slow, so games that only you see go easier on you.
  run.thumbs = thumbs
  run.away = away
  // How far a wide screen reaches past each side of the middle part.
  run.pad = 0
  run.over = false
  // Alone with guests, nobody wants to watch them finish.
  run.solo = !!skills && me >= 0
  run.ended = null
  run.lives = (p) =>
    game.livesOf && p.ghost
      ? game.livesOf(p)
      : p.ghost && !game.pooled
        ? Math.round(p.z / (game.unit ?? 1))
        : p.lives
  run.out = (p) => !!game.stand && !run.lives(p)
  // Guests play on this phone, so there is hardly anything to wait for.
  run.delay = options.delay ?? (skills ? 0.1 : ghostDelay)
  run.world = game.make(arcadeRandom(seed), secs)
  const random = arcadeRandom(seed + 99)
  run.mugs = beers ? hideMugs(run, random) : []
  run.spots = beers ? (game.mugSpots?.(run.world, random) ?? []) : []
  run.input = { taps: 0, down: false, x: null, y: null, dx: 0, dy: 0 }
  run.players = team.map((side, seat) => {
    const mates = team
      .map((_, j) => j)
      .filter((j) => team[j] === side && (!away.includes(j) || j === seat))
    const p = { seat, team: side, idx: mates.indexOf(seat), size: mates.length }
    Object.assign(p, { x: 180, y: 0, z: 0, state: 0, n: 0, mask: 0 })
    Object.assign(p, { next: 0, did: null, mugs: beers && run.mugs })
    Object.assign(p, { beers: 0, took: 0, mugAge: 9 })
    Object.assign(p, { popAt: 9, plan: {}, trail: [], cursor: 0, of: 1 })
    if (game.stand) Object.assign(p, { lives: standLives, lasted: 0, secs })
    p.me = seat === me
    p.ghost = !p.me && !skills
    p.skill = skills?.[seat] ?? 0
    p.random = arcadeRandom(seed + seat * 7919)
    game.init(p, run)
    p.first = arcadeSample(run, p)
    return p
  })
  run.crews = [0, 1].map((side) => {
    const c = { team: side, next: 0, note: '', noteAt: -9, clean: true }
    const present = run.players.filter(
      (p) => p.team === side && !away.includes(p.seat),
    )
    c.members = present.map((p) => ({
      p,
      share: 1 / present.length,
      at: { x: p.x, y: p.y, z: p.z, state: 0, n: 0, mask: 0, score: 0 },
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
  return [run.t * 1000, x, y, p.state, p.n, p.mask, z, arcadeScore(p)].map(
    Math.round,
  )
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
  out.score = a[7]
}
function arcadeStep(run, to) {
  const { game, input } = run
  const last = run.ended ?? run.secs
  while (run.t + tickRate <= Math.min(to, last) + 1e-9) {
    run.t += tickRate
    // Keys can come faster than ticks. Each one gets a turn.
    if (!input.taps && input.presses?.length) {
      ;[input.x, input.y] = input.presses.shift()
      input.taps = 1
    }
    for (const p of run.players) {
      if (p.ghost) continue
      if (p.state === 1 && run.t >= p.until) p.state = 0
      if (game.stand && !game.pooled && p.lives) p.lasted = run.t
      if (game.stand && !p.lives) continue
      const moves = p.me
        ? game.three
          ? { ...input, ...stickFor(run) }
          : input
        : game.guest(p, run)
      game.step(p, run, tickRate, { taps: 0, x: null, ...moves })
    }
    input.taps = input.dx = input.dy = 0
    arcadeRecord(run)
  }
  const still = run.ended ?? run.secs + 1
  while (
    run.ended == null &&
    run.s + tickRate <= Math.min(to - run.delay, still) + 1e-9
  ) {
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
      game.crew(c, run, tickRate)
    }
    if (game.stand && run.s <= run.secs) standCheck(run)
  }
  // The shared part runs a beat behind, so let it catch up before scoring.
  const close = run.ended == null ? run.secs + 0.7 : run.ended + 0.5
  if (run.done == null && to >= close + run.delay) {
    const [a, b] = [0, 1].map((side) => arcadeCrew(run, side))
    run.won = a === b ? -1 : +(b > a)
    run.done = to
  }
  // Leave a moment to see who won before the results go out.
  if (to >= run.done + 1.1) run.over = true
}
// The game is over as soon as nobody is left to beat.
function standCheck(run) {
  const all = run.crews.flatMap((c) => c.members)
  const up = all.filter(
    (m) =>
      standing(run, m) &&
      // A phone that never showed up doesn't count as standing.
      (!m.p.ghost || m.p.seen || run.s < 6),
  )
  const me = run.players[run.focus]
  if (all.length > 1 && (up.length < 2 || (run.solo && run.out(me)))) {
    run.ended = run.s
    run.winner = up.length === 1 ? up[0].p.seat : -1
  }
}
const standing = (run, m) =>
  run.game.pooled ? m.p.lives > 0 : m.at.state !== 4 && m.at.score > 0
const pickMoves = ({ x, y, z, state, n, mask, score }) => ({
  x,
  y,
  z,
  state,
  n,
  mask,
  score,
})
// How far a player has got, out of 100.
const arcadeScore = (p) =>
  p.lives != null
    ? standScore(p, p.lasted)
    : p.of
      ? clamp(Math.round((100 * (p.did ?? p.n)) / p.of), 0, 100)
      : 0
// The same, at the later moment that every phone agrees on.
const arcadeShared = (run, m) => {
  const score = run.game.pooled ? arcadeScore(m.p) : m.at.score
  if (run.ended == null || !standing(run, m)) return score
  // Outlasting everybody counts as lasting all the way.
  return Math.min(100, Math.round(score + 70 * (1 - run.ended / run.secs)))
}
// A crew scores the average of its players.
const arcadeCrew = (run, side) => {
  const { members } = run.crews[side]
  const sum = members.reduce((sum, m) => sum + arcadeShared(run, m), 0)
  return Math.round(sum / (members.length || 1))
}
function arcadeOutcome(run, p) {
  const m = run.crews?.[p.team].members.find((m) => m.p === p)
  if (p.lives != null && m) {
    const of = Math.round(run.secs)
    const won = run.ended != null && standing(run, m)
    const n = won || p.lives ? of : Math.min(of - 1, Math.floor(p.lasted))
    return { score: arcadeShared(run, m), n, of, beers: p.beers }
  }
  const n = clamp(Math.round(p.did ?? p.n), 0, 999)
  const of = clamp(Math.round(p.of), 0, 999)
  return { score: arcadeScore(p), n: Math.min(n, of), of, beers: p.beers }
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

function arcadeText(pen, text, x, y, size, color) {
  pen.font = `${size}px Big, Impact, sans-serif`
  pen.textAlign = 'center'
  pen.lineWidth = Math.max(3, size / 6)
  pen.lineJoin = 'round'
  pen.strokeStyle = '#100f1acc'
  pen.strokeText(text, x, y)
  pen.fillStyle = color
  pen.fillText(text, x, y)
}
function mug(pen, x, y, size = 1) {
  pen.save()
  pen.translate(x, y)
  pen.scale(size, size)
  pen.strokeStyle = '#100f1a'
  pen.lineWidth = 7
  pen.strokeRect(5, -3, 9, 9)
  pen.fillStyle = '#100f1a'
  roundBox(pen, -11, -13, 20, 26, 4)
  pen.strokeStyle = '#ffe9b8'
  pen.lineWidth = 3
  pen.strokeRect(5, -3, 9, 9)
  pen.fillStyle = '#ffb52e'
  roundBox(pen, -9, -8, 16, 19, 3)
  pen.fillStyle = '#ffd98a'
  pen.fillRect(-6, -3, 3, 10)
  pen.fillStyle = '#ffffff'
  for (const [dx, dy, r] of [
    [-6, -8, 4],
    [0, -10, 4.5],
    [5, -8, 4],
  ])
    circleAt(pen, dx, dy, r)
  pen.restore()
}
// Your haul so far, and a cheer when it grows.
function mugHaul(pen, run, x, y) {
  const me = run.players[run.focus]
  if (!me?.mugs) return
  me.mugAge += run.beat60 / 60
  const pop = Math.max(0, 0.3 - me.mugAge) * 3
  pen.globalAlpha = me.beers ? 1 : 0.45
  mug(pen, x, y, 0.75 + pop)
  arcadeText(pen, String(me.beers), x + 22, y + 7, 19, '#ffe9b8')
  pen.globalAlpha = 1
  if (me.mugAge > 1) return
  const text = '+1 SIP TO GIVE'
  // Flat games keep their top strip free for this.
  if (!run.game.three) return arcadeText(pen, text, 180, 24, 22, '#ffd068')
  arcadeText(pen, text, 180, 132 - me.mugAge * 40, 27, '#ffd068')
}
// Everybody in one row, with the lives they have left.
function standSpot(run, p) {
  const count = run.players.length
  const x = 180 + (p.seat - (count - 1) / 2) * Math.min(76, 344 / count)
  return [spreadX(run, x), 76]
}
function lifeRow(pen, run, p, x, y, size = 4) {
  const lives = run.lives(p)
  for (let k = 0; k < standLives; k++) {
    pen.fillStyle = k < lives ? '#ff5f7e' : '#ffffff24'
    const at = x + (k - 1) * size * 2.9
    circleAt(pen, at - size * 0.5, y, size * 0.68)
    circleAt(pen, at + size * 0.5, y, size * 0.68)
    pen.beginPath()
    pen.moveTo(at - size * 1.12, y + size * 0.3)
    pen.lineTo(at + size * 1.12, y + size * 0.3)
    pen.lineTo(at, y + size * 1.6)
    pen.fill()
  }
}
function standStrip(pen, run, note) {
  for (const p of run.players) {
    const [x, y] = standSpot(run, p)
    pen.fillStyle = crewColors[p.team] + (p.me ? '50' : '20')
    roundBox(pen, x - 21, y + 1, 42, 4, 2)
    const said = note?.(p)
    if (said)
      arcadeText(pen, said.text, x, y + 22, 15, said.ok ? '#8df07f' : '#ff7a6b')
    else if (run.out(p)) arcadeText(pen, 'OUT', x, y + 21, 13, '#8b85a0')
    else lifeRow(pen, run, p, x, y + 15)
  }
}
const standWords = (pen, text, y) =>
  arcadeText(pen, text, 180, y, 30, '#8b85a0')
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
// An empty stage under a few spotlights, as wide as the screen.
function arcadeStage(pen, run) {
  const left = -run.pad,
    wide = arcadeW + 2 * run.pad
  pen.fillStyle = '#2b1f3d'
  pen.fillRect(left, 0, wide, arcadeH)
  pen.fillStyle = '#ffffff08'
  for (let x = left + 45; x < left + wide; x += 90) {
    pen.beginPath()
    pen.moveTo(x, 0)
    pen.lineTo(x - 75, arcadeH)
    pen.lineTo(x + 75, arcadeH)
    pen.fill()
  }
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
      spray(run, frame.team, x, y - 14, [crewColors[p.team], '#fff'], 6)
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
      spray(run, frame.team, c.team ? 280 : 80, 300, confetti, 18, 220)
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
  const out = run.out(p)
  const down = p.state === 1 || out
  const now = run.clock + p.seat * 0.7
  const kick = p.kick ?? 0
  p.kick = Math.max(0, kick - 0.12 * run.beat60)
  // How it moves on screen decides where it looks and whether it runs.
  const dx = clamp(x - (p.lastX ?? x), -8, 8)
  const dy = y - (p.lastY ?? y)
  p.lastX = x
  p.lastY = y
  p.face = (p.face ?? 0) * 0.8 + clamp(dx, -3, 3) * 0.2
  const running = Math.abs(dx) + Math.abs(dy) > 0.35
  const hop = mood > 0 && !down ? Math.abs(Math.sin(now * 11)) * 13 * mood : 0
  const squash =
    1 + kick * 0.16 + (mood < 0 ? 0.18 : 0) + Math.sin(now * 5) * 0.025
  pen.save()
  if ((p.ghost && !p.seen) || out) pen.globalAlpha = 0.35
  pen.translate(x, y - hop)
  if (out) pen.rotate(1.45)
  else if (down) pen.rotate(Math.sin(run.clock * 18) * 0.35)
  else pen.rotate(clamp(p.face * 0.07, -0.2, 0.2))
  // Feet
  const stride = running ? Math.sin(now * 22) * 4 : 0
  pen.fillStyle = '#100f1a'
  roundBox(pen, -10, -4 + Math.min(0, stride), 8, 6, 3)
  roundBox(pen, 2, -4 + Math.min(0, -stride), 8, 6, 3)
  pen.translate(0, -2)
  pen.scale(squash, 1 / squash)
  if (p.me) {
    pen.strokeStyle = '#fff'
    pen.lineWidth = 5
    pen.beginPath()
    pen.roundRect(-12, -29, 24, 29, 10)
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
  if (p.me && run.clock < 2.2)
    arcadeText(pen, '▼', x, y - 50 + Math.sin(run.clock * 12) * 4, 18, '#fff')
  if (!named) return
  const label = p.me ? 'YOU' : look.name
  const tint = p.me ? '#fff' : crewColors[look.team]
  arcadeText(pen, label, x, y - 36 - hop, p.me ? 15 : 12, tint)
  p.popAt += run.beat60 / 60
  if (!p.me || p.popAt > 0.55) return
  const size = p.streak > 2 ? 20 : 15
  const hot = p.streak > 2
  pen.font = `${size}px Big, Impact, sans-serif`
  const inset = Math.min(180, pen.measureText(p.pop).width / 2 + 5)
  arcadeText(
    pen,
    p.pop,
    clamp(x, inset - run.pad, arcadeW + run.pad - inset),
    Math.max(size + 3, y - 52 - p.popAt * 34),
    size,
    hot ? '#ffd068' : '#8df07f',
  )
}
function arcadeDraw(pen, run, clock, looks) {
  const { game } = run
  // Frames since the last draw, so a 120 Hz phone animates at the same speed.
  run.beat60 = clamp((clock - (run.clock ?? clock)) * 60, 0, 4)
  run.clock = clock
  const live = run.players.some((p) => p.ghost)
  pen.fillStyle = '#100f1a'
  pen.fillRect(-run.pad, 0, arcadeW + 2 * run.pad, arcadeH)
  if (game.three) arcadeDraw3(pen, run, clock, looks)
  else {
    const inside = run.players.slice().sort((a, b) => !!a.me - !!b.me)
    const own = run.focus >= 0 || !live
    const t = clamp(own ? clock : run.s, 0, run.secs)
    pen.save()
    if (run.shake > 0 && own && !calmArcade()) {
      pen.translate(Math.sin(clock * 90) * 5 * run.shake, 0)
      run.shake = Math.max(0, run.shake - 0.05 * run.beat60)
    }
    game.draw(pen, run, run.crews[0], t)
    const spots = inside.map((p) => game.place(p, run))
    arcadeJuice(run, { team: -1 }, inside, spots, own)
    inside.forEach((p, i) => {
      const [x, y] = spots[i]
      let mood = run.crews[p.team].cheer ?? 0
      if (run.done != null && run.won >= 0) mood = run.won === p.team ? 1 : -1
      // In a pile-up only the front name stays readable.
      const named = !spots
        .slice(i + 1)
        .some(([a, b]) => Math.abs(a - x) < 34 && Math.abs(b - y) < 16)
      arcadeHero(pen, run, p, x, y, looks[p.seat], named, mood)
    })
    for (const crew of run.crews)
      crew.cheer = Math.max(0, (crew.cheer ?? 0) - 0.025 * run.beat60)
    drawBits(pen, run, -1)
    pen.restore()
  }
  if (!game.three) mugHaul(pen, run, 16 - run.pad, 15)
  const left = run.secs - clock
  if (left > 0 && left <= 5 && run.ended == null) {
    const size = 38 + (left % 1) * 16
    arcadeText(pen, String(Math.ceil(left)), 330, 42, size, '#ff7a6b')
  }
}
