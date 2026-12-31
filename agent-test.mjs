import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { JSDOM, VirtualConsole } from 'jsdom'
import worker from './dist/server/index.js'
import assert from 'node:assert/strict'
const db = new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_rooms.sql', 'utf8'))
const env = {
  DB: {
    prepare: (q) => ({
      bind: (...v) => ({
        first: () => db.prepare(q).get(...v),
        run: () => ({ meta: db.prepare(q).run(...v) }),
      }),
    }),
    batch: (b) => b.map((a) => a.run()),
  },
}
const keys = Array.from({ length: 8 }, () => crypto.randomUUID())
let code
async function raw(a, x, i = 0) {
  const res = await worker.fetch(
    new Request('https://demo/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        a,
        x,
        code,
        key: keys[i],
        name: 'P' + i,
        ...(code && !['create', 'practice'].includes(a)
          ? { session: load().session, round: load().round }
          : {}),
      }),
    }),
    env,
  )
  return res.json()
}
async function play(...args) {
  const s = await raw(...args)
  assert(!s.error, s.error)
  code = s.code
  return s
}
const load = () =>
  JSON.parse(db.prepare('SELECT data FROM rooms WHERE code=?').get(code).data)
const patch = (changes) =>
  db
    .prepare('UPDATE rooms SET data=? WHERE code=?')
    .run(JSON.stringify({ ...load(), ...changes }), code)
const act = (v, i, extra) =>
  play('agent', { step: load().step, v, ...extra }, i)
const seats = () => load().p.map((_, j) => j)
async function open(count, settings) {
  await play('create')
  for (let i = 1; i < count; i++) await play('join', null, i)
  return play('start', { g: 7, settings })
}
const expire = () => patch({ voteDeadline: Date.now() - 1 })
async function ready() {
  for (const i of seats()) await act(true, i)
}

// Retired picks and stale practice URLs cannot bring back a retired race.
const flat = [22, 16, 12, 15]
const active = [...flat, 27]
const extraIds = Array.from({ length: 20 }, (_, i) => 30 + i)
const retired = Array.from({ length: 30 }, (_, k) => k).filter(
  (k) => !active.includes(k),
)
await play('create')
await play('join', null, 1)
assert.match((await raw('start', { g: 7 })).error, /four players/)
await open(4)
assert.deepEqual(load().rules.crewList, active)
assert.deepEqual(new Set(load().lineup), new Set(active))
assert.equal(load().crewRounds, 5)
for (const k of active) {
  await open(4, { crewPick: k, crewRounds: 5 })
  assert.equal(load().k, k)
  assert.equal(load().lineup.length, 5)
  assert.deepEqual(new Set(load().lineup), new Set(active))
}
await play('practice', { g: 7, tour: true, settings: { crewMix: 3 } })
assert.deepEqual(load().lineup, active)

