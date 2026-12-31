// Plays every crew race without a screen. A crew of careful guests has
// to win, each teammate has to matter, and doing nothing has to fail. It also
// checks that separate phones agree on the result when they only see each
// other's shared trails.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// One game: node arcade-test.mjs 15
const only = process.argv[2] && Number(process.argv[2])
const source = readFileSync('build.mjs', 'utf8')
  .match(/'(?:arcade(?:3d)?|games3d\/\w+|bumper)\.js'/g)
  .map((s) => s.slice(1, -1))
  .map((name) => readFileSync(name, 'utf8'))
  .join('\n')
const quiet = 'const buzz = () => {}, tone = buzz, fanfare = buzz\n'
const kit = new Function(
  quiet +
    source +
    '\nreturn { arcade, arcadeRun, arcadeStep, arcadeCrew, arcadeOutcome, arcadeReceive, brawlTarget }',
)()
const { arcade, arcadeRun, arcadeStep, arcadeCrew } = kit
const server = readFileSync('agent.mjs', 'utf8')
const seconds = Object.fromEntries(
  [
    ...server
      .match(/arcadeSeconds = (\{[^}]*\})/)[1]
      .matchAll(/(\d+):\s*(\d+)/g),
  ].map(([, k, n]) => [k, +n]),
)
assert.deepEqual(Object.keys(arcade), ['5', '8', '9', '15', '20'])
assert.deepEqual(
  Object.keys(seconds),
  Object.keys(arcade),
  'every game needs a length',
)
const team = [0, 1, 0, 1, 0, 1]
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length
const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 77777)
function finish(options) {
  const run = arcadeRun({ team, delay: 0.6, ...options })
  for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
  return run
}
const testCrew = { seed: seeds[0], team, skills: Array(6).fill(1) }
const empty = arcadeRun({
  ...testCrew,
  k: 5,
  secs: seconds[5],
  away: [0, 2, 4],
})
arcadeStep(empty, 4)
assert.equal(arcadeCrew(empty, 0), 0)
// Replaying a different gesture on seat zero should change a real teammate's
// movement without moving someone on the opposing crew.
function drive(k, input, t) {
  const run = arcadeRun({
    ...testCrew,
    k,
    secs: seconds[k],
    team: [0, 1, 0, 1],
    me: 0,
  })
  Object.assign(run.input, input)
  arcadeStep(run, t ?? run.world.list[0].stop + 0.8)
  return run
}
assert(drive(5, { x: 26 }, 0.9).crews[0].pos < -0.2)
assert(drive(5, { x: 334 }, 0.9).crews[0].pos > 0.2)
const alarm = drive(8, { down: true }),
  quietGuard = drive(8, { down: false })
assert(quietGuard.players[2].y - alarm.players[2].y > 100)
assert.equal(quietGuard.players[1].y, alarm.players[1].y)
const pull = drive(9, { pull: 1 }, 0.85),
  slack = drive(9, {}, 0.85)
