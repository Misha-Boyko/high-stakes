// Word War, a typing duel for Double Agent. Two crews face off across a bar.
// Type an insult to hurl a bottle at a rival. Bottles that come your way carry
// a word too, and typing it in time is all that saves your face.
//
// A throw is packed into `mask` with its number, target, size and launch time.
// Every phone works out the flight from that. Whoever it is aimed at decides
// alone whether it was stopped, and shares their lives in the same number and
// the last bottle they stopped in `n`. Words never leave your own phone.
const warList = (text) => text.trim().split(/\s*,\s*/)
// Insults to throw: quick, decent and nasty. The nastier, the harder to stop.
const warInsults = [
  'BUM, CREEP, DORK, EGO, FLOP, GOOF, HACK, IDIOT, JERK, KNOB, LOSER, MORON, NERD, OAF, PERV, QUACK, RAT, SIMP, TOOL, UGLY, VERMIN, WIMP, YOB, ZIT, DWEEB, CLOWN, TWIT, PRICK, WUSS, SLOB',
  'AIRHEAD, BEDWETTER, CHEAPSKATE, DIPSTICK, EX STEALER, FREELOADER, GOBLIN, HAS BEEN, INFLATABLE, JACKASS, KNUCKLEHEAD, LIGHTWEIGHT, MUPPET, NUMPTY, ONE PUMP, PANTY THIEF, QUITTER, RAW DOGGER, SLEAZEBAG, TOE SUCKER, UNSHAVEN, VIRGIN, WEENIE, YES MAN, ZERO GAME, MOUTH BREATHER',
  'ALL TALK NO TROUSERS, BIG HAT TINY DICK, CRIES AFTER SEX, DRUNK DIALS HIS EX, EVEN YOUR MOM SWIPED LEFT, FAKES EVERY ORGASM, GETS CARDED FOR JUICE, HUNG LIKE A HAMSTER, IRONS HIS UNDERPANTS, KISSES LIKE A VACUUM, LASTS NINE SECONDS, MOANS HIS OWN NAME, NEVER FOUND THE CLIT, PEAKED IN HIGH SCHOOL, SMELLS LIKE REGRET, TIPS IN COMPLIMENTS, UGLIER THAN YOUR DOG, WEARS SOCKS TO BED, YOUR DAD LIKES ME MORE',
].map(warList)
// What you yell to stop one.
const warBlocks = [
  'AS IF, BLAH, CUTE, DUCK, EW, FAIL, GROSS, HA HA, ICK, JUKE, KISS IT, LIAR, MISS, NOPE, OUCH, PASS, RUDE, SWAT, TRY ME, UGH, VETO, WEAK, YAWN, ZZZ, DODGE, NAH, SO WHAT, WHO ASKED',
  'ASK MY EX, BITE ME, COPE HARDER, DREAM ON, EAT IT, FORGET IT, GET BENT, HOLD MY BEER, IN YOUR DREAMS, JOG ON, KEEP CRYING, LICK IT, MAKE ME, NICE TRY, OH PLEASE, PISS OFF, QUIT IT, ROT IN HELL, SUCK IT, TOO SLOW, UP YOURS, WHATEVER, YOUR MOM, ZIP IT',
  'ASK YOUR GIRLFRIEND, BLOW IT OUT YOUR ASS, COME CLOSER COWARD, DO THAT AGAIN BIG BOY, EVERYBODY SAW THAT, GO HOME YOU ARE DRUNK, HARDER DADDY, I HAVE HAD BIGGER, JEALOUS MUCH, KISS MY ASS, LAST NIGHT YOU BEGGED, MY GRAN HITS HARDER, NOT IN THE FACE, OH NO ANYWAY, PUT IT BACK IN, SAY IT TO MY FACE, THAT TICKLES, WRONG HOLE, YOU THROW LIKE A BABY',
].map(warList)
// Kinder on two thumbs.
const warThumbs = [
  'ASS, BUM, CAD, DORK, EGO, FLOP, GOOF, HAG, JERK, KNOB, LUG, MUG, NERD, OAF, PERV, RAT, SIMP, TOOL, UGLY, VAIN, WIMP, YOB, ZIT',
  'ARSE, BIMBO, CREEP, DWEEB, FRAUD, GEEZER, HORNDOG, IDIOT, KLUTZ, LOSER, MORON, NUTJOB, PRICK, QUACK, REJECT, SLOB, TWERP, UNCLE, VIRGIN, WEENIE, YUCKY, ZERO',
  'AIRHEAD, BEDWETTER, CHEATER, DIPSTICK, FATHEAD, GOBLIN, HAS BEEN, JACKASS, KNOBHEAD, LAPDOG, MUPPET, NUMPTY, ONE PUMP, PANTY THIEF, QUITTER, SCUMBAG, TOE LICKER, UNSHAVEN, WANNABE, YES MAN',
].map(warList)
const warDucks = [
  'BAH, CUTE, DUCK, EW, FAIL, GAH, HAH, ICK, JUKE, LIAR, MISS, NOPE, OUCH, PASS, RUDE, SWAT, TUT, UGH, VETO, WEAK, YAWN, ZZZ, NAH',
  'AS IF, BLOCK, CRY, DODGE, EAT IT, FLUKE, GROSS, HA HA, JOG ON, LAME, MEH, NO WAY, OH NO, PARRY, QUIT, RELAX, SHOO, TRY ME, WEAVE, YOUR MOM, ZIP IT',
  'ASK MY EX, BITE ME, COPE, DREAM ON, GET BENT, HOLD IT, KISS IT, LICK IT, MAKE ME, NICE TRY, PISS OFF, SUCK IT, TOO SLOW, UP YOURS, WRONG, YUCK',
].map(warList)
// Glass, bottle, keg, and a bottle that was sent back.
const warFlight = [7, 7.8, 8.6, 6.5]
const warReload = [5.5, 7.5, 11]
const warHouse = 8 // A block may come from any of eight seats or the bar.
const warRamp = (run, t) => clamp(t / run.secs, 0, 1)
// Three stopped in a row and the third goes straight back.
const warStreak = 3

