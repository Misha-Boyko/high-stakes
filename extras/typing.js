// Two more typing games for Double Agent, built on Hot Potato's keyboard.

// ---- Kicked Out
// Drunks stagger to the bar, each with a word over their head. Type it and
// they fly out. The first letter picks who you are aiming at. Each one that
// reaches the bar costs a life.
const kickWords =
  'MOIST THIRSTY WASTED TIPSY NAKED SLOPPY COMMANDO HANDSY KINKY SPICY SAUCY FRISKY HORNY CHEEKY TOPLESS BUSTY FLIRTY GROPEY SWEATY DADDY MUMMY CLINGY SHIRTLESS PANTLESS HAMMERED PLASTERED SMASHED BLOTTO LOADED TANKED BUZZED ROWDY NEEDY GREASY STICKY JUICY LEATHER THONG JOCKSTRAP BRIEFS BOXERS ZIPPER HICCUP BURPING PUKING VOMIT BOOTY COUGAR STRIPPER BACHELOR GROOMSMAN BESTMAN EXWIFE WINGMAN PLAYER CREEPER STALKER TWERKING GRINDING SPANKING LICKING SUCKER NIBBLER MOANER LAPDANCE HOTTUB VODKA TEQUILA WHISKEY JAGER ABSINTHE KARAOKE UNZIPPED UNDIES OVERSHARER ONEMORE INTERN INLAWS YODELER ROMEO REBOUND QUICKIE QUITTER FONDLER DRIBBLE DROOLER KISSER VIRGIN VIKING PIMP PEACHY'.split(
    ' ',
  )
// Kinder on two thumbs.
const kickShort =
  'DRUNK TIPSY NAKED MOIST HORNY KINKY SAUCY SPICY THONG BOOTY VODKA JAGER ROWDY NEEDY JUICY VOMIT PIMP BURP PUKE BRA NUDE LEWD FLIRT GROPE LICK KISS MOAN TWERK SPANK UNDIES EX OGLE WINO ZESTY YODEL CREEP INTERN AROUSED QUICKIE RANDY'.split(
    ' ',
  )