assert(pull.players[2].x - slack.players[2].x > 25)
assert.equal(pull.players[1].x, slack.players[1].x)
const jump = drive(9, {}, 1.52)
jump.input.taps++
arcadeStep(jump, 2.21)
assert(jump.players[2].x - drive(9, {}, 2.21).players[2].x > 15)
// Every Chain Run finishes with a burst, without requiring a midair jump.
// A wide crate needs better timing than the first orange post.
const layouts = new Set()
for (const seed of seeds) {
  const run = arcadeRun({ ...testCrew, seed, k: 9, secs: seconds[9] })
  const { list } = run.world
  const first = list[0],
    crate = list.find((o) => o.height > first.height)
  assert.equal(list.length, 20)
  assert(crate.radius > first.radius)
  assert(list.at(-1).at + 0.8 <= run.secs)
  assert(list.at(-1).at - list.at(-6).at < 3.2)
  layouts.add(
    list
      .map((o) => (o.high ? 'B' : o.height === first.height ? 'P' : 'C'))
      .join(''),
  )
  arcadeStep(run, run.secs + 3)
  assert(run.players.every((p) => p.n === list.length))
}
assert(layouts.size > 1)
const clearAt = (wide, lead) => {
  const run = drive(9, {}, 0)
  const { list } = run.world
  const obstacle = wide ? list.find((o) => o.height > 30) : list[0]
  run.world.list = [{ ...obstacle, at: 1.8 }]
  const crossing = 1.8 - (run.players[0].home - 150) / run.game.speed
  arcadeStep(run, crossing - lead)
  run.input.taps++
  arcadeStep(run, 2.15)
  return run.players[0].n === 1
}
assert(clearAt(false, 0.21))
assert(!clearAt(true, 0.21))
assert(clearAt(true, 0.34))
// A short drag and a long drag in the same direction give different
// impulses. Replay the actual locked vectors through the shared trail.
function launch(distance) {
  const options = { k: 15, seed: 7241, secs: seconds[15], team, delay: 0.6 }
  const run = arcadeRun({ ...options, me: 0 })
  const p = run.players[0]
  const { x, y } = p.car
  Object.assign(run.input, {
    taps: 1,
    down: true,
    originX: x,
    originY: y,
    x,
    y,
  })
  arcadeStep(run, 0.1)
  run.input.x = x - distance
  arcadeStep(run, 1)
  run.input.down = false
  arcadeStep(run, 6.8)
  const remote = arcadeRun(options)
  kit.arcadeReceive(remote, { 0: p.trail })
  arcadeStep(remote, 6.8)
  assert.deepEqual(remote.players[0].car, p.car)
  return -p.car.vx
}
const light = launch(42),
  medium = launch(66),
  full = launch(108)
assert(light > 0 && medium > light * 1.5 && full > medium * 1.8)
assert.equal(launch(170), full)
// A fresh grab along the shaft doesn't jump. Dragging the tip back in
// softens the same shot, and releasing leaves the new aim in place.
const drag = drive(15, {}, 0)
const player = drag.players[0],
  { x: bx, y: by } = player.car
Object.assign(drag.input, {
  taps: 1,
  originX: bx,
  originY: by,
  x: bx - 108,
  y: by,
})
arcadeStep(drag, 1)
assert.equal(player.x, -1)
Object.assign(drag.input, { taps: 1, down: true, originX: bx - 80, x: bx - 80 })
arcadeStep(drag, 1.2)
assert.equal(player.x, -1)
drag.input.x = bx - 38
arcadeStep(drag, 1.5)
assert.equal(player.x, -0.5)
drag.input.down = false
arcadeStep(drag, 6.05)
assert.equal(player.x, -0.5)
drag.input.taps++
drag.input.x = bx + 150
arcadeStep(drag, 6.3)
assert.equal(player.x, -0.5)
// A player can change direction late, then each shot is committed at 6s.
const arena = drive(15, {}, 0)
const hero = arena.players[0]
Object.assign(arena.input, { taps: 1, x: 180, y: 213 })
arcadeStep(arena, 5.65)
assert.equal(hero.n, 0)
Object.assign(arena.input, { taps: 1, x: hero.car.x + 110, y: hero.car.y })
arcadeStep(arena, 6.05)
assert.equal(hero.n, 1)
assert(hero.x > 0.99)
Object.assign(arena.input, { taps: 1, x: 180, y: 213 })
arcadeStep(arena, 6.35)
assert(hero.x > 0.99 && hero.car.launched)
arcadeStep(arena, 7.96)
assert(hero.car.out)
const snapshot = arena.players.map((p) => [p.car.x, p.car.y, p.car.out])
arcadeStep(arena, 9)
assert.equal(arena.world.round, 1)
assert.deepEqual(
  arena.players.map((p) => [p.car.x, p.car.y, p.car.out]),
  snapshot,
)
Object.assign(arena.input, { taps: 1, x: 60, y: 120 })
arcadeStep(arena, 14.5)
assert.equal(hero.n, 1)
assert(!hero.car.launched)
arcadeStep(arena, 42)
assert(
  arena.finishedAt <= 40 && arena.crews.some((c) => !arcadeCrew(arena, c.team)),
)
const center = drive(15, { taps: 1, x: 180, y: 213 }, 7.95)
assert(!center.players[0].car.out)
arcadeStep(center, 8.15)
assert(!center.players[0].ready && center.players[0].z === 0)
// Bar Brawl: a jab can land between frames. Holding charges a single
// strike that only fires on release. Neither can target an ally.
const bout = (sides = team) =>
  arcadeRun({ k: 20, secs: seconds[20], seed: 721, team: sides, me: 0 })
