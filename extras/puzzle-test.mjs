// The puzzle games, played by hand: a finger that copies, cuts, pours, draws
// and picks, with the mistakes people make.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const kit = new Function(
  'const buzz = () => {}, tone = buzz, fanfare = buzz\n' +
    ['arcade.js', 'bomb.js', 'puzzles.js']
      .map((f) => readFileSync('extras/' + f, 'utf8'))
      .join('\n') +
    `
return { arcade, arcadeRun, arcadeStep, arcadeOutcome, copySpot, copyKeys, cutShare, cutArea, pourHeight, pourGlasses, drawShapes, drawPoints, plugName, plugBox, pizzaSlices, pizzaMiss, tipMiddle }`,
)()
// Rounds start on a clock, so every answer waits for its own.
const near = (a, b, room = 0.01) => assert(Math.abs(a - b) <= room, a + ' ' + b)
function start(name, seed = 7) {
  const k = kit.arcade.findIndex((game) => game.name === name)
  const secs = 80
  const run = kit.arcadeRun({
    k,
    seed,
    secs,
    team: [0, 1, 0, 1],
    me: 0,
    beers: true,
  })
  const me = run.players[0]
  // The other phones are there, or the game would end without them.
  for (const p of run.players) if (p !== me) p.seen = true
  let t = 0
  const go = (seconds = 1 / 30) => {
    for (const end = t + seconds; t < end - 1e-9;) {
      t += 1 / 60
      assert(t < secs, 'The game ran out')
      kit.arcadeStep(run, t)
    }
  }
  const press = (x, y) => {
    Object.assign(run.input, { x, y, from: [x, y], down: true })
    run.input.taps++
    go()
  }
  const move = (x, y) => {
    Object.assign(run.input, { x, y })
    go(1 / 60)
  }
  const lift = () => {
    run.input.down = false
    go()
  }
  const item = () => run.world.list[me.next]
  const round = (n) => {
    while (me.next < n) go()
    while (run.t < item().at + 0.1) go()
  }
  go(1)
  return { run, me, go, press, move, lift, item, round }
}

{
  const { run, me, press, lift, item, round } = start('Copy Cat')
  const tap = (cell) => {
    press(...kit.copySpot(item().n, cell))
    lift()
  }
  tap(item().answer[0])
  tap(item().answer[0])
  assert.equal(me.filled.length, 1, 'A second tap changes nothing')
  tap([...Array(9).keys()].find((cell) => !item().answer.includes(cell)))
  assert.equal(me.filled.length, 0, 'A slip starts over')
  assert.equal(me.lives, 3)
  for (const cell of item().answer) tap(cell)
  assert(me.seen.ok)
  // The same with keys, faster than the clock ticks.
  round(1)
  for (const cell of item().answer) {
    const spot = run.game.press(kit.copyKeys[item().n][cell], run, me)
    ;(run.input.presses ??= []).push(spot)
  }
  while (run.input.presses.length) lift()
  assert(me.seen.ok)
  round(3)
  assert.equal(me.lives, 2, 'Doing nothing costs a life')
}

{
  const box = [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ]
  near(kit.cutShare(box, [25, -10], [25, 200]), 25)
  near(kit.cutShare(box, [70, 200], [70, -10]), 30)
  near(kit.cutShare(box, [0, 0], [100, 100]), 50)
  near(kit.cutShare(box, [-50, 0], [-50, 9]), 0)
  const cross = [
    [
      [50, -9],
      [50, 109],
    ],
    [
      [-9, 50],
      [109, 50],
    ],
  ]
  const four = kit.pizzaSlices(box, cross)
  assert.equal(four.length, 4)
  near(kit.pizzaMiss(box, four, 4), 0)
  near(kit.pizzaMiss(box, four.slice(0, 2), 4), 25)
  assert(kit.pizzaMiss(box, [box], 2) >= 50, 'A miss is never fair')
  near(kit.tipMiddle(box)[0], 50)

  const { me, press, move, lift, item, round, run } = start('Split the Steak')
  press(100, 200)
  lift()
  assert(!me.seen, 'A tap is not a cut')
  for (let n = 0; n < 6; n++) {
    round(n)
    // Look for the right place to cut, as a careful eye would.
    let best = [99]
    for (let x = 60; x < 300; x += 0.5) {
      const points = run.game.shape(item(), run.t + 1 / 20)
      const off = Math.abs(
        kit.cutShare(points, [x, 130], [x, 410]) - item().ask,
      )
      if (off < best[0]) best = [off, x]
    }
    press(best[1], 130)
    move(best[1], 410)
    lift()
    assert(me.seen.ok, 'Cut ' + n)
  }
  assert.equal(me.lives, 3)
  round(6)
  // So fast that the clock never saw it start.
  Object.assign(run.input, { x: 8, y: 410, from: [8, 130], down: false })
  run.input.taps++
  lift()
  assert(me.seen && !me.seen.ok, 'Missing the steak is a bad cut')
  assert.equal(me.lives, 2)
}