for (const k of retired) {
  const brief = await open(4, { crewPick: k, crewRounds: 5 })
  assert.equal(brief.rules.crewPick, -1)
  assert(load().lineup.every((id) => active.includes(id)))
  const solo = await play('practice', {
    g: 7,
    race: k,
    quick: true,
    settings: { crewPick: k },
  })
  assert.equal(solo.phase, 'brief')
  assert(active.includes(solo.k))
}
for (const k of active) {
  const brief = await open(4, { crewPick: k, crewList: [k] })
  assert.equal(brief.k, k)
  assert.equal(brief.phase, 'brief')
  await ready()
  assert.equal(load().phase, 'play')
}
await open(4, { crewPick: 11, crewRounds: 5 })
patch({ lineup: [11, 19, 5, 13, 8] })
assert.equal((await play('poll')).g, -1)
await open(4, { crewList: [23, 16, 27, 24, 10], crewPick: 27 })
assert.deepEqual(load().lineup, [27, 16])
await play('practice', { g: 7, tour: true, flat: true })
assert.deepEqual(load().lineup, flat)
await play('practice', { g: 7, tour: true })
assert.deepEqual(load().lineup, active)
for (const k of flat) {
  assert.equal(load().k, k)
  await act(true)
  expire()
  await play('poll')
}
assert.equal(load().k, 27)
assert((await act({ no3d: true })).end)
assert.deepEqual(load().lineup, flat)
assert.equal(load().tour, flat.length)
await open(6, { crewPick: 27, crewList: active })
await act({ no3d: true }, 3)
assert.deepEqual(new Set(load().lineup), new Set(flat))
assert.equal(load().crewRounds, 4)
assert.equal(load().flatOnly, true)
await open(5, { crewPick: 27, crewList: [27] })
await act({ no3d: true }, 2)
assert.equal(load().crewRounds, 1)
assert(flat.includes(load().k))
for (const count of [4, 5, 6, 7, 8]) {
  const s = await open(count, { crewPick: 22, crewList: active })
  assert.equal(new Set(load().lineup).size, 5)
  assert.equal(s.team.length, count)
  assert(Math.abs(s.team.filter(Boolean).length - count / 2) <= 0.5)
  await ready()
  if (count === 8) {
    const step = load().step
    const trail = [[30, 4, 2, 0, 0, 0, 0]]
    await raw('live', { trail, step }, 7)
    assert.deepEqual((await raw('live', { step }, 0)).live[7], trail)
  }
  await act({ crew: 1 }, 0)
  assert.equal(load().acts[0], undefined)
  patch({ voteDeadline: Date.now() + 31000 })
  for (const i of seats()) await act({ crew: s.team[i] ? 0 : 1 }, i)
  assert.equal(load().job, 1)
  assert.equal(load().history[0].winner, 0)
  assert.equal(load().knockoutClose, undefined)
  for (let j = 0; j < 10; j++) {
    expire()
    await play('poll')
  }
  assert.equal(load().history.length, 5)
}
// Early victory waits briefly for phones that are still finishing the animation.
await open(4, { crewList: [22] })
await ready()
patch({ voteDeadline: Date.now() + 30000 })
for (const i of [0, 1, 2]) await act({ crew: load().team[i] ? 0 : 1 }, i)
assert(load().knockoutClose && !load().end)
patch({ knockoutClose: Date.now() - 100 })
assert((await play('poll')).end)
assert.equal(load().history[0].winner, 0)
// A Bar Brawl can end on the last ring-out, before the time limit.
await open(4, { crewList: [27] })
await ready()
await act({ crew: 1 }, 0)
assert.equal(load().acts[0], undefined)
patch({ voteDeadline: Date.now() + 22000 })
await act({ crew: 5 }, 0)
assert.equal(load().acts[0], undefined)
for (const i of seats()) await act({ crew: load().team[i] ? 0 : 2 }, i)
assert(load().end)
assert.deepEqual(load().history[0].gains, [2, 0])
await open(5, { crewPick: 16, crewList: [16] })
const wait = await play('join', null, 5)
assert(wait.waiting && !wait.team && !wait.idleSeats)
await ready()
const live = load()
const trail = [
  [30, 4, 2, 0, 0, 0, 0],
  [120, 9, 2, 0, 0, 0, 0],
]
await raw('live', { trail, step: live.step }, 0)
assert.deepEqual((await raw('live', { step: live.step }, 1)).live[0], trail)
await act({ crew: 99 }, 1)
assert.equal(load().acts[1], undefined)
patch({ voteDeadline: Date.now() + 2700 })
for (const i of seats()) await act({ crew: live.team[i] ? 45 : 80 }, i)
assert.deepEqual(load().wins, [1, 0])
for (const i of seats())
  assert.equal((await play('poll', null, i)).jobSips, live.team[i])
