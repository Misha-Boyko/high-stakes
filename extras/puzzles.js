// The precision games for Double Agent: copy it, cut it, pour it, draw it, plug
// it. Everybody gets the same puzzle at the same moment. Answer before the
// time runs out and close enough, or lose a life. Each round is quicker and
// stricter than the last, and the last one standing wins.
const puzzleTop = 116
const puzzleSum = (list) => list.reduce((a, b) => a + b, 0)
const puzzlePick = (random, list) => list[Math.floor(random() * list.length)]
function puzzleShuffle(random, list) {
  return list
    .map((v) => [random(), v])
    .sort((a, b) => a[0] - b[0])
    .map((v) => v[1])
}
// When each round starts, when answers close, and how strict it is.
function puzzlePlan(secs, [slow, quick], [easy, hard], show = 2) {
  const plan = []
  // The short demo between games has to fit a whole round.
  const rush = secs < 20 ? 0.55 : 1
  for (let at = 0.8; ;) {
    const share = Math.min(1, plan.length / 9)
    const end = at + (slow + (quick - slow) * share) * rush
    if (end + show > secs && plan.length) return plan
    const need = easy + (hard - easy) * share
    plan.push({ at, end, next: end + show, need })
    at = end + show
  }
}
const puzzle = {
  touch: true,
  stand: true,
  init(p) {
    // z carries lives and x the latest answer, so every screen can show them.
    Object.assign(p, { x: 0, y: 0, z: p.lives, wait: 0, seen: null })
    this.reset(p)
  },
  reset() {},
  crew() {},
  step(p, run, dt, input) {
    const item = run.world.list[p.next]
    if (!item || run.t < item.at) return
    if (run.t < item.end) {
      if (!p.seen) this.play(p, run, dt, input, item)
      return
    }
    if (!p.seen) this.late(p, run, item)
    if (run.t < item.next) return
    p.seen = null
    p.next++
    p.wait = run.t
    this.reset(p)
  },
  late(p, run) {
    this.mark(p, run, false, 0, 'TOO SLOW')
  },
  // One answer a round. `value` is what the others get to see of it.
  mark(p, run, ok, value, word) {
    const item = run.world.list[p.next]
    p.seen = { ok, at: run.t, word }
    p.x = 2000 * (p.next + 1) + 1000 * ok + clamp(Math.round(value), 0, 999)
    if (ok) good(p, item.i)
    else loseLife(p, run)
    p.z = p.lives
    p.pop = word
    p.popAt = 0
  },
  // What a player's last answer was, once the round is over for everybody.
  answer(p, run, t) {
    const i = this.round(run, t)
    const item = run.world.list[i]
    if (!item || t < item.end || Math.floor(p.x / 2000) !== i + 1) return null
    const v = Math.round(p.x % 2000)
    return { ok: v >= 1000, text: this.say(v % 1000) }
  },
  round(run, t) {
    const i = run.world.list.findIndex((item) => t < item.next)
    return i < 0 ? run.world.list.length : i
  },
  place: (p, run) => standSpot(run, p),
  draw(pen, run, c, t) {
    const { pad } = run
    pen.fillStyle = '#241f38'
    pen.fillRect(-pad, 0, arcadeW + 2 * pad, arcadeH)
    const me = run.players[run.focus]
    standStrip(pen, run, (p) => this.answer(p, run, t))
    const [left, wide] = [4 - pad, 352 + 2 * pad]
    pen.fillStyle = '#17132a'
    roundBox(pen, left, puzzleTop, wide, arcadeH - puzzleTop - 4, 14)
    // A TV, or somebody who is out, still sees the puzzle.
    let p = me
    if (!me || run.out(me)) {
      p = run.watcher ??= { idx: 0, size: 1, lives: 3, watch: true }
      const now = this.round(run, t)
      if (p.next !== now) {
        Object.assign(p, { next: now, seen: null })
        this.reset(p)
      }
    }
    const item = run.world.list[p.next]
    if (!item) return
    if (t < item.at) return standWords(pen, 'GET READY', 270)
    this.desk(pen, run, p, t, item)
    const share = clamp((item.end - t) / (item.end - item.at), 0, 1)
    pen.fillStyle = share < 0.3 ? '#ff5f56' : '#ffd068'
    pen.fillRect(left + 12, puzzleTop + 3, (wide - 24) * share, 5)
    if (p.watch && me) standWords(pen, 'YOU’RE OUT', 392)
    else if (p.seen && !p.seen.ok) {
      const age = run.t - p.seen.at
      pen.fillStyle = '#ff3f4a'
      pen.globalAlpha = 0.3 * clamp(1 - age * 2, 0, 1)
      roundBox(pen, left, puzzleTop, wide, arcadeH - puzzleTop - 4, 14)
      pen.globalAlpha = 1
    }
  },
}
// This one is worth a sip.
function puzzleMug(pen, run, i, x, y) {
  if (!run.mugs.includes(i)) return
  mug(pen, x, y, 1.1 + 0.1 * Math.sin(run.clock * 8))
}
const puzzleInk = (seen) => (seen.ok ? '#8df07f' : '#ff7a6b')
// The bottom line: how close you have to be, then how it went.
function puzzleFoot(pen, p, text) {
  if (!p.seen) return arcadeText(pen, text, 180, 406, 17, '#b9b2cf')
  const life = p.seen.ok ? '' : ' · LOST A LIFE'
  arcadeText(pen, p.seen.word + life, 180, 408, 22, puzzleInk(p.seen))
}
// How a guest does: just inside the limit, or well outside it.
const guestMiss = (p, item) =>
  guestNails(p, item.i) ? p.random() * 0.8 * item.need : 2.2 * item.need
const guestReady = (p, run, item, share = 0.55) => {
  p.wait = Math.max(p.wait, item.at)
  p.pace ??= 0.75 + p.random() * 0.5
  return run.t >= item.at + (item.end - item.at) * share * p.pace
}
// One straight swipe across the desk. Returns both ends when it's done.
function puzzleSwipe(p, run, input) {
  if (!p.me) return input.cut
  if (input.taps) {
    p.from = input.from
    p.to = [input.x, input.y]
  } else if (p.from) {
    if (input.x != null) p.to = [input.x, input.y]
    if (input.down) return
    const [a, b] = [p.from, p.to]
    p.from = null
    // Too short to be a cut. Swipe again.
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 45) return [a, b]
  }
}
// The line a cut would follow, all the way across.
function puzzleLine(pen, run, a, b, dashed = true) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const far = 500 / (Math.hypot(dx, dy) || 1)
  pen.save()
  pen.beginPath()
  pen.rect(4 - run.pad, puzzleTop, 352 + 2 * run.pad, arcadeH - puzzleTop - 4)
  pen.clip()
  if (dashed) pen.setLineDash([9, 7])
  pen.lineWidth = 4
  pen.strokeStyle = '#ffffff'
  pen.beginPath()
  pen.moveTo(a[0] - dx * far, a[1] - dy * far)
  pen.lineTo(a[0] + dx * far, a[1] + dy * far)
  pen.stroke()
  pen.restore()
}

