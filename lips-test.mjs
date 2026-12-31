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
  return play('start', { g: 7, settings })
}
const wait = (seconds, i = 0) => {
  now += seconds * 1000
  return play('poll', null, i)
}
const say = (t, word, count) =>
  raw('lips', { board: load().board, word, count }, load().giver[t])
const vote = (i, v, more) => {
  const r = load()
  return play(
    'lips',
    { board: r.board, n: r.crews[r.team[i]].n, vote: v, ...more },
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
r.p.forEach((_, j) =>
  assert.equal(r.score[j], 50 * r.found[j] + (r.team[j] === two ? 300 : 0)),
)
assert.equal((await play('next')).wins.join(), '0,0')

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
await play('next')
while (!load().end) await wait(1)
assert.equal(load().result.winner, 1, 'The house wins if you do nothing')

// Solo, at three levels of effort.
for (const style of ['idle', 'good']) {
  let won = 0
  const lengths = []
  const why = {}
  for (let match = 0; match < 25; match++) {
    s = await play('practice', { g: 7 })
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
console.log('Loose Lips clues, votes, boards, payouts and solo guests passed')
