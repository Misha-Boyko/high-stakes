// Plays every Double Agent game without a screen. Careful guests have to do
// well, a saboteur has to drag their crew down, and doing nothing has to fail.
// Nobody's own score may depend on a teammate. It also checks that separate
// phones agree on the result when they only see each other's shared trails.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
// One game: node arcade-test.mjs 15
const only = process.argv[2] && Number(process.argv[2])
const names3d = readFileSync('build.mjs', 'utf8').match(/games3d\/\w+\.js/g)
const duels = readFileSync('build.mjs', 'utf8').match(/duels\/\w+\.js/g)
const source = [
  'arcade.js',
  'arcade3d.js',
  ...names3d,
  'bomb.js',
  'puzzles.js',
  'typing.js',
  ...duels,
]
  .map((name) => readFileSync(name, 'utf8'))
  .join('\n')
const quiet = 'const buzz = () => {}, tone = buzz, fanfare = buzz\n'
const kit = new Function(
  quiet +
    source +
    '\nreturn { arcade, arcadeRun, arcadeStep, arcadeCrew, arcadeOutcome, arcadeReceive }',
)()
const { arcade, arcadeRun, arcadeStep, arcadeCrew } = kit
const server = readFileSync('agent.mjs', 'utf8')
const seconds = JSON.parse(
  server
    .match(/arcadeSeconds = (\[[\s\S]*?\])/)[1]
    .replace(/\/\/.*/g, '')
    .replace(/,\s*\]/, ']'),
)
assert.equal(arcade.length, names3d.length + 1 + 2 + 7 + duels.length)
const names = arcade.map((game) => game.name)
for (const [group, first] of Object.entries({
  agentParkour: 'Rooftop Run',
  agentPotato: 'Hot Potato',
  agentDuels: 'Dodgeball',
  agentCuts: 'Split the Steak',
}))
  assert.equal(
    names[server.match(new RegExp(group + ' = \\[?(\\d+)'))[1]],
    first,
  )
assert.equal(seconds.length, arcade.length, 'every game needs a length')
const team = [0, 1, 0, 1, 0, 1]
const average = (list) => list.reduce((a, b) => a + b, 0) / list.length
const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 77777)
function finish(options) {
  const run = arcadeRun({ team, delay: 0.6, beers: true, ...options })
  for (let t = 0; !run.over; t += 1 / 30) arcadeStep(run, t)
  return run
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
  const mole = runs([1, 1, bad, 1, 1, 1])
  // One good player whose whole crew is hopeless.
  const lonely = runs([1, 1, bad, 1, bad, 1])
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
    mole: crew(mole),
    idle: crew(idle),
    two: crew(small),
    four: crew(large),
    own: average(
      good.map((run) => kit.arcadeOutcome(run, run.players[0]).score),
    ),
    lonely: average(
      lonely.map((run) => kit.arcadeOutcome(run, run.players[0]).score),
    ),
    beers: average(good.flatMap((run) => run.players.map((p) => p.beers))),
    moleOwn: average(
      mole.map((run) => kit.arcadeOutcome(run, run.players[2]).score),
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
      const views = [source, ...phones].map((run) => arcadeCrew(run, side))
      gap = Math.max(gap, Math.max(...views) - Math.min(...views))
    }
  }
  row.gap = gap
  for (const key in row)
    if (key !== 'game') row[key] = Math.round(row[key] * 10) / 10
  table.push(row)
}
console.table(table)
for (const row of table) {
  const { game } = row
  assert(row.gap <= 3, `${game}: phones must agree`)
  // In a duel somebody has to lose, so good players can't all score high.
  if (arcade.find((x) => x.name === game).duel) {
    assert(row.good >= 40 && row.idle <= 60, `${game}: playing must pay`)
    assert(row.own - row.moleOwn >= 5, `${game}: being hopeless must show`)
    continue
  }
  assert(row.good >= 70, `${game}: a perfect crew must do well`)
  assert(row.two >= 70 && row.four >= 70, `${game}: every crew size can win`)
  assert(row.good - row.mole >= 12, `${game}: a mole must hurt the crew`)
  assert(row.lonely >= row.own - 12, `${game}: your score must be your own`)
  assert(row.beers >= 0.5 && row.beers <= 2, `${game}: beers can be found`)
  assert(row.mole >= 15, `${game}: one mole must not decide it alone`)
  // When nobody types, the bombs take a while to finish everybody off.
  assert(
    row.idle <= (game === 'Hot Potato' ? 60 : 35),
    `${game}: doing nothing must fail`,
  )
  assert(row.own - row.moleOwn >= 15, `${game}: sabotage must leave a trace`)
}
console.log('arcade tests passed')