// ---- Copy Cat
const copyBox = { own: [138, 164, 208], card: [14, 184, 112] }
const copyTwists = {
  '': (x, y) => [x, y],
  mirror: (x, y, n) => [n - 1 - x, y],
  flip: (x, y, n) => [x, n - 1 - y],
  turn: (x, y, n) => [n - 1 - y, x],
}
const copySays = {
  '': 'COPY IT',
  mirror: 'MIRROR IT',
  flip: 'UPSIDE DOWN',
  opposite: 'THE OPPOSITE',
  turn: 'TURN IT RIGHT ↻',
}
// On a computer every square has a key, laid out like the squares.
const copyKeys = { 3: 'qweasdzxc', 4: '1234qwerasdfzxcv' }
function copySpot(n, cell) {
  const [left, top, wide] = copyBox.own
  const size = wide / n
  return [
    left + ((cell % n) + 0.5) * size,
    top + (Math.floor(cell / n) + 0.5) * size,
  ]
}
function copyCell(n, { x, y }) {
  const [left, top, wide] = copyBox.own
  const [col, row] = [x - left, y - top].map((v) => Math.floor((v * n) / wide))
  return col < 0 || row < 0 || col >= n || row >= n ? -1 : row * n + col
}
arcade.push({
  ...puzzle,
  name: 'Copy Cat',
  how: 'Copy the pattern before time runs out. Read the twist first.',
  button: 'TAP the same squares',
  pc: 'CLICK the squares, or use their KEYS',
  roast: 'would fail a captcha.',
  say: (v) => (v / 10).toFixed(1) + 's',
  press(key, run, p) {
    const n = run.world.list[p.next]?.n
    const cell = copyKeys[n]?.indexOf(key) ?? -1
    return cell < 0 ? null : copySpot(n, cell)
  },
  make(random, secs) {
    const plan = puzzlePlan(secs, [8, 3.6], [0, 0], 1.6)
    let bag = []
    const list = plan.map((when, i) => {
      if (!bag.length)
        bag = puzzleShuffle(random, ['mirror', 'flip', 'opposite', 'turn'])
      const twist = i < 2 || i % 4 === 0 ? '' : bag.pop()
      const n = i > 4 && twist !== 'opposite' ? 4 : 3
      const count = twist === 'opposite' ? 5 : Math.min(4 + (i >> 2), 6)
      const all = Array.from({ length: n * n }, (_, cell) => cell)
      const card = puzzleShuffle(random, all).slice(0, count)
      const answer =
        twist === 'opposite'
          ? all.filter((cell) => !card.includes(cell))
          : card.map((cell) => {
              const at = [cell % n, Math.floor(cell / n), n]
              const [x, y] = copyTwists[twist](...at)
              return y * n + x
            })
      return { i, ...when, n, twist, card, answer }
    })
    return { list }
  },
  reset(p) {
    p.filled = []
    p.slipAt = -9
  },
  play(p, run, dt, input, item) {
    if (!input.taps) return
    const cell = copyCell(item.n, input)
    if (cell < 0 || p.filled.includes(cell)) return
    if (!item.answer.includes(cell)) {
      // Start this one again, so hammering every square gets you nowhere.
      p.filled = []
      p.slipAt = run.t
      if (p.me) tone(150, 0.12, 0.05)
      return
    }
    p.filled.push(cell)
    if (p.me) tone(420 + p.filled.length * 60, 0.05, 0.03)
    if (p.filled.length === item.answer.length)
      this.mark(p, run, true, 10 * (run.t - item.at), 'COPIED')
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || !guestNails(p, item.i)) return {}
    if (!guestReady(p, run, item, 0.35) || run.t < p.wait) return {}
    p.wait = run.t + (item.end - item.at) * 0.05
    const [x, y] = copySpot(item.n, item.answer[p.filled.length])
    return { taps: 1, x, y }
  },
  desk(pen, run, p, t, { i, n, twist, card, answer }) {
    const ink = twist ? '#ffd068' : '#ffffff'
    arcadeText(pen, copySays[twist], 180, 152, twist ? 28 : 24, ink)
    const grid = ([x, y, wide], lit, color) => {
      const size = wide / n
      for (let cell = 0; cell < n * n; cell++) {
        pen.fillStyle = lit.includes(cell) ? color : '#3d365c'
        roundBox(
          pen,
          x + (cell % n) * size + 2,
          y + Math.floor(cell / n) * size + 2,
          size - 4,
          size - 4,
          size / 7,
        )
      }
    }
    grid(copyBox.card, card, '#ff7eb6')
    const slip = run.t - p.slipAt < 0.25
    const show = p.seen && !p.seen.ok ? answer : p.filled
    grid(copyBox.own, show, p.seen && !p.seen.ok ? '#ff7a6b' : '#8df07f')
    if (slip) {
      pen.fillStyle = '#ff3f4a50'
      roundBox(pen, ...copyBox.own, copyBox.own[2], 12)
    }
    if (p.me && !run.thumbs)
      [...copyKeys[n]].forEach((key, cell) => {
        const [x, y] = copySpot(n, cell)
        pen.fillStyle = '#ffffff40'
        pen.font = '15px Big, Impact, sans-serif'
        pen.textAlign = 'center'
        pen.fillText(key.toUpperCase(), x, y + 5)
      })
    puzzleMug(pen, run, i, 68, 336)
    puzzleFoot(pen, p, '')
  },
})

// ---- Split the Steak
const cutMiddle = [180, 276]
// Each shape is a list of corners, up to about 1 from the middle.
const cutShapes = {
  steak(random) {
    const [a, b] = [random() * 6.3, random() * 6.3]
    return Array.from({ length: 40 }, (_, k) => {
      const turn = (k / 40) * 6.2832
      const far =
        0.86 + 0.13 * Math.sin(2 * turn + a) + 0.1 * Math.sin(3 * turn + b)
      return [Math.cos(turn) * far * 1.15, Math.sin(turn) * far]
    })
  },
  heart: () =>
    Array.from({ length: 40 }, (_, k) => {
      const t = (k / 40) * 6.2832
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t)
      return [Math.sin(t) ** 3, -(y - Math.cos(4 * t)) / 16]
    }),
  star: () =>
    Array.from({ length: 10 }, (_, k) => {
      const far = k % 2 ? 0.48 : 1.08
      const turn = (k / 10) * 6.2832 - Math.PI / 2
      return [Math.cos(turn) * far, Math.sin(turn) * far]
    }),
  brick: () => [
    [-1, -0.9],
    [0, -0.9],
    [0, 0],
    [1, 0],
    [1, 0.9],
    [-1, 0.9],
  ],
  wedge: () => [
    [-1.1, 0.8],
    [1.1, 0.8],
    [0.35, -0.95],
  ],
}
const cutPaint = {
  steak: ['#b8433f', '#f6dcc8'],
  heart: ['#ff5f8f', '#ffc2d6'],
  star: ['#ffc83d', '#fff0b8'],
  brick: ['#59a6e8', '#c4e4ff'],
  wedge: ['#f0a43c', '#ffe3ad'],
}
const cutArea = (list) =>
  Math.abs(
    list.reduce((sum, [x, y], i) => {
      const [a, b] = list[(i + 1) % list.length]
      return sum + x * b - a * y
    }, 0) / 2,
  )
