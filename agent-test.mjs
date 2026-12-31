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
  return play('start', { g: 7, settings })
}
// Skip the countdown.
const unlock = () => patch({ voteDeadline: Date.now() + 5000 })
const expire = () => patch({ voteDeadline: Date.now() - 1 })
function solvePanel(k, target) {
  if (k === 4) return [0, 1, 2, 3].flatMap((j) => [j, 4 + target.indexOf(j)])
  if (k === 5) return [0, 1, 2].flatMap((j) => Array(target[j]).fill(j))
  return Array.from({ length: 9 }, (_, j) => target.indexOf(j + 1))
}
const exact = (j) => {
  const { k, targets } = load()
  return k >= 4 ? { taps: solvePanel(k, targets[j]) } : targets[j]
}
async function ready() {
  for (const i of seats()) await act(true, i)
}
async function choose(k = 0) {
  const r = load()
  if (r.phase === 'choose') await act(k, r.captains[r.chooser])
}
async function pickDrillers() {
  await choose()
  for (const t of [0, 1]) {
    const r = load()
    const s = await play('poll', null, r.captains[t])
    await act(s.choices[t][0], r.captains[t])
  }
}
// Everyone on a silent crew freezes, and everyone else is perfect.
async function job(silent) {
  await pickDrillers()
  assert.equal(load().phase, 'play')
  unlock()
  for (const i of seats()) if (load().team[i] !== silent) await act(exact(i), i)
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
  assert((await raw('start', { g: 7 })).error)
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
assert.equal(s.phase, 'role')
for (const name of [
  'moles',
  'targets',
  'warmTasks',
  'warm',
  'tasks',
  'acts',
  'jobNos',
])
  assert(!(name in s), name)
assert.match((await raw('chat', { to: [1], body: 'x' })).error, /out loud/)
const { moles, team } = load()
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
await act(
  mates[0],
  mates.find((j) => j !== cap),
)
await act(team.indexOf(1), cap)
await act('0', cap)
assert.equal(load().drillers[0], null)
await act(cap, cap)
assert.equal(load().drillers[0], cap)
await act(r.captains[1], r.captains[1])
r = load()
assert.equal(r.phase, 'play')
await act(r.targets[0], 0)
assert.deepEqual(load().acts, {}, 'Nobody answers during the countdown')
for (const k of [2, 3]) {
  patch({ k, phase: 'pick', drillers: [null, null] })
  await act(cap, cap)
  await act(r.captains[1], r.captains[1])
  r = load()
  for (const i of seats()) {
    const own = await play('poll', null, i)
    assert.equal(own.target, r.targets[i])
    assert(!('jobNo' in own) && !('jobNos' in own))
    assert(!('target' in (await play('tv'))))
  }
}
// The Driller counts three times. Late, stale and silly answers do not count.
unlock()
r = load()
for (const bad of [null, {}, 'abc', 7, '12345678']) await act(bad, cap)
assert.deepEqual(load().acts, {})
const wrong = r.targets[cap].replace(/^./, (d) => (d === '9' ? '1' : '9'))
for (const i of seats()) await act(i === cap ? wrong : r.targets[i], i)
await play('agent', { step: r.step, v: r.targets[cap] }, cap)
r = load()
assert.equal(r.phase, 'reveal')
assert.equal(r.history[0].results[cap].score, 75)
assert.deepEqual(r.history[0].gains, [
  Math.round((75 * 3 + 100 * (mates.length - 1)) / (mates.length + 2)),
  100,
])
await ready()
assert(
  !(await play('poll', null, load().captains[0])).choices[0].includes(cap),
  'Nobody drills twice in a row',
)

// Two missed jobs mark a phone as away. It stops costing its crew anything.
await job(1)
await ready()
await job(1)
assert.equal(
  (await play('poll')).idleSeats.length,
  seats().length - mates.length,
)
for (const i of mates) await act(true, i)
assert.equal(load().job, 3, 'Nobody waits for a dead phone')
patch({ idle: seats().map(() => 0), depth: [300, 100] })
await job()
await ready()
r = load()
assert.equal(r.phase, 'choose')
assert.equal(r.chooser, 1, 'The crew behind chooses')
await act(2, r.captains[0])
assert.equal(load().phase, 'choose')
await job()
await ready()
await job()
assert.deepEqual(load().history.at(-1).gains, [200, 200])
assert.equal(load().history.length, 6)
await ready()
assert.equal(load().phase, 'accuse')

// Team victory, ties and mole detection.
async function verdict(depth, votes) {
  patch({
    depth,
    phase: 'accuse',
    end: false,
    acts: {},
  })
  patch({ voteDeadline: Date.now() + 5000, idle: seats().map(() => 0) })
  for (const i of seats()) await act(votes(i), i)
  const out = load()
  assert(out.end)
  assert(!out.score && !out.result.pay)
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
assert(result.named.every((v, j) => moles.includes(j) || v === moleOf(j)))
result = await verdict([400, 300], loyalMate)
assert.deepEqual(result.caught, [])
assert.deepEqual(result.moles, moles)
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
assert.equal(result.winner, 1)
assert.deepEqual(result.moles, [])
const after = await play('next')
assert.equal(after.phase, 'role')
assert.equal(after.history.length, 0)
assert(!after.score && !after.jobSips)

// With nobody touching a phone, the clock alone reaches the end.
await open(4)
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await play(k % 2 ? 'poll' : 'tv')
}
assert(load().end)
console.log('Double Agent crew race, secrets, votes and timeouts passed')

// Joining mid-game waits for the next deal. The waiting screen cannot
// inspect a team, view a target or submit answers before the next deal.
await open(4)
const queued = await play('join', null, 4)
assert(queued.waiting)
for (const field of [
  'tasks',
  'jobNo',
  'history',
  'team',
  'moles',
  'warm',
  'mole',
  'idleSeats',
  'target',
  'mine',
  'score',
])
  assert(!(field in queued), field)
assert((await raw('agent', { step: 1, k: 0, v: 1 }, 4)).error)
assert.equal(load().p.length, 4)
assert(!('warm' in load()))
assert.deepEqual((await play('poll')).away, [false, false, false, false, false])
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await play('tv')
}
assert.equal(load().history.length, 6)
assert(load().end)
assert.equal((await play('poll', null, 4)).waiting, true)
await play('next')
const newcomer = await play('poll', null, 4)
assert.equal(newcomer.phase, 'role')
assert.equal(newcomer.names.length, 5)
assert(!newcomer.score)
assert.equal(newcomer.tasks, undefined)
assert.equal(typeof newcomer.mole, 'boolean')
assert(!newcomer.waiting)