const kickGroups = [
  'THE BACHELOR PARTY',
  'YOUR EX AND HER MOM',
  'A NAKED CONGA LINE',
  'LITERALLY MY BOSS',
  'SIX HORNY VIKINGS',
  'DAVE FROM ACCOUNTS',
  'BIG DICK ENERGY RICK',
  'FOUR WET FIREMEN',
]
const kickBar = (run) => 34 - run.pad
arcade.push({
  ...puzzle,
  name: 'Kicked Out',
  how: 'Type the word over a drunk to throw them out. Each one that reaches the bar costs a life.',
  button: 'TYPE their word',
  pc: 'Type the word · Backspace switches targets',
  roast: 'let everybody in.',
  touch: false,
  keys: true,
  wide: true,
  mugFits: (item) => item.big,
  make(random, secs) {
    const deal = (all, from) => {
      let pool = []
      const recent = []
      return () => {
        if (pool.length < 9) pool = [...pool, ...puzzleShuffle(random, all)]
        // Nobody near them starts with the same letter, so aiming is easy.
        const n = pool.findIndex((w) => !recent.includes(w[0]))
        const [word] = pool.splice(Math.max(0, n), 1)
        from.push(word)
        return word
      }
    }
    const list = []
    const bags = [kickWords, kickShort, kickGroups].map((all) => deal(all, []))
    const initials = [[], []]
    const next = (bag, side) => {
      // The two lists differ by phone, so each keeps its own recent letters.
      for (let tries = 0; ; tries++) {
        const word = bags[bag]()
        if (initials[side].slice(-7).includes(word[0]) && tries < 60) continue
        initials[side].push(word[0])
        return word
      }
    }
    for (let at = 0.8; at < secs - 5.5;) {
      const i = list.length
      const share = at / secs
      const big = i % 9 === 6
      list.push({
        i,
        at,
        big,
        words: big ? [next(2, 0)] : [next(0, 0), next(1, 1)],
        walk: (11 - 6 * share) * (big ? 1.5 : 1),
        row: i % 4,
      })
      if (big) {
        list.at(-1).words.push(list.at(-1).words[0])
        initials[1].push(list.at(-1).words[0][0])
      }
      // It never stops getting busier, so sooner or later you crack.
      at += (2.7 - 2 * share) * (big ? 1.7 : 1)
    }
    return { list, par: Math.min(list.length, 24) }
  },
  init(p, run) {
    Object.assign(p, { z: p.lives, wait: 0, x: 0, y: 0 })
    Object.assign(p, { out: {}, lock: -1, hit: 0 })
  },
  word: (item, run) => item.words[+run.thumbs],
  // From 0 at the door to 1 at the bar.
  way(item, run, t) {
    return (t - item.at) / (item.walk * (run.thumbs ? 1.35 : 1))
  },
  here(p, run) {
    return run.world.list.filter(
      (item) =>
        run.t >= item.at && !p.out[item.i] && this.way(item, run, run.t) < 1,
    )
  },
  kick(p, item, run) {
    p.out[item.i] = run.t
    p.lock = -1
    p.hit = 0
    good(p, item.i)
    if (p.me && item.big) run.shake = 1
  },
  step(p, run, dt, input) {
    for (const item of run.world.list) {
      if (item.at > run.t) break
      if (p.out[item.i] || this.way(item, run, run.t) < 1) continue
      p.out[item.i] = -run.t
      if (p.lock === item.i) p.lock = -1
      loseLife(p, run)
      p.z = p.lives
      p.pop = 'GOT IN!'
      p.popAt = 0
    }
    if (input.kill != null) this.kick(p, run.world.list[input.kill], run)
    if (!p.me) return
    const keys = run.input.typed ?? ''
    run.input.typed = ''
    for (const key of keys) {
      // Delete or enter lets go, to aim at somebody closer.
      if (key === '<' || key === '>') {
        p.lock = -1
        continue
      }
      const here = this.here(p, run)
      let item = here.find((item) => item.i === p.lock)
      if (!item) {
        item = here
          .filter((item) => this.word(item, run)[0] === key)
          .sort((a, b) => this.way(b, run, run.t) - this.way(a, run, run.t))[0]
        if (item) Object.assign(p, { lock: item.i, hit: 0 })
      }
      const word = item && this.word(item, run)
      if (!item || word[p.hit] !== key) {
        p.slipAt = run.t
        p.streak = 0
        tone(170, 0.07, 0.03)
        continue
      }
      p.hit++
      while (word[p.hit] === ' ') p.hit++
      tone(500 + 45 * Math.min(p.hit, 14), 0.04, 0.03)
      if (p.hit >= word.length) this.kick(p, item, run)
    }
  },
  guest(p, run) {
    if (run.t < p.wait) return {}
    const front = this.here(p, run)
      // They let drunks get close, like anybody who has to read first.
      .filter(
        (item) =>
          guestNails(p, item.i) &&
          this.way(item, run, run.t) > 0.3 + (item.i % 4) * 0.1,
      )
      .sort((a, b) => this.way(b, run, run.t) - this.way(a, run, run.t))[0]
    if (!front) return {}
    const slow = 1.6 - 0.6 * clamp(p.skill, 0, 1)
    p.wait = run.t + (front.big ? 2.2 : 0.8 + p.random() * 0.4) * slow
    return { kill: front.i }
  },
  spot(item, run, t) {
    const door = 350 + run.pad,
      bar = kickBar(run)
    const x = door + (bar - door) * this.way(item, run, t)
    const y = run.thumbs ? 158 + item.row * 33 : 196 + item.row * 66
    return [x, y]
  },
  drunk(pen, item, x, y, t, size, spin = 0) {
    pen.save()
    pen.translate(x, y)
    pen.rotate(spin || Math.sin(t * 5 + item.i) * 0.2)
    pen.scale(size, size)
    const shirts = ['#e8756b', '#7bc08a', '#c58be0', '#6fa8e8', '#e0a94f']
    pen.fillStyle = '#100f1a'
    roundBox(pen, -8, -3 + Math.sin(t * 12 + item.i) * 2, 7, 5, 2)
    roundBox(pen, 1, -3 - Math.sin(t * 12 + item.i) * 2, 7, 5, 2)
    pen.fillStyle = shirts[item.i % 5]
    roundBox(pen, -10, -24, 20, 23, 8)
    pen.fillStyle = '#f3c9a4'
    circleAt(pen, 0, -24, 8)
    pen.fillStyle = '#ff7a6b'
    circleAt(pen, -5, -22, 2.4)
    pen.fillStyle = '#191822'
    circleAt(pen, -4, -26, 1.4)
    circleAt(pen, 1, -26, 1.4)
    pen.restore()
  },
  draw(pen, run, c, t) {
    const me = run.players[run.focus]
    arcadeStage(pen, run)
    standStrip(pen, run)
    if (!me) return
    if (run.out(me)) standWords(pen, 'THEY GOT PAST YOU', 270)
    else this.desk(pen, run, me)
  },
  place(p, run) {
    const [x, y] = standSpot(run, p)
    return [x, run.focus < 0 ? 240 : y]
  },
  desk(pen, run, p) {
    const { t } = run
    const left = 4 - run.pad,
      wide = arcadeW + 2 * run.pad - 8
    const low = run.thumbs ? bombKeyTop - 2 : arcadeH - 4
    pen.save()
    pen.beginPath()
    pen.rect(left, puzzleTop, wide, low - puzzleTop)
    pen.clip()
    pen.fillStyle = '#3b2636'
    pen.fillRect(left, puzzleTop, wide, low - puzzleTop)
    pen.fillStyle = '#ffffff0a'
    for (let row = 0; row < 4; row++) {
      const y = this.spot({ row, at: 0, walk: 1 }, run, 0)[1]
      pen.fillRect(left, y - 1, wide, 3)
    }
    // The bar they are all after.
    const bar = kickBar(run)
    pen.fillStyle = p.state === 1 ? '#ff5f56' : '#8a5a34'
    pen.fillRect(left, puzzleTop, bar - left - 8, low - puzzleTop)
    pen.fillStyle = '#c98b52'
    pen.fillRect(bar - 14, puzzleTop, 6, low - puzzleTop)
    const size = run.thumbs ? 0.85 : 1.5
    const text = run.thumbs ? 16 : 26
    const here = this.here(p, run)
    for (const item of run.world.list) {
      const gone = p.out[item.i]
      const age = gone > 0 ? t - gone : 9
      if (age > 0.8) continue
      // Out they go, back through the door.
      const [x, y] = this.spot(item, run, gone)
      const big = item.big ? 1.3 : 1
      this.drunk(
        pen,
        item,
        x + age * 700,
        y - Math.sin(age * 4) * 50,
        t,
        size * big,
        age * 14,
      )
    }
    here.sort((a, b) => (a.i === p.lock) - (b.i === p.lock))
    for (const item of here) {
      const [x, y] = this.spot(item, run, t)
      const word = this.word(item, run)
      const locked = item.i === p.lock
      const near = this.way(item, run, t) > 0.7
      this.drunk(pen, item, x, y, t, size * (item.big ? 1.3 : 1))
      pen.font = `${text}px Big, Impact, sans-serif`
      const long = pen.measureText(word)?.width ?? word.length * 8
      const from = clamp(x + 14 * size, bar, left + wide - long - 14)
      const top = y - text - 1
      pen.fillStyle = locked ? '#fff2d9' : near ? '#8f2735' : '#191822e0'
      roundBox(pen, from - 5, top, long + 10, text + 6, 6)
      pen.textAlign = 'left'
      pen.fillStyle = locked ? '#191822' : '#ffffff'
      pen.fillText(word, from, y - 1)
      if (locked) {
        pen.fillStyle = '#29a34a'
        pen.fillText(word.slice(0, p.hit), from, y - 1)
      }
      if (run.mugs.includes(item.i)) mug(pen, from + long + 18, y - 8, size)
    }
    pen.restore()
    if (run.thumbs) typeKeys(pen, run, p, false, 'DROP')
  },
})