// The part of a shape on one side of the line through a and b.
function cutSide(list, a, b, side) {
  const off = ([x, y]) =>
    side * ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]))
  const out = []
  list.forEach((p, i) => {
    const q = list[(i + 1) % list.length]
    const [d, e] = [off(p), off(q)]
    if (d >= 0) out.push(p)
    if (d >= 0 === e >= 0) return
    const share = d / (d - e)
    out.push([p[0] + (q[0] - p[0]) * share, p[1] + (q[1] - p[1]) * share])
  })
  return out
}
// How big the smaller piece is, in percent.
function cutShare(list, a, b) {
  const share = (100 * cutArea(cutSide(list, a, b, 1))) / cutArea(list)
  return Math.min(share, 100 - share)
}
arcade.push({
  ...puzzle,
  name: 'Split the Steak',
  how: 'One swipe, one cut. Slice off exactly what it asks for, or lose a life.',
  button: 'SWIPE to slice',
  desktopGoal: 'Make one cut to hit the target portion or lose a life.',
  pc: 'DRAG a line to slice',
  roast: 'should not be trusted with the bill.',
  say: (v) => (v / 10).toFixed(1) + '%',
  make(random, secs) {
    const shapes = puzzleShuffle(random, ['heart', 'star', 'brick', 'wedge'])
    const deal = () => puzzleShuffle(random, [50, 25, 33, 40, 20, 10, 30, 15])
    const asks = [50, ...deal(), ...deal()]
    const plan = puzzlePlan(secs, [8.5, 4.5], [9, 2.5], 2.2)
    const list = plan.map((when, i) => {
      const kind = i % 2 ? shapes[(i >> 1) % 4] : 'steak'
      // Later on some of the plates turn while you aim.
      const spin = i > 3 && i % 3 === 2 ? (random() < 0.5 ? -0.5 : 0.5) : 0
      const turn = kind === 'heart' ? 0 : (random() - 0.5) * 1.2
      const [c, s] = [Math.cos(turn) * 100, Math.sin(turn) * 100]
      const points = cutShapes[kind](random).map(([x, y]) => [
        cutMiddle[0] + x * c - y * s,
        cutMiddle[1] + x * s + y * c,
      ])
      return { i, ...when, ask: asks[i % asks.length], kind, points, spin }
    })
    return { list }
  },
  reset(p) {
    p.from = p.cut = p.shape = null
  },
  // Where the corners are now, on a plate that may be turning.
  shape(item, t, points = item.points) {
    if (!item.spin) return points
    const turn = Math.max(0, t - item.at) * item.spin
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    return points.map(([x, y]) => {
      const [dx, dy] = [x - cutMiddle[0], y - cutMiddle[1]]
      return [cutMiddle[0] + dx * c - dy * s, cutMiddle[1] + dx * s + dy * c]
    })
  },
  play(p, run, dt, input, item) {
    const cut = puzzleSwipe(p, run, input)
    if (!cut) return
    p.shape = this.shape(item, run.t)
    p.cut = cut
    p.got = cutShare(p.shape, ...cut)
    const off = Math.abs(p.got - item.ask)
    const ok = off <= item.need && p.got > 0.5
    const word = !ok ? 'BUTCHERED' : off < 1 ? 'SURGICAL' : 'NICE CUT'
    this.mark(p, run, ok, p.got * 10, word)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || !guestReady(p, run, item)) return {}
    const points = this.shape(item, run.t)
    const miss = guestMiss(p, item)
    const want = item.ask + (item.ask > 25 ? -miss : miss)
    const turn = p.random() * 6.3
    const [c, s] = [Math.cos(turn), Math.sin(turn)]
    // Slide the line across until the piece it cuts off is big enough.
    for (let far = -150; far < 150; far += 0.5) {
      const [x, y] = [cutMiddle[0] + c * far, cutMiddle[1] + s * far]
      const a = [x - s * 160, y + c * 160]
      const b = [x + s * 160, y - c * 160]
      if (cutShare(points, a, b) >= Math.min(want, 49)) return { cut: [a, b] }
    }
    return {}
  },
  desk(pen, run, p, t, item) {
    const { i, ask, kind, need } = item
    const points = p.shape ?? this.shape(item, Math.min(t, item.end))
    const [fill, rim] = cutPaint[kind]
    const text = ask === 50 ? 'CUT IT IN HALF' : `CUT OFF ${ask}%`
    arcadeText(pen, text, 172, 156, 30, '#fff')
    puzzleMug(pen, run, i, 326, 150)
    puzzleFoot(pen, p, `WITHIN ${need.toFixed(1)}% OR LOSE A LIFE`)
    const shape = (list) => {
      pen.beginPath()
      for (const [x, y] of list) pen.lineTo(x, y)
      pen.closePath()
      pen.lineJoin = 'round'
      pen.lineWidth = 12
      pen.strokeStyle = rim
      pen.stroke()
      pen.fillStyle = fill
      pen.fill()
    }
    if (!p.cut) {
      shape(points)
      if (kind === 'steak') {
        const bone = [[cutMiddle[0] + 46, cutMiddle[1] - 14]]
        const [at] = this.shape(item, Math.min(t, item.end), bone)
        pen.fillStyle = rim
        circleAt(pen, ...at, 13)
        pen.fillStyle = '#fff8ee'
        circleAt(pen, ...at, 7)
      }
      if (p.from && !p.seen) puzzleLine(pen, run, p.from, p.to)
      return
    }
    const [a, b] = p.cut
    const long = Math.hypot(b[0] - a[0], b[1] - a[1])
    const gap = 9 * Math.min(1, (run.t - p.seen.at) * 8)
    const halves = [1, -1].map((side) => cutSide(points, a, b, side))
    const small = +(cutArea(halves[1]) < cutArea(halves[0]))
    halves.forEach((half, n) => {
      if (half.length < 3) return
      const side = n ? -1 : 1
      pen.save()
      pen.translate(
        (-(b[1] - a[1]) / long) * gap * side,
        ((b[0] - a[0]) / long) * gap * side,
      )
      shape(half)
      if (n === small) {
        const [x, y] = drawFit(half).middle
        const share = p.got.toFixed(1) + '%'
        arcadeText(pen, share, clamp(x, 60, 300), y + 10, 32, puzzleInk(p.seen))
      }
      pen.restore()
    })
  },
})

