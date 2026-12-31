// Plays every crew race without a screen. A crew of careful guests has
// to win, each teammate has to matter, and doing nothing has to fail. It also
// checks that separate phones agree on the result when they only see each
// other's shared trails.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// One game: node arcade-test.mjs 15
const only = process.argv[2] && Number(process.argv[2])
const source = readFileSync('build.mjs', 'utf8')
  .match(/'(?:arcade(?:3d)?|games3d\/\w+|bumper|volley|turf)\.js'/g)
  .map((s) => s.slice(1, -1))
  .map((name) => readFileSync(name, 'utf8'))
  .join('\n')
const quiet = 'const buzz = () => {}, tone = buzz, fanfare = buzz\n'
const kit = new Function(
  quiet +
    source +
    '\nreturn { arcade, arcadeRun, arcadeStep, arcadeCrew, arcadeOutcome, arcadeReceive, brawlLive }',
)()
const { arcade, arcadeRun, arcadeStep, arcadeCrew } = kit
const server = readFileSync('agent.mjs', 'utf8')
const seconds = JSON.parse(
  server
    .match(/arcadeSeconds = (\[[\s\S]*?\])/)[1]
    .replace(/\/\/.*/g, '')
    .replace(/,\s*\]/, ']'),
)
assert.equal(arcade.length, 23)
assert.equal(seconds.length, arcade.length, 'every game needs a length')
const team = [0, 1, 0, 1, 0, 1]
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length
const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 77777)
function finish(options) {
  const run = arcadeRun({ team, delay: 0.6, ...options })
  for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
  return run
}
// Touching an edge should select the entire tile, including the top row.
const plateGame = {
  k: 3,
  seed: seeds[0],
  secs: seconds[3],
  team,
  skills: Array(6).fill(1),
}
const plates = arcadeRun({ ...plateGame, me: 0 })
Object.assign(plates.input, { x: 60, y: 51 })
arcadeStep(plates, 1)
assert(Math.hypot(plates.players[0].x - 40, plates.players[0].y - 66) < 1)
const empty = arcadeRun({ ...plateGame, away: [0, 2, 4] })
arcadeStep(empty, 4)
assert.equal(arcadeCrew(empty, 0), 0)
// A held rhythm needs a rest between taps. Blindly playing every
// visible lane should also lose to playing the correct lane.
for (const k of [0, 4, 11]) {
  const run = arcadeRun({ ...plateGame, k, secs: seconds[k], me: 0 })
  let next = 0
  for (let i = 0; !run.over; i++) {
    const t = i / 60
    if (k === 11) {
      if (run.world.list[next]?.at <= t) {
        run.input.taps++
        next++
      }
    } else if (i % 12 === 0) run.input.taps++
    arcadeStep(run, t)
  }
  assert(
    kit.arcadeOutcome(run, run.players[0]).score < 90,
    run.game.name + ' should reward timing',
  )
}
// Two careful teammates should not carry a player who never lets go
// of the gate or tries to drill ten times a second.
for (const k of [2, 7]) {
  const run = arcadeRun({ ...plateGame, k, secs: seconds[k], me: 2 })
  const p = run.players[2]
  for (let i = 0; !run.over; i++) {
    if (k === 2) run.input.down = true
    else if (i % 6 === 0) run.input.taps++
    arcadeStep(run, i / 60)
  }
  assert(arcadeCrew(run, 0) < 90, run.game.name + ' should reward pacing')
  assert(kit.arcadeOutcome(run, p).score < 50)
}
const gate = arcadeRun({ ...plateGame, k: 2, secs: seconds[2], me: 0 })
gate.input.down = true
arcadeStep(gate, 6)
assert(gate.players[0].slipped)
gate.input.down = false
arcadeStep(gate, 6.1)
gate.input.down = true
arcadeStep(gate, 6.2)
assert.equal(gate.players[0].state, 3)
// Replaying a different gesture on seat zero should change a real teammate's
// movement without moving someone on the opposing crew.
function drive(k, input, t) {
  const run = arcadeRun({
    ...plateGame,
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
assert(
  Math.abs(
    drive(10, { taps: 1 }, 1.45).players[2].y -
      drive(10, {}, 1.45).players[2].y,
  ) > 5,
)
assert(
  drive(14, { stick: { x: 1, y: 0 } }, 1).players[2].x -
    drive(14, { stick: { x: -1, y: 0 } }, 1).players[2].x >
    1,
)
// Tagging the same rival gives a team bonus, puts the victim in cover
// and cannot be scored again by replaying a trail sample.
const duel = drive(13, {}, 0)
duel.s = 0.5
for (const m of duel.crews[0].members) Object.assign(m.at, { n: 1, mask: 2 })
duel.game.resolve(duel)
duel.game.resolve(duel)
assert.equal(duel.crews[0].sum, 1.5)
assert.equal(duel.players[0].assists, 1)
assert(duel.players[1].coverUntil > duel.s)
assert.equal(duel.players[3].coverUntil, undefined)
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
// Bar Brawl shows one coordinated move at a time. Even a slow team
// should never be asked to hit two big targets or rescue a mate at once.
for (const count of [2, 3, 4]) {
  const brawl = arcadeRun({
    k: 20,
    seed: 721,
    secs: seconds[20],
    team: Array.from({ length: count * 2 }, (_, i) => i % 2),
  })
  const c = brawl.crews[0]
  const big = c.goons.filter((g) => g.kind === 'big')
  assert.equal(brawl.game.demoSeconds, brawl.secs)
  for (let frame = 0; frame < brawl.secs * 30; frame++) {
    const t = frame / 30
    const targets = kit
      .brawlLive(c.members[0].p, brawl, t)
      .filter(({ g }) => g.kind !== 'small')
    const rescue = brawl.world.grabs.some(
      ({ at }) => t > at - 0.55 && t < at + 2,
    )
    assert(targets.length + Number(rescue) <= 1, 'Two team cues at ' + t)
  }
  const g = big[0]
  brawl.s = g.at + 1
  for (const [i, m] of c.members.entries()) {
    m.at.mask = 1 << g.i
    brawl.game.crew(c, brawl)
    assert.equal(c.sum, i === count - 1 ? g.worth : 0)
  }
  brawl.game.crew(c, brawl)
  assert.equal(c.sum, g.worth)
}
const table = []
for (const [k, game] of arcade.entries()) {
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
      skills: Array(7).fill(1),
      team: [0, 1, 0, 1, 0, 1, 0],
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
  if (['Bumper Knockout', 'Paint Panic', 'Volley Panic'].includes(game)) {
    // These games compete over one board. Both teams cannot ace a match.
    assert.equal(row.gap, 0, game + ' phones must agree')
    if (game === 'Paint Panic')
      assert(row.good > 25 && row.good < 75 && row.idle < 10)
    if (game === 'Bumper Knockout')
      assert(row.good <= 3 && row.two <= 2 && row.four <= 4)
    if (game === 'Volley Panic') assert(row.own > 0 && row.own > row.missOwn)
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
