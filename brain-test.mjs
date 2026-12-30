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
async function raw(a, x, i = 0, extra = {}) {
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
        ...extra,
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
function patch(changes) {
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
    JSON.stringify({ ...load(), ...changes }),
    code,
  )
}
async function open(count) {
  await play('create')
  for (let i = 1; i < count; i++) await play('join', null, i)
  return play('start', { g: 4 })
}
// Fix the cue so spelling rules do not depend on the shuffled deck.
async function round(words, cue = 'SNOW _') {
  patch({ cue })
  for (const [i, word] of words.entries())
    if (word != null) await play('answer', word, i)
  return play('poll')
}
const sizes = (s) => s.result.groups.map((g) => g.seats.length)

const pack = (name) => readFileSync(name, 'utf8').trim().split(/\r?\n/)
const spicy = new Set(pack('cues-spicy').map((c) => c.split('|')[0]))
const cues = [...pack('cues'), ...pack('cues-spicy')]
assert(cues.length >= 150)
assert.equal(new Set(cues.map((c) => c.split('|')[0])).size, cues.length)
for (const cue of cues)
  assert.match(cue, /^(_ [A-Z' -]+|[A-Z' -]+ _)\|(\S+ ){4}\S+$/)

// Payouts, privacy and the closed chat while people write.
let s = await open(6)
assert.deepEqual(s.score, [0, 0, 0, 0, 0, 0])
assert(!s.answers && !s.cueDeck && !s.base && !s.guesses && !s.coop)
patch({ cue: 'SNOW _' })
await play('answer', 'Ball')
await play('answer', 'changed my mind')
s = await play('poll', null, 1)
assert.deepEqual(s.locked, [0])
assert.equal(s.answered, null)
assert(!JSON.stringify(s).includes('Ball'), 'Answers stay private')
assert(!JSON.stringify(await play('tv')).includes('Ball'))
assert.equal((await play('poll')).answered, 'Ball')
assert.match((await raw('chat', { to: [1], body: 'psst' })).error, /reveal/)
for (const bad of [null, 7, {}, [], '', '   ', '!?'])
  assert.equal((await play('answer', bad, 1)).answered, null)
await play('merge', [0, 1])
assert(!(await play('poll')).end)
for (const [i, word] of ['balls', 'MAN', 'man', 'm-an', 'flake'].entries())
  s = await play('answer', word, i + 1)
assert(s.end)
assert.deepEqual(sizes(s), [2, 3, 1])
assert.deepEqual(s.score, [300, 300, 0, 0, 0, 0])
await play('chat', { to: [1], body: 'now we can talk' })

// The leader settles disputes. Every correction starts from the old balances.
assert((await raw('merge', [0, 5], 1)).error)
for (const bad of [null, [], [0], [0, 0], [0, 1], [0, 9], ['0', 5], [0, 2, 5]])
  assert.deepEqual((await play('merge', bad)).score, s.score)
let fixed = await play('merge', [5, 0])
assert.deepEqual(fixed.score, [0, 0, 0, 0, 0, 0])
assert(fixed.result.merged)
fixed = await play('unmerge')
assert.deepEqual(fixed.score, s.score)
assert.deepEqual(sizes(fixed), sizes(s))

// Spelling that means the same, and words that must stay apart.
const same = [
  ['SNOW _', 'snowball', 'ball'],
  ['SNOW _', 'B.a.L.L.', 'ball'],
  ['_ LIGHT', 'Moonlight', 'moon'],
  ['STRAW _', 'berries', 'berry'],
  ['COFFEE _', 'cookies', 'cookie'],
  ['SAND _', 'boxes', 'box'],
  ['COFFEE _', 'café', 'Cafe'],
  ['WINE _', 'glasses', 'glass'],
]
const apart = [
  ['SNOW _', 'snow', 'ball'],
  ['SCHOOL _', 'bus', 'bu'],
  ['WINE _', 'glass', 'glas'],
]
for (const [list, count] of [
  [same, 1],
  [apart, 2],
])
  for (const [cue, a, b] of list) {
    await play('next')
    s = await round([a, b, 'q1', 'q2', 'q3', 'q4'], cue)
    assert.equal(s.result.groups.length, 4 + count, cue + a + b)
  }

// Time runs out: blanks score nothing and late words are ignored.
await play('next')
patch({ cue: 'SNOW _', score: [0, 0, 0, 0, 0, 0] })
patch({ base: { score: [0, 0, 0, 0, 0, 0], best: 0 } })
await play('answer', 'ball')
await play('answer', 'ball', 1)
patch({ voteDeadline: Date.now() - 1 })
s = await play('answer', 'ball', 2)
assert(s.end)
assert.equal(s.answered, null)
assert.deepEqual(s.result.missed, [2, 3, 4, 5])
assert.deepEqual(s.score, [300, 300, 0, 0, 0, 0])