// ---- Split the Pitcher
// How wide each glass is, from the bottom to the top. A full glass holds the
// whole pitcher, but half way up is rarely half.
const pourGlasses = {
  mug: () => 1,
  pint: (h) => 0.6 + 0.4 * h,
  martini: (h) => 0.08 + 0.92 * h,
  hourglass: (h) => 1 - 0.68 * Math.sin(h * Math.PI),
  boot: (h) => (h < 0.36 ? 1 : 0.52 + 0.12 * h),
  bulb: (h) => 0.4 + 0.6 * Math.sin(Math.min(1, h * 1.15) * Math.PI * 0.8),
}
// How high the beer stands when a share of the glass is full.
function pourHeight(kind, share) {
  const wide = pourGlasses[kind]
  const steps = Array.from({ length: 60 }, (_, k) => wide((k + 0.5) / 60) ** 2)
  let left = share * puzzleSum(steps)
  const k = steps.findIndex((v) => (left -= v) <= 0)
  return share <= 0 ? 0 : k < 0 ? 1 : (k + 1 + left / steps[k]) / 60
}
arcade.push({
  ...puzzle,
  name: 'Split the Pitcher',
  how: 'Your crew shares a pitcher. Pour your part, by eye. One pour each.',
  button: 'HOLD to pour, LET GO to stop',
  pc: 'HOLD SPACE or the mouse to pour',
  roast: 'poured blindfolded.',
  hold: true,
  say: (v) => (v / 10).toFixed(0) + '%',
  make(random, secs) {
    const deal = () =>
      puzzleShuffle(random, ['martini', 'hourglass', 'bulb', 'boot'])
    const kinds = ['pint', ...deal(), ...deal(), ...deal(), ...deal()]
    const list = puzzlePlan(secs, [8, 5.5], [9, 3]).map((when, i) => {
      // Split 100 between 1, 2, 3 or 4 people, nobody getting next to nothing.
      const shares = [1, 2, 3, 4].map((size) => {
        if (size === 1) return [35 + 5 * Math.floor(random() * 8)]
        const least = size === 4 ? 10 : 15
        let left = (100 - least * size) / 5
        const parts = Array(size).fill(least)
        while (left-- > 0) parts[Math.floor(random() ** 1.6 * size)] += 5
        return puzzleShuffle(random, parts)
      })
      return { i, ...when, kind: kinds[i % kinds.length], shares }
    })
    return { list }
  },
  reset(p) {
    p.y = p.poured = 0
    p.pouring = false
  },
  ask: (item, p) => item.shares[p.size - 1][p.idx],
  judge(p, run, item) {
    const off = Math.abs(p.y - this.ask(item, p))
    const ok = off <= item.need
    const word = !ok ? 'PARTY FOUL' : off < 1.5 ? 'ON THE DOT' : 'CHEERS'
    this.mark(p, run, ok, p.y * 10, word)
  },
  late(p, run, item) {
    if (p.y > 4) this.judge(p, run, item)
    else puzzle.late.call(this, p, run)
  },
  play(p, run, dt, input, item) {
    // A thumb still down from the last glass has to lift first.
    if (input.taps) p.pouring = true
    if (!p.pouring) return
    if (input.down) {
      p.poured += dt
      p.y = Math.min(100, p.y + (15 + 20 * Math.min(1, p.poured)) * dt)
      if (p.me && run.t > (p.glug ?? 0)) {
        p.glug = run.t + 0.11
        tone(200 + p.y * 4, 0.05, 0.03)
      }
      // A slip of the thumb is not a pour.
    } else if (p.y > 4) this.judge(p, run, item)
    if (p.y >= 100 && !p.seen) this.judge(p, run, item)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || run.t < item.at + 0.3 + p.idx * 0.1) return {}
    p.aim ??= {}
    const want = this.ask(item, p)
    p.aim[item.i] ??= want + guestMiss(p, item) * (want > 50 ? -1 : 1)
    const down = p.y < p.aim[item.i]
    return { down, taps: +(down && !p.pouring) }
  },
  glass(pen, kind, x, y, w, h, share, color) {
    const wide = pourGlasses[kind]
    const side = (from, to, way) => {
      for (let k = 0; k <= 20; k++) {
        const v = from + ((to - from) * k) / 20
        pen.lineTo(x + (way * w * wide(v)) / 2, y - h * v)
      }
    }
    const top = pourHeight(kind, share)
    if (top > 0) {
      pen.fillStyle = color
      pen.beginPath()
      side(0, top, -1)
      side(top, 0, 1)
      pen.fill()
      pen.fillStyle = '#fff8e6'
      const foam = w * wide(top)
      roundBox(pen, x - foam / 2, y - h * top - 4, foam, 7, 3)
    }
    pen.strokeStyle = '#d8f0ff'
    pen.lineWidth = w > 70 ? 5 : 3
    pen.lineJoin = 'round'
    pen.beginPath()
    side(1, 0, -1)
    side(0, 1, 1)
    pen.stroke()
  },
  desk(pen, run, p, t, item) {
    const { kind, i, need } = item
    const ask = this.ask(item, p)
    const text = p.watch ? 'POUR YOUR SHARE' : `POUR ${ask}%`
    arcadeText(pen, text, 200, 158, p.watch ? 28 : 38, '#ffd068')
    puzzleMug(pen, run, i, 326, 150)
    puzzleFoot(pen, p, `WITHIN ${need.toFixed(0)}% OR LOSE A LIFE`)
    const mates = p.watch ? [] : run.crews[p.team].members.map((m) => m.p)
    // What is left in the pitcher, once everybody's glass is counted.
    const rest = clamp(100 - puzzleSum(mates.map((q) => q.y)), 0, 100)
    pen.strokeStyle = '#d8f0ff'
    pen.lineWidth = 5
    pen.strokeRect(80, 194, 18, 60)
    pen.fillStyle = '#17132a'
    pen.fillRect(18, 172, 64, 140)
    pen.fillStyle = '#ffb52e'
    pen.fillRect(18, 312 - 1.34 * rest, 64, 1.34 * rest)
    pen.strokeRect(18, 172, 64, 140)
    this.glass(pen, kind, 212, 384, 122, 200, p.y / 100, '#ffb52e')
    // Your mates and what they still owe.
    mates
      .filter((q) => q !== p)
      .forEach((q, n) => {
        const y = 248 + n * 66
        this.glass(pen, kind, 326, y, 30, 46, q.y / 100, crewColors[q.team])
        arcadeText(pen, this.ask(item, q) + '%', 326, y + 15, 13, '#c1bbd0')
      })
    if (p.seen)
      arcadeText(pen, p.y.toFixed(1) + '%', 212, 310, 48, puzzleInk(p.seen))
    else if (!p.y && !p.watch) arcadeText(pen, 'HOLD', 212, 300, 34, '#ffffff')
  },
})