assert.equal((await play('next')).names.length, 6)
console.log(
  'Teams of 4–8, timeouts, 2D fallback, movement, late players and results passed',
)
// The new games share IDs and timing with the picker. The server accepts
// per-seat results only for this pack, never a teammate's forged result.
for (const k of extraIds) {
  const practice = await play('practice', {
    g: 7,
    quick: true,
    settings: { crewPick: k, crewDrinks: false },
  })
  assert.equal(practice.k, k)
  assert.equal(practice.phase, 'play')
  assert.equal(practice.beersOn, false)
  assert(practice.secs >= 42)
  patch({ voteDeadline: Date.now() + 3100 })
  const one = { score: 66, n: 2, of: 3, beers: 1 }
  await act({ ...one, bots: seats().map(() => one) })
  assert(load().end)
  assert.deepEqual(load().history[0].gains, [66, 66])
}
await open(4, { crewMix: true })
assert.equal(load().lineup.length, 6)
assert.equal(load().lineup.filter((k) => k >= 46).length, 2)
assert.equal(load().lineup.at(-1), 30)
await open(4, { crewList: [46, 36], crewOrder: true, crewDrinks: true })
await ready()
const eight = [[100, 2, 2, 0, 0, 0, 0, 20]]
await raw('live', { trail: eight, step: load().step }, 0)
assert.deepEqual((await raw('live', { step: load().step }, 1)).live[0], eight)
const scores = load().team.map((side) => ({
  score: side ? 30 : 75,
  n: 1,
  of: 2,
  beers: 1,
}))
await act(scores[0], 0)
assert.equal(load().acts[0], undefined)
patch({ voteDeadline: Date.now() + 59000 })
await act({ ...scores[0], score: 101 }, 0)
assert.equal(load().acts[0], undefined)
for (const i of seats()) await act({ ...scores[i], bots: [] }, i)
assert.equal(load().phase, 'results')
assert.deepEqual(load().wins, [75, 30])
const left = load().bank[0]
const before = load().history[0].sips[1]
await act({ give: 1, left }, 0)
await act({ give: 1, left }, 0)
assert.equal(load().bank[0], left - 1)
assert.equal(load().history[0].sips[1], before + 1)
await act({ continue: true }, 1)
assert.equal(load().phase, 'results')
await act({ continue: true }, 0)
assert.equal(load().k, 36)
await ready()
patch({ voteDeadline: Date.now() + 79000 })
for (const i of seats()) await act(scores[i], i)
await act({ continue: true })
assert(load().end)
assert.deepEqual(load().wins, [225, 90])
assert.deepEqual(
  load().points,
  scores.map((x) => x.score * 3),
)
console.log(
  '20 solo games, live 8-field trails, gifts, scoring and the six-game mix passed',
)
// Simulated phones with independent browser storage and clocks.
const errors = []
const vc = new VirtualConsole()
for (const type of ['jsdomError', 'error'])
  vc.on(type, (e) => {
    console.log(e)
    errors.push(e)
  })