// A shared lead at the goal plays on. A single leader wins and resets.
const nobody = ['a1', 'b1', 'c1', 'd1', 'e1', 'f1']
await play('next')
patch({ base: { score: [1500, 1500, 0, 0, 0, 0], best: 0 } })
s = await round(nobody)
assert(!s.over && s.winner == null)
await play('next')
s = await round(['x1', 'b1', 'x1', 'd1', 'e1', 'f1'])
assert(s.over)
assert.equal(s.winner, 0)
await play('merge', [0, 1])
s = await play('merge', [1, 3])
assert(!s.over, 'A merge can take back a win')
await play('unmerge')
s = await play('next')
assert(!s.over && !s.end)
assert.deepEqual(s.score, [0, 0, 0, 0, 0, 0])

// The deck survives a trip through the lobby and refills when empty.
const left = load().cueDeck.length
await play('lobby')
s = await play('start', { g: 4, settings: { writeSeconds: 45, goal: 2500 } })
assert.equal(load().cueDeck.length, left - 1)
assert.equal(s.voteSeconds, 45)
assert.equal(s.goal, 2500)
await round(nobody)
// Each pack refills by itself, and the host's choice of cues is respected.
for (const [spice, size] of [
  [0, cues.length - spicy.size],
  [2, spicy.size],
]) {
  patch({ cueDeck: [] })
  await play('rules', { spice })
  const drawn = new Set()
  for (let k = 1; k <= size; k++) {
    s = await play('next')
    assert.equal(spicy.has(s.cue), spice === 2, s.cue)
    drawn.add(s.cue)
    assert.equal(load().cueDeck.length, size - k)
    await round(nobody, s.cue)
  }
  assert.equal(drawn.size, size, 'No repeats before the pack runs out')
}
await play('rules', { spice: 1 })
const mixed = new Set()
for (let k = 0; k < 40; k++) {
  s = await play('next')
  mixed.add(spicy.has(s.cue))
  await round(nobody, s.cue)
}
assert.equal(mixed.size, 2)

// Two players are a team with three misses.
s = await open(2)
assert.deepEqual(s.coop, { matches: 0, streak: 0, misses: 0 })
for (const words of [
  ['a', 'a'],
  ['b', 'b'],
  ['c', 'd'],
  ['e', 'e'],
  ['f', 'g'],
]) {
  s = await round(words)
  assert(s.end && !s.over)
  await play('next')
}
s = await round(['h', 'i'])
assert(s.over)
assert.deepEqual(s.coop, { matches: 3, streak: 0, misses: 3 })
assert.equal(s.brainBest, 2)
s = await play('merge', [0, 1])
assert(!s.over)
assert.deepEqual(s.coop, { matches: 4, streak: 1, misses: 2 })
s = await play('unmerge')
assert(s.over)
s = await play('next')
assert.deepEqual(s.coop, { matches: 0, streak: 0, misses: 0 })
assert.equal(s.brainBest, 2)
console.log('Same Brain matching, payouts, merges, timer and co-op passed')