// ---- Shape Up
const drawShapes = {
  circle: () => drawRing(() => 1),
  square: () => drawCorners([-1, -1, 1, -1, 1, 1, -1, 1]),
  triangle: () => drawCorners([0, -0.87, 1, 0.87, -1, 0.87]),
  heart: () => cutShapes.heart(),
  star: () => drawCorners(cutShapes.star().flat()),
  diamond: () => drawCorners([0, -1, 0.7, 0, 0, 1, -0.7, 0]),
  arrow: () =>
    drawCorners([
      -1, -0.3, 0.1, -0.3, 0.1, -0.8, 1, 0, 0.1, 0.8, 0.1, 0.3, -1, 0.3,
    ]),
  house: () => drawCorners([-0.8, 1, -0.8, -0.2, 0, -1, 0.8, -0.2, 0.8, 1]),
  bolt: () =>
    drawCorners([0.2, -1, -0.7, 0.2, -0.05, 0.2, -0.3, 1, 0.7, -0.3, 0, -0.3]),
  cross: () =>
    drawCorners([
      -0.35, -1, 0.35, -1, 0.35, -0.35, 1, -0.35, 1, 0.35, 0.35, 0.35, 0.35, 1,
      -0.35, 1, -0.35, 0.35, -1, 0.35, -1, -0.35, -0.35, -0.35,
    ]),
  moon() {
    // Two circles, the smaller one taking a bite out of the other.
    const arc = (from, to, x, size) =>
      Array.from({ length: 30 }, (_, k) => {
        const turn = from + ((to - from) * k) / 29
        return [x + Math.cos(turn) * size, Math.sin(turn) * size]
      })
    const bite = arc(6.283 - 1.433, 1.433, 0.5, 0.8)
    return drawCorners([...arc(0.915, 6.283 - 0.915, 0, 1), ...bite].flat())
  },
}
function drawRing(far) {
  return Array.from({ length: 48 }, (_, k) => {
    const turn = (k / 48) * 6.2832 - Math.PI / 2
    return [Math.cos(turn) * far(turn), Math.sin(turn) * far(turn)]
  })
}
// Turn a list of x, y, x, y corners into a closed outline.
function drawCorners(flat) {
  const list = []
  for (let i = 0; i < flat.length; i += 2) list.push([flat[i], flat[i + 1]])
  return drawEven([...list, list[0]], 72)
}
// Points spaced evenly along a line, however fast it was drawn.
function drawEven(list, count) {
  const steps = list.map((q, i) =>
    i ? Math.hypot(q[0] - list[i - 1][0], q[1] - list[i - 1][1]) : 0,
  )
  const total = puzzleSum(steps) || 1
  const out = []
  let i = 1,
    gone = 0
  for (let k = 0; k < count; k++) {
    const want = (total * k) / (count - 1)
    while (i < list.length - 1 && gone + steps[i] < want) gone += steps[i++]
    const share = steps[i] ? clamp((want - gone) / steps[i], 0, 1) : 0
    out.push(
      [0, 1].map((n) => list[i - 1][n] + (list[i][n] - list[i - 1][n]) * share),
    )
  }
  return out
}
// Move a drawing to the middle and make it a standard size.
function drawFit(list) {
  const box = [0, 1].map((n) => {
    const all = list.map((q) => q[n])
    return [Math.min(...all), Math.max(...all)]
  })
  const size = Math.max(...box.map(([a, b]) => b - a)) / 2 || 1
  const middle = box.map(([a, b]) => (a + b) / 2)
  return {
    size,
    middle,
    list: list.map((q) => q.map((v, n) => (v - middle[n]) / size)),
  }
}
// How close a stroke is to a shape. Both ways round, so a missing side costs
// as much as a stray one.
function drawPoints(stroke, kind) {
  const own = drawFit(drawEven(stroke, 72)).list
  const goal = drawFit(drawShapes[kind]()).list
  const off = (from, to) =>
    puzzleSum(
      from.map(([x, y]) =>
        Math.min(...to.map(([a, b]) => Math.hypot(a - x, b - y))),
      ),
    ) / from.length
  const miss = (off(own, goal) + off(goal, own)) / 2
  return clamp(Math.round(((0.18 - miss) / 0.14) * 100), 0, 100)
}
arcade.push({
  ...puzzle,
  name: 'Shape Up',
  how: 'Draw the shape in one stroke. Too sloppy and you lose a life.',
  button: 'DRAW it in one go',
  pc: 'DRAG to draw it in one go',
  roast: 'draws like it’s last call.',
  say: (v) => v + '%',
  make(random, secs) {
    const rest = Object.keys(drawShapes).slice(1)
    const deal = () => puzzleShuffle(random, rest)
    const kinds = ['circle', ...deal(), 'circle', ...deal()]
    const plan = puzzlePlan(secs, [8.5, 4.5], [45, 84])
    return { list: plan.map((when, i) => ({ i, ...when, kind: kinds[i] })) }
  },
  reset(p) {
    p.path = null
  },
  play(p, run, dt, input, item) {
    let { stroke } = input
    if (p.me && input.taps) p.path = [input.from]
    else if (p.me && p.path && input.x != null) {
      const [x, y] = p.path.at(-1)
      if (Math.hypot(input.x - x, input.y - y) > 3)
        p.path.push([input.x, input.y])
      if (!input.down) {
        if (drawFit(p.path).size > 40) stroke = p.path
        else {
          p.path = null
          p.pop = 'BIGGER!'
          p.popAt = 0
        }
      }
    }
    if (!stroke) return
    p.path = stroke
    const points = drawPoints(stroke, item.kind)
    const ok = points >= item.need
    const word = !ok ? 'WHAT IS THAT' : points > 94 ? 'PICASSO' : 'TIDY'
    p.got = points
    this.mark(p, run, ok, points, word)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || !guestReady(p, run, item)) return {}
    // A bad one gives up half way round.
    const right = guestNails(p, item.i)
    const all = drawShapes[item.kind]()
    const stroke = all
      .slice(0, right ? all.length : all.length / 3)
      .map((q) => q.map((v) => 200 + 90 * v + (p.random() - 0.5) * 5))
    return { stroke }
  },
  desk(pen, run, p, t, { i, kind, need }) {
    const trace = (list, x, y, size) => {
      pen.beginPath()
      for (const q of list) pen.lineTo(x + q[0] * size, y + q[1] * size)
    }
    pen.lineJoin = pen.lineCap = 'round'
    const name = kind === 'bolt' ? 'LIGHTNING' : kind.toUpperCase()
    const an = kind === 'arrow' ? 'DRAW AN ' : kind === 'bolt' ? '' : 'DRAW A '
    arcadeText(pen, an + name, 196, 158, 29, '#fff')
    puzzleMug(pen, run, i, 330, 150)
    puzzleFoot(pen, p, `${Math.ceil(need)}% NEAT OR LOSE A LIFE`)
    const goal = drawFit(drawShapes[kind]()).list
    const [gx, gy, size] = p.watch ? [180, 280, 80] : [38, 156, 22]
    trace(goal, gx, gy, size)
    pen.closePath()
    pen.lineWidth = 5
    pen.strokeStyle = '#ffd068'
    pen.stroke()
    if (p.watch) return
    if (!p.path) {
      if (!p.seen) arcadeText(pen, 'ONE STROKE, BIG', 180, 296, 24, '#6f6890')
      return
    }
    // Show the completed drawing and its guide in the space between
    // the prompt and the verdict, even for a large stroke near the edge.
    if (p.seen) {
      const fitted = drawFit(p.path)
      const size = Math.min(96, fitted.size)
      trace(goal, 180, 281, size)
      pen.closePath()
      pen.lineWidth = 12
      pen.strokeStyle = '#ffffff38'
      pen.stroke()
      trace(fitted.list, 180, 281, size)
    } else trace(p.path, 0, 0, 1)
    pen.lineWidth = 6
    pen.strokeStyle = p.seen ? puzzleInk(p.seen) : '#8fd3ff'
    pen.stroke()
    if (p.seen && p.got != null)
      arcadeText(pen, p.got + '%', 180, 300, 50, puzzleInk(p.seen))
  },
})