// ---- Keep It Up
// Everybody hangs from a balloon that leaks faster and faster. Touch the floor
// and it costs a life. Each word has to
// start with the last letter of the one before, and long words lift more.
const liftWord = (word) => 3.2 * word.length
const liftNext = (word) => {
  const last = word.at(-1)
  // Hardly any word starts with these.
  return 'xzqjvyk'.includes(last) ? 'stbmpc'[word.length % 6] : last
}
arcade.push({
  name: 'Keep It Up',
  how: 'Start each word with the last letter of the one before. Long words lift you more.',
  button: 'TYPE words, never stop',
  pc: 'Type a word · Enter to send',
  stand: true,
  roast: 'couldn’t keep it up.',
  keys: true,
  wide: true,
  make: (random) => ({ first: puzzlePick(random, [...'SBCPMTRDFL']) }),
  init(p, run) {
    Object.assign(p, { x: 0, y: 70, z: p.lives, wait: 1.5 })
    Object.assign(p, { typed: '', used: [], fault: '', goal: run.world.first })
  },
  lift(p, word) {
    if (p.mugs && word.length >= bombLong) grabMug(p)
    p.y = Math.min(100, p.y + liftWord(word))
    p.goal = liftNext(word).toUpperCase()
    p.typed = p.fault = ''
    good(p)
  },
  step(p, run, dt, input) {
    const leak = (3.6 + 11 * (run.t / run.secs)) * (run.thumbs ? 0.7 : 1)
    p.y = Math.max(0, p.y - leak * dt)
    if (!p.y) {
      loseLife(p, run)
      p.z = p.lives
      // A fresh balloon, while they last.
      if (p.lives) p.y = 60
      p.pop = 'FLOP!'
      p.popAt = 0
    }
    if (input.word) this.lift(p, input.word)
    if (!p.me) return
    const keys = run.input.typed ?? ''
    run.input.typed = ''
    typeInto(p, run, keys, (word) => {
      const fault =
        word[0] !== p.goal.toLowerCase()
          ? 'START WITH ' + p.goal
          : bombFault(word, '', p.used)
      if (!fault) this.lift(p, word)
      return fault
    })
  },
  guest(p, run) {
    if (run.t < p.wait) return {}
    const i = Math.floor(run.t / 2.4)
    p.wait = run.t + 1.9 + p.random() * 0.7
    if (!guestNails(p, i)) return {}
    return { word: p.random() < 0.06 ? 'enormous' : 'length' }
  },
  crew() {},
  draw(pen, run, c, t) {
    arcadeStage(pen, run)
    const me = run.players[run.focus]
    for (const high of [0, 50, 100]) {
      pen.fillStyle = high ? '#ffffff12' : '#ff5f5670'
      const y = this.level(run, high) + 2
      pen.fillRect(-run.pad, y, arcadeW + 2 * run.pad, high ? 2 : 4)
    }
    for (const p of run.players) {
      const [x, y] = this.place(p, run)
      lifeRow(pen, run, p, x, this.level(run, 0) + 13)
      if (run.out(p)) continue
      const full = 0.6 + 0.4 * (p.y / 100)
      const bob = Math.sin(t * 2 + p.seat) * 2
      pen.strokeStyle = '#ffffff80'
      pen.lineWidth = 1.5
      pen.beginPath()
      pen.moveTo(x, y - 28)
      pen.lineTo(x + bob, y - 48)
      pen.stroke()
      const low = p.y < 22 && Math.sin(t * 14) > 0
      pen.fillStyle = low ? '#ff5f56' : crewColors[p.team]
      pen.beginPath()
      pen.ellipse(x + bob, y - 46 - 20 * full, 17 * full, 21 * full, 0, 0, 7)
      pen.fill()
      pen.fillStyle = '#ffffff60'
      circleAt(pen, x + bob - 5 * full, y - 50 - 24 * full, 4 * full)
    }
    if (!me) return
    if (run.out(me))
      return standWords(pen, 'YOU’RE OUT', run.thumbs ? 245 : 345)
    typeBox(pen, run, me, {
      letters: me.goal,
      burn: me.y / 100,
      hot: me.y < 22,
      hint: 'starts with ' + me.goal,
      full: 1,
    })
    if (run.thumbs) typeKeys(pen, run, me, me.typed[0] === me.goal, 'GO')
  },
  level(run, high) {
    if (run.focus < 0) return 380 - high * 2.7
    return run.thumbs ? 182 - high * 0.95 : 252 - high * 1.5
  },
  place(p, run) {
    const [x] = standSpot(run, p)
    p.lift = (p.lift ?? p.y) + (p.y - (p.lift ?? p.y)) * 0.15
    return [x, this.level(run, p.lift)]
  },
})