// Real phones: a half-written word survives rivals locking in.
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
      w.HTMLDialogElement.prototype.showModal = function () {
        this.open = true
      }
      w.HTMLDialogElement.prototype.close = function () {
        this.open = false
        this.dispatchEvent(new w.Event('close'))
      }
    },
  })
  const $ = (s) => w.document.querySelector(s)
  const wait = async () => {
    await w.eval('queue')
    assert.equal(errors.length, 0)
  }
  const type = (word) => {
    $('#brainWord').value = word
    $('#brainWord').dispatchEvent(new w.Event('input'))
  }
  const sync = async () => {
    w.send(w.eval('display') ? 'tv' : 'poll')
    await wait()
  }
  const lock = async (word) => {
    type(word)
    $('.brainForm').dispatchEvent(
      new w.Event('submit', { bubbles: true, cancelable: true }),
    )
    await wait()
  }
  return { w, $, wait, type, sync, lock }
}
const party = [phone(), phone(), phone()]
const [host, ana, ben] = party
for (const [i, p] of party.entries()) {
  p.w.localStorage.nick = ['<b>Host</b>', 'Ana', 'Ben'][i]
  await p.w.send(i ? 'join' : 'create', null, host.w.eval('r?.code'))
}
await host.sync()
host.$('.tile-4').click()
assert(host.$('#writeSeconds') && host.$('#goal'))
assert.equal(host.$('#writeSeconds').value, '10')
host.$('#applyRules').click()
await host.wait()
await Promise.all([ana.sync(), ben.sync()])
code = host.w.eval('r.code')
patch({ cue: 'SNOW _' })
await Promise.all(party.map((p) => p.sync()))
assert.equal(host.w.eval('r.voteSeconds'), 10)
assert.equal(host.$('.cue').getAttribute('aria-label'), 'SNOW blank ')
assert(!host.$('.cue svg'))
assert.equal(host.$('#chat'), null)
const tv = phone('?tv=' + code)
await tv.wait()
assert(!tv.$('.brainForm') && tv.$('.lockedIn'))
const field = ana.$('#brainWord')
ana.type('gre')
await host.lock('grey...')
assert.equal(host.w.eval('r.answered'), 'grey')
await ana.sync()
assert.equal(ana.$('#brainWord'), field)
assert.equal(field.value, 'gre')
await ana.lock('<i>gray')
assert.match(ana.$('.myWord').textContent, /<i>gray/)
// The last second still belongs to the player. Nothing is sent until submit.
ben.type('Gra')
const now = ben.w.Date.now
ben.w.Date.now = () => ben.w.eval('r.voteDeadline - serverOffset') - 400
ben.w.tick()
await ben.wait()
assert.equal(ben.$('.voteTimer b').textContent, '0:01 left')
assert.equal(ben.$('#brainWord').value, 'Gra')
assert.equal(ben.w.eval('r.answered'), null)
assert.equal(load().answers[2], undefined)
await ben.lock('Gray')
ben.w.Date.now = now
assert(ben.w.eval('r.end'))
assert.equal(ben.w.eval('r.answered'), 'Gray')
await Promise.all([host.sync(), ana.sync(), tv.sync()])
assert(!ana.$('button.brainRow') && !tv.$('button.brainRow'))
assert(!host.$('.brainRows i') && !host.$('.brainRows small b'))
assert(host.$('#chat'))
assert.equal(host.w.document.querySelectorAll('button.brainRow').length, 3)
host.$('button.brainRow:nth-child(1)').click()
assert.equal(host.$('.brainRow').getAttribute('aria-pressed'), 'true')
host.$('button.brainRow:nth-child(2)').click()
await host.wait()
assert.equal(host.w.eval('r.result.groups.length'), 2)
assert.equal(host.$('.brainRow.matched > b').textContent, 'Safe')
assert.equal(host.$('.brainRow:not(.matched) > b').textContent, 'Drink')
assert(!host.$('.cue .mindLink'))
assert.equal(host.$('.outcome h3').textContent, 'You’re safe!')
Array.from(host.w.document.querySelectorAll('.mergeTools button'))[0].click()
await host.wait()
assert.equal(host.w.eval('r.result.groups.length'), 3)
assert.equal(host.$('.outcome h3').textContent, 'Drink')
await host.w.send('rules', { brainShot: true })
// An open conversation closes when the next cue arrives.
ana.$('#chat').click()
assert(ana.$('#messenger').open)
host.$('.finish .primary').click()
await host.wait()
await ana.sync()
assert(!ana.$('#messenger').open)
assert.equal(ana.$('#brainWord').value, '')
await host.lock('BALL.')
await ana.lock('ball')
await ben.sync()
await ben.lock('Ball')
await host.sync()
assert.equal(host.w.eval('r.result.groups.length'), 1)
assert.equal(host.$('.brainRow > b').textContent, 'Shot')
assert.equal(host.$('.outcome h3').textContent, 'Take a shot')
host.$('.finish .primary').click()
await host.wait()
await ana.sync()
ana.type('unfinished')
patch({ voteDeadline: Date.now() - 5 })
await ana.sync()
assert(ana.w.eval('r.end'))
assert.equal(ana.w.eval('r.answered'), null)
assert.equal(load().answers[1], undefined)
assert(!ana.$('.brainRows').textContent.includes('unfinished'))

const solo = phone('?play=solo&game=brain')
await solo.wait()
assert(solo.w.eval('r.practice && r.g === 4'))
for (let k = 1; k <= 6; k++) {
  assert.equal(solo.w.eval('r.round'), k)
  assert(!solo.w.eval('r.guesses'))
  await solo.lock('ball')
  assert(solo.w.eval('r.end'))
  assert.equal(solo.w.eval('r.result.missed.length'), 0)
  solo.$('.finish .primary').click()
  await solo.wait()
}
for (const p of [...party, tv, solo]) p.w.close()
console.log(
  'Same Brain kept drafts private, accepted a last-second edit, skipped unfinished words and merged matches',
)