// Real crews race against a fixed clock. Only the mole can jam, once.
// No private controls, speed, fault count or seat-level result are public.
{
  await open(6)
  const base = Date.now()
  const original = Date.now
  Date.now = () => base
  try {
    const jobs = load().lineup
    assert.deepEqual(jobs.slice(0, 3).sort(), [4, 5, 6])
    const mole = load().moles[0]
    const loyal = seats().find((i) => !load().moles.includes(i))
    for (let n = 0; n < 3; n++) {
      await ready()
      await pickDrillers()
      const before = load()
      await act({ ...exact(mole), jam: true }, mole)
      assert.deepEqual(load().jams, n ? { [mole]: 0 } : {})
      unlock()
      const first = exact(loyal).taps.slice(0, 2)
      await act({ taps: [999], jam: true }, mole)
      await act({ taps: first, jam: true }, loyal)
      assert.deepEqual(load().jams, n ? { [mole]: 0 } : {})
      const own = await play('poll', null, loyal)
      assert.deepEqual(own.myTaps, first)
      assert(!('jamUsed' in own))
      await act({ taps: [] }, loyal)
      assert.deepEqual(load().runs[loyal].taps, first)
      await act({ ...exact(mole), jam: true }, mole)
      assert.equal(load().jams[mole], 0)
      const publicView = await play('tv')
      for (const name of [
        'jams',
        'runs',
        'targets',
        'myTaps',
        'mole',
        'jamUsed',
        'mine',
      ])
        assert(!(name in publicView))
      assert.deepEqual(publicView.locked, [])
      assert(publicView.progress.some((x) => x > 0))
      for (const j of seats()) if (j !== mole) await act(exact(j), j)
      const summary = await play('tv')
      assert.equal(summary.phase, 'reveal')
      assert(!summary.history.at(-1).results)
      const gains = summary.history.at(-1).gains
      const side = before.team[mole]
      assert.equal(gains[1 - side] - gains[side], n ? 0 : 6)
      assert(!JSON.stringify(summary.activity).includes('jam'))
      assert.equal((await play('poll', null, mole)).jobSips, n ? 0 : 1)
    }
  } finally {
    Date.now = original
  }
  console.log(
    'Three team races, tap validation, a single secret jam, private results and job sips passed',
  )
}
// A timeout awards partial work. No seat-level evidence leaks into play.
await open(6)
patch({ lineup: [4, 5, 6, 0] })
await ready()
await pickDrillers()
unlock()
const culprit = load().moles[0]
for (const i of seats())
  await act(
    {
      taps: exact(i).taps.slice(0, load().team[i] ? 6 : 4),
      jam: i === culprit,
    },
    i,
  )
