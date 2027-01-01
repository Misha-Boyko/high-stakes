import { JSDOM, VirtualConsole } from 'jsdom'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import worker from './dist/server/index.js'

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
  },
}
// Every wait in the game is skipped.
let now = Date.now()
Date.now = () => now
const keys = Array.from({ length: 8 }, () => crypto.randomUUID())
let code
async function raw(a, x, i = 0) {
  const current = code ? load() : {}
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
        session: current.session,
        round: current.round,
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
const patch = (change) => {
  const r = load()
  change(r)
  db.prepare('UPDATE rooms SET data=? WHERE code=?').run(
    JSON.stringify(r),
    code,
  )
}
async function open(size, settings) {
  await play('create')
  for (let i = 1; i < size; i++) await play('join', null, i)
  return play('start', { g: 8, settings })
}
const wait = (seconds, i = 0) => {
  now += seconds * 1000
  return play('poll', null, i)
}
const say = (t, word, count) =>
  raw(
    'lips',
    { board: load().board, n: load().crews[t].n, word, count },
    load().giver[t],
  )
const vote = (i, v, more) => {
  const r = load()
  return play(
    'lips',
    {
      board: r.board,
      n: r.crews[r.team[i]].n,
      got: r.crews[r.team[i]].got,
      vote: v,
      ...more,
    },
    i,
  )
}
const crew = (t) => {
  const r = load()
  return r.order.filter((j) => r.team[j] === t && !r.knows.includes(j))
}
const hidden = (kind) => {
  const r = load()
  return r.cards
    .map((_, k) => k)
    .filter((k) => r.colors[k] === kind && r.opened[k] == null)
}
// The whole crew taps the same word.
async function tap(t, cell) {
  for (const j of crew(t)) {
    const r = load()
    if (r.phase === 'board' && r.opened[cell] == null) await vote(j, cell)
  }
}

// With eight players, each crew gets a clue giver and three voters.
await open(8)
for (const t of [0, 1]) {
  assert.equal(crew(t).length, 3)
  await say(t, t ? 'zebra' : 'giraffe', 1)
  const cell = hidden(t)[0]
  await vote(crew(t)[0], cell)
  assert.equal(load().opened[cell], null)
  await vote(crew(t)[1], cell)
  assert.equal(load().opened[cell], t)
}
// A fresh board, and who may see its colors.
let s = await open(7)
let r = load()
assert.equal(new Set(r.cards).size, 16)
for (const [kind, n] of [5, 5, 5, 1].entries())
  assert.equal(hidden(kind).length, n)
for (let i = 0; i < 7; i++) {
  s = await play('poll', null, i)
  assert.equal(!!s.colors, r.giver.includes(i), 'Only the givers see colors')
  assert.equal(s.canGuess, !r.giver.includes(i))
  for (const name of ['knows', 'said', 'order', 'lipsDeck', 'house'])
    assert(!(name in s), name)
}
assert(!(await play('tv')).colors)

// Clues.
const card = r.cards[hidden(0)[0]]
assert((await say(0, 'two words', 1)).error)
assert((await say(0, card, 1)).error)
assert((await say(0, card.toLowerCase() + 's', 1)).error)
assert((await say(0, 'zebra', 0)).error)
assert((await say(0, '', 1)).error)
assert.equal((await vote(crew(0)[0], hidden(0)[0])).crews[0].lead, null)
s = await say(0, ' zebra ', 2)
assert.deepEqual(s.crews[0].clue, { word: 'ZEBRA', count: 2 })
assert.equal(s.crews[1].state, 'clue', 'The other crew has its own clock')
for (const state of [await play('poll', null, crew(1)[0]), await play('tv')]) {
  for (const key of ['clue', 'lead', 'votes', 'queue', 'plan', 'fuse'])
    assert(!(key in state.crews[0]), key)
  assert(!state.tab)
}
await play('pause')
const before = load()
await wait(27)
assert.equal(load().crews[0].until, before.crews[0].until)
await play('resume', before.pausedAt)
assert.equal(load().crews[0].until, before.crews[0].until + 27000)
assert.equal(load().until, before.until + 27000)
assert.equal(
  (await raw('lips', { board: 1, word: 'x', count: 1 }, crew(0)[0])).crews[0]
    .queue,
  undefined,
)

// The giver can't tap. One pick locks after the fuse, two of three at once.
const three = [0, 1].find((t) => crew(t).length === 3)
const two = 1 - three
if (three) await say(1, 'giraffe', 2)
await vote(load().giver[three], hidden(three)[0])
assert.deepEqual(load().crews[three].votes, {})
let [first, second] = hidden(three)
await vote(crew(three)[0], first)
assert.equal(load().opened[first], null)
await vote(crew(three)[0], first, { n: 0 })
await wait(3.9)
assert.equal(load().opened[first], null)
await wait(0.2)
assert.equal(load().opened[first], three)
assert.equal(load().crews[three].got, 1)
await vote(crew(three)[0], second)
await vote(crew(three)[1], hidden(three)[1])
assert.equal(load().crews[three].fuse, null, 'An argument stops the fuse')
await vote(crew(three)[2], second)
assert.equal(load().opened[second], three, 'A majority locks at once')

// The bonus guess makes the other crew drink.
assert.equal(load().crews[three].state, 'guess')
await tap(three, hidden(three)[0])
assert.equal(load().feed.at(-1).kind, 'bonus')
assert.equal(load().crews[three].state, 'clue')
r = load()
assert(r.tab.every((n, j) => n === +(r.team[j] === two)))

// A clue written during the guessing waits for its turn.
await say(three, 'panda', 1)
await say(three, 'koala', 1)
s = await play('poll', null, load().giver[three])
assert.equal(s.crews[three].queue.word, 'KOALA')
s = await play('poll', null, load().giver[two])
assert(!('queue' in s.crews[three]))
await tap(three, hidden(2)[0])
r = load()
assert.equal(r.crews[three].clue.word, 'KOALA')
assert.equal(r.crews[three].state, 'guess')

// The bomb ends the board, and everybody gets to see the colors.
await tap(three, hidden(3)[0])
r = load()
assert.equal(r.phase, 'rest')
assert.deepEqual(r.last.winner, two)
assert.equal(r.wins[two], 1)
assert((await play('tv')).colors)
assert.equal((await play('lips', { board: 1, deal: true }, 1)).board, 1)
s = await play('lips', { board: 1, deal: true })
assert.equal(s.board, 2)
assert(
  load().giver.every((j) => !r.giver.includes(j)),
  'New clue givers',
)
assert(
  load().cards.every((w) => !r.cards.includes(w)),
  'New words',
)

// The other crew can hand you your last word. Two boards take the match.
await say(three, 'panda', 1)
patch((r) =>
  r.colors.forEach((c, k) => {
    if (c === two && k !== r.colors.lastIndexOf(two)) r.opened[k] = two
  }),
)
await tap(three, hidden(two)[0])
r = load()
assert(r.end && r.over && r.result.winner === two)
assert.equal(r.voteDeadline, null)
assert(!('score' in r) && !('pay' in r.result))
assert((await play('poll', null, crew(three)[0])).roundDrinks.sips >= 2)
assert.equal((await play('replayGame')).wins.join(), '0,0')

// A crew whose giver has gone quiet gets a new one.
r = load()
for (let k = 0; k < 11; k++) await wait(5)
assert.notEqual(load().giver[three], r.giver[three])
assert(load().tab[r.giver[three]] > 0)
// Nobody plays: the clock ends it in a draw, and the next board comes.
while (load().phase === 'board') await wait(5)
assert.equal(load().last.winner, -1)
await wait(13)
assert.equal(load().board, 2)

// A bomb shot replaces the team's prior sips, privately, on this board.
s = await open(4, { boards: 1, lipsBombShot: true })
patch((r) => {
  r.tab = r.p.map(() => 1)
})
await say(0, 'zebra', 1)
await tap(0, hidden(3)[0])
s = await wait(2, crew(0)[0])
assert.deepEqual(s.roundDrinks, { shots: 1 })
assert(!s.tab)
assert(!(await play('poll', null, crew(1)[0])).roundDrinks?.shots)
assert(!(await play('tv')).roundDrinks)

// Sip prompts off, including when the bomb ends the match.
s = await open(4, { boards: 1, lipsDrinks: false })
await say(0, 'zebra', 1)
await tap(0, hidden(3)[0])
s = await wait(2, crew(0)[0])
assert(s.end && !s.roundDrinks)
assert(!s.tab && !s.sips && !s.last.tab)
assert(!('lipsDeck' in (await play('lobby'))))
// Two players race the house together.
s = await open(2, { boards: 1 })
assert(s.coop)
assert.equal(s.giver[1], null)
await say(0, 'zebra', 4)
for (let k = 0; k < 5; k++) {
  const [cell] = hidden(0)
  await vote(crew(0)[0], cell)
  await wait(1.7)
  assert.equal(load().opened[cell], 0)
}
assert(load().end && load().result.winner === 0)
await play('replayGame')
while (!load().end) await wait(1)
assert.equal(load().result.winner, 1, 'The house wins if you do nothing')

// Solo, at three levels of effort.
for (const style of ['idle', 'good']) {
  let won = 0
  const lengths = []
  const why = {}
  for (let match = 0; match < 6; match++) {
    s = await play('practice', { g: 8 })
    let began = now
    let board = 1
    let since = 0
    while (!load().end) {
      s = await wait(0.5)
      since += 0.5
      r = load()
      if (r.phase === 'rest') {
        if (began) {
          lengths.push((now - began) / 1000)
          why[r.last.why] = (why[r.last.why] ?? 0) + 1
          if (r.last.winner === r.team[0]) won++
        }
        began = 0
        continue
      }
      if (r.board !== board) {
        board = r.board
        began = now
        since = 0
      }
      const c = r.crews[r.team[0]]
      if (style === 'idle' || since < 6) continue
      since = 0
      if (r.giver[0] === 0 || r.giver[1] === 0) {
        if (c.state === 'clue')
          await say(r.team[0], 'zebra' + 'abcdefghijklm'[c.n % 13], 2)
      } else if (c.state === 'guess' && c.votes[0] == null)
        await vote(0, c.got < c.clue.count ? hidden(r.team[0])[0] : -1)
    }
  }
  const average = lengths.reduce((a, b) => a + b, 0) / lengths.length
  console.log(
    style,
    'boards',
    lengths.length,
    'won',
    won,
    'seconds',
    Math.round(average),
    why,
  )
  assert(average > 45 && average < 150)
}
console.log('Loose Lips clues, votes, boards, prompts and solo guests passed')

// Exercise the built client with separate DOMs backed by the same room.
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
  const sync = async () => {
    w.send(w.eval('display') ? 'tv' : 'poll')
    await wait()
  }
  return { w, $, wait, sync }
}
const devices = Array.from({ length: 4 }, () => phone())
const host = devices[0]
for (const [i, d] of devices.entries()) {
  d.w.localStorage.nick = 'Player ' + (i + 1)
  await d.w.send(i ? 'join' : 'create', null, host.w.eval('r?.code'))
}
await host.sync()
host.$('.tile-8').click()
assert.equal(host.$('#boards').value, '2')
host.$('#applyRules').click()
await host.wait()
code = host.w.eval('r.code')
const tv = phone('?tv=' + code)
await tv.wait()
await Promise.all(devices.map((d) => d.sync()))
assert.equal(tv.w.document.querySelectorAll('button.lipCard').length, 16)
assert(!tv.$('.lipCard.ours') && !tv.$('#lipsWord'))
const [giver, rival] = load().giver.map((i) => devices[i])
const guesser = devices[crew(0)[0]]
assert(!guesser.$('#lipsWord'))
assert.equal(giver.w.document.querySelectorAll('.lipCard.ours').length, 5)
const field = giver.$('#lipsWord')
field.value = 'Zebra'
field.dispatchEvent(new giver.w.Event('input'))
rival.$('#lipsWord').value = 'Giraffe'
await rival.w.lipsSend(1)
await giver.sync()
assert.equal(giver.$('#lipsWord'), field)
assert.equal(field.value, 'Zebra')
assert(!giver.$('.lipTop').textContent.toUpperCase().includes('GIRAFFE'))
await giver.w.lipsSend(2)
await guesser.sync()
assert.match(guesser.$('.lipSay').textContent, /ZEBRA/)
const bomb = hidden(3)[0]
guesser.w.document.querySelectorAll('.lipCard')[bomb].click()
await guesser.wait()
await tv.sync()
await rival.sync()
assert(!tv.$('.lipCard.picked') && !rival.$('.lipCard.picked'))
now += 2000
await guesser.sync()
assert.match(guesser.$('#roundPrompt').textContent, /3 sips/)
assert.match(guesser.$('.drinkLabel').textContent, /3 sips/)
assert(guesser.$('.lipBoard.small'))
assert(!guesser.$('.lipForm'))
assert(!guesser.$('#roundPrompt .shotReaction'))
// On the next board enable the bomb shot. Only the losing crew sees the GIF.
patch((state) => {
  state.rules.lipsBombShot = true
})
now += 13000
await Promise.all(devices.map((d) => d.sync()))
const nextGiver = devices[load().giver[0]]
const nextGuesser = devices[crew(0)[0]]
nextGiver.$('#lipsWord').value = 'Cactus'
await nextGiver.w.lipsSend(1)
await nextGuesser.sync()
nextGuesser.w.document.querySelectorAll('.lipCard')[hidden(3)[0]].click()
await nextGuesser.wait()
now += 2000
await Promise.all([...devices, tv].map((d) => d.sync()))
for (const [i, phone] of devices.entries())
  assert.equal(
    !!phone.$('#roundPrompt .shotReaction img'),
    load().team[i] === 0,
  )
assert(!tv.$('#roundPrompt .shotReaction'))
const solo = phone('?play=solo&game=lips')
await solo.wait()
assert(solo.$('.mode-8') && solo.w.eval('r.practice'))
for (const d of [...devices, tv, solo]) d.w.close()
console.log(
  'Loose Lips lobby, two teams, TV privacy, prompts and solo route passed',
)