arcade.push({
  name: 'Word War',
  how: 'Type an insult to throw a drink at a rival. When one flies at you, type its word before it hits. Three hits and you’re out.',
  button: 'TYPE to throw and to block',
  pc: 'TYPE to throw and block, ENTER to aim',
  roast: 'took every bottle to the face.',
  stand: true,
  duel: true,
  keys: true,
  wide: true,
  make(random, secs) {
    // Sooner or later the whole bar joins in and everybody gets something.
    const brawl = []
    for (let at = secs * 0.25; at < secs - 1.5;) {
      const share = at / secs
      const kind = random() < share * 0.9 ? 1 : 0
      brawl.push({ i: brawl.length + 1, at, kind })
      at += Math.max(0.85, 8 - 9 * share)
    }
    return { brawl, salt: Math.floor(random() * 1e6) }
  },
  init(p, run) {
    p.thumbs = !!(p.me && run.thumbs)
    Object.assign(p, { sent: 0, sentAt: -1, queue: [], blocks: 0, parry: 0 })
    Object.assign(p, { lock: null, hit: 0, deaf: 0, safe: 0, aim: -1 })
    Object.assign(p, { recent: [], job: null, wait: 1.2 + p.random() * 1.5 })
    p.slots = [0.6, 0.6, 5].map((ready, kind) => ({ kind, ready, word: '' }))
    p.throw = 0
    this.share(p)
  },
  setup(c, run) {
    run.shots ??= []
    run.brawled ??= 0
  },
  // Number, launch time in tenths, target, size, phone or not, and lives.
  share(p) {
    p.mask = p.throw * 8 + p.thumbs * 4 + p.lives
  },
  livesOf: (p) => p.mask & 3,
  here: (p, run) =>
    !run.away.includes(p.seat) && (!p.ghost || p.seen || run.s < 6),
  // Rivals first. With none left, your own crew will have to do.
  targets(p, run) {
    const up = run.players.filter(
      (o) => o !== p && !run.out(o) && this.here(o, run),
    )
    const rivals = up.filter((o) => o.team !== p.team)
    return (rivals.length ? rivals : up).map((o) => o.seat)
  },
  // The next one round the table, or the same one while they still stand.
  target(p, run, turn = 0) {
    const all = this.targets(p, run)
    if (!turn && all.includes(p.aim)) return p.aim
    if (!all.length) return -1
    // Everybody starts on somebody else.
    if (p.aim < 0) p.aim = all[p.idx % all.length]
    else p.aim = all.find((seat) => seat > p.aim) ?? all[0]
    return p.aim
  },
  // Puts a drink in the air. Every phone gets the same flight out of it.
  shoot(run, from, count, to, kind, at) {
    const victim = run.players[to]
    if (!victim) return
    const slow = victim.mask & 4 ? 1.45 : 1
    const fly = warFlight[kind] * (1 - 0.55 * warRamp(run, at)) * slow
    const shot = { from, count, to, kind, at, land: at + fly, gone: 0 }
    const luck = arcadeRandom(run.world.salt + from * 997 + count * 131)
    shot.beer = !!victim.mugs && luck() < 0.13
    run.shots = run.shots.filter((s) => run.t < s.land + 3)
    run.shots.push(shot)
    if (victim.ghost || !victim.lives) return
    // Heard of it late? You still get a moment to answer.
    shot.land = Math.max(shot.land, run.t + 1.8)
    const size = kind === 3 ? 0 : kind
    shot.word = this.deal(
      victim,
      run,
      victim.thumbs ? warDucks : warBlocks,
      size,
    )
    // The emptiest lane keeps the words apart.
    const rows = victim.thumbs ? 3 : 4
    const load = Array(rows).fill(0)
    for (const s of this.coming(victim, run))
      if (s !== shot) load[s.row] = Math.max(load[s.row], s.at + 100)
    shot.row = load.indexOf(Math.min(...load))
    if (victim.me) tone(300 + kind * 60, 0.09, 0.025)
  },
  coming: (p, run) =>
    run.shots.filter((s) => s.to === p.seat && !s.gone && s.word),
  // No two words in front of you start with the same letter.
  deal(p, run, lists, size) {
    const taken = [...this.coming(p, run), ...p.slots].map((s) => s.word?.[0])
    const fits = (list) => list.filter((w) => !taken.includes(w[0]))
    let pool = fits(lists[size]).filter((w) => !p.recent.includes(w))
    if (!pool.length) pool = fits(lists.flat())
    if (!pool.length) pool = lists[size]
    const word = pool[Math.floor(p.random() * pool.length)]
    p.recent = [...p.recent.slice(-24), word]
    return word
  },
  throwOne(p, run) {
    const { kind, to } = p.queue[0]
    const all = this.targets(p, run)
    p.queue.shift()
    const seat = all.includes(to) ? to : this.target(p, run)
    if (seat < 0) return
    p.sent++
    p.sentAt = run.t
    // A short wind-up, so everybody has heard of it when it leaves the hand.
    const at = Math.round((run.t + 0.5) * 10)
    p.throw = ((p.sent * 1024 + at) * 8 + seat) * 4 + kind
    this.share(p)
    this.shoot(run, p.seat, p.sent, seat, kind, at / 10)
    p.heard = p.sent
    p.kick = 1
    if (kind < 3) this.target(p, run, 1)
  },
  attack(p, run, slot) {
    if (!slot?.word) return
    const mates = run.crews[p.team].members.filter((m) => !run.out(m.p)).length
    const even = clamp(mates / (this.targets(p, run).length || 1), 0.6, 2)
    // Few players would be done in no time, so they reload slower.
    const few = 1 + 2 / run.players.length ** 1.3
    slot.word = ''
    slot.ready =
      run.t +
      warReload[slot.kind] * (1 - 0.6 * warRamp(run, run.t)) * even * few
    p.queue.push({ kind: slot.kind, to: this.target(p, run) })
    p.lock = null
    if (p.me) tone(700, 0.09, 0.035)
  },
  block(p, run, shot) {
    if (!shot || shot.gone) return
    shot.gone = run.t
    shot.how = 1
    if (p.lock === shot) p.lock = null
    p.parry++
    const back = p.parry % warStreak === 0
    good(p, 99)
    p.blocks++
    p.n = (((p.blocks * 16 + shot.from) * 256 + (shot.count % 256)) * 2) | back
    this.say(p, run, back ? 'RIGHT BACK AT YOU!' : 'BLOCKED', true)
    if (back) {
      p.queue.push({ kind: 3, to: shot.from })
      if (p.me) run.shake = 0.6
    }
    if (!shot.beer) return
    grabMug(p)
    this.say(p, run, 'CAUGHT IT!', true)
  },
  // Said over your head, but never past the edge of a phone.
  say(p, run, text, ok = false) {
    Object.assign(p, { said: { text, ok, at: run.t }, popAt: 9 })
  },
  land(p, run, shot) {
    shot.gone = run.t
    if (p.lock === shot) {
      // Your fingers are still on that word. Give them a moment.
      p.lock = null
      p.deaf = run.t + 0.35
    }
    if (run.t < p.safe) return void (shot.how = 1)
    shot.how = 2
    p.safe = run.t + 1.5
    p.parry = 0
    loseLife(p, run)
    this.share(p)
    this.say(p, run, ['SPLAT!', 'RIGHT IN THE FACE', 'SMASH!'][shot.count % 3])
  },
  step(p, run, dt, input) {
    for (const slot of p.slots)
      if (!slot.word && run.t >= slot.ready)
        slot.word = this.deal(
          p,
          run,
          p.thumbs ? warThumbs : warInsults,
          slot.kind,
        )
    for (const shot of this.coming(p, run))
      if (run.t >= shot.land && p.lives) this.land(p, run, shot)
    if (!p.lives) return
    this.target(p, run)
    // One at a time, or the others would miss one.
    if (p.queue.length && run.t >= p.sentAt + 0.15) this.throwOne(p, run)
    if (input.block) this.block(p, run, input.block)
    if (input.slot) this.attack(p, run, input.slot)
    if (!p.me) return
    const keys = run.input.typed ?? ''
    run.input.typed = ''
    for (const key of keys) this.type(p, run, key)
  },
  type(p, run, key) {
    if (key === '<' || key === '>') {
      // Let go of a word. With none begun, enter aims at the next one.
      if (!p.lock && key === '>') {
        this.target(p, run, 1)
        tone(620, 0.04, 0.03)
      }
      p.lock = null
      return
    }
    if (run.t < p.deaf) return
    if (!p.lock) {
      const begins = (s) => s.word?.[0] === key
      const near = this.coming(p, run).sort((a, b) => a.land - b.land)
      p.lock = near.find(begins) ?? p.slots.find(begins) ?? null
      p.hit = 0
    }
    const word = p.lock?.word
    if (!word || word[p.hit] !== key) {
      p.slipAt = run.t
      tone(170, 0.07, 0.03)
      return
    }
    p.hit++
    while (word[p.hit] === ' ') p.hit++
    tone(500 + 45 * Math.min(p.hit, 14), 0.04, 0.03)
    if (p.hit < word.length) return
    if (p.lock.ready == null) this.block(p, run, p.lock)
    else this.attack(p, run, p.lock)
  },
  // Guests type one word at a time, like you.
  guest(p, run) {
    const { job } = p
    if (job) {
      if (run.t < job.at) return {}
      p.job = null
      p.wait = run.t + 0.15 + p.random() * 0.5
      return job
    }
    if (run.t < p.wait) return {}
    const skill = clamp(p.skill, 0, 1)
    const block = this.coming(p, run)
      .sort((a, b) => a.land - b.land)
      .find((s) => {
        // Decided once per bottle: do they see it coming at all?
        const id = s.from * 1000 + s.count
        p.plan[id] ??= p.random() < 0.4 + p.skill * 0.65
        return p.plan[id]
      })
    const takes = ({ word }) =>
      0.3 + word.replaceAll(' ', '').length / (2.4 + 3.6 * skill)
    // Only throw when there is time left to stop the next one.
    const spare = block ? block.land - run.t - takes(block) - 1.2 : 99
    const slots = p.slots.filter((s) => s.word && takes(s) < spare)
    const slot = slots[Math.floor(p.random() * slots.length)]
    const pick = slot ? { slot } : block ? { block } : null
    if (!pick) return {}
    pick.at = run.t + takes(slot ?? block)
    p.job = pick
    return {}
  },
  crew(c, run) {
    // The bar joins in. Everybody knows the plan, so nobody hears it late.
    for (const p of run.players) {
      if (p.team !== c.team || !this.here(p, run)) continue
      p.brawled ??= 0
      for (let item; (item = run.world.brawl[p.brawled]); p.brawled++) {
        if (run.s < item.at - 0.8) break
        if (!run.out(p))
          this.shoot(run, warHouse, item.i, p.seat, item.kind, item.at)
      }
    }
    for (const { p, at } of c.members) {
      const load = Math.floor(at.mask / 8)
      const count = Math.floor(load / 32768)
      if (count > (p.heard ?? 0)) {
        p.heard = count
        const time = (Math.floor(load / 32) % 1024) / 10
        this.shoot(run, p.seat, count, Math.floor(load / 4) % 8, load % 4, time)
      }
      if (!p.ghost || at.n === p.told) continue
      p.told = at.n
      const [from, number] = [(at.n >> 9) & 15, (at.n >> 1) & 255]
      const shot = run.shots.find(
        (s) => s.to === p.seat && s.from === from && s.count % 256 === number,
      )
      if (shot && !shot.gone) Object.assign(shot, { gone: run.t, how: 1 })
    }
  },

  // ---- Drawing
  // A phone needs room for its keyboard. Watchers get nothing but the fight.
  plan(run) {
    const me = run.players[run.focus]
    if (!me || run.out(me)) return { floor: 300, high: 190, bend: 0.45 }
    return run.thumbs
      ? {
          floor: 126,
          high: 50,
          top: 145,
          gap: 26,
          text: 18,
          size: 0.75,
          rows: 3,
          cards: 229,
          deep: 33,
        }
      : {
          floor: 146,
          high: 70,
          top: 170,
          gap: 40,
          text: 29,
          size: 1.25,
          rows: 4,
          cards: 358,
          deep: 56,
        }
  },
  // Your own crew always stands on the left.
  place(p, run) {
    const mine = run.players[run.focus]?.team ?? 0
    const span = 164 + run.pad * 0.8
    const x = 6 - run.pad * 0.8 + ((p.idx + 0.5) * span) / p.size
    return [p.team === mine ? x : 360 - x, this.plan(run).floor]
  },
  draw(pen, run) {
    const { t } = run
    const me = run.players[run.focus]
    const plan = this.plan(run)
    this.room(pen, run, plan)
    for (const p of run.players) {
      const [x, y] = this.place(p, run)
      pen.fillStyle = crewColors[p.team] + (p.me ? '60' : '26')
      roundBox(pen, x - 19, y - 1, 38, 5, 2)
      if (run.out(p)) arcadeText(pen, 'OUT', x, y + 16, 12, '#8b85a0')
      else lifeRow(pen, run, p, x, y + 11, run.thumbs ? 3.6 : 4.6)
      this.news(run, p)
      const age = t - (p.sadAt ?? -9)
      if (age < 1.1 && !p.me)
        arcadeText(
          pen,
          p.sadBy ? 'GOTCHA!' : '-1',
          x,
          y - 46 - age * 16,
          p.sadBy ? 20 : 16,
          p.sadBy ? '#ffd068' : '#ff7a6b',
        )
    }
    const alive = me && !run.out(me)
    if (alive && me.aim >= 0 && run.players[me.aim]) {
      // Who gets your next one.
      const [x, y] = this.place(run.players[me.aim], run)
      pen.strokeStyle = '#ffd068'
      pen.lineWidth = 2.5
      pen.beginPath()
      pen.roundRect(x - 18, y - 35, 36, 39, 9)
      pen.stroke()
      const bob = Math.sin(run.clock * 6) * 2
      arcadeText(pen, '▼', x, y - 48 + bob, 15, '#ffd068')
    }
    for (const shot of run.shots) this.arc(pen, run, shot, plan)
    if (alive) this.desk(pen, run, me, plan)
    const { said } = me ?? {}
    if (said && t - said.at < 0.8) {
      const [x, y] = this.place(me, run)
      const rise = (t - said.at) * 14
      const tint = said.ok ? '#8df07f' : '#ff7a6b'
      arcadeText(
        pen,
        said.text,
        Math.max(x, 82 - run.pad),
        y - 52 - rise,
        20,
        tint,
      )
    }
    if (me && !alive) standWords(pen, 'KNOCKED OUT. ENJOY THE SHOW', 372)
    const first = run.world.brawl[0]?.at ?? 99
    if (t > first - 0.3 && t < first + 1.9)
      arcadeText(pen, 'BAR FIGHT! WATCH OUT', 180, 40, 26, '#ff7a6b')
    else if (alive && t > 6 && this.betrayed(me, run))
      arcadeText(pen, 'NO RIVALS LEFT. GET YOUR MATES', 180, 40, 18, '#ffd068')
  },
  betrayed: (me, run) => run.players[me.aim]?.team === me.team,
  // Notice when somebody loses a life, and whether you had a hand in it.
  news(run, p) {
    const lives = run.lives(p)
    if (lives < (p.hadLives ?? standLives)) {
      p.sadAt = run.t
      const hit = run.shots
        .filter((s) => s.to === p.seat && s.land <= run.t && s.how !== 1)
        .sort((a, b) => b.land - a.land)[0]
      p.sadBy = hit && run.focus >= 0 && hit.from === run.focus
      if (p.sadBy) tone(988, 0.15, 0.04)
    }
    p.hadLives = lives
  },
  room(pen, run, { floor }) {
    const left = -run.pad,
      wide = arcadeW + 2 * run.pad
    arcadeStage(pen, run)
    // Shelves full of things to throw.
    const tints = ['#7bc08a', '#e0a94f', '#e8756b', '#6fa8e8']
    pen.globalAlpha = 0.28
    for (let x = left + 12, i = 0; x < left + wide - 8; x += 19, i++) {
      pen.fillStyle = tints[(i * 7) % 4]
      const tall = 11 + ((i * 5) % 7)
      roundBox(pen, x, floor - 54 - tall, 8, tall, 2)
      pen.fillRect(x + 2.5, floor - 59 - tall, 3, 6)
    }
    pen.globalAlpha = 1
    pen.fillStyle = '#5b3d2c'
    pen.fillRect(left, floor - 54, wide, 4)
    pen.fillStyle = '#4a2f2a'
    pen.fillRect(left, floor, wide, arcadeH - floor)
    // The table between the crews.
    pen.fillStyle = '#8a5a34'
    pen.fillRect(177, floor - 18, 6, 20)
    pen.fillStyle = '#c98b52'
    roundBox(pen, 166, floor - 21, 28, 5, 2)
  },
  arc(pen, run, shot, { high, bend = 0.2 }) {
    const { t } = run
    const from = run.players[shot.from]
    const [bx, by] = this.place(run.players[shot.to], run)
    const [ax, ay] = from ? this.place(from, run) : [180, by - 34]
    const color = from ? crewColors[from.team] : '#ff9b8a'
    const size = run.thumbs ? 0.62 : 0.85
    const mine = shot.to === run.focus
    const rise = Math.min(high, 26 + Math.abs(bx - ax) * bend + shot.kind * 5)
    const spot = (way) => [
      ax + (bx - ax) * way,
      ay - 22 + (by - ay) * way - Math.sin(way * Math.PI) * rise,
    ]
    const end = shot.gone || shot.land
    const way = clamp(
      (Math.min(t, end) - shot.at) / (shot.land - shot.at),
      0,
      1,
    )
    if (t > end) {
      // Glass everywhere, wherever it was stopped.
      const age = t - end
      if (age > 0.4) return
      const [x, y] = spot(way)
      pen.globalAlpha = 1 - age / 0.4
      pen.fillStyle = shot.how === 1 ? '#8df07f' : '#ff7a6b'
      for (let k = 0; k < 7; k++) {
        const turn = k * 0.9 + shot.count
        const far = 5 + age * 70
        circleAt(pen, x + Math.cos(turn) * far, y + Math.sin(turn) * far, 2.4)
      }
      pen.globalAlpha = 1
      return
    }
    if (t < shot.at - 0.6) return
    if (t < shot.at) {
      // Held up high, about to be thrown.
      if (from) this.drink(pen, shot, ax + 13, ay - 34, size, color, 0.4)
      return
    }
    pen.fillStyle = mine ? '#ff5f56' : color
    for (let k = 1; k < 9; k++) {
      const back = way - k * 0.035
      if (back < 0) break
      pen.globalAlpha = (mine ? 0.9 : 0.55) * (1 - k / 9)
      const [x, y] = spot(back)
      circleAt(pen, x, y, mine ? 3 : 2.2)
    }
    pen.globalAlpha = 1
    const [x, y] = spot(way)
    this.drink(pen, shot, x, y, size, color, t * 9 + shot.count)
  },
  // A glass, a bottle or a keg, in the colour of whoever threw it.
  drink(pen, { kind, beer }, x, y, size, color, turn) {
    pen.save()
    pen.translate(x, y)
    pen.rotate(turn)
    pen.scale(size, size)
    pen.strokeStyle = '#100f1a'
    pen.lineWidth = 3
    if (beer) mug(pen, 0, 0, 0.95)
    else if (kind === 2) {
      pen.fillStyle = color
      pen.beginPath()
      pen.roundRect(-13, -15, 26, 30, 9)
      pen.fill()
      pen.stroke()
      pen.fillStyle = '#100f1a80'
      pen.fillRect(-13, -8, 26, 3)
      pen.fillRect(-13, 5, 26, 3)
    } else if (kind === 0) {
      pen.fillStyle = color
      pen.beginPath()
      pen.moveTo(-8, -9)
      pen.lineTo(8, -9)
      pen.lineTo(5, 9)
      pen.lineTo(-5, 9)
      pen.closePath()
      pen.fill()
      pen.stroke()
      pen.fillStyle = '#ffffffa0'
      pen.fillRect(-6, -7, 12, 3)
    } else {
      pen.fillStyle = kind === 3 ? '#8df07f' : color
      pen.beginPath()
      pen.roundRect(-6, -6, 12, 20, 3)
      pen.roundRect(-2.5, -16, 5, 11, 1)
      pen.stroke()
      pen.fill()
      pen.fillStyle = '#ffffffb0'
      pen.fillRect(-6, 0, 12, 6)
    }
    pen.restore()
  },
  // Your side of the fight: what is coming at your face, and what you can throw.
  desk(pen, run, p, plan) {
    const { t } = run
    const left = 4 - run.pad,
      wide = arcadeW + 2 * run.pad - 8
    const { top, gap, text, size } = plan
    const low = top + plan.rows * gap + 4
    const wall = left + (run.thumbs ? 24 : 46)
    const coming = this.coming(p, run)
    const close = coming.some((s) => s.land - t < 1.3)
    const flash = p.state === 1 || (close && Math.sin(run.clock * 16) > 0)
    pen.save()
    pen.beginPath()
    pen.rect(left, top, wide, low - top)
    pen.clip()
    pen.fillStyle = '#241a30'
    pen.fillRect(left, top, wide, low - top)
    pen.fillStyle = '#ffffff0b'
    for (let row = 0; row < plan.rows; row++)
      pen.fillRect(left, top + (row + 0.5) * gap + 1, wide, 2)
    this.face(pen, run, p, left, top, wall - left, low - top, flash)
    if (!coming.length)
      arcadeText(
        pen,
        t < 4 ? 'TYPE A WORD BELOW TO THROW IT' : 'NOTHING COMING. ATTACK!',
        180,
        (top + low) / 2 + 6,
        run.thumbs ? 17 : 24,
        '#8b85a0',
      )
    coming.sort((a, b) => (a === p.lock) - (b === p.lock) || b.land - a.land)
    for (const shot of coming) {
      const way = clamp((t - shot.at) / (shot.land - shot.at), 0, 1)
      if (t < shot.at - 0.5) continue
      const y = top + (shot.row + 0.5) * gap + 2
      const reach = 10 * size
      const x = left + wide - 20 + (wall + reach - left - wide + 20) * way
      const from = run.players[shot.from]
      const color = from ? crewColors[from.team] : '#ff9b8a'
      const locked = p.lock === shot
      const left2 = shot.land - t
      pen.font = `${text}px Big, Impact, sans-serif`
      const long = pen.measureText(shot.word)?.width ?? shot.word.length * 9
      const at = Math.min(x + 17 * size, left + wide - long - 10)
      const red = left2 < 1.3 ? '#d3283c' : left2 < 2.6 ? '#8f2735' : '#191822'
      pen.fillStyle = locked ? '#fff2d9' : red
      roundBox(pen, at - 6, y - text * 0.62, long + 12, text * 1.18, 6)
      pen.fillStyle = color
      pen.fillRect(at - 6, y + text * 0.5, (long + 12) * (1 - way), 3)
      this.word(pen, p, shot, at, y + text * 0.34, locked)
      this.drink(pen, shot, Math.min(x, at - 15 * size), y, size, color, t * 7)
    }
    pen.restore()
    this.cards(pen, run, p, plan)
    if (run.thumbs) typeKeys(pen, run, p, false, p.lock ? 'DROP' : 'AIM')
  },
  // A word, with the part you have typed in green.
  word(pen, p, item, x, y, locked) {
    pen.textAlign = 'left'
    pen.fillStyle = locked ? '#191822' : '#ffffff'
    pen.fillText(item.word, x, y)
    if (!locked) return
    pen.fillStyle = '#1f9a42'
    pen.fillText(item.word.slice(0, p.hit), x, y)
  },
  // Your own face at the end of the lanes, getting more worried.
  face(pen, run, p, x, y, w, h, flash) {
    pen.fillStyle = flash ? '#d3283c' : crewColors[p.team] + '55'
    pen.fillRect(x, y, w, h)
    pen.fillStyle = flash ? '#ffb3a8' : crewColors[p.team]
    pen.fillRect(x + w - 3, y, 3, h)
    const mid = x + w / 2 - 1
    // One light for each stop in a row. All lit sends it back.
    const lit = p.parry % warStreak
    for (let k = 0; k < warStreak; k++) {
      pen.fillStyle = k < lit ? '#8df07f' : '#100f1a90'
      const step = h / 5
      circleAt(pen, mid, y + h / 2 + (k - 1) * step, w * 0.2)
    }
  },
  cards(pen, run, p, { cards, deep }) {
    const wide = Math.min(560, arcadeW + 2 * run.pad - 8)
    const left = 180 - wide / 2
    // The nasty ones are long, so their card is wider.
    const parts = run.thumbs ? [0.27, 0.33, 0.4] : [0.2, 0.32, 0.48]
    let x = left
    if (!run.thumbs)
      arcadeText(
        pen,
        'THROW ONE AT ▼     ENTER: NEXT RIVAL     BACKSPACE: DROP WORD',
        180,
        cards - 9,
        14,
        '#c1bbd0',
      )
    p.slots.forEach((slot, i) => {
      const w = wide * parts[i] - 5
      const locked = p.lock === slot
      const mid = cards + deep / 2
      pen.fillStyle = locked ? '#fff2d9' : slot.word ? '#4a4568' : '#1d1a2a'
      roundBox(pen, x, cards, w, deep, 8)
      const icon = run.thumbs ? 0.6 : 1
      const inset = run.thumbs ? 23 : 40
      pen.globalAlpha = slot.word ? 1 : 0.35
      const shot = { kind: slot.kind }
      this.drink(pen, shot, x + inset / 2, mid, icon, crewColors[p.team], 0.15)
      pen.globalAlpha = 1
      if (slot.word) {
        const room = w - inset - 7
        let size = run.thumbs ? 17 : 25
        pen.font = `${size}px Big, Impact, sans-serif`
        const long = pen.measureText(slot.word)?.width ?? 60
        size *= Math.min(1, room / long)
        pen.font = `${size}px Big, Impact, sans-serif`
        this.word(pen, p, slot, x + inset, mid + size * 0.36, locked)
      } else {
        const full = warReload[slot.kind]
        const done = clamp(1 - (slot.ready - run.t) / full, 0, 1)
        pen.fillStyle = '#ffffff30'
        roundBox(pen, x + inset, mid - 2, (w - inset - 10) * done, 4, 2)
      }
      x += w + 7.5
    })
  },
})
