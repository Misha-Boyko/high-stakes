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
const html = await (await worker.fetch(new Request('https://demo/'))).text()
const errors = []
const vc = new VirtualConsole()
for (const type of ['jsdomError', 'error'])
  vc.on(type, (e) => {
    console.log(e)
    errors.push(e)
  })
function phone(query = '', stored = {}) {
  const { window: w } = new JSDOM(html, {
    url: 'https://demo/' + query,
    pretendToBeVisual: true,
    runScripts: 'dangerously',
    virtualConsole: vc,
    beforeParse(w) {
      Object.assign(w.localStorage, stored)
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
  const $ = (s) => w.document.querySelector(s)
  const wait = async () => {
    await w.eval('queue')
    assert.equal(errors.length, 0)
  }
  const button = (text) =>
    [...w.document.querySelectorAll('button')].find((b) =>
      b.textContent.includes(text),
    )
  const sync = async () => {
    w.send(w.eval('display') ? 'tv' : 'poll', null, w.eval('r.code'))
    await wait()
  }
  const submit = async () => {
    $('#modal form').dispatchEvent(
      new w.Event('submit', { bubbles: true, cancelable: true }),
    )
    await wait()
  }
  return { w, $, wait, button, sync, submit }
}
const all = (w, s) => [...w.document.querySelectorAll(s)]

// Hosting: friends first, labelled fields, and sound is remembered.
const host = phone()
host.button('Play with friends').click()
assert.match(host.$('#modal .primary').textContent, /Host a room/)
host.$('#modal .primary').click()
assert.equal(host.$('#nick').labels.length, 1)
host.$('#nick').value = 'Eric'
host.$('#soundOn').checked = true
await host.submit()
assert.equal(host.w.localStorage.sound, 'on')
const code = host.w.eval('r.code')
assert.equal(host.$('.roomCode').textContent, code)
assert(host.$('.joinCard #qr svg'))
assert.equal(phone('', { sound: 'on' }).w.eval('sound'), true)

// A wrong code keeps the form and the nickname.
const maya = phone()
maya.w.entry(true)
maya.$('#nick').value = 'Maya'
maya.$('#code').value = 'zzzzz'
await maya.submit()
assert(maya.$('#modal').open)
assert.equal(maya.$('#nick').value, 'Maya')
assert.match(maya.$('#entryError').textContent, /No room with that code/)
maya.$('#code').value = code.toLowerCase()
await maya.submit()
assert(!maya.$('#modal').open)
const jake = phone()
jake.w.localStorage.nick = 'Jake'
await jake.w.send('join', null, code)
const tv = phone('?tv=' + code)
await tv.wait()
await Promise.all([host.sync(), maya.sync()])
assert(tv.$('body.tv .joinCard') && !tv.$('.tile'))
assert.equal(all(tv.w, '.player').length, 3)

// Guests vote, and a second tap takes the vote back.
assert.match(host.$('.lobby').textContent, /Pick a game/)
maya.$('.tile-3').click()
await maya.wait()
jake.$('.tile-3').click()
await jake.wait()
await host.sync()
assert.equal(all(host.w, '.tile-3 .wishes i').length, 2)
assert.equal(maya.$('.tile-3').getAttribute('aria-pressed'), 'true')
assert.equal(maya.w.eval('r.g'), -1)
maya.$('.tile-3').click()
await maya.wait()
assert.equal(all(maya.w, '.tile-3 .wishes i').length, 1)
await maya.w.send('wish', 9)
assert.equal(all(maya.w, '.wishes i').length, 1)
maya.$('.surprise').click()
await maya.wait()
assert.equal(all(maya.w, '.surprise .wishes i').length, 1)
assert.equal(all(maya.w, '.wishes i').length, 2)
assert.equal(all(host.w, '.tile').length, 7)

// Majority Loses never shares a tally, or even the order.
const party = [host, maya, jake]
await host.w.send('start', { g: 1, settings: { spice: 0 } })
await Promise.all([maya.sync(), jake.sync(), tv.sync()])
assert(host.$('#brief'), 'A new game explains how to win')
assert(!tv.$('#brief'))
await host.w.send('vote', 0)
for (const p of [host, tv]) {
  await p.sync()
  assert.equal(p.w.eval('r.standings'), null)
}
assert(!host.$('.ranks'))
await maya.w.send('vote', 1)
await jake.w.send('vote', 1)
await Promise.all([host.sync(), maya.sync(), tv.sync()])
assert.equal(host.w.eval('r.standings'), null)
assert(!host.$('.ranks') && !tv.$('.board'))
assert.equal(host.w.eval('r.score[0]'), 2)
assert(!tv.$('.finish button'))
await host.w.send('next')
host.w.closeBrief()
assert(!host.$('#brief'))
await host.w.send('vote', 0)
await maya.w.send('poll')
await maya.w.send('vote', 0)
await jake.w.send('poll')
await jake.w.send('vote', 1)
await host.sync()
assert(host.w.eval('r.before === undefined'))

// Reactions reach other phones once, with a limit, and never redraw the game.
await maya.sync()
const board = maya.$('.duel')
await jake.w.send('react', 3)
await jake.w.send('react', 3)
await jake.w.send('react', 99)
let floated = []
maya.w.floatReaction = (k, name) => floated.push([k, name])
await maya.sync()
await maya.sync()
assert.deepEqual(floated, [[3, 'Jake']])
assert.equal(maya.$('.duel'), board)
const late = phone('?tv=' + code)
floated = []
late.w.floatReaction = () => floated.push(1)
await late.wait()
assert.deepEqual(floated, [])

// Leaving as the leader asks first. Everyone else just leaves.
host.w.roomMenu()
host.button('Leave room').click()
assert.match(host.$('#modal').textContent, /Nobody else can start/)
host.button('Stay').click()
host.w.roomMenu()
assert(host.button('Finish game'), 'A started vote offers the final tally')
await host.w.send('lobby')
await host.w.send('start', { g: 4, settings: { spice: 0 } })
await Promise.all([maya.sync(), jake.sync(), tv.sync()])
await host.w.send('answer', 'same')
await maya.w.send('answer', 'same')
await jake.w.send('answer', 'other')
await Promise.all([host.sync(), tv.sync()])
assert.deepEqual(
  Array.from(host.w.eval('r.standings.map((s) => s.rank)')),
  [1, 1, 3],
)
assert(!/[▲▼]/.test(host.$('.ranks').textContent), 'Nothing to compare yet')
assert.equal(all(tv.w, '.board li').length, 3)
await host.w.send('next')
await Promise.all([maya.sync(), jake.sync()])
await host.w.send('answer', 'alone')
await maya.w.send('answer', 'pair')
await jake.w.send('answer', 'pair')
await host.sync()
assert.match(
  host.$('.ranks').textContent,
  /Maya\$600.*Eric\$300▼1.*Jake\$300▲1/,
)
host.w.roomMenu()
host.button('End game').click()
assert.match(host.$('#modal').textContent, /scores are cleared/)
host.button('End game').click()
await host.wait()
assert.equal(host.w.eval('r.g'), -1)

// Roulette groups its log; the wheel hides new totals until it lands.
host.w.eval(
  `r = { ...r, g: 3, names: ['A', 'A · B'], log: ['A · Rotated +1', 'A · B · Private peek', 'A · Rotated +1'] }`,
)
assert.match(host.w.moveLog(), /<b>A<\/b> Rotated \+1 ×2/)
assert.equal(host.w.eval('pointCount(1)'), '1 pt')
host.w
  .eval(`r = { g: 2, session: 'q', end: false, names: ['A', 'B'], standings: [{ rank: 1, was: 1, score: 500 }, { rank: 1, was: 1, score: 500 }] }; landedSpin = null; standings()
r = { ...r, standings: [{ rank: 2, was: 1, score: 500 }, { rank: 1, was: 1, score: 900 }] }; landedSpin = {}`)
assert.equal(host.w.standings()[0].score, 500)
host.w.eval('landedSpin = null')
assert.equal(host.w.standings()[0].score, 900)
host.w.eval(`r = { cue: 'SNOW _' }`)
assert.equal(host.w.phrase(['Snowball', 'ball']), '<span>SNOW</span> ball')
assert.equal(host.w.phrase(['<i>']), '<span>SNOW</span> &lt;i&gt;')
host.w.eval(`r = { cue: '_ DAY' }`)
assert.equal(host.w.phrase(['birthday']), 'birth <span>DAY</span>')
assert.equal(errors.length, 0)
for (const p of [...party, tv, late]) p.w.close()
console.log('Joining, votes, standings, reactions, TV and leaving passed')
process.exit(0)
