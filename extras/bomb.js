// Hot Potato, a typing game for Double Agent. Type a word with the bomb's
// letters to throw it to the next player, rivals included. Bombs pile up on
// whoever is slow, and each one that goes off costs a life.
//
// Each player shares how far they have passed each of the three bombs, in the
// numbers other games use for x, y and z. Every phone works out from those who
// is holding what, so nobody has to referee. Words never leave your own phone.
const bombAxes = ['x', 'y', 'z']
// Seconds into the game when each bomb arrives.
const bombDrops = [0.8, 14, 34]
// Every group fits plenty of everyday words.
const bombLetters = [
  'IN ER ST RE AN ON AT AR TE LE CH SH LL OO CK BL PL OU EA'.split(' '),
  'ING ENT CON PRO TER AND ALL PER ANT ATE ION OUT EAT ASS LIC'.split(' '),
  'OUS IVE ARD HOR TIT BUT HUM BED SPA GRI TIE KIN MOU BAN CUM'.split(' '),
]
const bombKeys = ['QWERTYUIOP', 'ASDFGHJKL', '<ZXCVBNM>']
const bombKeyTop = 266,
  bombKeyH = 50
// The word list, one word per line. It loads when a room opens the game.
let lexicon = '',
  lexiconBusy = false
async function loadLexicon() {
  if (lexicon || lexiconBusy) return
  lexiconBusy = true
  try {
    const res = await fetch('/lexicon.txt')
    if (res.ok) lexicon = '\n' + (await res.text())
  } catch {
    // Tried again on the next redraw. Until then any likely word will do.
  } finally {
    lexiconBusy = false
  }
}
const isWord = (w) =>
  lexicon ? lexicon.includes('\n' + w + '\n') : /[aeiouy]/.test(w)
// Why a word doesn't count, or nothing when it does.
function bombFault(word, letters, used) {
  if (!word.includes(letters.toLowerCase())) return 'NEEDS ' + letters
  if (word.length < 3) return 'TOO SHORT'
  if (used.includes(word)) return 'USED IT'
  return isWord(word) ? '' : 'NOT A WORD'
}
function bombKeyBox(row, col) {
  // The bottom row has two wide keys, for delete and throw.
  if (row < 2) {
    const count = bombKeys[row].length
    return [180 + (col - count / 2) * 36, bombKeyTop + row * bombKeyH, 36]
  }
  const x = col === 0 ? 0 : 54 + (col - 1) * 36
  return [x, bombKeyTop + 2 * bombKeyH, col % 8 === 0 ? 54 : 36]
}
function bombKeyAt({ x, y }) {
  const row = Math.floor((y - bombKeyTop) / bombKeyH)
  const keys = bombKeys[row]
  if (!keys) return ''
  // Gaps at the edges belong to the nearest key.
  const col = [...keys].findIndex((_, i) => {
    const [left, , width] = bombKeyBox(row, i)
    return x < left + width
  })
  return keys.at(col)
}
// A word this long earns a sip to give away.
const bombLong = 8
const bombFuse = (hop) => Math.max(3.5, 10.5 - 0.28 * hop)
// The next seat round the table that is still in.
function bombNext(run, seat) {
  const { ring } = run
  const at = ring.indexOf(seat)
  for (let k = 1; k <= ring.length; k++) {
    const next = ring[(at + k) % ring.length]
    if (run.players[next].lives) return next
  }
  return seat
}
const bombOut = (bomb, run) => run.s >= bomb.at && run.s <= run.secs
// Everything a player holds, oldest first. Yours leave the moment you throw.
function bombPile(p, run) {
  return run.bombs
    .filter(
      (bomb) =>
        bombOut(bomb, run) &&
        bomb.seat === p.seat &&
        Math.floor(p[bomb.axis] + 1e-6) <= bomb.hop,
    )
    .sort((a, b) => a.since - b.since)
}
const bombText = (bomb, run) => run.world.letters[bomb.i][bomb.hop % 40]