const punch = (chargeTime, lastSeat = false) => {
  const fight = lastSeat ? bout([0, 1, 0, 1, 0, 1, 0, 1]) : bout()
  const a = fight.crews[0].members[0]
  const b = fight.crews[1].members.at(lastSeat ? -1 : 0)
  const hero = a.p,
    foe = b.p,
    mate = fight.crews[0].members[1].p
  hero.x = 0
  hero.z = mate.z = foe.z = 0
  mate.x = -0.7
  assert.equal(kit.brawlTarget(hero, fight), null)
  foe.x = 1.8
  assert.equal(kit.brawlTarget(hero, fight), foe)
  if (chargeTime) {
    fight.game.step(hero, fight, 1 / 60, { down: true, taps: 1 })
    fight.t = chargeTime
    fight.game.step(hero, fight, 1 / 60, { down: true })
    assert.equal(hero.n, 0)
  }
  fight.game.step(hero, fight, 1 / 60, {
    down: false,
    taps: chargeTime ? 0 : 1,
  })
  assert.equal(hero.n, 1)
  assert.equal(hero.mask & 15, foe.seat + 1)
  assert.equal(fight.game.charge(hero, fight), 0)
  Object.assign(a.at, { x: hero.x, z: hero.z, mask: hero.mask, n: hero.n })
  Object.assign(b.at, { x: foe.x, z: foe.z })
  fight.game.resolve(fight)
  fight.game.resolve(fight)
  assert.equal(hero.did, 1)
  assert(!foe.fall)
  assert(!mate.push)
  return foe.push.dx
}
const jab = punch(0)
assert(jab > 0)
assert.equal(punch(0.15), jab)
assert(punch(0.8) > 2 * jab)
assert.equal(punch(0, true), jab)
assert.equal(punch(0.8, true), punch(0.8))
// At the edge even a jab can send a rival out. A fallen player cannot
// return, hit someone, be targeted again or count toward survivors.
{
  const fight = bout()
  const [a, b] = fight.crews.map((c) => c.members[0])
  Object.assign(a.at, { x: 3.5, z: 0, n: 1, mask: b.p.seat + 1 })
  Object.assign(b.at, { x: 5, z: 0 })
  fight.game.resolve(fight)
  assert(b.p.fall)
  assert.equal(fight.finishedAt, undefined)
  fight.s = 8
  fight.game.step(b.p, fight, 1 / 60, { taps: 1 })
  assert.equal(b.p.n, 0)
  a.p.x = b.p.x + 1
  a.p.z = b.p.z - 1
  assert.equal(kit.brawlTarget(a.p, fight), null)
  Object.assign(b.at, { n: 1, mask: a.p.seat + 1 })
  fight.game.resolve(fight)
  assert.equal(b.p.did, 0)
  assert(b.p.fall)
  assert.equal(arcadeCrew(fight, 1), 2)
  arcadeStep(fight, 26)
  assert.equal(fight.won, 0)
}
// The last opponents can trade ring-outs on the same tick.
for (const trade of [false, true]) {
  const fight = bout([0, 1])
  const [a, b] = fight.crews.map((c) => c.members[0])
  Object.assign(a.at, { x: 0, z: -1.15, n: 1, mask: 16 | (b.p.seat + 1) })
  Object.assign(b.at, { x: 0, z: 1.15, n: +trade, mask: 16 | (a.p.seat + 1) })
  fight.game.resolve(fight)
  assert.equal(fight.finishedAt, 0)
  arcadeStep(fight, 0.5)
  assert.equal(fight.won, trade ? -1 : 0)
  assert(!fight.over)
  arcadeStep(fight, 1.7)
  assert(fight.over)
}
const table = []
for (const k of Object.keys(arcade).map(Number)) {
  const game = arcade[k]
  if (only != null && k !== only) continue
  const secs = seconds[k]
  const runs = (skills, extra) =>
    seeds.map((seed) => finish({ k, seed, secs, skills, ...extra }))
  const crew = (list, t = 0) => average(list.map((run) => arcadeCrew(run, t)))
  const good = runs([1, 1, 1, 1, 1, 1])
  // A guest with this skill gets nothing right.
  const bad = -0.43
  const miss = runs([1, 1, bad, 1, 1, 1])
  const firstMiss = runs([bad, 1, 1, 1, 1, 1])
  // The other crew is there, but nobody touches a phone.
  const idle = seeds.map((seed) => {
    const run = arcadeRun({ k, seed, secs, team, skills: team })
    const { guest } = game
    game.guest = () => ({})
    for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
    game.guest = guest
    return run
  })
  const small = seeds.map((seed) =>
    finish({ k, seed, secs, skills: [1, 1, 1, 1], team: [0, 1, 0, 1] }),
  )
  const large = seeds.map((seed) =>
    finish({
      k,
      seed,
      secs,
      skills: Array(8).fill(1),
      team: [0, 1, 0, 1, 0, 1, 0, 1],
    }),
  )
  const row = {
    game: game.name,
    good: crew(good),
    miss: crew(miss),
    firstMiss: crew(firstMiss),
    idle: crew(idle),
    two: crew(small),
    four: crew(large),
    own: average(
      good.map((run) => kit.arcadeOutcome(run, run.players[0]).score),
    ),
    missOwn: average(
      miss.map((run) => kit.arcadeOutcome(run, run.players[2]).score),
    ),
  }

  // Three phones a crew, each seeing the others only through delayed trails.
  let gap = 0
  for (const seed of seeds.slice(0, 4)) {
    const source = finish({ k, seed, secs, skills: [1, 0.6, 0.8, 0.9, 0.7, 1] })
    const phones = [0, 3, -1].map((me) =>
      arcadeRun({ k, seed, secs, team, me }),
    )
    for (let t = 0; t < secs + 1.5; t += 1 / 30)
      for (const phone of phones) {
        const live = {}
        if (Math.round(t * 30) % 6 === 0)
          source.players.forEach((p, j) => {
            // A quarter of a second on the road, and a sender that batches.
            const sent = p.trail
              .filter((s) => s[0] <= (t - 0.25) * 1000)
              .slice(-8)
            if (sent.length) live[j] = sent
          })
        // Replay the seat a phone owns instead of touching the screen.
        for (const p of phone.players) if (p.me) p.ghost = true
        kit.arcadeReceive(phone, live)
        arcadeStep(phone, t)
      }
    for (const side of [0, 1]) {
      if (k === 15 && side === 0) {
        const finalCars = (run) =>
          run.players.map((p) => [p.did, p.car.x, p.car.y, p.car.out])
        for (const phone of phones)
          assert.deepEqual(finalCars(phone), finalCars(source))
      }
      const views = [source, ...phones].map((run) => arcadeCrew(run, side))
      gap = Math.max(gap, Math.max(...views) - Math.min(...views))
    }
  }
  row.gap = gap
  for (const key in row) if (key !== 'game') row[key] = Math.round(row[key])
  table.push(row)
}
console.table(table)
for (const row of table) {
  const { game } = row
  if (['Bumper Knockout', 'Bar Brawl'].includes(game)) {
    // These games compete over one board. Both teams cannot ace a match.
    assert.equal(row.gap, 0, game + ' phones must agree')
    if (game === 'Bar Brawl') {
      assert.equal(row.idle, 3)
      assert(row.good <= 3 && row.two <= 2 && row.four <= 4)
      assert(row.own > row.missOwn)
    }
    if (game === 'Bumper Knockout')
      assert(row.good <= 3 && row.two <= 2 && row.four <= 4)
    continue
  }
  assert(row.good >= 75, `${game}: a perfect crew must do well`)
  assert(row.two >= 70 && row.four >= 70, `${game}: every crew size can win`)
  assert(
    row.good - row.miss >= 12,
    `${game}: a missing teammate must hurt the crew`,
  )
  assert(
    row.firstMiss <= row.miss + 4,
    `${game}: missing the first seat should cost as much`,
  )
  assert(row.miss >= 15, `${game}: one teammate cannot decide it alone`)
  assert(row.idle <= 35, `${game}: doing nothing must fail`)
  assert(
    row.own - row.missOwn >= 15,
    `${game}: individual performance should count`,
  )
  assert(row.gap <= 3, `${game}: phones must agree`)
}
console.log('arcade tests passed')
