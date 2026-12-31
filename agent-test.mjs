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
const keys = Array.from({ length: 7 }, () => crypto.randomUUID())
let code
async function raw(a, x, i = 0) {
  const res = await worker.fetch(
    new Request('https://demo/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ a, x, code, key: keys[i], name: 'P' + i }),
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
  return play('start', { g: 6, settings })
}
// Skip the countdown.
const unlock = () => patch({ voteDeadline: Date.now() + 5000 })
const expire = () => patch({ voteDeadline: Date.now() - 1 })
const report = (score, crew = score, n = score) => ({ score, n, of: 100, crew })
async function ready() {
  for (const i of seats()) if (load().acts[i] == null) await act(true, i)
}
// The seat tells which crew is good. A silent crew never finishes.
async function warmUp() {
  unlock()
  for (const i of seats()) await act(report(90), i)
}
async function pickDrillers() {
  for (const t of [0, 1]) {
    const r = load()
    const s = await play('poll', null, r.captains[t])
    await act(s.choices[t][0], r.captains[t])
  }
}
async function job(crews = [80, 60], silent) {
  await pickDrillers()
  assert.equal(load().phase, 'play')
  unlock()
  for (const i of seats())
    if (load().team[i] !== silent)
      await act(report(50, crews[load().team[i]]), i)
  if (silent != null) {
    expire()
    await play('poll')
  }
  assert.equal(load().phase, 'reveal')
}

// Crews, moles and what each phone may know.
for (let n = 1; n < 4; n++) {
  await play('create')
  for (let i = 1; i < n; i++) await play('join', null, i)
  assert((await raw('start', { g: 6 })).error)
}
const moleCounts = new Set()
for (let k = 0; k < 24; k++) {
  const n = 4 + (k % 4)
  await open(n)
  const { team, moles, sureMoles } = load()
  const size = team.filter((t) => t === 0).length
  assert(Math.abs(n - 2 * size) <= 1)
  assert.equal(new Set(moles.map((j) => team[j])).size, moles.length)
  assert.equal(sureMoles, n >= 6)
  if (n >= 6) assert.equal(moles.length, 2)
  else moleCounts.add(moles.length)
}
assert(moleCounts.size > 1, 'Small rooms cannot be sure of a mole')

let s = await open(7)
assert.equal(s.phase, 'warmup')
assert(!('mole' in s), 'No role during the warm-up')
for (const name of ['moles', 'order', 'lineup', 'acts', 'bots'])
  assert(!(name in s), name)
assert.match((await raw('chat', { to: [1], body: 'x' })).error, /out loud/)
assert.equal(new Set(load().lineup).size, 6)
await act(report(100), 0)
assert.deepEqual(load().acts, {}, 'Nobody finishes during the countdown')
await warmUp()
assert.equal(load().phase, 'role')
assert(load().warm.every((w) => w.score === 90))
const { moles, team, lineup } = load()
assert.equal(load().finale, lineup[5], 'The warm-up comes back as the finale')
for (const i of seats())
  assert.equal((await play('poll', null, i)).mole, moles.includes(i))
assert(!('mole' in (await play('tv'))))
await ready()

// The captain decides, and only a legal choice counts.
let r = load()
assert.equal(r.phase, 'pick')
assert.equal(r.job, 0)
const [cap] = r.captains
const mates = seats().filter((j) => team[j] === 0)
const rivals = seats().filter((j) => team[j] === 1)
await act(
  mates[0],
  mates.find((j) => j !== cap),
)
await act(rivals[0], cap)
await act('0', cap)
assert.equal(load().drillers[0], null)
await act(cap, cap)
assert.equal(load().drillers[0], cap)
await act(r.captains[1], r.captains[1])
r = load()
assert.equal(r.phase, 'play')

// Live movement. Everyone sees the others, never an old game or a bad trail.
const trail = (n) => [[n, 10, 20, 0, 1, 2 ** 30, -5]]
const live = (i, moves, step = load().step) =>
  raw('live', { step, trail: moves }, i)
const saved = load()
const { rev } = db.prepare('SELECT rev FROM rooms WHERE code=?').get(code)
assert.deepEqual((await live(0, trail(70))).live, {})
assert.deepEqual((await live(1, trail(140))).live, { 0: trail(70) })
for (const bad of [
  null,
  [],
  'x',
  [[1, 2, 3, 4, 5, 6]],
  [[1, 2, 3, 4, 5, 6, 0.5]],
  [[1, 2, 3, 4, 5, 6, 2 ** 31]],
  [[1, 2, 3, 4, 5, 6, '<b>']],
  Array(9).fill(trail(1)[0]),
])
  await live(0, bad)
await live(0, trail(999), load().step - 1)
assert.deepEqual((await live(1, trail(140))).live, { 0: trail(70) })
const [stranger] = [crypto.randomUUID()]
const own = keys[0]
keys[0] = stranger
const watched = await live(0, trail(5))
keys[0] = own
assert.deepEqual(watched.live, { 0: trail(70), 1: trail(140) }, 'A TV watches')
assert.deepEqual(load(), saved, 'Movement never touches the room')
assert.equal(
  db.prepare('SELECT rev FROM rooms WHERE code=?').get(code).rev,
  rev,
)
const room = code
for (const a of ['poll', 'tv', 'join', 'live']) {
  code = room + '~0'
  assert((await raw(a)).error, a + ' cannot open a trail')
}
code = 'NOPE1'
assert.deepEqual((await live(0, trail(5), 0)).live, {})
code = room

// The crew scores together. The middle report settles small differences, and
// silly, late or stale reports do not count.
unlock()
for (const bad of [
  null,
  {},
  'abc',
  7,
  { ...report(50), crew: 101 },
  { ...report(50), n: -1 },
  { ...report(50), score: 5.5 },
  { score: 50, n: 5, of: 9 },
])
  await act(bad, cap)
assert.deepEqual(load().acts, {})
const { step } = load()
for (const [k, i] of mates.entries())
  await act(report(i === cap ? 95 : 40 + k, [70, 71, 72, 73][k]), i)
for (const [k, i] of rivals.entries())
  await act(report(i === r.captains[1] ? 80 : 30 - k, 40), i)
await play('agent', { step, v: report(100) }, cap)
r = load()
assert.equal(r.phase, 'reveal')
assert.deepEqual(r.history[0].gains, [mates.length === 4 ? 72 : 71, 40])
// The losers drink, the worst run drinks again, and a winning Driller gives.
let { drinks } = r.history[0]
const low = rivals.filter((i) => i !== r.history[0].drillers[1]).at(-1)
assert.equal(drinks.loser, 1)
assert.deepEqual(drinks.worst, [low])
for (const i of seats())
  assert.equal(drinks.sips[i], i === low ? 2 : team[i], 'Seat ' + i)
assert.equal(drinks.give, cap)
assert.equal(drinks.amount, 2)
await ready()
assert.equal(load().phase, 'drink')
await ready()
assert.equal(load().phase, 'pick')
assert.deepEqual(
  (await live(1, trail(3))).live,
  {},
  'No movement outside a game',
)
assert(
  !(await play('poll', null, load().captains[0])).choices[0].includes(cap),
  'Nobody drills twice in a row',
)

// Two missed jobs mark a phone as away. It stops costing its crew anything.
const skip = async () => {
  for (let k = 0; k < 3 && ['reveal', 'drink'].includes(load().phase); k++) {
    expire()
    await play('poll')
  }
}
await job([80, 60], 1)
assert.deepEqual(load().history.at(-1).gains, [80, 0])
await skip()
await job([80, 60], 1)
assert.equal((await play('poll')).away.length, rivals.length)
for (const i of mates) await act(true, i)
for (const i of mates) await act(true, i)
assert.equal(load().job, 3, 'Nobody waits for a dead phone')
patch({ idle: seats().map(() => 0) })
await job([50, 50])
;({ drinks } = load().history.at(-1))
assert.equal(drinks.loser, -1)
assert.equal(drinks.give, null)
assert(
  drinks.sips.every((n) => n === 0),
  'A dead heat costs nobody a sip',
)
await skip()
await job()
await skip()
await job([100, 90])
assert.deepEqual(
  load().history.at(-1).gains,
  [200, 180],
  'The finale is double',
)
assert.equal(load().history.at(-1).drinks.sips[rivals[0]], 2)
assert.deepEqual(
  load().history.map((h) => h.k),
  lineup,
)
await ready()
await ready()
assert.equal(load().phase, 'accuse')

// Payouts.
async function verdict(depth, votes) {
  patch({
    depth,
    phase: 'accuse',
    end: false,
    acts: {},
    score: seats().map(() => 0),
  })
  patch({ voteDeadline: Date.now() + 5000, idle: seats().map(() => 0) })
  for (const i of seats()) await act(votes(i), i)
  const out = load()
  assert(out.end)
  assert.deepEqual(out.score, out.result.pay)
  return out.result
}
const moleOf = (i) => moles.find((j) => team[j] === team[i])
const loyalMate = (i) =>
  seats().find((j) => team[j] === team[i] && j !== i && j !== moleOf(i))
let result = await verdict([400, 300], (i) =>
  i === moleOf(i) ? loyalMate(i) : moleOf(i),
)
assert.equal(result.winner, 0)
assert.deepEqual([...result.caught].sort(), [...moles].sort())
for (const i of seats())
  assert.equal(
    result.pay[i],
    moles.includes(i) ? 0 : team[i] ? 200 : 500,
    'Seat ' + i,
  )
result = await verdict([400, 300], loyalMate)
assert.deepEqual(result.caught, [])
assert.equal(result.pay[moles.find((j) => team[j] === 1)], 600)
assert.equal(result.pay[moles.find((j) => team[j] === 0)], 0)
const total = (t) =>
  result.pay.reduce((sum, v, j) => sum + (team[j] === t ? v : 0), 0)
assert.equal(total(0), 300 * (mates.length - 1), 'A wrong name moves $100')
result = await verdict([300, 300], (i) =>
  i === moleOf(i) ? loyalMate(i) : moleOf(i),
)
assert.equal(result.winner, -1)
// No self votes, no rivals, and no "nobody" when a mole is certain.
patch({ phase: 'accuse', end: false, acts: {} })
for (const bad of [-1, 0, team.findIndex((t) => t !== team[0]), 99, '1', null])
  await act(bad, 0)
assert.deepEqual(load().acts, {})
patch({ sureMoles: false, moles: [] })
result = await verdict([0, 1], () => -1)
assert(result.pay.every((v, j) => v === (team[j] ? 500 : 200)))
// Getting caught costs three sips and getting fooled two.
patch({ sureMoles: true, moles })
result = await verdict([400, 300], (i) =>
  i === moleOf(i) || team[i] ? loyalMate(i) : moleOf(i),
)
for (const i of seats())
  assert.equal(
    result.sips[i],
    moles.includes(i) ? (team[i] ? 0 : 3) : team[i] ? 2 : 0,
  )
const after = await play('next')
assert.equal(load().lineup.filter((k) => k < 12).length, 1, 'One flat game')
assert.equal(
  new Set([...lineup, ...load().lineup].filter((k) => k >= 12)).size,
  readFileSync('build.mjs', 'utf8').match(/games3d\//g).length,
  'Two matches show every 3D game',
)
assert.equal(after.phase, 'warmup')
assert.equal(after.history.length, 0)
assert.deepEqual(after.score, result.pay, 'Money carries over')

// With nobody touching a phone, the clock alone reaches the end.
await open(4)
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await play(k % 2 ? 'poll' : 'tv')
}
assert(load().end)
// Drinks can be turned off, and then nothing mentions them.
await open(4, { agentDrinks: 0 })
await warmUp()
await ready()
await job()
assert.equal(load().history[0].drinks, null)
await ready()
assert.equal(load().phase, 'pick')
// With moles off it is only the games: no warm-up, roles, captains or accusing.
s = await open(6, { mole: 0 })
assert.equal(s.phase, 'pick')
assert(!('mole' in s) && !s.moleOn)
assert.deepEqual(load().moles, [])
const phases = new Set()
for (let k = 0; k < 40 && !load().end; k++) {
  phases.add(load().phase)
  if (load().phase === 'play') {
    unlock()
    for (const i of seats()) await act(report(load().team[i] ? 40 : 90), i)
    const { drinks } = load().history.at(-1)
    assert.equal(drinks.loser, 1)
    assert.equal(load().team[drinks.give], 0, 'The best winner gives')
  } else await ready()
}
assert.deepEqual([...phases], ['pick', 'play', 'reveal', 'drink'])
assert.deepEqual(
  load().result.pay,
  load().team.map((t) => (t ? 0 : 300)),
)
assert(load().result.sips.every((n) => n === 0))
console.log('Double Agent crews, secrets, scoring, payouts and timeouts passed')

// Real phones, driven by hand.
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
const solo = phone('?play=solo')
solo.$('.tile-6').click()
await solo.wait()
const real = Date.now
const settings = () => solo.w.eval('r')
// Play the running game to the end on this phone, at any speed we like.
async function perform(p, tapping = false) {
  const { startAt, secs, id } = p.w.eval('agentRun')
  const canvas = p.$('.arena')
  assert(canvas && p.$('.arenaHint').textContent)
  p.at(startAt - 1500)
  Date.now = () => startAt + (secs + 2.7) * 1000
  for (let t = 0; t < secs + 2.6; t += 0.1) {
    p.w.eval(`gameNow = () => ${startAt + t * 1000}`)
    if (tapping)
      canvas.dispatchEvent(
        new p.w.MouseEvent('pointerdown', { bubbles: true, clientX: 9 }),
      )
    p.w.agentFrame()
  }
  await p.wait()
  Date.now = real
  assert.notEqual(
    p.w.eval("r.session + '.' + r.step"),
    id,
    'The result arrived',
  )
}
// On a keyboard, letting go of jump must not stop the run.
{
  const { w } = solo
  w.eval('realNow = gameNow; gameNow = () => agentRun.startAt + 1000')
  const press = (type, key) =>
    w.document.dispatchEvent(new w.KeyboardEvent(type, { key, bubbles: true }))
  press('keydown', 'w')
  press('keydown', ' ')
  press('keyup', ' ')
  assert.equal(w.eval('agentRun.input.stick?.y'), 1, 'Still running')
  assert.equal(w.eval('agentRun.input.taps'), 1)
  press('keyup', 'w')
  assert.equal(w.eval('agentRun.input.stick'), null)
  w.eval('agentRun.input.taps = 0; gameNow = realNow')
}
await perform(solo, true)
assert.equal(settings().phase, 'role')
assert(!/Mole|Loyal/.test(solo.$('#app').textContent), 'The role starts hidden')
solo.$('.agentCard').click()
assert(solo.$('.agentRole'))
solo.tap('I know my role')
await solo.wait()
const seen = new Set()
for (let guard = 0; guard < 60 && !solo.w.eval('r.end'); guard++) {
  const { phase } = settings()
  seen.add(phase)
  if (phase === 'play') {
    await perform(solo, guard % 2 === 0)
    const { results } = settings().history.at(-1)
    assert(results.every((x) => x.n != null && x.crew != null))
    continue
  }
  if (phase === 'pick') {
    assert(solo.$('.arena.demo'))
    const own = solo.$('button.crewRow:not(:disabled)')
    ;(own ?? solo.$('.game .primary')).click()
  } else if (phase === 'accuse') solo.$('.agentList button').click()
  else {
    if (phase === 'reveal')
      assert.equal(
        solo.w.document.querySelectorAll('.reveal .crewRow').length,
        7,
      )
    else {
      const { sips } = settings().history.at(-1).drinks
      assert.equal(
        solo.w.document.querySelectorAll('.glass').length,
        sips.filter((n) => n).length,
        'Every screen names everybody who drinks',
      )
    }
    assert(!solo.$('.game .primary'), 'Nobody has to press a button')
    solo.$('.skip').click()
  }
  await solo.wait()
}
assert(solo.w.eval('r.end'))
assert(seen.has('drink'))
assert.equal(solo.w.document.querySelectorAll('.unmasked').length, 2)
assert(solo.$('.finish .primary'))
solo.w.help(6)
assert.equal(solo.w.document.querySelectorAll('#modal .step').length, 3)

// Four phones and a TV, playing the same live game.
const party = Array.from({ length: 4 }, () => phone())
const [host, ana] = party
for (const [i, p] of party.entries()) {
  p.w.localStorage.nick = ['<b>Al</b>', 'Ana', 'Ben', 'Cy'][i]
  await p.w.send(i ? 'join' : 'create', null, host.w.eval('r?.code'))
}
await host.sync()
host.$('.tile-6').click()
for (const id of ['driller', 'talkSeconds', 'agentDrinks', 'mole'])
  assert(host.$('#' + id))
host.$('#applyRules').click()
await host.wait()
code = host.w.eval('r.code')
const tv = phone('?tv=' + code)
await tv.wait()
const all = [...party, tv]
await Promise.all(party.map((p) => p.sync()))
assert(!host.$('#chat'))
const stage = ana.$('.arena')
{
  // Same seed, same clock. Ana drags or taps, and everybody sees it happen.
  const { startAt, secs } = ana.w.eval('agentRun')
  for (const p of all) assert.equal(p.w.eval('agentRun.startAt'), startAt)
  for (let t = 0; t < secs + 1.4; t += 0.1) {
    Date.now = () => startAt + t * 1000
    for (const p of all) {
      p.w.eval(
        `gameNow = () => ${startAt + t * 1000}; liveAt = 0; r.mine = true`,
      )
      p.w.agentFrame()
    }
    if (Math.round(t * 10) % 5 === 0)
      stage.dispatchEvent(
        new ana.w.MouseEvent('pointerdown', { bubbles: true, clientX: 9 }),
      )
    if (Math.round(t * 10) % 2 === 0)
      for (const p of all) await p.w.agentShare()
  }
  Date.now = real
  const views = all.map((p) =>
    p.w.eval('[0, 1].map((t) => arcadeCrew(agentRun, t)).join()'),
  )
  assert.equal(
    new Set(views).size,
    1,
    'Every screen agrees: ' + views.join(' | '),
  )
  assert(tv.w.eval('agentRun.players.every((p) => p.seen)'))
  assert(host.w.eval('agentRun.players.filter((p) => p.seen).length === 3'))
  for (const p of all) p.w.eval('r.mine = display ? undefined : null')
  const { step } = load()
  assert(all.every((p) => p.w.eval('r.step') === step))
}
await host.sync()
await ana.sync()
assert.equal(ana.$('.arena'), stage, 'A poll never rebuilds a running game')
for (const phase of ['role', 'pick', 'play', 'reveal', 'drink']) {
  expire()
  await tv.sync()
  await Promise.all(party.map((p) => p.sync()))
  if (phase === 'pick') {
    ana.tap('Check my role')
    assert(ana.$('#modal .agentRole'))
  }
  assert.equal(host.w.eval('r.phase'), phase)
  assert(!ana.$('#app').innerHTML.includes('<b>Al</b>'))
  assert(!tv.$('.game button'))
  if (phase === 'play') assert(!ana.$('#modal').open, 'A game closes the role')
}
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await tv.sync()
}
await Promise.all(party.map((p) => p.sync()))
assert(tv.$('.unmasked') && ana.$('.unmasked') && ana.$('#chat'))
for (const p of [...all, solo]) p.w.close()
console.log('Double Agent phones played live, kept roles hidden and finished')
process.exit(0)