{
  for (const kind in kit.pourGlasses) {
    assert.equal(kit.pourHeight(kind, 0), 0)
    near(kit.pourHeight(kind, 1), 1)
    let last = 0
    for (let share = 0.05; share <= 1; share += 0.05) {
      const height = kit.pourHeight(kind, share)
      assert(height > last)
      last = height
    }
  }
  const { run, me, go, press, lift, item, round } = start('Split the Pitcher')
  for (const { shares } of run.world.list)
    for (const parts of shares.slice(1)) {
      const sum = parts.reduce((a, b) => a + b, 0)
      assert(sum === 100 && Math.min(...parts) >= 10)
    }
  press(200, 300)
  while (me.y < item().shares[1][0]) go(1 / 60)
  lift()
  assert(me.seen.ok)
  // The thumb is still down, but the next glass waits for a fresh press.
  run.input.down = true
  round(1)
  go(1)
  assert.equal(me.y, 0)
}

{
  // Shaky, squashed and unfinished drawings of every shape.
  const noise = (size, i) => size * Math.sin(i * 12.9898) * Math.cos(i * 4.1)
  for (const kind in kit.drawShapes) {
    const all = kit.drawShapes[kind]()
    const draw = (shake, squash = 1) =>
      all.map(([x, y], i) => [
        180 + 90 * squash * x + noise(shake, i),
        270 + 90 * y + noise(shake, i + 50),
      ])
    assert(kit.drawPoints(draw(0), kind) >= 97, kind)
    assert(kit.drawPoints(draw(8), kind) >= 70, kind + ' by a shaky hand')
    assert(kit.drawPoints(draw(4, 0.6), kind) < 85, kind + ' squashed')
    const half = draw(3).slice(0, all.length / 2)
    assert(kit.drawPoints(half, kind) < 60, kind + ' half done')
    const line = Array.from({ length: 30 }, (_, i) => [80 + i * 7, 200 + i * 3])
    assert(kit.drawPoints(line, kind) < 40, kind + ' as a line')
  }
  const { me, press, move, lift } = start('Shape Up')
  const ring = (size, end = 40) => {
    for (let i = 0; i <= end; i++) {
      const turn = (i / 40) * 6.2832
      const at = [180 + size * Math.cos(turn), 270 + size * Math.sin(turn)]
      if (i) move(...at)
      else press(...at)
    }
    lift()
  }
  ring(20)
  assert(!me.seen && me.pop === 'BIGGER!')
  ring(95)
  assert(me.seen.ok && me.got >= 95)
}

for (let seed = 1; seed < 40; seed++) {
  const { run } = start('Plug the Hole', seed)
  for (const { hole, options, answer } of run.world.list) {
    const fits = options.map((o) => kit.plugName(o) === kit.plugName(hole))
    assert.deepEqual(
      fits.map((fit, n) => fit && n).filter((n) => n !== false),
      [answer],
      'Exactly one piece fits',
    )
    assert(options.every((o) => o.length === hole.length))
  }
}
{
  const { me, press, lift, item, round } = start('Plug the Hole')
  const pick = (n) => {
    const [x, y, w, h] = kit.plugBox(n)
    press(x + w / 2, y + h / 2)
    lift()
  }
  pick(item().answer)
  assert(me.seen.ok)
  round(1)
  pick((item().answer + 1) % 4)
  pick(item().answer)
  assert(!me.seen.ok, 'One guess')
  assert.equal(me.lives, 2)
}
console.log('puzzle tests passed')
