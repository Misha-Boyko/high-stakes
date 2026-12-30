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
const keys = Array.from({ length: 7 }, () => crypto.randomUUID())
let code
async function request(a, x, i = 0, extra = {}) {
  const response = await worker.fetch(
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
  return response.json()
}
async function play(...args) {
  const s = await request(...args)
  assert(!s.error, s.error)
  code = s.code
  assert(!('scaleDeck' in s || 'scaleTarget' in s || 'guesses' in s))
  return s
}
async function room(size) {
  await play('create')
  for (let i = 1; i < size; i++) await play('join', null, i)
  return play('start', { g: 5 })
}
const offset = (n, by) => (n <= 50 ? n + by : n - by)
const inRange = (n) => Number.isInteger(n) && n >= 0 && n <= 100

// Only the speaker sees the target. Polling, duplicate taps and the TV
// must never disclose another player's locked guess.
let s = await room(7)
assert.equal(s.turn, 0)
assert(inRange(s.target))
assert.equal(s.scale.length, 2)
assert.equal(s.total, 0)
assert.equal(s.clue, undefined)
assert.equal(s.clueLocked, false)
assert.equal(s.voteDeadline, null)
assert.equal((await play('lockClue', null, 2)).clueLocked, false)
assert.equal((await play('guess', 35, 1)).guess, null)
assert.equal((await play('tv')).voteDeadline, null)
const locked = await play('lockClue')
assert(locked.clueLocked)
assert.equal(locked.voteSeconds, 30)
assert(locked.voteDeadline - locked.serverTime > 29000)
assert.equal((await play('lockClue')).voteDeadline, locked.voteDeadline)
assert.equal((await play('tv')).target, undefined)
assert.equal((await play('guess', 20)).total, 0)
assert.equal((await play('reveal')).end, false)
for (const invalid of [null, -1, 101, 2.5, '42', false, [34], {}])
  assert.equal((await play('guess', invalid, 1)).guess, null)
const guesses = [0, 2, 3, 4, 10, 26].map((d) => offset(s.target, d))
await play('guess', guesses[0], 1)
assert.equal((await play('guess', s.target, 1)).guess, guesses[0])
assert.equal((await play('poll', null, 1)).guess, guesses[0])
for (const screen of [await play('poll', null, 2), await play('tv')]) {
  assert.equal(screen.target, undefined)
  assert.equal(screen.result, null)
  assert.equal(screen.total, 1)
  assert(screen.guess == null)
}
assert((await request('reveal', null, 1)).error)
assert.equal((await play('next')).round, 1)

// Race the remaining phones and verify all six cutoff values. A speaker
// average of 1.5 stays 1.5. The final score cannot be paid twice.
await Promise.all(guesses.slice(1).map((n, j) => play('guess', n, j + 2)))
const result = await play('tv')
assert(result.end)
assert.deepEqual(result.result, {
  target: s.target,
  guesses: [null, ...guesses],
  awards: [1.5, 3, 3, 3, 0, 0, 0],
})
assert.deepEqual(result.score, result.result.awards)
assert.deepEqual((await play('reveal')).score, result.score)
assert.deepEqual((await play('guess', 0, 6)).result, result.result)
assert((await request('next', null, 1)).error)

// A missing phone never forces anyone to lock a default answer. A guessing
// host must lock first, then can reveal with the other submitted guesses.
s = await play('next')
assert.equal(s.turn, 1)
assert.equal(s.target, undefined)
assert.equal(s.guess, null)
assert.equal(s.total, 0)
assert.equal((await play('guess', 0, 2, { round: 1 })).total, 0)
const giver = await play('poll', null, 1)
assert(inRange(giver.target))
assert.equal(giver.voteDeadline, null)
assert.equal((await play('lockClue')).clueLocked, false)
assert.equal((await play('lockClue', null, 1, { round: 1 })).clueLocked, false)
assert.equal((await play('guess', 15)).guess, null)
await play('lockClue', null, 1)
await play('guess', giver.target, 2)
assert.equal((await play('reveal')).end, false)
await play('guess', offset(giver.target, 20))
const partial = await play('reveal')
assert(partial.end)
assert.deepEqual(partial.result.awards, [0, 1.5, 3, 0, 0, 0, 0])
assert.deepEqual(partial.score, [1.5, 4.5, 6, 3, 0, 0, 0])
assert.deepEqual(partial.result.guesses.slice(3), [null, null, null, null])

// Two players share points and can lock either endpoint.
s = await room(2)
await play('lockClue')
await play('guess', 0, 1)
const first = await play('poll')
assert(first.end)
assert.equal(first.result.guesses[1], 0)
assert.equal(first.score[0], first.score[1])
await play('next')
await play('lockClue', null, 1)
s = await play('guess', 100)
assert(s.end)
assert.equal(s.result.guesses[0], 100)
assert.equal(s.score[0], s.score[1])

// Returning to the lobby clears private state but preserves the room deck.
const lobby = await play('lobby')
for (const field of [
  'scale',
  'guess',
  'target',
  'result',
  'clueLocked',
  'voteDeadline',
])
  assert.equal(lobby[field], undefined)
const again = await play('start', { g: 5 })
assert.deepEqual(again.score, [0, 0])
assert.notDeepEqual(again.scale, first.scale)
assert.notDeepEqual(again.scale, s.scale)
assert((await request('guess', 10, 1, { session: first.session })).error)

// Expiry reveals only submitted guesses. A completely missed round is neutral.
const expire = () =>
  db
    .prepare(
      "UPDATE rooms SET data=json_set(data,'$.voteDeadline',?) WHERE code=?",
    )
    .run(Date.now() - 1, code)
s = await room(3)
await play('lockClue')
await play('guess', s.target, 2)
expire()
const late = await play('guess', s.target, 1)
assert(late.end)
assert.equal(late.voteDeadline, null)
assert.deepEqual(late.result.awards, [3, 0, 3])
assert.equal(late.guess, null)
assert.equal(late.roundDrinks.sips, 0)
await play('next')
await play('lockClue', null, 1)
expire()
assert((await play('tv')).end)
for (let i = 0; i < 3; i++) {
  const missed = await play('poll', null, i)
  assert.deepEqual(missed.result.awards, [0, 0, 0])
  assert.equal(missed.roundDrinks.sips, 0)
}

// The practice giver reads the authored clue with its actual target. The
// other guests only submit when the player commits. Exhaust and refill.
const cards = JSON.parse(readFileSync('wavelength.json', 'utf8'))
const byScale = new Map(
  cards.map((card) => [JSON.stringify(card.slice(0, 2)), card]),
)
assert.equal(byScale.size, cards.length)
const seen = new Set()
s = await play('practice', { g: 5 })
for (const _ of cards) {
  const id = JSON.stringify(s.scale)
  assert(!seen.has(id))
  seen.add(id)
  const [, , clue, target] = byScale.get(id)
  assert(clue.trim() && inRange(target))
  assert.equal(s.clue, clue)
  assert(s.clueLocked && s.voteDeadline > s.serverTime)
  assert.equal(s.turn, 1 + ((s.round - 1) % 6))
  assert.equal(s.total, 0)
  assert.equal(s.target, undefined)
  const end = await play('guess', target)
  assert(end.end)
  assert.equal(end.clue, clue)
  assert.equal(end.result.target, target)
  assert.equal(end.result.awards[0], 3)
  assert.equal(end.result.guesses[s.turn], null)
  assert.equal(end.result.guesses.filter(inRange).length, 6)
  const next = await play('next')
  assert.notDeepEqual(next.scale, s.scale)
  s = next
}
db.close()
console.log(
  'Scale privacy, simultaneous guesses, scoring, host reveal, pairs and solo deck passed',
)