// ---- Plug the Hole
const plugTurn = (cells) => cells.map(([x, y]) => [-y, x])
const plugFlip = (cells) => cells.map(([x, y]) => [-x, y])
// Slide a piece into the corner, in a fixed order, so two can be compared.
function plugTidy(cells) {
  const [x, y] = [0, 1].map((n) => Math.min(...cells.map((c) => c[n])))
  return cells
    .map(([a, b]) => [a - x, b - y])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0])
}
// The same name for a piece whichever way up it is.
function plugName(cells) {
  const names = []
  for (let k = 0; k < 4; k++) {
    names.push(plugTidy(cells).join(';'))
    cells = plugTurn(cells)
  }
  return names.sort()[0]
}
function plugGrow(random, count) {
  const cells = [[0, 0]]
  while (cells.length < count) {
    const [x, y] = puzzlePick(random, cells)
    const [dx, dy] = puzzlePick(random, [
      [0, 1],
      [1, 0],
      [0, -1],
      [-1, 0],
    ])
    const next = [x + dx, y + dy]
    const all = [...cells, next]
    const fits = [0, 1].every((n) => {
      const v = all.map((c) => c[n])
      return Math.max(...v) - Math.min(...v) < 4
    })
    if (fits && !cells.some((c) => c[0] === next[0] && c[1] === next[1]))
      cells.push(next)
  }
  return cells
}
const plugBox = (n) => [10 + n * 86, 312, 82, 96]
arcade.push({
  ...puzzle,
  name: 'Plug the Hole',
  how: 'Find the piece that fits. It may be turned round. One guess.',
  button: 'TAP the piece that fits',
  pc: 'CLICK it, or press 1 2 3 4',
  roast: 'kept trying the wrong hole.',
  say: (v) => (v / 10).toFixed(1) + 's',
  press(key) {
    const n = '1234'.indexOf(key)
    return n < 0 ? null : [plugBox(n)[0] + 40, 350]
  },
  make(random, secs) {
    const plan = puzzlePlan(secs, [7.5, 3.2], [0, 0], 1.6)
    const list = []
    while (list.length < plan.length) {
      const i = list.length
      const count = i < 3 ? 4 : i < 7 ? 5 : i < 11 ? 6 : 7
      const hole = plugTidy(plugGrow(random, count))
      const names = [plugName(hole)]
      const options = [hole]
      // Later on one of the wrong ones is the right one in a mirror.
      const mirror = plugFlip(hole)
      if (i > 3 && plugName(mirror) !== names[0]) {
        names.push(plugName(mirror))
        options.push(mirror)
      }
      while (options.length < 4) {
        const other = plugGrow(random, count)
        const name = plugName(other)
        if (names.includes(name)) continue
        names.push(name)
        options.push(other)
      }
      const order = puzzleShuffle(random, [0, 1, 2, 3])
      const turned = order.map((n) => {
        let cells = options[n]
        for (let k = Math.floor(random() * 4); k > 0; k--)
          cells = plugTurn(cells)
        return plugTidy(cells)
      })
      list.push({
        i,
        ...plan[i],
        hole,
        options: turned,
        answer: order.indexOf(0),
      })
    }
    return { list }
  },
  reset(p) {
    p.guess = -1
  },
  play(p, run, dt, input, item) {
    if (!input.taps || input.y < plugBox(0)[1] - 8) return
    p.guess = clamp(Math.floor((input.x - 8) / 86), 0, 3)
    const ok = p.guess === item.answer
    const word = ok ? 'PERFECT FIT' : 'WRONG HOLE'
    this.mark(p, run, ok, 10 * (run.t - item.at), word)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || !guestReady(p, run, item)) return {}
    const n = guestNails(p, item.i) ? item.answer : (item.answer + 1) % 4
    return { taps: 1, x: plugBox(n)[0] + 40, y: 350 }
  },
  piece(pen, cells, x, y, size, color) {
    const wide = Math.max(...cells.map((c) => c[0])) + 1,
      tall = Math.max(...cells.map((c) => c[1])) + 1
    pen.fillStyle = color
    // One pixel of overlap, so a piece looks solid.
    for (const [a, b] of cells)
      pen.fillRect(
        x + (a - wide / 2) * size - 0.5,
        y + (b - tall / 2) * size - 0.5,
        size + 1,
        size + 1,
      )
  },
  desk(pen, run, p, t, { i, hole, options, answer }) {
    // A brick wall with a hole in it.
    pen.fillStyle = '#a4513f'
    roundBox(pen, 62, 130, 236, 168, 10)
    pen.fillStyle = '#7f3b2d'
    for (let row = 0; row < 9; row++) {
      pen.fillRect(62, 130 + row * 18.6, 236, 2)
      for (let k = 0; k < 6; k++)
        pen.fillRect(80 + k * 38 + (row % 2) * 19, 130 + row * 18.6, 2, 18.6)
    }
    const done = p.seen?.ok
    this.piece(pen, hole, 180, 214, 38, done ? '#8df07f' : '#0d0a18')
    puzzleMug(pen, run, i, 330, 160)
    options.forEach((cells, n) => {
      const [x, y, w] = plugBox(n)
      const h = 78
      const right = p.seen && n === answer
      const wrong = p.seen && n === p.guess && !right
      pen.fillStyle = wrong ? '#7a2a36' : right ? '#2f6b3c' : '#3a3358'
      roundBox(pen, x, y - 6, w, h, 12)
      const ink = wrong ? '#ff9a90' : right ? '#8df07f' : '#ffd068'
      this.piece(pen, cells, x + w / 2, y - 6 + h / 2, 17, ink)
      if (p.me && !run.thumbs)
        arcadeText(pen, String(n + 1), x + 11, y + 13, 15, '#c1bbd0')
    })
    puzzleFoot(pen, p, 'ONE GUESS')
  },
})