expire()
const recap = await play('poll')
assert.deepEqual(
  load().history[0].results.map((x) => x.score),
  load().team.map((t) => (t ? 27 : 18)),
)
assert(!recap.history[0].results && !recap.result)
const absent = seats().find(
  (i) => i !== culprit && load().team[i] === load().team[culprit],
)
const voter = seats().find(
  (i) =>
    i !== culprit && i !== absent && load().team[i] === load().team[culprit],
)
patch({
  phase: 'accuse',
  acts: {},
  idle: seats().map((i) => (i === absent ? 2 : 0)),
})
await act(culprit, voter)
expire()
const finalTV = await play('tv')
assert(finalTV.result.caught.includes(culprit))
assert.deepEqual(finalTV.result.delays, [0, null])
assert(!finalTV.history[0].results)
console.log(
  'Partial progress, active loyal votes and post-vote delay reveal passed',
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
async function perform(p, begin) {
  const { k, target } = p.w.eval('agentRun')
  if (k === 0) {
    p.at(begin + 650 * (target / 100))
    p.$('.agentTrigger').click()
  } else if (k === 1) {
    p.at(begin + 10)
    const start = p.$('.agentTrigger')
    start.dispatchEvent(
      new p.w.MouseEvent('click', { bubbles: true, detail: 1 }),
    )
    assert.equal(p.$('.agentTrigger').textContent, 'Stop')
    p.at(begin + 750)
    start.click()
    assert.equal(p.$('.agentTrigger').textContent, 'Stop')
    assert(!p.$('.agentClock, .agentCount, .jobNo, [role="timer"]'))
    assert.match(p.$('.agentStage').textContent, /Counting/)
    p.at(begin + 10 + target * 1000)
    const stop = p.$('.agentTrigger')
    stop.dispatchEvent(
      new p.w.PointerEvent('pointerdown', {
        pointerType: 'touch',
        button: 0,
        bubbles: true,
      }),
    )
    assert.equal(p.$('.agentStage h3').textContent, 'Stopped')
    stop.click()
  } else if (k >= 4) {
    p.at(begin + 100)
    assert(p.$('.raceIntro'))
    const taps = solvePanel(k, target)
    const keys = [...p.w.document.querySelectorAll('.raceConsole button')]
    assert.equal(p.$('.agentClock').hidden, false)
    assert.equal(p.$('.agentClock b').textContent, '16s')
    if (k === 6) {
      const hint = p.$('.panelFeedback b').textContent
      keys[taps[1]].click()
      assert.match(p.$('.panelFeedback .slipped').textContent, /Slip/)
      assert.equal(p.$('.panelFeedback b').textContent, hint)
    }
    for (const i of taps) {
      const button = p.w.document.querySelectorAll('.agentStage button')[i]
      assert(button && !button.disabled)
      assert.equal(button, keys[i], 'Racing must not remount touch targets')
      button.click()
    }
    await p.wait()
    await p.wait()
    assert.match(p.$('.panelFeedback').textContent, /Panel locked/)
    assert(!p.$('.raceConsole button:enabled'))
    assert(p.w.eval('r.mine && r.progress.some(x=>x<100)'))
    Date.now = () => begin + 2100
    p.at(begin + 2100)
    await p.sync()
    assert(p.$('.raceRecap'))
    assert(!p.$('.reveal .crewRow'))
    assert(!p.w.eval('r.history.at(-1).results'))
  } else {
    p.at(begin + 100)
    if (k === 2)
      assert.equal(
        p.w.document.querySelectorAll('.agentDots circle').length,
        target,
      )
    else assert.equal(p.$('.agentCode').textContent, target)
    p.at(begin + 2300)
    assert(!p.$('.agentDots') && !p.$('.agentCode'))
    assert(!p.$('.jobNo, #queueTag'))
    if (k === 3) {
      assert(!p.$('#app').textContent.includes(target))
      p.w.agentKey(target[0])
      assert(await p.w.send('pause'))
      assert(!p.$('.agentCode, .keypad'))
      Date.now = () => begin + 40050
      p.w.eval(`gameNow = () => ${begin + 42300}`)
      p.$('.resumeGame').click()
      await p.wait()
      assert(!p.$('.agentCode, .jobNo'))
      assert.equal(p.$('.agentEntry').textContent, target[0])
    }
    for (const d of String(target).slice(k === 3 ? 1 : 0)) p.w.agentKey(d)
    p.tap('OK')
  }
  await p.wait()
}
for (const [index, game] of ['patch', 'valves', 'breakers'].entries()) {
  const testPhone = phone('?play=solo&game=agent&race=' + game)
  const original = Date.now
  try {
    await testPhone.wait()
    assert(testPhone.$('.demoPanel .consoleArt'))
    testPhone.tap('Start race')
    await testPhone.wait()
    assert(testPhone.w.eval('r.raceDemo && r.mole && !r.jamUsed'))
    assert.equal(testPhone.w.eval('r.k'), 4 + index)
    const begin = testPhone.w.eval('agentRun.startAt')
    Date.now = () => begin + 50
    testPhone.at(begin + 50)
    testPhone.$('.liveCrew button').click()
    await testPhone.wait()
    assert(testPhone.w.eval('r.jamUsed'))
    await perform(testPhone, begin)
    assert.match(testPhone.$('.raceRecap').textContent, /Delay used/)
    testPhone.tap('Next race')
    await testPhone.wait()
    assert.equal(testPhone.w.eval('r.k'), 4 + ((index + 1) % 3))
    assert(!testPhone.w.eval('r.jamUsed'))
  } finally {
    testPhone.w.close()
    Date.now = original
  }
}
console.log('All three standalone races, jam control and replay passed')
const direct = phone('?play=solo&game=agent')
await direct.wait()
assert.equal(direct.w.eval('r.g'), 7)
assert(direct.$('.agentCard'))
assert(!direct.$('.agentStage'))
direct.w.close()
const solo = phone('?play=solo')
solo.$('.tile-7').click()
await solo.wait()
assert.equal(solo.w.eval('r.phase'), 'role')
assert(!solo.$('.agentClock'), 'Solo briefing waits for you')
assert(!/Mole|Loyal/.test(solo.$('#app').textContent), 'The role starts hidden')
solo.$('.agentCard').click()
assert(solo.$('.agentRole'))
solo.tap('I know my role')
await solo.wait()
const real = Date.now
for (let guard = 0; guard < 60 && !solo.w.eval('r.end'); guard++) {
  const phase = solo.w.eval('r.phase')
  if (phase === 'choose') solo.$('.agentList button').click()
  else if (phase === 'pick') solo.$('button.crewRow:not(:disabled)').click()
  else if (phase === 'reveal') {
    if (!solo.$('.raceRecap'))
      assert.equal(
        solo.w.document.querySelectorAll('.reveal .crewRow').length,
        7,
      )
    solo.$('.game .primary').click()
  } else if (phase === 'accuse') solo.$('.agentList button').click()
  else {
    const begin = solo.w.eval(
      'r.voteDeadline - (r.voteSeconds - r.agentLead) * 1000',
    )
    solo.at(begin - 2500)
    if (solo.w.eval('r.k') === 1)
      assert(!solo.$('.agentClock, .agentCount, .jobNo'))
    else {
      assert.equal(solo.$('.agentCount').textContent, '3')
      assert(solo.$('.agentClock').hidden)
    }
    // The server clock has to agree that the countdown is over.
    Date.now = () => begin + 50
    await perform(solo, begin)
    if (solo.w.eval('r.k') < 4)
      assert.equal(solo.w.eval('r.history.at(-1).results[0].score'), 100)
    Date.now = real
    continue
  }
  await solo.wait()
}
assert(solo.w.eval('r.end'))
assert.equal(solo.w.document.querySelectorAll('.unmasked').length, 2)
assert(solo.$('.finish .primary'))
assert(!solo.$('.game .crews'))
solo.tap('See votes')
assert.equal(solo.w.document.querySelectorAll('#modal .crewRow').length, 7)
solo.w.closeM()
assert(!solo.$('.drinkTotals') && !solo.w.eval('r.score || r.playDrinks'))
solo.$('.finish .primary').click()
await solo.wait()
assert.equal(solo.w.eval('r.phase'), 'role')
assert(!solo.w.eval('r.score'))

// Four phones and a TV. Others finishing never redraws a job in progress.
const party = Array.from({ length: 4 }, () => phone())
const [host, ana] = party
for (const [i, p] of party.entries()) {
  p.w.localStorage.nick = ['<b>Al</b>', 'Ana', 'Ben', 'Cy'][i]
  await p.w.send(i ? 'join' : 'create', null, host.w.eval('r?.code'))
}
await host.sync()
host.$('.tile-7').click()
assert(host.$('#driller') && host.$('#talkSeconds'))
host.$('#applyRules').click()
await host.wait()
code = host.w.eval('r.code')
const tv = phone('?tv=' + code)
await tv.wait()
await Promise.all(party.map((p) => p.sync()))
assert(!host.$('#chat'))
assert.equal(host.w.eval('r.phase'), 'role')
assert(!tv.$('.agentCard'))
assert(!host.$('.agentReady button'), 'No Ready before a peek')
host.$('.agentCard').click()
assert(host.$('.agentRole'))
host.tap('I know my role')
assert(!host.$('.agentRole'), 'Tapping Ready immediately conceals the role')
await host.wait()
assert(!host.$('.agentRole') && !host.$('.agentReady button'))
assert.equal(host.w.eval('r.mine'), true)
assert.equal(host.w.eval('r.phase'), 'role')
patch({ lineup: [1, 0, 2, 3] })
for (const phase of ['pick', 'play', 'reveal']) {
  expire()
  await tv.sync()
  await Promise.all(party.map((p) => p.sync()))
  if (phase === 'pick') {
    ana.tap('Check my role')
    assert(ana.$('#modal .agentRole'))
  }
  if (phase === 'play') {
    for (const viewer of [...party, tv]) {
      assert.equal(viewer.w.eval('r.k'), 1)
      assert(!viewer.$('.agentClock, .agentCount, .jobNo, [role="timer"]'))
    }
    const stage = ana.$('.agentStage')
    const start = load().voteDeadline - 30000
    Date.now = () => start + 50
    await host.w.send('agent', { step: load().step, v: exact(0) })
    await ana.sync()
    Date.now = real
    assert.equal(load().acts[0], exact(0))
    assert.equal(ana.$('.agentStage'), stage)
    // Late starters still get time to count. A plain mobile click also stops.
    const begin = start + 14000
    Date.now = () => begin
    ana.at(begin)
    ana.$('.agentTrigger').dispatchEvent(
      new ana.w.PointerEvent('pointerdown', {
        pointerType: 'touch',
        button: 0,
        bubbles: true,
      }),
    )
    assert.equal(ana.$('.agentTrigger').textContent, 'Stop')
    Date.now = () => begin + 6000
    ana.at(begin + 6000)
    ana
      .$('.agentTrigger')
      .dispatchEvent(
        new ana.w.MouseEvent('click', { bubbles: true, detail: 1 }),
      )
    await ana.wait()
    assert.equal(load().acts[1], 6)
    assert.match(ana.$('.mode-7').textContent, /Stopped/)
    assert(!ana.$('.agentClock, .agentCount, .jobNo, #queueTag'))
    Date.now = real
  }
  assert.equal(host.w.eval('r.phase'), phase)
  assert(!ana.$('#app').innerHTML.includes('<b>Al</b>'))
  assert(!tv.$('.game button'))
}
assert(!ana.$('#modal').open, 'A job closes the role')
assert.match(ana.$('.jobLead h3').textContent, /win by|Dead heat/)
for (let k = 0; k < 40 && !load().end; k++) {
  expire()
  await tv.sync()
}
await Promise.all(party.map((p) => p.sync()))
assert(tv.$('.unmasked') && ana.$('.unmasked') && ana.$('#chat'))
assert.equal(tv.w.document.querySelectorAll('.game .crewRow').length, 4)
assert(!tv.$('.game button'))
for (const p of [...party, tv, solo]) p.w.close()
console.log(
  'Double Agent phones played every job, kept roles hidden and finished',
)
process.exit(0)
