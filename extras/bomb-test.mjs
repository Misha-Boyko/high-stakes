// Hot Potato: the keyboard, the word check and what happens to a late throw.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import worker from '../dist/server/index.js'

const list = await (
  await worker.fetch(new Request('https://demo/lexicon.txt'), {})
).text()
assert(list.split('\n').length > 100000)
const kit = new Function(
  'words',
  'const buzz = () => {}, tone = buzz, fanfare = buzz\n' +
    ['arcade.js', 'bomb.js']
      .map((f) => readFileSync('extras/' + f, 'utf8'))
      .join('\n') +
    `
lexicon = '\\n' + words
return { arcade, arcadeRun, arcadeStep, bombKeys, bombKeyBox, bombKeyAt, bombFault, bombLetters, bombPile, bombText }`,
)(list)
const { bombFault, bombKeyAt } = kit

// Tapping the middle of a key types that key.
kit.bombKeys.forEach((keys, row) =>
  [...keys].forEach((key, col) => {
    const [x, y, width] = kit.bombKeyBox(row, col)
    assert(x >= 0 && x + width <= 360)
    assert.equal(bombKeyAt({ x: x + width / 2, y: y + 20 }), key)
  }),
)
assert.equal(bombKeyAt({ x: 180, y: 100 }), '')
assert.equal(bombKeyAt({ x: 359, y: 330 }), 'L', 'edges belong to a key')

const words = list.trim().split('\n')
for (const letters of kit.bombLetters.flat()) {
  const fits = words.filter((w) => w.includes(letters.toLowerCase()))
  assert(fits.length >= 100, letters + ' needs more words')
}
assert.equal(bombFault('passing', 'ASS', []), '')
assert.equal(bombFault('boner', 'ON', []), '')
assert.equal(bombFault('passing', 'ASS', ['passing']), 'USED IT')
assert.equal(bombFault('passing', 'TIT', []), 'NEEDS TIT')
assert.equal(bombFault('xqin', 'IN', []), 'NOT A WORD')
assert.equal(bombFault('in', 'IN', []), 'TOO SHORT')

// One phone typing for real, alone in a crew that nobody else plays.
const start = (more) => {
  const run = kit.arcadeRun({
    k: 0,
    seed: 5,
    secs: 60,
    team: [0, 1, 0, 1],
    me: 0,
    ...more,
  })
  // The other phones are there, but nobody plays on them.
  for (const p of run.players) p.seen = true
  return run
}
let run = start()
let t = 0
const until = (test) => {
  while (!test()) {
    assert((t += 1 / 60) < 40, 'never happened')
    kit.arcadeStep(run, t)
  }
}
const me = () => run.players[0]
const type = (keys) => {
  run.input.typed = keys
  t += 1 / 30
  kit.arcadeStep(run, t)
}
const hold = () => until(() => kit.bombPile(me(), run)[0] && me().front)
const answer = (bomb) => {
  const letters = kit.bombText(bomb, run).toLowerCase()
  return words
    .find((w) => w.includes(letters) && !me().used.includes(w))
    .toUpperCase()
}
hold()
let bomb = kit.bombPile(me(), run)[0]
type('ZZZ>')
assert.equal(me().n, 0)
assert(me().fault)
type('<')
assert.deepEqual([me().typed, me().fault], ['ZZ', ''])
type('<<' + answer(bomb) + '>')
assert.equal(me().n, 1)
assert(!kit.bombPile(me(), run).includes(bomb), 'your throw leaves at once')
const { hop } = bomb
until(() => bomb.hop > hop)
assert.equal(me().lives, 3)
assert.equal(bomb.seat, 1, 'It goes to the next player, a rival')

// A long word earns a sip.
run = start({ beers: true })
t = 0
hold()
bomb = kit.bombPile(me(), run)[0]
{
  const letters = kit.bombText(bomb, run).toLowerCase()
  const long = words.find((w) => w.length === 8 && w.includes(letters))
  type(long.toUpperCase() + '>')
}
assert.deepEqual([me().n, me().beers], [1, 1])

// Too slow: it blows up in your hands and costs a life, and the word you were
// typing never moves the next bomb.
run = start()
t = 0
hold()
bomb = kit.bombPile(me(), run)[0]
until(() => bomb.left < 0.3)
type(answer(bomb) + '>')
until(() => bomb.hop > 0)
assert.equal(me().lives, 2)
const next = bomb.hop
until(() => run.s > bomb.since + 1)
assert.equal(bomb.hop, next, 'a late throw never moves the next bomb')
// With nobody typing, the bombs whittle everybody down until one is left.
run = start({ secs: 300 })
for (t = 0; !run.over && t < 300; t += 1 / 20) kit.arcadeStep(run, t)
assert(run.ended > 30 && run.ended < 290)
assert.equal(run.players.filter((p) => p.lives > 0).length, 1)
assert.equal(run.players[run.winner].lives > 0, true)
console.log('bomb tests passed')