// ---- Pizza Night
// Several cuts for one plate, and every slice should be the same size.
const pizzaOrders = [
  [1, 2],
  [2, 4],
  [2, 3],
  [3, 6],
  [3, 4],
]
const pizzaShapes = {
  round: () => drawRing(() => 1).map((q) => q.map((v) => v * 1.12)),
  square: () => [
    [-1.05, -1.05],
    [1.05, -1.05],
    [1.05, 1.05],
    [-1.05, 1.05],
  ],
  heart: () => cutShapes.heart().map((q) => q.map((v) => v * 1.18)),
  long: () => [
    [-1.45, -0.7],
    [1.45, -0.7],
    [1.45, 0.7],
    [-1.45, 0.7],
  ],
}
// Every piece the cuts leave, as lists of corners.
function pizzaSlices(points, cuts) {
  let slices = [points]
  for (const [a, b] of cuts)
    slices = slices.flatMap((slice) =>
      [1, -1]
        .map((side) => cutSide(slice, a, b, side))
        .filter((half) => half.length > 2 && cutArea(half) > 12),
    )
  return slices
}
// How much of the pizza is on the wrong plate, in percent.
function pizzaMiss(points, slices, count) {
  const all = cutArea(points)
  const shares = slices.map((s) => (100 * cutArea(s)) / all)
  shares.sort((a, b) => b - a)
  while (shares.length < count) shares.push(0)
  return (
    puzzleSum(
      shares.map((v, n) => Math.abs(v - (n < count ? 100 / count : 0))),
    ) / 2
  )
}
arcade.push({
  ...puzzle,
  name: 'Pizza Night',
  how: 'Cut it into equal slices. You only get so many cuts.',
  button: 'SWIPE each cut',
  pc: 'DRAG each cut',
  roast: 'took the biggest slice.',
  say: (v) => 100 - v + '%',
  make(random, secs) {
    const list = puzzlePlan(secs, [11, 7], [16, 6], 2.6).map((when, i) => {
      const [cuts, count] = pizzaOrders[i < 4 ? i : Math.floor(random() * 5)]
      const kind =
        i < 3
          ? ['round', 'square', 'long'][i]
          : puzzlePick(random, Object.keys(pizzaShapes))
      const points = pizzaShapes[kind]().map(([x, y]) => [
        cutMiddle[0] + x * 98,
        cutMiddle[1] + y * 98,
      ])
      // Toppings, anywhere on the pizza.
      const bits = Array.from({ length: 40 }, () => [
        between(random, -1.3, 1.3),
        between(random, -0.95, 0.95),
      ])
      return { i, ...when, cuts, count, kind, points, bits }
    })
    return { list }
  },
  reset(p) {
    p.from = null
    p.cuts = []
  },
  play(p, run, dt, input, item) {
    const cut = puzzleSwipe(p, run, input)
    if (!cut) return
    p.cuts.push(cut)
    if (p.me) tone(320 + 90 * p.cuts.length, 0.07, 0.05)
    if (p.cuts.length < item.cuts) return
    p.slices = pizzaSlices(item.points, p.cuts)
    const miss = pizzaMiss(item.points, p.slices, item.count)
    const ok = miss <= item.need
    const word = !ok ? 'GREEDY' : miss < 2.5 ? 'FAIR AND SQUARE' : 'TASTY'
    this.mark(p, run, ok, miss, word)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen) return {}
    const n = p.cuts.length
    if (!guestReady(p, run, item, (0.7 * (n + 1)) / item.cuts)) return {}
    const nails = guestNails(p, item.i)
    // Side by side, or all through the middle.
    if (item.count === item.cuts + 1) {
      const want = nails ? (100 * (n + 1)) / item.count : 6 * (n + 1)
      const whole = cutArea(item.points)
      for (let x = 20; x < 340; x += 0.5) {
        const cut = [
          [x, 130],
          [x, 420],
        ]
        const left = cutArea(cutSide(item.points, ...cut, 1))
        if ((100 * left) / whole >= want) return { cut }
      }
      return {}
    }
    // A heart needs its slices uneven in angle, so aim by area.
    const [cx, cy] = tipMiddle(item.points)
    const turn = Math.PI / 2 + ((nails ? 1 : 0.3) * n * Math.PI) / item.cuts
    const [c, s] = [Math.cos(turn) * 150, Math.sin(turn) * 150]
    return {
      cut: [
        [cx - c, cy - s],
        [cx + c, cy + s],
      ],
    }
  },
  desk(pen, run, p, t, item) {
    const { i, cuts, count, points, bits, need } = item
    const text = `${count} EQUAL SLICES · ${cuts} ${cuts === 1 ? 'CUT' : 'CUTS'}`
    arcadeText(pen, text, 172, 154, 25, '#fff')
    puzzleMug(pen, run, i, 332, 148)
    puzzleFoot(pen, p, `${Math.ceil(100 - need)}% FAIR OR LOSE A LIFE`)
    const slices = p.slices && p.seen ? p.slices : [points]
    const gap = p.seen ? 9 * Math.min(1, (run.t - p.seen.at) * 8) : 0
    for (const slice of slices) {
      const [x, y] = [0, 1].map(
        (k) => puzzleSum(slice.map((q) => q[k])) / slice.length,
      )
      const far = Math.hypot(x - cutMiddle[0], y - cutMiddle[1]) || 1
      pen.save()
      pen.translate(
        ((x - cutMiddle[0]) / far) * gap,
        ((y - cutMiddle[1]) / far) * gap,
      )
      const outline = () => {
        pen.beginPath()
        for (const [x, y] of slice) pen.lineTo(x, y)
        pen.closePath()
      }
      pen.lineJoin = 'round'
      outline()
      if (!p.seen) {
        pen.lineWidth = 16
        pen.strokeStyle = '#c98240'
        pen.stroke()
      }
      pen.fillStyle = '#ffce5c'
      pen.fill()
      pen.save()
      pen.clip()
      bits.forEach(([a, b], n) => {
        pen.fillStyle = n % 3 ? '#d2453c' : '#5f9e4a'
        const spot = [cutMiddle[0] + a * 98, cutMiddle[1] + b * 98]
        circleAt(pen, ...spot, n % 3 ? 9 : 4)
      })
      pen.restore()
      if (p.seen) {
        outline()
        pen.lineWidth = 4
        pen.strokeStyle = '#c98240'
        pen.stroke()
        const share = (100 * cutArea(slice)) / cutArea(points)
        const near = Math.abs(share - 100 / count) < 14 / count
        const tint = near ? '#8df07f' : '#ff7a6b'
        arcadeText(pen, share.toFixed(0) + '%', x, y + 9, 25, tint)
      }
      pen.restore()
    }
    if (p.seen && p.cuts.length === cuts) return
    for (const [a, b] of p.cuts) puzzleLine(pen, run, a, b, false)
    if (p.from) puzzleLine(pen, run, p.from, p.to)
  },
})