// ---- What every typing game shares
// Letters fill p.typed. Enter hands the word to `judge`, which says what is
// wrong with it, or nothing when it took the word.
function typeInto(p, run, keys, judge) {
  for (const key of keys) {
    if (key === '<') {
      p.typed = p.typed.slice(0, -1)
      p.fault = ''
    } else if (key === '>') {
      if (!p.typed) continue
      const word = p.typed.toLowerCase()
      p.fault = judge(word)
      if (!p.fault) {
        p.used.push(word)
        return
      }
      p.faultAt = run.t
      buzz(35)
      tone(180, 0.12, 0.04)
    } else {
      // After a miss, typing starts a new word. Delete fixes the old one.
      p.typed = ((p.fault ? '' : p.typed) + key).slice(0, 15)
      p.fault = ''
    }
  }
}
// The letters you need, what you have typed, and how long you have left.
function typeBox(pen, run, p, box) {
  const { letters, idle, burn, hot, hint } = box
  // A phone needs the room for its keyboard. A computer gets it big.
  const [x, y, w, h, big, small] = run.thumbs
    ? [8, 206, 344, 50, 32, 26]
    : [-20, 292, 400, 104, 74, 46]
  if (idle)
    return arcadeText(pen, idle, 180, y + h / 2 + 4, small - 4, '#c1bbd0')
  const off = p.fault ? Math.sin((run.t - p.faultAt) * 45) * 5 : 0
  const calm = calmArcade() || run.t - (p.faultAt ?? -9) > 0.3
  pen.fillStyle = hot ? '#6b1f2b' : '#191822'
  roundBox(pen, x, y, w, h, 12)
  pen.fillStyle = hot ? '#ff5f56' : '#ffd068'
  pen.fillRect(x + 10, y + h - 8, (w - 20) * clamp(burn, 0, 1), h / 14)
  const room = run.thumbs ? 90 : 130
  arcadeText(
    pen,
    letters,
    x + room / 2,
    y + h * 0.66,
    letters.length > 2 ? big * 0.85 : big,
    '#ffd068',
  )
  const text = p.typed || hint
  const blink = p.typed && !p.fault && run.clock % 1 < 0.5 ? '_' : ''
  // Long words shrink to fit.
  const size = Math.min(
    p.typed ? small : small * 0.6,
    (w - room - 20) / (text.length * 0.47),
  )
  arcadeText(
    pen,
    text + blink,
    x + room + (w - room) / 2 - 6 + (calm ? 0 : off),
    y + h * (p.fault ? 0.5 : 0.62),
    size,
    p.fault ? '#ff7a6b' : p.typed ? '#fff' : '#8b85a0',
  )
  if (p.fault)
    arcadeText(
      pen,
      p.fault,
      x + room + (w - room) / 2,
      y + h * 0.8,
      small * 0.48,
      '#ffb3a8',
    )
}
// A keyboard. It is drawn here because a phone won't open its own until you
// tap a text box.
function typeKeys(pen, run, p, ready, enter) {
  bombKeys.forEach((keys, row) =>
    [...keys].forEach((key, col) => {
      const [x, y, width] = bombKeyBox(row, col)
      const pressed = p.pressed === key && run.clock - p.pressedAt < 0.12
      const go = key === '>' ? (ready ? '#8df07f' : '#4d6b4a') : '#4a4568'
      pen.fillStyle = pressed ? '#fff2d9' : key === '<' ? '#6a6488' : go
      roundBox(pen, x + 2, y + 3, width - 4, bombKeyH - 6, 7)
      const label = key === '>' ? enter : key === '<' ? 'DEL' : key
      const dark = pressed || (key === '>' && ready)
      arcadeText(
        pen,
        label,
        x + width / 2,
        y + (label.length > 1 ? 30 : 33),
        label.length > 1 ? 14 : 24,
        dark ? '#100f1a' : '#fff',
      )
    }),
  )
}