const html = await (await worker.fetch(new Request('https://demo/'))).text()
function phone(query = '') {
  const { window: w } = new JSDOM(html, {
    url: 'https://demo/' + query,
    pretendToBeVisual: true,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(w) {
      w.fetch = (p, o) => worker.fetch(new Request('https://demo/', o), env)
      w.matchMedia = () => ({ matches: false })
      w.setInterval = () => {}
      w.requestAnimationFrame = () => 0
      w.AbortSignal = AbortSignal
      w.HTMLCanvasElement.prototype.getContext = () => null
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true
      }
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false
        this.dispatchEvent(new w.Event('close'))
      }
    },
  })
  const $ = (q) => w.document.querySelector(q)
  const wait = async () => {
    await w.eval('queue')
    await w.eval('queue')
    assert.equal(errors.length, 0)
  }
  // Move this phone's clock without waiting for it.
  const at = (ms) => {
    w.eval(`gameNow = () => ${ms}`)
    w.agentTick()
  }
  const tap = (text) => {
    const b = [...w.document.querySelectorAll('button')].find(
      (b) => b.textContent.includes(text) && !b.disabled,
    )
    assert(b, text + ' in ' + $('#app').textContent)
    b.click()
  }
  const sync = async () => {
    w.send(w.eval('display') ? 'tv' : 'poll', null, w.eval('r.code'))
    await wait()
  }
  return { w, $, wait, at, tap, sync }
}
const realNow = Date.now
const p = phone('?play=solo&game=minigames')
try {
  const { w, $, wait, tap, at } = p
  function desktop(run, k) {
    assert(run.game.pc, run.game.name)
    const key = (key, type = 'keydown', props = {}) => {
      const event = new w.KeyboardEvent(type, {
        key,
        bubbles: true,
        cancelable: true,
        ...props,
      })
      w.document.dispatchEvent(event)
      return event.defaultPrevented
    }
    const up = (keyName) => key(keyName, 'keyup')
    const press = (keyName) =>
      assert(key(keyName), run.game.name + ' missed ' + keyName)
    const input = run.input
    assert(!key('w', 'keydown', { ctrlKey: true }))
    const dialog = w.document.createElement('dialog')
    dialog.className = 'zachScene'
    dialog.open = true
    w.document.body.append(dialog)
    assert(!key('d'))
    dialog.remove()
    if (k === 16) {
      press('d')
      assert.equal(input.pull, 1)
      press('w')
      key('w', 'keydown', { repeat: true })
      assert.equal(input.taps, 1)
      up('d')
      assert.equal(input.pull, 0)
    } else if (k === 12) {
      press('a')
      assert.equal(input.x, 0)
      up('a')
      assert.equal(input.x, null)
      press('ArrowRight')
      assert.equal(input.x, 360)
    } else if ([15, 35, 39].includes(k)) {
      press(' ')
      assert(input.down)
      up(' ')
      assert(!input.down)
      if (k === 15) press('w')
    } else if (k === 22) {
      press('d')
      press('w')
      assert(Math.abs(input.keyAim[0] - Math.SQRT1_2) < 0.001)
      assert(Math.abs(input.keyAim[1] + Math.SQRT1_2) < 0.001)
      up('d')
      up('w')
      assert(key('ArrowLeft', 'keydown', { shiftKey: true }))
      assert.equal(input.keyAim[0], -0.5)
    } else if (run.game.keys) {
      for (const letter of 'wasd') press(letter)
      press('Enter')
      assert.equal(input.typed, 'WASD>')
    } else if (k === 31) {
      press('a')
      assert.equal(input.cursor.x, -1)
      up('a')
      assert.equal(input.cursor, null)
      press(' ')
      assert.equal(input.taps, 1)
    } else if (k === 49) {
      press('a')
      press('ArrowRight')
      assert(w.eval('heldKeys.has("arrowright")'))
      press(' ')
      assert(input.down)
      up(' ')
      assert(!input.down)
    } else if (run.game.stick) {
      press('w')
      press('d')
      assert.equal(input.stick.x, 1)
      assert.equal(input.stick.y, 1)
      up('w')
      up('d')
      assert.equal(input.stick, null)
      if ([27, 30, 34, 46, 47].includes(k)) {
        press(' ')
        assert.equal(input.taps, 1)
        if (k === 27) assert(input.down)
      }
    } else if ([37, 41].includes(k)) {
      press(k === 37 ? 'q' : '1')
      assert.equal(input.presses.length, 1)
    } else {
      assert([38, 40, 42, 43].includes(k))
      const canvas = $('.arena')
      canvas.getBoundingClientRect = () => ({
        width: 360,
        height: 420,
        left: 0,
        top: 0,
      })
      const mouse = (type, x, y) =>
        canvas.dispatchEvent(
          new w.PointerEvent(type, {
            bubbles: true,
            pointerId: 3,
            clientX: x,
            clientY: y,
            pointerType: 'mouse',
          }),
        )
      mouse('pointerdown', 100, 100)
      assert(input.down)
      mouse('pointermove', 160, 145)
      mouse('pointerup', 220, 220)
      assert(!input.down)
      assert.equal(input.from[0], 100)
      assert.equal(input.x, 220)
    }
    w.dispatchEvent(new w.Event('blur'))
    assert.equal(w.eval('heldKeys.size'), 0)
    assert(!run.input.down && !run.input.stick)
  }
  function checkSips() {
    assert(w.eval('r.crewDrinks'))
    assert.equal(w.eval('r.jobSips'), w.eval('r.history.at(-1).sips[0]'))
    assert.equal(
      !!$('.raceGlasses'),
      w.eval('r.history.at(-1).sips.some(Boolean)'),
    )
    assert.equal(!!$('.drinkLabel'), !!w.eval('r.jobSips'))
  }
  await wait()
  assert($('.rushPicker'))
  const options = () =>
    [...$('.rushSelect select').options].map((el) => +el.value)
  assert.deepEqual(
    [...options()].sort((a, b) => a - b),
    [...active, ...extraIds].sort((a, b) => a - b),
  )
  w.panel('Rules', w.agentRules({ crewPick: 4 }))
  w.crewOptions()
  assert.equal($('#crewPick').value, '-1')
  assert.deepEqual(
    [...$('#crewPick').options].map((el) => +el.value),
    [-1, ...active, ...extraIds],
  )
  assert.deepEqual(
    [...$('#crewPick').options]
      .filter((el) => !el.hidden)
      .map((el) => +el.value),
    [-1, ...active],
  )
  assert.equal($('#pickCount').textContent, '5 rounds')
  assert.equal(w.document.querySelectorAll('.miniChoices input').length, 25)
  assert(!$('.crewTabs'))
  $('#crewPick').value = '27'
  $('.miniChoices input[value="27"]').click()
  assert.equal($('#pickCount').textContent, '4 rounds')
  assert.equal($('#crewPick').value, '-1')
  assert($('#crewPick option[value="27"]').disabled)
  $('.miniChoices input[value="27"]').click()
  assert.equal($('#pickCount').textContent, '5 rounds')
  assert(!$('#crewPick option[value="27"]').disabled)
  w.crewPreset('mix')
  assert($('#crewMix').checked && $('#crewCatalog').hidden)
  assert.equal($('#pickCount').textContent, '6 rounds')
  w.crewPreset('clear')
  assert(!$('#crewMix').checked && !$('#crewCatalog').hidden)
  $('.miniChoices input[value="46"]').click()
  $('.miniChoices input[value="36"]').click()
  assert.deepEqual([...w.selectedMinis()], [46, 36])
  assert($('#crewOrder').checked)
  w.crewPreset('classic')
  assert.deepEqual([...w.selectedMinis()], active)
  w.closeM()
  assert.equal($('.rushPlay button:last-child').textContent, 'Classic 4')
  w.crewPicker('brawl')
  assert($('.rushPlay button').disabled)
  tap('Classic 4')
  await wait()
  assert.equal(w.eval('r.crewRounds'), 4)
  w.leaveCrew()
  await wait()
  w.eval('start3=()=>true; extras.start3=()=>true')
  for (const slug of ['truck', 'patch', 'volley', 'relay', 'beam', 'paint']) {
    w.crewPicker(slug)
    assert.equal($('.rushSelect select').value, '22')
    assert.deepEqual(
      [...options()].sort((a, b) => a - b),
      [...active, ...extraIds].sort((a, b) => a - b),
    )
  }
  for (const [slug, id] of [
    ['mech', 33],
    ['grapple', 35],
    ['rooftop', 30],
  ]) {
    w.crewPicker(slug)
    assert.equal(+$('.rushSelect select').value, id)
  }
  w.crewPicker('dodgeball')
  assert.equal($('.rushSelect select').value, '46')
  $('[aria-label="Previous game"]').click()
  assert.equal($('.rushSelect select').value, '27')
  assert.equal($('.rushPlay button:last-child').textContent, 'Classic 5')
  $('[aria-label="Next game"]').click()
  assert.equal($('.rushSelect select').value, '46')
  w.crewPicker('knockout')
  assert.equal($('.rushSelect select').value, '22')
  tap('Classic 5')
  await wait()
  assert.equal(w.eval('r.crewRounds'), 5)
  for (let j = 0; j < active.length; j++) {
    assert.equal(w.eval('r.k'), active[j])
    assert.equal(w.eval('r.phase'), 'brief')
    tap('Start round')
    await wait()
    assert.equal(w.eval('r.phase'), 'play')
    const run = w.eval('liveRun')
    assert.equal(run.players.filter((p) => p.me).length, 1)
    assert.equal(run.players.filter((p) => p.ghost).length, 0)
    assert.equal(run.crews[0].members.length, 3)
    assert.equal(run.crews[1].members.length, 3)
    const start = run.startAt
    Date.now = () => start + 100
    at(start + 100)
    desktop(run, active[j])
    const canvas = $('.arena')
    canvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      width: 360,
      height: 420,
    })
    const press = (type, x = 155, y = 190) =>
      canvas.dispatchEvent(
        new w.PointerEvent(type, {
          bubbles: true,
          pointerId: 1,
          clientX: x,
          clientY: y,
          pointerType: j % 2 ? 'mouse' : 'touch',
        }),
      )
    if (active[j] === 16) {
      press('pointerdown')
      press('pointermove', 235)
      assert(run.input.pull > 0)
      press('pointerup', 235)
      assert.equal(run.input.taps, 0)
      assert.equal(run.input.pull, 0)
    }
    if (active[j] === 27) {
      const player = run.players[0]
      press('pointerdown', 290, 345)
      w.arcadeStep(run, 0.2)
      press('pointercancel', 290, 345)
      w.arcadeStep(run, 0.23)
      assert.equal(player.n, 0)
      press('pointerdown', 290, 345)
      w.arcadeStep(run, 0.95)
      assert.equal(player.n, 0)
      assert.equal(run.game.charge(player, run), 1)
      press('pointerup', 290, 345)
      w.arcadeStep(run, 1.02)
      assert.equal(player.n, 1)
      assert(player.heavy)
    }
    if (active[j] === 22) {
      press('pointerdown', 70, 200)
      press('pointermove', 195, 200)
      press('pointerup', 195, 200)
      w.arcadeStep(run, 0.17)
      const player = run.players[0]
      assert(player.x > 0.99 && player.ready)
      const { x, y } = player.car
      press('pointerdown', x + 108, y)
      press('pointermove', x + 45, y)
      w.arcadeStep(run, 0.2)
      assert(Math.abs(player.x - 0.25) < 0.001)
      press('pointerup', x + 66, y)
      w.arcadeStep(run, 0.25)
      assert(Math.abs(player.x - 0.5) < 0.001)
    }
    press('pointerdown')
    w.crewFrame(canvas)
    press('pointerup')
    w.crewFrame(canvas)
    for (let t = 0.2; t < run.secs + 3; t += 0.08) w.arcadeStep(run, t)
    Date.now = () => start + (run.secs + 3) * 1000
    at(Date.now())
    w.agentFinishRun()
    await wait()
    assert.equal(w.eval('r.history.length'), j + 1)
    checkSips()
  }
  assert(w.eval('r.end'))
  assert($('.crewFinish'))
  tap('Play again')
  await wait()
  assert.equal(w.eval('r.crewRounds'), active.length)
  assert.equal(w.eval('r.k'), 22)
  tap('Start round')
  await wait()
  w.leaveCrew()
  await wait()
  w.crewPicker('brawl')
  tap('Play now')
  await wait()
  assert.equal(w.eval('r.k'), 27)
  assert.equal(w.eval('r.phase'), 'play')
  console.log(
    'All five original solo games, 3v3 bot tour, replay, fallback and one-off race passed',
  )
  for (const k of extraIds) {
    w.leaveCrew()
    await wait()
    w.crewPicker(w.eval(`crewSlugs[${k}]`))
    assert.equal(+$('.rushSelect select').value, k)
    tap('Play now')
    await wait()
    const run = w.eval('liveRun')
    assert(run.extra)
    assert.equal(run.k, k - 30)
    assert.equal(run.secs, w.eval('r.secs'))
    assert($('.raceStage .arena'))
    at(run.startAt + 100)
    desktop(run, k)
    w.agentTick()
    assert.equal(w.document.querySelectorAll('.liveRanks li').length, 6)
    for (let t = 0; t < run.secs + 3 && !run.over; t += 0.1)
      w.eval('extras').arcadeStep(run, t)
    assert(run.over, run.game.name)
    Date.now = () => run.startAt + (run.secs + 3) * 1000
    at(Date.now())
    w.agentFinishRun()
    await wait()
    assert(w.eval('r.end'), run.game.name)
    assert.equal(w.eval('r.history[0].results.length'), 6)
    assert($('.crewFinish .raceLadder'))
    checkSips()
  }
  console.log(
    'All 20 new games launched from the picker, played against bots and settled in the worker.',
  )
} finally {
  p.w.close()
  Date.now = realNow
}
assert.equal(errors.length, 0)