// ---- Just the Tip
// Find the balance point. Get it wrong and it tips over.
const tipShapes = {
  steak: cutShapes.steak,
  wedge: cutShapes.wedge,
  brick: cutShapes.brick,
  heart: cutShapes.heart,
  hammer: () => [
    [-1.2, -0.17],
    [0.55, -0.17],
    [0.55, -0.75],
    [1.15, -0.75],
    [1.15, 0.75],
    [0.55, 0.75],
    [0.55, 0.17],
    [-1.2, 0.17],
  ],
  tee: () => [
    [-1, -0.9],
    [1, -0.9],
    [1, -0.35],
    [0.28, -0.35],
    [0.28, 1],
    [-0.28, 1],
    [-0.28, -0.35],
    [-1, -0.35],
  ],
  hook: () => [
    [-0.95, -1],
    [-0.4, -1],
    [-0.4, 0.45],
    [0.45, 0.45],
    [0.45, -0.3],
    [0.95, -0.3],
    [0.95, 1],
    [-0.95, 1],
  ],
  slope: () => [
    [-1.2, 0.7],
    [-1.2, 0.3],
    [1.2, -0.8],
    [1.2, 0.7],
  ],
}
// The middle of the weight, which may well lie outside a hook.
function tipMiddle(list) {
  let [x, y, all] = [0, 0, 0]
  list.forEach(([a, b], i) => {
    const [c, d] = list[(i + 1) % list.length]
    const part = a * d - c * b
    all += part
    x += (a + c) * part
    y += (b + d) * part
  })
  return [x / (3 * all), y / (3 * all)]
}
arcade.push({
  ...puzzle,
  name: 'Just the Tip',
  how: 'Balance it on one fingertip. Find the exact spot or it falls off.',
  button: 'TAP the balance point',
  desktopGoal: 'Find the exact balance point before it falls.',
  pc: 'CLICK the balance point',
  roast: 'missed the spot completely.',
  say: (v) => v + ' off',
  make(random, secs) {
    const deal = () => puzzleShuffle(random, Object.keys(tipShapes))
    const kinds = ['wedge', ...deal(), ...deal()]
    const paint = Object.values(cutPaint)
    const list = puzzlePlan(secs, [7, 3.5], [24, 8], 2.2).map((when, i) => {
      const kind = kinds[i % kinds.length]
      const turn = random() * 6.2832
      const [c, s] = [Math.cos(turn) * 92, Math.sin(turn) * 92]
      const raw = tipShapes[kind](random).map(([x, y]) => [
        x * c - y * s,
        x * s + y * c,
      ])
      // In the middle of the desk by its edges, so that gives nothing away.
      const { middle } = drawFit(raw)
      const points = raw.map(([x, y]) => [
        x - middle[0] + cutMiddle[0],
        y - middle[1] + cutMiddle[1],
      ])
      const paints = paint[i % paint.length]
      return { i, ...when, points, paints, middle: tipMiddle(points) }
    })
    return { list }
  },
  reset(p) {
    p.tip = null
  },
  play(p, run, dt, input, item) {
    if (!input.taps || input.y < puzzleTop + 46) return
    p.tip = [input.x, input.y]
    const [x, y] = item.middle
    const off = Math.hypot(input.x - x, input.y - y)
    const ok = off <= item.need
    const word = !ok ? 'TIMBER!' : off < 5 ? 'ROCK STEADY' : 'IT HOLDS'
    this.mark(p, run, ok, off, word)
  },
  guest(p, run) {
    const item = run.world.list[p.next]
    if (!item || p.seen || !guestReady(p, run, item)) return {}
    const far = guestMiss(p, item)
    const turn = p.random() * 6.3
    const [x, y] = item.middle
    const spot = [x + Math.cos(turn) * far, y + Math.sin(turn) * far]
    return { taps: 1, x: spot[0], y: Math.max(puzzleTop + 47, spot[1]) }
  },
  desk(pen, run, p, t, { i, points, paints, middle, need }) {
    const [fill, rim] = paints
    arcadeText(pen, 'WHERE DOES IT BALANCE?', 168, 154, 24, '#fff')
    puzzleMug(pen, run, i, 332, 148)
    puzzleFoot(pen, p, 'OFF THE SPOT = LOSE A LIFE')
    pen.save()
    if (p.tip) {
      // It leans towards its heavy side, and a bad one falls off.
      const age = run.t - p.seen.at
      const off = Math.hypot(middle[0] - p.tip[0], middle[1] - p.tip[1])
      const way = middle[0] >= p.tip[0] ? 1 : -1
      const steady = Math.sin(age * 16) * 0.05 * Math.exp(-age * 3)
      const fall = p.seen.ok ? 0 : age * age * 1.8
      const lean =
        (p.seen.ok ? (0.12 * off) / need : 0.5) * Math.min(1, age * 2)
      pen.beginPath()
      pen.rect(4, puzzleTop, 352, 276)
      pen.clip()
      pen.translate(p.tip[0], p.tip[1] + fall * 110)
      pen.rotate(steady + way * (lean + fall))
      pen.translate(-p.tip[0], -p.tip[1])
    }
    pen.beginPath()
    for (const [x, y] of points) pen.lineTo(x, y)
    pen.closePath()
    pen.lineJoin = 'round'
    pen.lineWidth = 10
    pen.strokeStyle = rim
    pen.stroke()
    pen.fillStyle = fill
    pen.fill()
    pen.restore()
    if (!p.seen) return
    // Where it really was.
    pen.strokeStyle = '#8df07f'
    pen.lineWidth = 3
    pen.beginPath()
    pen.arc(...middle, need, 0, 7)
    pen.stroke()
    pen.fillStyle = '#8df07f'
    circleAt(pen, ...middle, 4)
    if (!p.tip) return
    pen.fillStyle = '#fff'
    circleAt(pen, ...p.tip, 6)
  },
})