arcade.push({
  name: 'Hot Potato',
  how: 'Type a word with the bomb’s letters to throw it at the next player. Three booms and you’re out.',
  button: 'TYPE a word, hit THROW',
  pc: 'Type a word · Enter to throw',
  desk: true,
  wide: true,
  stand: true,
  roast: 'couldn’t get it off in time.',
  pooled: true,
  keys: true,
  make(random) {
    const pickFrom = (list) => list[Math.floor(random() * list.length)]
    const letters = bombDrops.map(() => {
      const list = []
      while (list.length < 40) {
        // Two easy ones first. Then it gets harder.
        const roll = random() + list.length * 0.06
        const level = list.length < 2 || roll < 0.5 ? 0 : roll < 1.05 ? 1 : 2
        const next = pickFrom(bombLetters[level])
        if (!list.slice(-6).includes(next)) list.push(next)
      }
      return list
    })
    return { letters, first: bombDrops.map(() => random()) }
  },
  init(p) {
    Object.assign(p, { x: 0, y: 0, z: 0 })
    Object.assign(p, { typed: '', used: [], fault: '', front: '' })
  },
  setup(c, run) {
    if (!c.team) return
    // Crews take turns round the table, so you mostly throw at a rival.
    const [a, b] = run.players.reduce(
      (sides, p) => (sides[p.team].push(p.seat), sides),
      [[], []],
    )
    run.ring = Array.from({ length: Math.max(a.length, b.length) }, (_, k) => [
      a[k],
      b[k],
    ])
      .flat()
      .filter((seat) => seat != null && !run.away.includes(seat))
    if (!run.ring.length) run.ring = [0]
    run.bombs = bombDrops.map((at, i) => ({
      i,
      at,
      axis: bombAxes[i],
      seat: run.ring[Math.floor(run.world.first[i] * run.ring.length)],
      hop: 0,
      since: at,
      left: bombFuse(0),
      boom: -9,
    }))
  },
  throw(p, bomb, word = '') {
    if (p.mugs && word.length >= bombLong) grabMug(p)
    p[bomb.axis] = bomb.hop + 1
    p.typed = p.fault = ''
    good(p)
  },
  step(p, run, dt, input) {
    const keys = p.me ? (run.input.typed ?? '') : ''
    if (p.me) run.input.typed = ''
    const bomb = bombPile(p, run)[0]
    const front = bomb ? bomb.i + '.' + bomb.hop : ''
    // A new bomb wants new letters.
    if (front !== p.front) {
      p.front = front
      p.typed = p.fault = ''
      p.frontAt = run.t
    }
    if (!bomb) return
    if (input.word) return this.throw(p, bomb, input.word)
    if (!p.me) return
    if (run.t >= (p.tickAt ?? 0)) {
      p.tickAt = run.t + clamp(bomb.left / 8, 0.12, 0.8)
      tone(bomb.left < 2.5 ? 1040 : 780, 0.03, 0.025)
    }
    typeInto(p, run, keys, (word) => {
      const fault = bombFault(word, bombText(bomb, run), p.used)
      if (!fault) this.throw(p, bomb, word)
      return fault
    })
  },
  guest(p, run) {
    const bomb = bombPile(p, run)[0]
    if (!bomb || p.front !== bomb.i + '.' + bomb.hop) return {}
    const i = bomb.i + 3 * bomb.hop
    p.aim ??= {}
    p.aim[i] ??= 1.5 + p.random() * 1.2 + (1 - clamp(p.skill, 0, 1)) * 2
    const typed = guestNails(p, i) && run.t - p.frontAt >= p.aim[i]
    return { word: typed && (p.random() < 0.15 ? 'longword' : 'word') }
  },
  crew(c, run, dt) {
    if (c.team) return
    for (const p of run.players)
      if (p.lives && run.s <= run.secs) p.lasted = run.s
    for (const bomb of run.bombs) {
      if (!bombOut(bomb, run)) continue
      const holder = run.players[bomb.seat]
      const { at } = run.crews[holder.team].members.find((m) => m.p === holder)
      const thrown = Math.floor(at[bomb.axis] + 1e-6) > bomb.hop
      bomb.left -= dt
      if (!thrown && bomb.left > 0) continue
      if (thrown) {
        // A pass buys time, but a hot bomb stays hot.
        bomb.left = Math.min(bombFuse(bomb.hop + 1), bomb.left + 3)
      } else {
        bomb.left = bombFuse(bomb.hop + 1)
        bomb.boom = run.s
        bomb.boomX = bomb.sx
        bomb.boomY = bomb.sy
        if (run.sounds) tone(70, 0.45, 0.08)
        if (holder.ghost) holder.lives = Math.max(0, holder.lives - 1)
        else loseLife(holder, run)
      }
      bomb.seat = bombNext(run, bomb.seat)
      bomb.hop++
      bomb.since = run.s
    }
  },
  draw(pen, run, c, t) {
    arcadeStage(pen, run)
    const me = run.players[run.focus]
    for (const p of run.players) {
      const [x, y] = this.place(p, run)
      pen.fillStyle = crewColors[p.team] + (p.me ? '60' : '26')
      roundBox(pen, x - 24, y - 1, 48, 5, 2)
      lifeRow(pen, run, p, x, y + 11, this.big(run) ? 6 : 4)
    }
    // Whoever holds several gets them stacked up.
    const piles = {}
    for (const bomb of [...run.bombs].sort((a, b) => a.since - b.since)) {
      const age = run.s - bomb.boom
      if (age < 0.5 && bomb.boomX != null) {
        pen.globalAlpha = 1 - age * 2
        pen.fillStyle = age < 0.12 ? '#fff' : '#ff7a3d'
        circleAt(pen, bomb.boomX, bomb.boomY, 14 + age * 110)
        pen.globalAlpha = 1
      }
      if (!bombOut(bomb, run)) continue
      // Your own throw flies off at once.
      const holder = run.players[bomb.seat]
      const away = +(
        holder.me && Math.floor(holder[bomb.axis] + 1e-6) > bomb.hop
      )
      const seat = away ? bombNext(run, bomb.seat) : bomb.seat
      ;(piles[seat] ??= []).push({ bomb, away })
    }
    for (const [seat, pile] of Object.entries(piles))
      pile.forEach(({ bomb, away }, i) => {
        const [x, floor] = this.place(run.players[seat], run)
        const size = this.big(run) ? 1.45 : 1
        const top = floor - 58 - 12 * size - i * 33 * size
        const ease = Math.min(1, 0.16 * run.beat60)
        bomb.sx = (bomb.sx ?? x) + (x - (bomb.sx ?? x)) * ease
        bomb.sy = (bomb.sy ?? top - 60) + (top - (bomb.sy ?? top - 60)) * ease
        const lift = Math.min(40, Math.abs(x - bomb.sx) * 0.5)
        this.bomb(pen, run, bomb, away, bomb.sx, bomb.sy - lift, t, size)
      })
    if (me && run.out(me)) standWords(pen, 'YOU’RE OUT', run.thumbs ? 240 : 345)
    else if (me) this.desk(pen, run, me)
  },
  bomb(pen, run, bomb, away, x, y, t, size) {
    const heat = clamp(1 - bomb.left / 7, 0, 1)
    const shiver = calmArcade() ? 0 : Math.sin(t * 60 + bomb.i) * 3 * heat ** 2
    pen.save()
    pen.translate(x + shiver, y)
    pen.scale(size * (1 + heat * 0.15), size * (1 + heat * 0.15))
    pen.strokeStyle = '#d9b98a'
    pen.lineWidth = 3
    pen.beginPath()
    pen.moveTo(8, -10)
    pen.quadraticCurveTo(14, -19, 19, -14)
    pen.stroke()
    pen.fillStyle = Math.sin(t * 30) > 0 ? '#fff6c9' : '#ff9b3d'
    circleAt(pen, 19, -14, 3 + heat * 3)
    pen.fillStyle = `rgb(${50 + heat * 190},${44 + heat * 14},${70 - heat * 10})`
    pen.strokeStyle = '#fff2d9'
    pen.lineWidth = 2
    pen.beginPath()
    pen.arc(0, 0, 15, 0, 7)
    pen.fill()
    pen.stroke()
    const letters = bombText({ i: bomb.i, hop: bomb.hop + away }, run)
    arcadeText(pen, letters, 0, 5, letters.length > 2 ? 14 : 17, '#fff')
    pen.restore()
  },
  desk(pen, run, p) {
    const bomb = bombPile(p, run)[0]
    const text = !bomb && 'Incoming. Get ready…'
    const letters = bomb ? bombText(bomb, run) : ''
    const sip = p.mugs && p.beers < mugLimit && run.t % 4 > 2
    typeBox(pen, run, p, {
      letters,
      idle: p.state === 1 ? 'BOOM! Shake it off' : text,
      burn: bomb ? bomb.left / bombFuse(bomb.hop) : 0,
      hot: bomb?.left < 2.5,
      hint: sip ? bombLong + '+ letters: free sip' : 'type a word',
    })
    const ready = bomb && p.typed.includes(letters)
    if (run.thumbs) typeKeys(pen, run, p, ready, 'THROW')
  },
  // With a real keyboard there is no need to draw one, so everything grows.
  big: (run) => !run.thumbs,
  place(p, run) {
    const [x] = standSpot(run, p)
    return [x, run.focus < 0 ? 300 : run.thumbs ? 176 : 238]
  },
})
